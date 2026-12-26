import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { HomePlaceholder } from "../src/components/HomeIntro";
import { readGuestRecord, updateGuestRecord, type GuestRecord } from "../src/lib/guestStorage";
import { cocktails } from "../src/lib/recipes";
import { getDrinkId } from "../src/lib/versions";
import {
  createMockSupabase,
  makeBarRow,
  mockSession,
  mockUser,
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

const savedAsGuest: GuestRecord = {
  active: true,
  ingredients: [
    { id: "gin", name: "Gin", normalized_name: "gin" },
    { id: "lime juice", name: "Lime juice", normalized_name: "lime juice" },
  ],
  shopping: [{ id: "campari", name: "Campari", normalized_name: "campari" }],
  marks: { negroni: { tried: true, favorite: true } },
};

function open(path: string, options: MockSupabaseOptions = {}) {
  const mock = createMockSupabase({ session: null, ...options });
  setMockClient(mock.client);
  window.history.replaceState({}, "", path);
  render(<App />);
  return mock;
}

async function findBarItems() {
  const list = await screen.findByRole("list", { name: "Your bar ingredients" });
  return within(list).getAllByRole("listitem").map((item) => item.firstChild?.textContent);
}

async function addIngredient(name: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByRole("combobox", { name: "Add an ingredient" }), name);
  await user.click(screen.getByRole("option", { name }));
}

describe("using Coupe without an account", () => {
  it("saves the bar in the browser and never contacts the database", async () => {
    const user = userEvent.setup();
    const mock = open("/bar");

    expect(await screen.findByRole("note")).toHaveTextContent("saved only in this browser");
    await addIngredient("Lime juice");
    expect(await findBarItems()).toEqual(["Lime juice"]);

    cleanup();
    render(<App />);
    expect(await findBarItems()).toEqual(["Lime juice"]);

    await user.click(screen.getByRole("button", { name: "Remove Lime juice" }));
    expect(await screen.findByRole("heading", { name: "Your bar is empty" })).toBeInTheDocument();
    expect(mock.client.from).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the browser's bar for suggestions and keeps marks", async () => {
    const user = userEvent.setup();
    updateGuestRecord(() => ({ ...savedAsGuest, marks: {} }));
    open("/suggestions?q=gimlet");
    expect(await screen.findByRole("list", { name: "Cocktail suggestions" })).toBeInTheDocument();
    expect(screen.queryByText(/Your bar is empty/)).not.toBeInTheDocument();

    cleanup();
    open("/recipes/negroni");
    const favorite = await screen.findByRole("button", { name: "Favorite: Negroni" });
    await waitFor(() => expect(favorite).toBeEnabled());
    await user.click(favorite);

    cleanup();
    render(<App />);
    expect(await screen.findByRole("button", { name: "Favorite: Negroni", pressed: true })).toBeInTheDocument();
  });

  it("lets a guest open the login page and return to the same page", async () => {
    const user = userEvent.setup();
    updateGuestRecord(() => savedAsGuest);
    const mock = open("/bar");

    await user.click(within(await screen.findByRole("note")).getByRole("link", { name: "Sign in" }));
    await user.click(await screen.findByRole("button", { name: "Continue with Google" }));

    expect(mock.client.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/bar` },
    });
  });

  it("explains when the browser blocks storage", async () => {
    const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    try {
      open("/bar");
      await addIngredient("Lime juice");
      expect(await screen.findByRole("alert")).toHaveTextContent("did not allow Coupe to save");
    } finally {
      blocked.mockRestore();
    }
  });
});

describe("the home page", () => {
  const homeTitle = { name: "What cocktails can I make?" };

  it("lets a new visitor add ingredients and see matches right away", async () => {
    const mock = open("/");

    expect(await screen.findByRole("list", { name: "Cocktail suggestions" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", homeTitle)).toHaveLength(1);
    expect(localStorage.getItem("coupe-guest")).toBeNull();

    for (const name of ["Gin", "Campari", "Sweet vermouth"]) await addIngredient(name);
    expect(await findBarItems()).toEqual(["Campari", "Gin", "Sweet vermouth"]);
    const negroni = (await screen.findByRole("heading", { name: "Negroni" })).closest("article")!;
    expect(within(negroni).getByText("Ready to make")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
    expect(mock.client.from).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shows the cocktails that use a guest's only ingredient first", async () => {
    open("/");
    await addIngredient("Tea");

    expect(await findBarItems()).toEqual(["Tea"]);
    const teaCount = new Set(
      cocktails
        .filter(({ ingredients }) => ingredients.some(({ normalizedName }) => normalizedName === "tea"))
        .map(getDrinkId),
    ).size;
    expect(teaCount).toBeGreaterThan(0);
    const list = screen.getByRole("list", { name: "Cocktail suggestions" });
    const headings = within(list).getAllByRole("heading").slice(0, teaCount);
    for (const heading of headings) {
      const address = within(heading).getByRole("link").getAttribute("href");
      const recipe = cocktails.find(({ id }) => `/recipes/${id}` === address)!;
      expect(recipe.ingredients.map(({ normalizedName }) => normalizedName)).toContain("tea");
    }
  });

  it("offers common bottles on a first visit, and drops the introduction after it", async () => {
    const user = userEvent.setup();
    open("/");
    const offered = await screen.findByRole("list", { name: "Or tap what you have:" });
    expect(within(offered).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "+ Gin", "+ Vodka", "+ Light rum", "+ Bourbon whiskey", "+ Tequila blanco", "+ Sweet vermouth",
    ]);

    // The others stay where they are, to tap several.
    const intro = () => document.querySelector(".home-intro")!;
    await user.click(within(offered).getByRole("button", { name: "Add Light rum" }));
    expect(await findBarItems()).toEqual(["Light rum"]);
    expect(within(offered).getAllByRole("button")).toHaveLength(5);
    await waitFor(() => expect(within(offered).getByRole("button", { name: "Add Bourbon whiskey" })).toHaveFocus());
    expect(intro()).not.toHaveClass("home-intro-short");
    expect(readGuestRecord().ingredients[0].name).toBe("Light Rum");

    cleanup();
    open("/");
    expect(await findBarItems()).toEqual(["Light rum"]);
    expect(intro()).toHaveClass("home-intro-short");
    expect(screen.queryByText("Or tap what you have:")).not.toBeInTheDocument();
  });

  it("copies a new visitor's bar to their new account", async () => {
    open("/");
    await addIngredient("Lime juice");
    expect(await findBarItems()).toEqual(["Lime juice"]);

    cleanup();
    const mock = open("/", { session: mockSession });
    expect(await screen.findByRole("heading", { name: "Cocktail suggestions" })).toBeInTheDocument();
    expect(mock.state.rows.map((row) => row.name)).toEqual(["Lime juice"]);
    expect(readGuestRecord().ingredients).toEqual([]);
  });

  it("takes someone who is signed in to their suggestions", async () => {
    open("/", { session: mockSession });

    expect(await screen.findByRole("link", { name: "Edit my bar" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/suggestions");
    expect(screen.queryByRole("heading", homeTitle)).not.toBeInTheDocument();
  });

  it("is where a guest's suggestions link leads, with its search", async () => {
    open("/suggestions?q=gimlet");

    expect(await screen.findByRole("searchbox", { name: "Search" })).toHaveValue("gimlet");
    expect(window.location.pathname + window.location.search).toBe("/?q=gimlet");
  });

  it("is skipped by a link to a recipe, which opens without logging in", async () => {
    open("/recipes/negroni");

    expect(await screen.findByRole("heading", { name: "Negroni" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/recipes/negroni");
  });

  it("has its introduction in index.html, for before Coupe loads", () => {
    const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    const page = new DOMParser().parseFromString(html, "text/html");
    const { container } = render(<HomePlaceholder />);
    const tidy = (markup: string) =>
      markup.replace(/\s+/g, " ").replace(/ ?(<[^>]+>) ?/g, "$1").trim();

    expect(tidy(page.getElementById("root")!.innerHTML)).toBe(tidy(container.innerHTML));
  });
});

describe("script in index.html", () => {
  const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];

  it.each([
    ["nothing", null, false],
    ["damaged data", "{", false],
    ["an empty bar", JSON.stringify({ ...savedAsGuest, ingredients: [] }), false],
    ["a bar", JSON.stringify(savedAsGuest), true],
  ])("knows whether to leave out the introduction with %s", (_what, saved, hasBar) => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    delete document.documentElement.dataset.hasBar;
    if (saved) localStorage.setItem("coupe-guest", saved);
    new Function(script)();
    expect("hasBar" in document.documentElement.dataset).toBe(hasBar);
    delete document.documentElement.dataset.hasBar;
    vi.unstubAllGlobals();
  });
});

describe("signing in after using Coupe without an account", () => {
  it("copies the bar, shopping list, and marks to an empty account and clears the browser", async () => {
    updateGuestRecord(() => savedAsGuest);
    const mock = open("/bar", { session: mockSession });

    expect(await findBarItems()).toEqual(["Gin", "Lime juice"]);
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    expect(mock.state.marks).toEqual([
      { user_id: mockUser.id, recipe_id: "negroni", tried: true, favorite: true },
    ]);
    expect(mock.state.shopping.map((row) => row.normalized_name)).toEqual(["campari"]);
    expect(readGuestRecord()).toMatchObject({ active: false, ingredients: [], shopping: [], marks: {} });
  });

  it("copies ratings and notes, also of a drink that isn't marked", async () => {
    const marks = {
      negroni: { tried: true, rating: 4, note: "Less syrup next time" },
      margarita: { note: "Ask Sam about this one" },
    };
    updateGuestRecord(() => ({ active: true, marks }));
    const mock = open("/bar", { session: mockSession });

    expect(await screen.findByRole("heading", { name: "Your bar is empty" })).toBeInTheDocument();
    expect(mock.state.marks).toHaveLength(2);
    expect(mock.state.marks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ user_id: mockUser.id, recipe_id: "negroni", ...marks.negroni }),
        expect.objectContaining({ user_id: mockUser.id, recipe_id: "margarita", ...marks.margarita }),
      ]),
    );
    expect(readGuestRecord()).toMatchObject({ active: false, marks: {} });
  });

  it.each<[string, MockSupabaseOptions]>([
    ["a bar", { rows: [makeBarRow({ name: "Rum", normalized_name: "rum" })] }],
    ["a shopping list", { shopping: [makeBarRow({ name: "Rum", normalized_name: "rum" })] }],
    [
      "marks",
      { marks: [{ user_id: mockUser.id, recipe_id: "margarita", tried: true, favorite: false }] },
    ],
  ])("changes nothing in an account that already has %s", async (_what, saved) => {
    updateGuestRecord(() => savedAsGuest);
    const mock = open("/bar", { session: mockSession, ...saved });

    expect(await screen.findByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(mock.state.rows).toEqual(saved.rows ?? []);
    expect(mock.state.shopping).toEqual(saved.shopping ?? []);
    expect(mock.state.marks).toEqual(saved.marks ?? []);
    expect(fetch).not.toHaveBeenCalled();
    expect(readGuestRecord()).toMatchObject({ ...savedAsGuest, active: false });
  });

  it("does not refill an account that is emptied later", async () => {
    updateGuestRecord(() => ({ ...savedAsGuest, active: false }));
    const mock = open("/bar", { session: mockSession });

    expect(await screen.findByRole("heading", { name: "Your bar is empty" })).toBeInTheDocument();
    expect(mock.state.rows).toEqual([]);
  });

  it("offers the browser's bar again after logging out", async () => {
    const user = userEvent.setup();
    updateGuestRecord(() => ({ ...savedAsGuest, active: false }));
    open("/bar", { session: mockSession });
    await user.click(await screen.findByRole("button", { name: "Sign out" }));

    expect(await screen.findByText(/A new account starts with the bar/)).toBeInTheDocument();
    await waitFor(() => expect(readGuestRecord().active).toBe(true));
  });

  it("keeps what could not be copied and finishes on the next visit", async () => {
    updateGuestRecord(() => savedAsGuest);
    const failed = open("/bar", { session: mockSession, marksSaveError: "Mock save failure" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not copy everything");
    expect(readGuestRecord().marks).toEqual(savedAsGuest.marks);

    cleanup();
    const retried = open("/bar", { session: mockSession, rows: failed.state.rows });
    expect(await findBarItems()).toEqual(["Gin", "Lime juice"]);
    expect(retried.state.marks).toHaveLength(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(readGuestRecord().active).toBe(false);
  });

  it("takes along a brand that has since been merged", async () => {
    updateGuestRecord(() => ({
      active: true,
      ingredients: [{ id: "cointreau", name: "Cointreau", normalized_name: "cointreau" }],
    }));
    const mock = open("/bar", { session: mockSession });

    expect(await findBarItems()).toEqual(["Cointreau"]);
    await waitFor(() => expect(mock.state.rows).toHaveLength(1));
  });

  it("skips an ingredient that is no longer in the catalog", async () => {
    updateGuestRecord(() => ({
      active: true,
      ingredients: [
        { id: "gone", name: "Gone", normalized_name: "gone" },
        ...savedAsGuest.ingredients,
      ],
    }));
    open("/bar", { session: mockSession });

    expect(await findBarItems()).toEqual(["Gin", "Lime juice"]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
