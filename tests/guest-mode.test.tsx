import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { readGuestRecord, updateGuestRecord, type GuestRecord } from "../src/lib/guestStorage";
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
  await user.click(screen.getByRole("button", { name: "Add" }));
}

describe("using Coupe without an account", () => {
  it("saves the bar in the browser and never contacts the database", async () => {
    const user = userEvent.setup();
    const mock = open("/bar");
    await user.click(await screen.findByRole("button", { name: "Continue without an account" }));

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
    const user = userEvent.setup();
    open("/login");
    const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    await user.click(await screen.findByRole("button", { name: "Continue without an account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("did not allow Coupe to save");
    blocked.mockRestore();
  });
});

describe("signing in after using Coupe without an account", () => {
  it("copies the bar and marks to an empty account and clears the browser", async () => {
    updateGuestRecord(() => savedAsGuest);
    const mock = open("/bar", { session: mockSession });

    expect(await findBarItems()).toEqual(["Gin", "Lime juice"]);
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    expect(mock.state.marks).toEqual([
      { user_id: mockUser.id, recipe_id: "negroni", tried: true, favorite: true },
    ]);
    expect(readGuestRecord()).toMatchObject({ active: false, ingredients: [], marks: {} });
  });

  it.each<[string, MockSupabaseOptions]>([
    ["a bar", { rows: [makeBarRow({ name: "Rum", normalized_name: "rum" })] }],
    [
      "marks",
      { marks: [{ user_id: mockUser.id, recipe_id: "margarita", tried: true, favorite: false }] },
    ],
  ])("changes nothing in an account that already has %s", async (_what, saved) => {
    updateGuestRecord(() => savedAsGuest);
    const mock = open("/bar", { session: mockSession, ...saved });

    expect(await screen.findByRole("button", { name: "Log out" })).toBeInTheDocument();
    expect(mock.state.rows).toEqual(saved.rows ?? []);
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
