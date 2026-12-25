import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { CardTastingNotes } from "../src/components/TastingNotes";
import { cocktails, type TastingNote } from "../src/lib/recipes";
import { createMockSupabase, mockSession, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

describe("showing tasting notes", () => {
  const note = (name: string, estimated: boolean): TastingNote => ({ name, estimated });

  function open(path: string) {
    setMockClient(createMockSupabase({ session: mockSession }).client);
    window.history.replaceState({}, "", path);
    render(<App />);
  }
  const notesIn = (element: HTMLElement) =>
    within(within(element).getByRole("list", { name: "Tasting notes" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent);

  it("puts at most three on a card", async () => {
    const recipe = cocktails.find(({ tastingNotes }) => tastingNotes.length > 3)!;
    open(`/suggestions?q=${encodeURIComponent(recipe.name)}`);
    const card = (await screen.findByRole("link", { name: recipe.name })).closest("article")!;
    expect(notesIn(card)).toEqual(recipe.tastingNotes.slice(0, 3).map(({ name }) => name));
  });

  it("keeps a note the list is filtered by among the three on a card", () => {
    const notes = ["Sweet", "Bitter", "Spicy", "Floral"].map((name) => note(name, false));
    const shown = (picked: string[]) => {
      const { container, unmount } = render(<CardTastingNotes notes={notes} picked={picked} />);
      const names = notesIn(container);
      unmount();
      return names;
    };
    expect(shown(["Bitter"])).toEqual(["Sweet", "Bitter", "Spicy"]);
    expect(shown(["Floral"])).toEqual(["Sweet", "Bitter", "Floral"]);
    expect(shown(["Sweet", "Bitter", "Spicy", "Floral"])).toHaveLength(4);
  });

  it("lists them beside the name in the panel", async () => {
    open("/suggestions?q=scorpion+reef");
    fireEvent.click(await screen.findByRole("link", { name: "Scorpion Reef" }));
    const header = within(await screen.findByRole("dialog")).getByRole("heading", { level: 2 });
    expect(notesIn(header.closest("header")!).slice(0, 2)).toEqual(["Smoky", "Tropical"]);
  });

  it("lists them beside the name on the recipe page, and doesn't say which are estimated", async () => {
    open("/recipes/scorpion-reef");
    const header = (await screen.findByRole("heading", { name: "Scorpion Reef" })).closest("header")!;
    expect(notesIn(header).slice(0, 2)).toEqual(["Smoky", "Tropical"]);
    expect(screen.queryByText(/estimated/i)).not.toBeInTheDocument();
  });
});
