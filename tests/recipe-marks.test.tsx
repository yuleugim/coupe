import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import {
  createMockSupabase,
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

function setup(path: string, options: MockSupabaseOptions = {}) {
  const mock = createMockSupabase({ session: mockSession, ...options });
  setMockClient(mock.client);
  window.history.replaceState({}, "", path);
  render(<App />);
  return mock;
}

async function findEnabledButton(name: string) {
  const button = await screen.findByRole("button", { name });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

describe("tried and favorite recipes", () => {
  it("marks a recipe on its card and shows it on the recipe page", async () => {
    const user = userEvent.setup();
    const mock = setup("/suggestions?q=margarita&sort=name");

    const favorite = await findEnabledButton("Favorite: Margarita");
    expect(favorite).toHaveAttribute("aria-pressed", "false");
    await user.click(favorite);
    expect(favorite).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Tried: Margarita" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    const card = favorite.closest("article")!;
    await user.click(card.querySelector("a")!);
    await user.click(await screen.findByRole("link", { name: "Full recipe and credits" }));
    await screen.findByRole("region", { name: "Recipe data" });
    expect(await findEnabledButton("Favorite: Margarita")).toHaveAttribute("aria-pressed", "true");
    expect(mock.state.marks).toEqual([
      { user_id: mockUser.id, recipe_id: "margarita", tried: false, favorite: true },
    ]);
  });

  it("shows only icons on cards, with a tooltip saying what a click does", async () => {
    const user = userEvent.setup();
    setup("/suggestions?q=margarita&sort=name");

    const tried = await findEnabledButton("Tried: Margarita");
    const tooltip = tried.nextElementSibling!;
    expect(tried).toHaveTextContent(/^$/);
    expect(tooltip).toHaveTextContent("Mark as tried");
    // Screen readers already hear the button's name and state.
    expect(tooltip).toHaveAttribute("aria-hidden", "true");

    await user.click(tried);
    expect(tooltip).toHaveTextContent("Mark as not tried");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(tried.closest("article")!.querySelector("a")!);
    const panel = within(await screen.findByRole("dialog"));
    expect(panel.getByRole("button", { name: "Tried: Margarita" })).toHaveTextContent(/^Tried$/);
  });

  it("changes one mark without touching the other", async () => {
    const user = userEvent.setup();
    const mock = setup("/recipes/negroni", {
      marks: [{ user_id: mockUser.id, recipe_id: "negroni", tried: true, favorite: true }],
    });

    const tried = await findEnabledButton("Tried: Negroni");
    expect(tried).toHaveAttribute("aria-pressed", "true");
    await user.click(tried);

    expect(tried).toHaveAttribute("aria-pressed", "false");
    expect(mock.state.marks[0]).toMatchObject({ tried: false, favorite: true });
  });

  it("undoes the change and explains when saving fails", async () => {
    const user = userEvent.setup();
    setup("/recipes/negroni", { marksSaveError: "Mock save failure" });

    const tried = await findEnabledButton("Tried: Negroni");
    await user.click(tried);

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save that change");
    expect(tried).toHaveAttribute("aria-pressed", "false");
  });

  it("still shows suggestions when marks cannot be loaded", async () => {
    setup("/suggestions?q=margarita", { marksListError: "Mock missing table" });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load your tried and favorite recipes.",
    );
    expect(await screen.findByRole("button", { name: "Tried: Margarita" })).toBeDisabled();
  });

  it("keeps saved marks when the app is opened again", async () => {
    const user = userEvent.setup();
    setup("/recipes/negroni");
    await user.click(await findEnabledButton("Tried: Negroni"));
    await user.click(await findEnabledButton("Favorite: Negroni"));

    cleanup();
    render(<App />);

    expect(await findEnabledButton("Tried: Negroni")).toHaveAttribute("aria-pressed", "true");
    expect(await findEnabledButton("Favorite: Negroni")).toHaveAttribute("aria-pressed", "true");
  });
});
