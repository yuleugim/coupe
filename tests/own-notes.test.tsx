import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { readGuestRecord, updateGuestRecord } from "../src/lib/guestStorage";
import {
  createMockSupabase,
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

beforeEach(() => vi.restoreAllMocks());

const triedNegroni = { user_id: mockUser.id, recipe_id: "negroni", tried: true, favorite: false };

function setup(path: string, options: MockSupabaseOptions = {}) {
  const mock = createMockSupabase(options);
  setMockClient(mock.client);
  window.history.replaceState({}, "", path);
  render(<App />);
  return { ...mock, user: userEvent.setup() };
}

async function findEnabledButton(name: string) {
  const button = await screen.findByRole("button", { name });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

const findNote = () => screen.findByRole("textbox", { name: "Your note" });
const queryNote = () => screen.queryByRole("textbox", { name: "Your note" });
const saved = () => screen.findByText("Saved");

describe("ratings and notes", () => {
  it("come up once a drink is marked as tried", async () => {
    const { user } = setup("/recipes/negroni");
    const tried = await findEnabledButton("Tried: Negroni");
    expect(queryNote()).not.toBeInTheDocument();

    await user.click(tried);
    expect(await findNote()).toHaveValue("");
    expect(screen.getAllByRole("radio")).toHaveLength(5);

    await user.click(tried);
    expect(queryNote()).not.toBeInTheDocument();
  });

  it("are saved in the account, and are there when Coupe opens again", async () => {
    const { user, state } = setup("/recipes/negroni", { marks: [{ ...triedNegroni }] });
    await user.click(await screen.findByRole("radio", { name: "4 stars" }));
    await user.type(await findNote(), "  Less syrup next time ");
    await user.tab();
    await saved();
    expect(state.marks).toEqual([{ ...triedNegroni, rating: 4, note: "Less syrup next time" }]);

    cleanup();
    render(<App />);
    expect(await findNote()).toHaveValue("Less syrup next time");
    expect(screen.getByRole("radio", { name: "4 stars" })).toBeChecked();
  });

  it("saves a note shortly after typing stops", async () => {
    const { user, state } = setup("/recipes/negroni", { marks: [{ ...triedNegroni }] });
    await user.type(await findNote(), "Too bitter");
    expect(state.marks[0].note).toBeUndefined();

    await waitFor(() => expect(state.marks[0].note).toBe("Too bitter"), { timeout: 3_000 });
    expect(await findNote()).toHaveFocus();
  });

  it("removes a rating", async () => {
    const { user, state } = setup("/recipes/negroni", { marks: [{ ...triedNegroni, rating: 2 }] });
    await user.click(await screen.findByRole("button", { name: "Clear rating" }));

    await waitFor(() => expect(state.marks[0].rating).toBeNull());
    for (const star of screen.getAllByRole("radio")) expect(star).not.toBeChecked();
    expect(screen.queryByRole("button", { name: "Clear rating" })).not.toBeInTheDocument();
  });

  it("keeps what was written when a drink is no longer marked as tried", async () => {
    const { user, state } = setup("/recipes/negroni", {
      marks: [{ ...triedNegroni, note: "Too bitter" }],
    });
    await findNote();
    await user.click(await findEnabledButton("Tried: Negroni"));

    await waitFor(() => expect(state.marks[0].tried).toBe(false));
    expect(await findNote()).toHaveValue("Too bitter");

    // Emptied, it stays while someone may still be typing.
    await user.clear(await findNote());
    expect(await findNote()).toHaveFocus();
    await user.tab();
    await waitFor(() => expect(queryNote()).not.toBeInTheDocument());
    expect(state.marks[0].note).toBe("");
  });

  it("saves a note when the recipe is left, and shows it on the next page", async () => {
    const { user, state } = setup("/suggestions?q=negroni&sort=name", {
      marks: [{ ...triedNegroni }],
    });
    await user.click(await screen.findByRole("link", { name: "Negroni" }));
    const panel = within(await screen.findByRole("dialog"));
    await user.type(await panel.findByRole("textbox", { name: "Your note" }), "Good");
    await user.click(panel.getByRole("link", { name: "Full recipe and credits" }));

    await screen.findByRole("region", { name: "Recipe data" });
    expect(await findNote()).toHaveValue("Good");
    expect(state.marks[0].note).toBe("Good");
  });

  it("keeps a note that could not be saved and tries again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const options: MockSupabaseOptions = {
      marks: [{ ...triedNegroni }],
      marksSaveError: "Mock save failure",
    };
    const { user, state } = setup("/recipes/negroni", options);
    await user.type(await findNote(), "Too bitter");
    await user.tab();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save your note.");
    expect(await findNote()).toHaveValue("Too bitter");
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();

    options.marksSaveError = undefined;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await saved();
    expect(state.marks[0].note).toBe("Too bitter");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("goes back to the saved rating when a new one can't be saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { user } = setup("/recipes/negroni", {
      marks: [{ ...triedNegroni, rating: 3 }],
      marksSaveError: "Mock save failure",
    });
    await user.click(await screen.findByRole("radio", { name: "5 stars" }));
    await user.click(screen.getByRole("radio", { name: "1 star" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save that change");
    expect(screen.getByRole("radio", { name: "3 stars" })).toBeChecked();
  });

  it("stay in the browser for a guest, next to marks from before there were notes", async () => {
    updateGuestRecord(() => ({ active: true, marks: { negroni: { tried: true, favorite: true } } }));
    const { user } = setup("/recipes/negroni", { session: null });
    await user.click(await screen.findByRole("radio", { name: "5 stars" }));
    await user.type(await findNote(), "Too bitter");
    expect(screen.getByText("Saved only in this browser.")).toBeInTheDocument();
    await user.tab();
    await saved();

    expect(readGuestRecord().marks).toEqual({
      negroni: { tried: true, favorite: true, rating: 5, note: "Too bitter" },
    });
    expect(fetch).not.toHaveBeenCalled();

    cleanup();
    render(<App />);
    expect(await findNote()).toHaveValue("Too bitter");
  });
});
