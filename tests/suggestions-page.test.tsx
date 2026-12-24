import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

// The checkbox in the filter menu, which this opens.
async function findFilter(name: string) {
  const menu = await screen.findByRole("button", { name: /^Filters/ });
  if (menu.getAttribute("aria-expanded") === "false") fireEvent.click(menu);
  const checkbox = await screen.findByRole("checkbox", { name });
  await waitFor(() => expect(checkbox).toBeEnabled());
  return checkbox;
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
    expect(card.getByText("1 missing")).toBeInTheDocument();
    const details = within(card.getByRole("list", { name: "Preparation and glass" }));
    expect(details.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Build",
      "Lowball",
    ]);
    expect(card.getByText(/^sweet vermouth$/)).toHaveTextContent(
      "Missing: sweet vermouth",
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
    expect(screen.getByText("2 cocktails")).toHaveClass("result-count");

    await user.click(await findFilter("Not tried"));
    expect(await findCardNames()).toEqual(["Margarita"]);

    await user.click(screen.getByRole("link", { name: "Margarita" }));
    await user.click(await screen.findByRole("link", { name: "Full recipe and credits" }));
    await user.click(await screen.findByRole("link", { name: "← Back to suggestions" }));
    expect(await findCardNames()).toEqual(["Margarita"]);
    expect(await findFilter("Favorites")).toBeChecked();

    await user.click(await findFilter("Favorites"));
    expect(screen.getByText(`${cocktails.length - 1} cocktails`)).toBeInTheDocument();
  });

  it("works together with search", async () => {
    setup("/suggestions?q=gin&favorites=1", { marks });

    expect(await findCardNames()).toEqual(["Negroni"]);
    expect(await findFilter("Favorites")).toBeChecked();
  });

  it("removes a card from Not tried once it is marked as tried", async () => {
    const user = userEvent.setup();
    setup("/suggestions?favorites=1&untried=1", { marks });

    const tried = await screen.findByRole("button", { name: "Tried: Margarita" });
    await waitFor(() => expect(tried).toBeEnabled());
    await user.click(tried);

    expect(screen.getByRole("heading", { name: "No cocktails found" })).toBeInTheDocument();
    expect(screen.getByText("Nothing matches these filters.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(screen.getByText("Showing all cocktails")).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("shows every cocktail when marks cannot be loaded", async () => {
    setup("/suggestions?favorites=1", { marksListError: "Mock failure" });

    expect(await screen.findByText("Showing all cocktails")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Filters/ }));
    expect(screen.getByRole("checkbox", { name: "Favorites" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Ready to make" })).toBeEnabled();
  });
});

const negroniBar = ["Gin", "Campari", "Sweet Vermouth"].map((name, index) =>
  makeBarRow({ id: `row-${index}`, name, normalized_name: name.toLowerCase() }),
);

describe("the Ready to make filter", () => {
  it("shows only cocktails that miss nothing, and can be cleared", async () => {
    const user = userEvent.setup();
    setup("/suggestions", { rows: negroniBar });

    await user.click(await findFilter("Ready to make"));
    expect(window.location.search).toBe("?ready=1");
    expect(await findCardNames()).toContain("Negroni");
    const list = screen.getByRole("list", { name: "Cocktail suggestions" });
    expect(within(list).getAllByText("Ready to make")).toHaveLength(
      within(list).getAllByRole("article").length,
    );

    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(window.location.search).toBe("");
    expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filters None" })).toHaveFocus();
    expect(await findFilter("Ready to make")).not.toBeChecked();
  });

  it.each<[string, string, MockSupabaseOptions, boolean]>([
    ["someone signed in", "/suggestions?ready=1", {}, true],
    ["a guest", "/?ready=1", { session: null }, false],
  ])("asks for ingredients when the bar is empty, for %s", async (_who, path, options, hasLink) => {
    const user = userEvent.setup();
    setup(path, options);

    expect(await screen.findByRole("heading", { name: "Your bar is empty" })).toBeInTheDocument();
    expect(screen.queryAllByRole("link", { name: "Add ingredients" })).toHaveLength(hasLink ? 1 : 0);
    await user.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(await findCardNames()).toHaveLength(60);
  });

  it("works when marks cannot be loaded", async () => {
    setup("/suggestions?ready=1&favorites=1", { rows: negroniBar, marksListError: "Mock failure" });

    expect(await findCardNames()).toContain("Negroni");
    expect(screen.queryByText("Showing all cocktails")).not.toBeInTheDocument();
  });
});

describe("the tasting note filter", () => {
  const cardNotes = () =>
    within(screen.getByRole("list", { name: "Cocktail suggestions" }))
      .getAllByRole("list", { name: "Tasting notes" })
      .map((list) => within(list).getAllByRole("listitem").map((item) => item.textContent));

  it.each<[string, string, MockSupabaseOptions]>([
    ["someone signed in", "/suggestions", {}],
    ["a guest", "/", { session: null }],
  ])("narrows the list with every note picked, by keyboard, for %s", async (_who, path, options) => {
    const user = userEvent.setup();
    setup(path, options);
    const count = () => Number.parseInt(document.querySelector(".result-count")!.textContent!);

    const button = await screen.findByRole("button", { name: "Filters None" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    button.focus();
    await user.keyboard("{Enter}");
    expect(button).toHaveAttribute("aria-expanded", "true");
    const notes = screen.getByRole("group", { name: "Tasting notes" });
    expect(notes).toHaveAccessibleDescription("Shows cocktails that have every note you pick.");
    expect(within(notes).getAllByRole("checkbox")).toHaveLength(14);
    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Ready to make" })).toHaveFocus();

    within(notes).getByRole("checkbox", { name: "Smoky" }).focus();
    await user.keyboard(" ");
    const smoky = count();
    within(notes).getByRole("checkbox", { name: "Fruity" }).focus();
    await user.keyboard(" ");
    // Still open, to pick more.
    expect(within(notes).getByRole("checkbox", { name: "Fruity" })).toBeChecked();
    expect(count()).toBeLessThan(smoky);
    expect(window.location.search).toBe("?note=fruity&note=smoky");
    // Also for a cocktail with more notes than its card shows.
    for (const names of cardNotes()) expect(names).toEqual(expect.arrayContaining(["Fruity", "Smoky"]));

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Tasting notes" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filters 2 picked" })).toHaveFocus();
  });

  it("closes with its button or a click outside", async () => {
    const user = userEvent.setup();
    setup("/suggestions?note=smoky");
    const button = await screen.findByRole("button", { name: "Filters 1 picked" });

    await user.click(button);
    await user.click(screen.getByRole("button", { name: /^Show \d+ cocktails$/ }));
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();

    await user.click(button);
    await user.click(screen.getByRole("searchbox", { name: "Search" }));
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("shows which filters are on while closed, and removes them one by one", async () => {
    const user = userEvent.setup();
    setup("/suggestions?note=smoky&note=fruity");

    const picked = within(await screen.findByRole("group", { name: "Filters that are on" }));
    await user.click(picked.getByRole("button", { name: "Remove filter: Fruity" }));
    expect(window.location.search).toBe("?note=smoky");
    expect(screen.getByRole("button", { name: "Filters 1 picked" })).toHaveFocus();
    expect(picked.queryByRole("button", { name: "Remove filter: Fruity" })).not.toBeInTheDocument();
    await user.click(picked.getByRole("button", { name: "Remove filter: Smoky" }));
    expect(await findCardNames()).toHaveLength(60);
    expect(screen.queryByRole("group", { name: "Filters that are on" })).not.toBeInTheDocument();
  });

  it("suggests fewer notes when no cocktail has them all", async () => {
    setup("/suggestions?note=floral&note=coffee&note=smoky");

    expect(await screen.findByText(/Try picking fewer tasting notes/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filters 3 picked" })).toBeInTheDocument();
  });
});

describe("the number of cocktails", () => {
  it.each<[string, MockSupabaseOptions]>([
    ["someone signed in", { rows: [makeBarRow({ name: "Gin", normalized_name: "gin" })] }],
    ["a guest", { session: null }],
  ])("shows only while a search narrows the list, for %s", async (_who, options) => {
    const user = userEvent.setup();
    setup("/suggestions", options);

    // The same element throughout, because screen readers only announce changes
    // to one that is already on the page.
    const count = await screen.findByText("Showing all cocktails");
    expect(count).toHaveAttribute("aria-live", "polite");
    expect(count).toHaveClass("visually-hidden");
    expect(screen.queryByText(/something from your bar/)).not.toBeInTheDocument();
    expect(screen.queryByText(new RegExp(`${cocktails.length} cocktails`))).not.toBeInTheDocument();

    const search = screen.getByRole("searchbox", { name: "Search" });
    await user.type(search, "negroni");
    const found = (await findCardNames()).length;
    expect(count).toHaveTextContent(new RegExp(`^${found} cocktails$`));
    expect(count).toHaveClass("result-count");

    await user.type(search, "zzzz");
    expect(screen.getByRole("heading", { name: "No cocktails found" })).toBeInTheDocument();
    expect(count).toHaveTextContent(/^0 cocktails$/);
    expect(count).toHaveClass("visually-hidden");

    await user.clear(search);
    expect(count).toHaveTextContent(/^Showing all cocktails$/);
    expect(count).toHaveClass("visually-hidden");
    expect(count).toBeInTheDocument();
  });

  it("says one cocktail, not one cocktails", async () => {
    setup("/suggestions?favorites=1&untried=1", { marks: [mark("margarita", false, true)] });

    expect(await screen.findByText("1 cocktail")).toHaveClass("result-count");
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
