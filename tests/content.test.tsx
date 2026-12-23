import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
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
      rows: rowsFor(["blanco tequila", "orange liqueur", "fresh lime juice"]),
    });
    renderAt("/suggestions");

    const heading = await screen.findByRole("heading", { name: "Margarita" });
    const card = heading.closest("article");
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).getByText("Ready to make")).toBeInTheDocument();
    expect(within(card as HTMLElement).getByText(/agave syrup, salt/)).toHaveTextContent(
      "Optional missing: agave syrup, salt",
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
});
