import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import {
  findFilterOptions,
  parseIngredientFilter,
  rankWithFilters,
  type IngredientFilters,
} from "../src/lib/ingredientFilters";
import { rankCocktails } from "../src/lib/matching";
import { cocktailCatalog, cocktails, getRecipeById, ingredientOptions } from "../src/lib/recipes";
import { filterRecipes, readFilters, type FilterRequest } from "../worker/searchFilters";
import {
  createMockSupabase,
  mockSession,
  setMockClient,
  type MockSupabaseOptions,
} from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

const filter = (filters: Partial<IngredientFilters>, bar: string[] = []) =>
  rankWithFilters(bar, { mustInclude: [], leaveOut: [], ...filters });
const ids = (filters: Partial<IngredientFilters>, bar?: string[]) =>
  filter(filters, bar).matches.map(({ recipe }) => recipe.id);
const namesIn = (id: string) => getRecipeById(id)!.ingredients.map((item) => item.normalizedName);
const groups = findFilterOptions("any").filter(({ value }) => value.startsWith("any "));

describe("filtering by ingredients", () => {
  it("changes nothing without a filter", () => {
    const { matches, hints } = filter({}, ["gin"]);
    expect(matches).toEqual(rankCocktails(cocktailCatalog, ["gin"]));
    expect(hints.size).toBe(0);
  });

  it("needs every ingredient, and takes a name exactly", () => {
    const found = ids({ mustInclude: ["mezcal", "lime juice"] });
    expect(found.length).toBeGreaterThan(0);
    for (const id of found) expect(namesIn(id)).toEqual(expect.arrayContaining(["mezcal", "lime juice"]));
    expect(ids({ mustInclude: ["rum"] }).length).toBeLessThan(ids({ mustInclude: ["any rum"] }).length);
  });

  it("also leaves out whole eggs with egg white, and keeps a drink where it is optional", () => {
    const { matches, hints } = filter({ leaveOut: ["egg white"] });
    for (const { recipe, missingRequired, missingOptional } of matches) {
      const eggs = recipe.ingredients.filter(({ normalizedName }) => /^egg( white)?$/.test(normalizedName));
      expect(eggs.every(({ optional }) => optional)).toBe(true);
      expect([...missingRequired, ...missingOptional]).not.toContain("egg white");
    }
    expect(hints.get("amaretto-sour")).toEqual(["The egg white is optional: leave it out."]);
    // The card and the panel still get the whole recipe.
    expect(matches.find(({ recipe }) => recipe.id === "amaretto-sour")!.recipe).toBe(
      getRecipeById("amaretto-sour"),
    );
  });

  it("doesn't count what is left out as something from the bar", () => {
    const oldSalt = (bar: string[]) =>
      filter({ leaveOut: ["any tequila"] }, bar).matches.find(({ recipe }) => recipe.id === "old-salt")!;
    expect(oldSalt(["tequila blanco"]).missingRequired).toContain("gin");
    expect(oldSalt(["gin"]).missingRequired).not.toContain("gin");
  });

  it("keeps the order of the best match", () => {
    const bar = ["mezcal", "lime juice", "agave syrup"];
    const found = ids({ mustInclude: ["mezcal"] }, bar);
    const all = rankCocktails(cocktailCatalog, bar).map(({ recipe }) => recipe.id);
    expect(found).toEqual(all.filter((id) => found.includes(id)));
  });

  it.each(groups.map(({ value }) => value))("finds the same with %s as an agent does", (group) => {
    const word = group.replace("any ", "");
    const searches: [Partial<IngredientFilters>, FilterRequest][] = [
      [{ mustInclude: [group] }, { must_include: [word] }],
      [{ leaveOut: [group] }, { leave_out: [word] }],
    ];
    for (const [site, agent] of searches) {
      const filters = readFilters(agent);
      if (typeof filters !== "object") throw new Error(`An agent can't filter by ${word}`);
      const expected = filterRecipes(cocktails, filters).map(({ recipe }) => recipe.id);
      expect(expected.length).toBeGreaterThan(0);
      expect(ids(site).sort()).toEqual(expected.sort());
    }
  });
});

describe("the ingredients to filter by", () => {
  it.each([
    ["rum", "any rum"],
    ["eggs", "any egg"],
    ["whisky", "any whiskey"],
    ["liqueur", "any orange liqueur"],
    ["egg white", "egg white"],
    ["campari", "campari"],
  ])("offers for %j first %j", (query, first) => {
    expect(findFilterOptions(query)[0].value).toBe(first);
  });

  it("has no group with the name of an ingredient", () => {
    const names = new Set(ingredientOptions.flatMap((option) => option.names));
    expect(groups.filter(({ value }) => names.has(value))).toEqual([]);
  });

  it("reads names from the address, and leaves out unknown and repeated ones", () => {
    expect(parseIngredientFilter(["Mezcal", "any rum", "mezcal", "oops", "ice"])).toEqual([
      "mezcal",
      "any rum",
    ]);
  });
});

function setup(path: string, options: MockSupabaseOptions = {}) {
  setMockClient(createMockSupabase({ session: mockSession, ...options }).client);
  window.history.replaceState({}, "", path);
  render(<App />);
}

describe("ingredients in the filter menu", () => {
  it.each<[string, string, MockSupabaseOptions]>([
    ["someone signed in", "/suggestions", {}],
    ["a guest", "/", { session: null }],
  ])("picks and removes them by keyboard, for %s", async (_who, path, options) => {
    const user = userEvent.setup();
    setup(path, options);
    (await screen.findByRole("button", { name: "Filters None" })).focus();
    await user.keyboard("{Enter}");

    const mustInclude = screen.getByRole("combobox", { name: "Must include" });
    await user.click(mustInclude);
    await user.keyboard("mezcal{Enter}");
    expect(window.location.search).toBe("?with=mezcal");
    expect(mustInclude).toHaveValue("");
    const leaveOut = screen.getByRole("combobox", { name: "Leave out" });
    await user.click(leaveOut);
    await user.keyboard("egg white{Enter}");
    expect(window.location.search).toBe("?with=mezcal&without=egg+white");

    // Picked in one list, so not offered in the other.
    await user.keyboard("mezcal");
    expect(screen.getByRole("option", { name: /^Mezcal/ })).toHaveAttribute("aria-disabled", "true");

    // Closes the options first, then the menu.
    await user.keyboard("{Escape}");
    expect(leaveOut).toHaveAttribute("aria-expanded", "false");
    const picked = screen.getByRole("group", { name: "Must include" });
    within(picked).getByRole("checkbox", { name: "mezcal" }).focus();
    await user.keyboard(" ");
    expect(window.location.search).toBe("?without=egg+white");
    expect(picked).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Filters 1 picked" })).toHaveFocus();
  });

  it("shows them under the closed menu, and removes them there", async () => {
    const user = userEvent.setup();
    setup("/suggestions?with=mezcal&without=any+egg");

    const picked = within(await screen.findByRole("group", { name: "Filters that are on" }));
    expect(picked.getByRole("button", { name: "Remove filter: With mezcal" })).toBeInTheDocument();
    await user.click(picked.getByRole("button", { name: "Remove filter: Without any egg" }));
    expect(window.location.search).toBe("?with=mezcal");
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(window.location.search).toBe("");
    expect(screen.getByText("Showing all cocktails")).toBeInTheDocument();
  });

  it("says on the card to leave out an optional ingredient", async () => {
    setup("/suggestions?q=amaretto+sour&without=egg+white");

    const heading = await screen.findByRole("heading", { name: "Amaretto Sour" });
    const card = within(heading.closest("article")!);
    expect(card.getByText("The egg white is optional: leave it out.")).toBeInTheDocument();
    expect(card.queryByText("Optional:")).not.toBeInTheDocument();
  });

  it("suggests removing one when nothing is left", async () => {
    setup("/suggestions?with=mezcal&without=any+citrus&with=egg+yolk");

    expect(await screen.findByText(/Try removing an ingredient/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(screen.getByText("Showing all cocktails")).toBeInTheDocument();
  });
});
