import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { updateGuestRecord } from "../src/lib/guestStorage";
import { createMockSupabase, makeBarRow, mockSession, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

function setup(names: string[], guest = false) {
  const rows = names.map((name, index) =>
    makeBarRow({ id: `row-${index}`, name, normalized_name: name.toLowerCase() }),
  );
  if (guest) {
    updateGuestRecord(() => ({
      active: true,
      ingredients: rows.map(({ id, name, normalized_name }) => ({ id, name, normalized_name })),
    }));
  }
  const mock = createMockSupabase(guest ? { session: null } : { session: mockSession, rows });
  setMockClient(mock.client);
  window.history.replaceState({}, "", "/bar");
  render(<App />);
  return { mock, user: userEvent.setup() };
}

const findSection = async () =>
  within(await screen.findByRole("region", { name: "What to get next" }));
const findPanel = async (name: string | RegExp) => within(await screen.findByRole("dialog", { name }));
const noPanel = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

async function openVermouth(user: ReturnType<typeof userEvent.setup>) {
  const button = (await findSection()).getByRole("button", { name: /^Sweet Vermouth unlocks/i });
  await user.click(button);
  return { button, panel: await findPanel(/^Sweet Vermouth$/i) };
}

describe("what to get next on My bar", () => {
  it.each([
    ["someone signed in", false],
    ["a guest", true],
  ])("lists what an ingredient unlocks without adding it, for %s", async (_who, guest) => {
    const { mock, user } = setup(["Gin", "Campari"], guest);
    expect((await findSection()).getAllByRole("button")).toHaveLength(3);

    const { button, panel } = await openVermouth(user);
    expect(button).toHaveTextContent(/^Sweet Vermouth unlocks \d+ more recipes$/i);
    const promised = Number(button.textContent!.match(/\d+/)![0]);
    expect(panel.getAllByRole("article")).toHaveLength(promised);
    expect(panel.getByRole("link", { name: "Negroni" })).toBeInTheDocument();
    expect(panel.getByText(/It isn't in your bar yet/)).toBeInTheDocument();
    expect(panel.getAllByText(/^Ready with Sweet Vermouth$/i)).toHaveLength(promised);
    expect(panel.queryByText("Missing:")).not.toBeInTheDocument();
    expect(panel.queryByText("Ready to make")).not.toBeInTheDocument();

    expect(window.location.pathname).toBe("/bar");
    expect(mock.state.rows).toHaveLength(guest ? 0 : 2);
    const items = screen.getByRole("list", { name: "Your bar ingredients", hidden: true });
    expect(items.children).toHaveLength(2);
  });

  it("goes back one step at a time: recipe, list, closed", async () => {
    const { user } = setup(["Gin", "Campari"]);
    const { panel } = await openVermouth(user);
    const dialog = screen.getByRole("dialog");
    dialog.scrollTop = 400;
    fireEvent.scroll(dialog);

    await user.click(panel.getByRole("link", { name: "Negroni" }));
    const recipe = await findPanel("Negroni");
    expect(recipe.getByRole("region", { name: "Steps" })).toBeInTheDocument();
    expect(dialog.scrollTop).toBe(0);
    const back = recipe.getByRole("button", { name: /^Back to what Sweet Vermouth unlocks$/i });
    expect(back).toHaveFocus();

    await user.click(back);
    const list = await findPanel(/^Sweet Vermouth$/i);
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(dialog.scrollTop).toBe(400);
    await waitFor(() => expect(list.getByRole("link", { name: "Negroni" })).toHaveFocus());

    await user.click(list.getByRole("link", { name: "Negroni" }));
    await findPanel("Negroni");
    window.history.back();
    await findPanel(/^Sweet Vermouth$/i);
    window.history.back();
    await noPanel();
    expect(window.location.pathname).toBe("/bar");
  });

  it("closes from a recipe at once, and can be opened again", async () => {
    const { user } = setup(["Gin", "Campari"]);
    const { panel } = await openVermouth(user);
    await user.click(panel.getByRole("link", { name: "Negroni" }));
    await user.click((await findPanel("Negroni")).getByRole("button", { name: "Close recipe" }));
    await noPanel();
    expect(window.history.state?.usr ?? null).toBeNull();
    expect(window.location.pathname).toBe("/bar");

    const again = await openVermouth(user);
    await user.click(again.panel.getByRole("button", { name: "Close" }));
    await noPanel();
  });

  it("leads to the full recipe, which goes back to My bar", async () => {
    const { user } = setup(["Gin", "Campari"]);
    const { panel } = await openVermouth(user);
    await user.click(panel.getByRole("link", { name: "Negroni" }));
    const recipe = await findPanel("Negroni");
    await user.click(recipe.getByRole("link", { name: "Full recipe and credits" }));
    await screen.findByRole("region", { name: "Recipe data" });

    window.history.back();
    await findPanel("Negroni");
    window.history.forward();
    await user.click(await screen.findByRole("link", { name: "← Back to my bar" }));
    expect(await findSection()).toBeDefined();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(window.location.pathname).toBe("/bar");
  });

  it("saves a mark from a card in the panel", async () => {
    const { mock, user } = setup(["Gin", "Campari"]);
    const { panel } = await openVermouth(user);
    const favorite = panel.getByRole("button", { name: "Favorite: Negroni" });
    await waitFor(() => expect(favorite).toBeEnabled());
    await user.click(favorite);
    expect(favorite).toHaveAttribute("aria-pressed", "true");
    expect(mock.state.marks).toMatchObject([{ recipe_id: "negroni", favorite: true }]);
  });

  it("says one recipe, not one recipes", async () => {
    const { user } = setup(["Tea"]);
    const button = (await findSection()).getAllByRole("button")[0];
    expect(button).toHaveTextContent(/^Campari unlocks 1 more recipe$/);
    await user.click(button);
    expect((await findPanel("Campari")).getByText(/^Unlocks 1 more recipe\./)).toBeInTheDocument();
  });

  it("says how to make an ingredient that people can make at home", async () => {
    const { user } = setup(["Bourbon whiskey", "Lemon juice", "Gin"]);
    const section = await findSection();
    await user.click(section.getByRole("button", { name: /^Simple Syrup/ }));
    expect((await findPanel("Simple Syrup")).getByText("Make your own:")).toBeInTheDocument();
  });

  it("stays away while the bar is empty", async () => {
    setup([]);
    expect(await screen.findByRole("heading", { name: "Your bar is empty" })).toBeInTheDocument();
    expect(screen.queryByText("What to get next")).not.toBeInTheDocument();
  });
});
