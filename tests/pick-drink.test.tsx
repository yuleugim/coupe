import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { updateGuestRecord } from "../src/lib/guestStorage";
import { rankCocktails } from "../src/lib/matching";
import { isWellKnown } from "../src/lib/pages";
import { getPickPool, pickDrink } from "../src/lib/pickDrink";
import { noMarks } from "../src/lib/recipeMarks";
import { cocktailCatalog, cocktails } from "../src/lib/recipes";
import { createMockSupabase, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

const bar = ["gin", "campari", "sweet vermouth", "bourbon whiskey", "dry vermouth", "lime juice"];
const matches = rankCocktails(cocktailCatalog, bar);
const readyIds = matches.filter(({ ready }) => ready).map(({ recipe }) => recipe.id);
const asTried = (ids: string[]) => new Map(ids.map((id) => [id, { ...noMarks, tried: true }]));

describe("what it picks from", () => {
  it("is only what is ready to make, when something is", () => {
    expect(readyIds).toEqual(expect.arrayContaining(["negroni", "boulevardier"]));
    expect(getPickPool(matches).map(({ recipe }) => recipe.id)).toEqual(readyIds);
  });

  it("is what misses the least, when nothing is ready", () => {
    const pool = getPickPool(rankCocktails(cocktailCatalog, ["gin"]));
    const missing = pool.map(({ missingRequired }) => missingRequired.length);
    expect(pool.length).toBeGreaterThan(1);
    expect(Math.min(...missing)).toBeGreaterThan(0);
    expect(Math.max(...missing)).toBeLessThanOrEqual(Math.min(...missing) + 1);
    for (const { usedCount } of pool) expect(usedCount).toBeGreaterThan(0);
  });

  it("is what is well known, with an empty bar", () => {
    const all = rankCocktails(cocktailCatalog, []);
    const pool = getPickPool(all);
    expect(pool.length).toBe(cocktails.filter(isWellKnown).length);
    const others = all.filter(({ recipe }) => !isWellKnown(recipe));
    expect(getPickPool(others)).toEqual(others);
  });
});

describe("picking", () => {
  it("shows every cocktail once before any comes back, and never one twice in a row", () => {
    const before = new Set<string>();
    const ids = Array.from({ length: readyIds.length * 3 }, () =>
      pickDrink(matches, new Map(), before)!.recipe.id,
    );
    expect([...ids.slice(0, readyIds.length)].sort()).toEqual([...readyIds].sort());
    ids.slice(1).forEach((id, index) => expect(id).not.toBe(ids[index]));
  });

  it("favors what isn't tried, but still picks the others", () => {
    const tried = readyIds.slice(1);
    const pick = (first: number) => {
      const random = vi.fn().mockReturnValueOnce(first).mockReturnValue(0);
      return pickDrink(matches, asTried(tried), new Set(), random)!.recipe.id;
    };
    expect(pick(0)).toBe(readyIds[0]);
    expect(pick(0.74)).toBe(readyIds[0]);
    expect(tried).toContain(pick(0.76));
  });

  it("works when all are tried, with only one, and with none", () => {
    expect(readyIds).toContain(pickDrink(matches, asTried(readyIds), new Set())!.recipe.id);
    const one = matches.slice(0, 1);
    const before = new Set<string>();
    expect(pickDrink(one, new Map(), before)).toBe(one[0]);
    expect(pickDrink(one, new Map(), before)).toBe(one[0]);
    expect(pickDrink([], new Map())).toBeUndefined();
  });
});

function setup(path: string, ingredients: string[]) {
  updateGuestRecord(() => ({
    ingredients: ingredients.map((name) => ({ id: name, name, normalized_name: name })),
    shopping: [],
    marks: {},
  }) as never);
  setMockClient(createMockSupabase({ session: null }).client);
  window.history.replaceState({}, "", path);
  render(<App />);
  return userEvent.setup();
}

const findButton = () => screen.findByRole("button", { name: "Pick for me" });
const panelName = () => within(screen.getByRole("dialog")).getAllByRole("heading")[0].textContent;
const readyNames = cocktails.filter(({ id }) => readyIds.includes(id)).map(({ name }) => name);

describe("the button", () => {
  it("opens a cocktail that is ready, and another in its place", async () => {
    const user = setup("/", bar);
    const button = await findButton();
    await user.click(button);
    await screen.findByRole("dialog");
    const first = panelName();
    expect(readyNames).toContain(first);
    expect(screen.queryByText(/ready to make, so|bar is empty, so/)).not.toBeInTheDocument();

    const another = screen.getByRole("button", { name: "Pick another" });
    await user.click(another);
    await waitFor(() => expect(panelName()).not.toBe(first));
    expect(readyNames).toContain(panelName());
    expect(another).toHaveFocus();
    expect(screen.getAllByRole("status").map((status) => status.textContent)).toContain(panelName());

    // One step back, however many were picked.
    window.history.back();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps to the search, and offers no other when there is one", async () => {
    const user = setup("/?q=boulevardier&with=bourbon+whiskey", bar);
    await user.click(await findButton());
    await screen.findByRole("dialog");
    expect(panelName()).toBe("Boulevardier");
    expect(window.location.search).toBe("?q=boulevardier&with=bourbon+whiskey");
    expect(screen.queryByRole("button", { name: "Pick another" })).not.toBeInTheDocument();
  });

  it.each([
    ["the bar is empty", [], /Your bar is empty, so/],
    ["nothing is ready", ["gin"], /Nothing in the list is ready to make/],
  ])("says so when %s", async (_when, ingredients, note) => {
    const user = setup("/", ingredients);
    await user.click(await findButton());
    expect(within(await screen.findByRole("dialog")).getByText(note)).toBeInTheDocument();
  });

  it("is off when the list is empty", async () => {
    setup("/?q=zzzz", bar);
    expect(await findButton()).toBeDisabled();
  });

  it("isn't in the panel of a cocktail that someone opened", async () => {
    const user = setup("/?q=negroni", bar);
    await user.click(await screen.findByRole("link", { name: "Negroni" }));
    await screen.findByRole("dialog");
    expect(screen.queryByRole("button", { name: "Pick another" })).not.toBeInTheDocument();
  });
});
