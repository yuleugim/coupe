import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { glassIcons, preparationIcons } from "../src/components/RecipeIcon";
import { cocktails, unspecified } from "../src/lib/recipes";
import {
  createMockSupabase,
  makeBarRow,
  mockSession,
  mockUser,
  setMockClient,
  type MarkRow,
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

const mark = (recipeId: string, tried: boolean, favorite: boolean): MarkRow => ({
  user_id: mockUser.id,
  recipe_id: recipeId,
  tried,
  favorite,
});

const marks = [mark("negroni", true, true), mark("margarita", false, true)];

function setup(path: string, options: MockSupabaseOptions = {}) {
  const mock = createMockSupabase({ session: mockSession, ...options });
  setMockClient(mock.client);
  window.history.replaceState({}, "", path);
  render(<App />);
  return mock;
}

async function findCardNames() {
  const list = await screen.findByRole("list", { name: "Cocktail suggestions" });
  return within(list)
    .getAllByRole("heading")
    .map((heading) => heading.textContent);
}

async function findFilter(name: string) {
  const button = await screen.findByRole("button", { name });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

describe("long lists", () => {
  it("shows 60 cocktails at a time and starts over after a new search", async () => {
    const user = userEvent.setup();
    setup("/suggestions");

    expect(await findCardNames()).toHaveLength(60);
    await user.click(screen.getByRole("button", { name: "Show more cocktails" }));
    expect(await findCardNames()).toHaveLength(120);

    const search = screen.getByRole("searchbox", { name: "Search" });
    await user.type(search, "negroni");
    expect(screen.queryByRole("button", { name: "Show more cocktails" })).not.toBeInTheDocument();
    await user.clear(search);
    expect(await findCardNames()).toHaveLength(60);
  });
});

describe("suggestion cards", () => {
  it("has an icon for every preparation and glass in the catalog", () => {
    const missing = cocktails.flatMap(({ method, glass }) => [
      ...(method === unspecified || preparationIcons[method] ? [] : [method]),
      ...(glass === unspecified || glassIcons[glass] ? [] : [glass]),
    ]);
    expect([...new Set(missing)]).toEqual([]);
  });

  it("shows each cocktail's status, missing ingredients, link and buttons", async () => {
    setup("/suggestions?q=negroni", {
      rows: ["Gin", "Campari"].map((name, index) =>
        makeBarRow({ id: `row-${index}`, name, normalized_name: name.toLowerCase() }),
      ),
    });

    const heading = await screen.findByRole("heading", { name: "Negroni" });
    const card = within(heading.closest("article")!);
    expect(card.getByText("1 missing required")).toBeInTheDocument();
    const details = within(card.getByRole("list", { name: "Preparation and glass" }));
    expect(details.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Build",
      "Lowball",
    ]);
    expect(card.getByText(/^sweet vermouth$/)).toHaveTextContent(
      "Missing required: sweet vermouth",
    );
    expect(card.getByRole("link", { name: "Negroni" })).toHaveAttribute(
      "href",
      "/recipes/negroni",
    );
    expect(card.getByRole("button", { name: "Tried: Negroni" })).toBeInTheDocument();
    expect(card.getByRole("button", { name: "Favorite: Negroni" })).toBeInTheDocument();
  });

  it("lists drinks that are ready to make first by default", async () => {
    setup("/suggestions", {
      rows: ["Gin", "Campari", "Sweet Vermouth"].map((name, index) =>
        makeBarRow({ id: `row-${index}`, name, normalized_name: name.toLowerCase() }),
      ),
    });

    const list = await screen.findByRole("list", { name: "Cocktail suggestions" });
    const cards = within(list).getAllByRole("article");
    const ready = cards.map((card) => within(card).queryByText("Ready to make") !== null);
    expect(ready[0]).toBe(true);
    expect(ready).toEqual([...ready].sort((a, b) => Number(b) - Number(a)));
    expect((await findCardNames()).slice(0, ready.lastIndexOf(true) + 1)).toContain("Negroni");
    expect(screen.getByRole("combobox", { name: "Sort by" })).toHaveValue("match");
  });
});

describe("suggestion filters", () => {
  it("combines the filters and keeps them after opening a recipe", async () => {
    const user = userEvent.setup();
    setup("/suggestions", { marks });

    await user.click(await findFilter("Favorites"));
    expect((await findCardNames()).sort()).toEqual(["Margarita", "Negroni"]);
    expect(screen.getByText(`2 of ${cocktails.length} cocktails`)).toBeInTheDocument();

    await user.click(await findFilter("Not tried"));
    expect(await findCardNames()).toEqual(["Margarita"]);

    await user.click(screen.getByRole("link", { name: "Margarita" }));
    await user.click(await screen.findByRole("link", { name: "Full recipe and credits" }));
    await user.click(await screen.findByRole("link", { name: "← Back to suggestions" }));
    expect(await findCardNames()).toEqual(["Margarita"]);
    expect(await findFilter("Favorites")).toHaveAttribute("aria-pressed", "true");

    await user.click(await findFilter("Favorites"));
    expect(screen.getByText(`${cocktails.length - 1} of ${cocktails.length} cocktails`)).toBeInTheDocument();
  });

  it("works together with search", async () => {
    setup("/suggestions?q=gin&favorites=1", { marks });

    expect(await findCardNames()).toEqual(["Negroni"]);
    expect(await findFilter("Favorites")).toHaveAttribute("aria-pressed", "true");
  });

  it("removes a card from Not tried once it is marked as tried", async () => {
    const user = userEvent.setup();
    setup("/suggestions?favorites=1&untried=1", { marks });

    await user.click(await findFilter("Tried: Margarita"));

    expect(screen.getByRole("heading", { name: "No cocktails found" })).toBeInTheDocument();
    expect(screen.getByText("Nothing matches these filters.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(screen.getByText(`${cocktails.length} cocktails`)).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("shows every cocktail when marks cannot be loaded", async () => {
    setup("/suggestions?favorites=1", { marksListError: "Mock failure" });

    expect(await screen.findByText(`${cocktails.length} cocktails`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Favorites" })).toBeDisabled();
  });
});

describe("suggestion search and sorting on the page", () => {
  it("restores the search and sort order from the URL", async () => {
    setup("/suggestions?q=negroni&sort=name-desc");

    expect(await screen.findByRole("searchbox", { name: "Search" })).toHaveValue("negroni");
    expect(screen.getByRole("combobox", { name: "Sort by" })).toHaveValue("name-desc");
    const names = await findCardNames();
    expect(names.length).toBeGreaterThan(1);
    expect(names).toEqual([...names].sort((a, b) => b!.localeCompare(a!)));
  });

  it("puts the search and sort order in the URL, and leaves out the defaults", async () => {
    const user = userEvent.setup();
    setup("/suggestions");

    const search = await screen.findByRole("searchbox", { name: "Search" });
    const sort = screen.getByRole("combobox", { name: "Sort by" });
    await user.type(search, "gin");
    await user.selectOptions(sort, "Name (A–Z)");
    expect(window.location.search).toBe("?q=gin&sort=name");

    await user.clear(search);
    await user.selectOptions(sort, "Best match");
    expect(window.location.search).toBe("");
  });
});
