import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
      rows: rowsFor(["Tequila Blanco", "Triple Sec", "Lime juice"]),
    });
    renderAt("/suggestions");

    const heading = await screen.findByRole("heading", { name: "Margarita" });
    const card = heading.closest("article");
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).getByText("Ready to make")).toBeInTheDocument();
    expect(within(card as HTMLElement).getByText(/agave syrup/)).toHaveTextContent(
      /^Optional: agave syrup$/,
    );
  });

  it("shows the suggestion load-error fallback", async () => {
    setup({ listError: "Mock suggestion failure" });
    renderAt("/suggestions");

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load your bar.");
  });

  it("links to the video, at the right moment, when a recipe has no steps", async () => {
    setup();
    renderAt("/recipes/bahama-mama-bob-gill-make-and-drink");

    const steps = within(await screen.findByRole("region", { name: "Steps" }));
    expect(steps.getByRole("link", { name: "Watch video for steps" })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=bjeAW1ZkVd4&t=220s",
    );
    expect(steps.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.getByText(/^Preparation, glass, and ice are from Indexotica\./)).toBeInTheDocument();
  });

  it("shows the description, creator, and original source", async () => {
    setup();
    renderAt("/recipes/amaro-daiquiri");

    expect(await screen.findByRole("heading", { name: "Amaro Daiquiri" })).toBeInTheDocument();
    const description = screen.getByText(/^Winterize a warm-weather classic/);
    expect(description.tagName).toBe("BLOCKQUOTE");
    const steps = screen.getByRole("region", { name: "Steps" });
    expect(steps.compareDocumentPosition(description)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole("region", { name: "Attributions" })).toHaveTextContent("Created by Paul McGee");
    expect(screen.getByRole("link", { name: "Direct source" })).toHaveAttribute(
      "href",
      "https://github.com/bar-assistant/data/blob/v5/data/cocktails/amaro-daiquiri/data.json",
    );
    expect(screen.getByRole("link", { name: "imbibemagazine.com" })).toHaveAttribute(
      "href",
      "https://imbibemagazine.com/recipe/amaro-daiquiri/",
    );
    expect(screen.getByText("Recipe data from Bar Assistant (MIT).")).toBeInTheDocument();
  });

  it("doesn't show the source's tags", async () => {
    setup();
    renderAt("/recipes/jungle-bird");
    const title = await screen.findByRole("heading", { level: 1, name: "Jungle Bird" });
    expect(title.closest("header")).not.toHaveTextContent(/Tiki|Summer/);
  });

  it("shows how a drink is served and separates attributions from references", async () => {
    setup();
    renderAt("/recipes/indexotica-alexs-daiquiri");

    expect(await screen.findByRole("heading", { name: "Alex's Daiquiri" })).toBeInTheDocument();
    const details = [...document.querySelectorAll(".recipe-meta p")].map((line) => line.textContent);
    expect(details).toEqual([
      "Preparation: Shake",
      "Glass: Coupe",
      "Served: Up",
      "Garnish: Lime wedge",
    ]);
    expect(screen.getByRole("region", { name: "Attributions" })).toHaveTextContent("Created by Alex Day");
    expect(screen.getByRole("region", { name: "References" })).toHaveTextContent(
      "Book Death & Co: Modern Classic Cocktails, page 265",
    );
  });

  it("says how many servings a batch makes", async () => {
    setup();
    renderAt("/recipes/indexotica-billingsley-punch");

    await screen.findByRole("heading", { name: "Billingsley Punch" });
    expect(screen.getByRole("spinbutton", { name: "Servings" })).toHaveValue(6);
  });

  it("leaves out sections a recipe has no data for", async () => {
    setup();
    renderAt("/recipes/margarita");

    await screen.findByRole("heading", { name: "Margarita" });
    expect(screen.queryByRole("region", { name: "Attributions" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "IBA" })).toBeInTheDocument();
    expect(screen.queryByText("Served:")).not.toBeInTheDocument();
    expect(screen.queryByText("Makes:")).not.toBeInTheDocument();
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
    expect(screen.getByText(/^\d+ cocktails?$/)).toBeVisible();

    await user.selectOptions(screen.getByRole("combobox", { name: "Sort by" }), "Name (Z–A)");
    const sorted = cardNames();
    expect(sorted).toEqual([...sorted].sort((a, b) => b!.localeCompare(a!)));

    await user.click(screen.getByRole("link", { name: sorted[0]! }));
    await user.click(await screen.findByRole("link", { name: "Full recipe and credits" }));
    await user.click(await screen.findByRole("link", { name: "← Back to suggestions" }));
    expect(await screen.findByRole("searchbox", { name: "Search" })).toHaveValue("negroni campari");
    expect(cardNames()).toEqual(sorted);

    await user.click(screen.getByRole("link", { name: "Suggestions" }));
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("");
    expect(screen.getByText("Showing all cocktails")).toBeInTheDocument();
  });

  it("offers to clear a search that finds nothing", async () => {
    const user = userEvent.setup();
    setup();
    renderAt("/suggestions?q=zzzz");

    expect(await screen.findByRole("heading", { name: "No cocktails found" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByText("Showing all cocktails")).toBeInTheDocument();
  });
});
