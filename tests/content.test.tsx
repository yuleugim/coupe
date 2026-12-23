import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { cocktails } from "../src/lib/recipes";
import {
  createMockSupabase,
  makeBarRow,
  mockSession,
  setMockClient,
  type BarRow,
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

function setup(options: MockSupabaseOptions = {}) {
  const mock = createMockSupabase({ session: mockSession, ...options });
  setMockClient(mock.client);
  return mock;
}

function renderAt(path: string) {
  window.history.replaceState({}, "", path);
  return render(<App />);
}

function rowsFor(names: string[]): BarRow[] {
  return names.map((name, index) =>
    makeBarRow({
      id: `row-${index}`,
      name,
      normalized_name: name.toLowerCase(),
    }),
  );
}

describe("suggestions and recipe details with mocked data", () => {
  it("shows the empty-bar guidance", async () => {
    setup();
    renderAt("/suggestions");

    expect(await screen.findByRole("status")).toHaveTextContent("Your bar is empty");
    expect(screen.getByRole("list", { name: "Cocktail suggestions" })).toBeInTheDocument();
  });

  it("marks a synthetic complete bar as ready to make", async () => {
    setup({
      rows: rowsFor(["Tequila Blanco", "Triple Sec", "Lime juice"]),
    });
    renderAt("/suggestions");

    const heading = await screen.findByRole("heading", { name: "Margarita" });
    const card = heading.closest("article");
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).getByText("Ready to make")).toBeInTheDocument();
    expect(within(card as HTMLElement).getByText(/agave syrup/)).toHaveTextContent(
      /^Optional missing: agave syrup$/,
    );
  });

  it("shows the suggestion load-error fallback", async () => {
    setup({ listError: "Mock suggestion failure" });
    renderAt("/suggestions");

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load your bar.");
  });

  it("renders recipe source and attribution links", async () => {
    setup();
    renderAt("/recipes/margarita");

    expect(await screen.findByRole("heading", { name: "Margarita" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Direct source" })).toHaveAttribute(
      "href",
      "https://github.com/bar-assistant/data/blob/v5/data/cocktails/margarita/data.json",
    );
    expect(screen.getByRole("link", { name: "Original recipe" })).toHaveAttribute(
      "href",
      "https://iba-world.com/margarita/",
    );
    expect(screen.getByText("Recipe data from Bar Assistant (MIT); original source: IBA.")).toBeInTheDocument();
  });

  it("handles an unknown recipe", async () => {
    setup();
    renderAt("/recipes/not-a-recipe");

    expect(await screen.findByRole("heading", { name: "Recipe not found" })).toBeInTheDocument();
  });

  it("searches, sorts, and keeps both after opening a recipe", async () => {
    const user = userEvent.setup();
    setup({ rows: rowsFor(["Gin", "Campari", "Sweet Vermouth"]) });
    renderAt("/suggestions");
    const cardNames = () =>
      within(screen.getByRole("list", { name: "Cocktail suggestions" }))
        .getAllByRole("heading")
        .map((heading) => heading.textContent);

    const search = await screen.findByRole("searchbox", { name: "Search" });
    await user.type(search, "negroni campari");
    expect(cardNames()[0]).toBe("Negroni");
    expect(screen.getByText(new RegExp(`^\\d+ of ${cocktails.length} cocktails$`))).toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: "Sort by" }), "Name (Z–A)");
    const sorted = cardNames();
    expect(sorted).toEqual([...sorted].sort((a, b) => b!.localeCompare(a!)));

    await user.click(screen.getAllByRole("link", { name: "View recipe and sources" })[0]);
    await user.click(await screen.findByRole("link", { name: "← Back to suggestions" }));
    expect(await screen.findByRole("searchbox", { name: "Search" })).toHaveValue("negroni campari");
    expect(cardNames()).toEqual(sorted);

    await user.click(screen.getByRole("link", { name: "Suggestions" }));
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("");
    expect(screen.getByText(`${cocktails.length} cocktails`)).toBeInTheDocument();
  });

  it("offers to clear a search that finds nothing", async () => {
    const user = userEvent.setup();
    setup();
    renderAt("/suggestions?q=zzzz");

    expect(await screen.findByRole("heading", { name: "No cocktails found" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByText(`${cocktails.length} cocktails`)).toBeInTheDocument();
  });
});
