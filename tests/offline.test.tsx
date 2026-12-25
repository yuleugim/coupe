import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { setCopyShown, watchConnection } from "../src/lib/connection";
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

const copyKey = "coupe-offline-copy";
const readCopy = () => JSON.parse(localStorage.getItem(copyKey) ?? "null");
const negroni = {
  user_id: mockUser.id,
  recipe_id: "negroni",
  tried: true,
  favorite: false,
  rating: 4,
  note: "Less syrup",
};

let online: boolean;
let stopWatching: () => void;

function open(path: string, options: MockSupabaseOptions = {}) {
  cleanup();
  const mock = createMockSupabase({ rows: [makeBarRow()], marks: [negroni], ...options });
  setMockClient(mock.client);
  window.history.replaceState({}, "", path);
  render(<App />);
  return mock;
}

function goOffline() {
  online = false;
  window.dispatchEvent(new Event("offline"));
}

// Opens a page with a connection first, so there is a copy of what it shows.
async function openOffline(path: string, options: MockSupabaseOptions = {}) {
  open(path);
  await waitFor(() => expect(readCopy()?.ingredients).toHaveLength(1));
  if (path !== "/bar") await waitFor(() => expect(readCopy()?.marks).toBeDefined());
  goOffline();
  return open(path, { listError: "Failed to fetch", marksListError: "Failed to fetch", ...options });
}

beforeEach(() => {
  online = true;
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  localStorage.setItem("coupe-installed", "yes");
  stopWatching = watchConnection();
});

afterEach(() => {
  stopWatching();
  cleanup();
  setCopyShown(false);
  vi.restoreAllMocks();
});

describe("Installed app without a connection", () => {
  it("shows the bar and refuses changes to it", async () => {
    await openOffline("/bar");

    expect(await screen.findByRole("button", { name: "Remove lime juice" })).toBeDisabled();
    expect(screen.getByText(/You're offline/)).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Add an ingredient" })).toBeDisabled();
  });

  it("shows marks, ratings, and notes, and refuses changes to them", async () => {
    await openOffline("/recipes/negroni");

    const note = await screen.findByRole("textbox", { name: "Your note" });
    expect(note).toHaveValue("Less syrup");
    expect(note).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Tried: Negroni" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Tried: Negroni" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("radio", { name: "4 stars" })).toBeDisabled();
  });

  it("keeps showing the account when its login can't be renewed", async () => {
    open("/bar");
    await waitFor(() => expect(readCopy()?.ingredients).toHaveLength(1));
    goOffline();
    cleanup();
    const mock = createMockSupabase({ session: null });
    mock.client.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: new AuthRetryableFetchError("Failed to fetch", 0) as never,
    });
    setMockClient(mock.client);
    render(<App />);

    expect(await screen.findByRole("button", { name: "Remove lime juice" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });

  it("doesn't wait for a login that is still being renewed", async () => {
    open("/bar");
    await waitFor(() => expect(readCopy()?.ingredients).toHaveLength(1));
    goOffline();
    cleanup();
    const mock = createMockSupabase({ session: null });
    mock.client.auth.getSession.mockReturnValue(new Promise(() => {}));
    setMockClient(mock.client);
    render(<App />);

    expect(await screen.findByText("lime juice", {}, { timeout: 3_000 })).toBeInTheDocument();
  });

  it("loads the account again and allows changes once there is a connection", async () => {
    const options: MockSupabaseOptions = {
      listError: "Failed to fetch",
      rows: [makeBarRow(), makeBarRow({ id: "2", name: "gin", normalized_name: "gin" })],
    };
    await openOffline("/bar", options);
    expect(await screen.findByRole("button", { name: "Remove lime juice" })).toBeDisabled();

    delete options.listError;
    // The mock keeps its own copy of the options, so replace the client as well.
    setMockClient(createMockSupabase(options).client);
    online = true;
    window.dispatchEvent(new Event("online"));

    expect(await screen.findByRole("button", { name: "Remove gin" })).toBeEnabled();
    expect(screen.queryByText(/You're offline/)).not.toBeInTheDocument();
  });

  it("lets guests change everything", async () => {
    goOffline();
    localStorage.setItem(
      "coupe-guest",
      JSON.stringify({ active: true, ingredients: [{ id: "gin", name: "Gin", normalized_name: "gin" }] }),
    );
    open("/bar", { session: null });

    await userEvent.click(await screen.findByRole("button", { name: "Remove Gin" }));
    expect(await screen.findByText("Your bar is empty")).toBeInTheDocument();
    expect(screen.queryByText(/You're offline/)).not.toBeInTheDocument();
  });
});

describe("Offline copy", () => {
  it("is not made for people who only visit", async () => {
    localStorage.removeItem("coupe-installed");
    open("/recipes/negroni");
    await screen.findByRole("textbox", { name: "Your note" });
    expect(readCopy()).toBeNull();
  });

  it("follows what is saved", async () => {
    const user = userEvent.setup();
    open("/recipes/negroni");
    const favorite = await screen.findByRole("button", { name: "Favorite: Negroni" });
    await waitFor(() => expect(favorite).toBeEnabled());
    await user.click(favorite);
    await waitFor(() =>
      expect(readCopy()?.marks.negroni).toEqual({ tried: true, favorite: true, rating: 4, note: "Less syrup" }),
    );
  });

  it("is removed when logging out, and a list that arrives late doesn't bring it back", async () => {
    const mock = open("/bar");
    await waitFor(() => expect(readCopy()?.userId).toBe(mockUser.id));
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByRole("heading", { name: "Sign in" });
    expect(readCopy()).toBeNull();

    const { accountDataWithCopy } = await import("../src/lib/offlineCopy");
    mock.state.session = mockSession;
    await accountDataWithCopy(mock.client as never, mockUser.id).listIngredients();
    expect(readCopy()).toBeNull();
  });

  it("is removed when someone else, or nobody, is signed in", async () => {
    const copy = JSON.stringify({ userId: "someone-else", ingredients: [makeBarRow({ name: "secret gin" })] });
    localStorage.setItem(copyKey, copy);
    open("/bar", { rows: [], listError: "Failed to fetch" });
    await screen.findByText("Could not load your bar.");
    expect(screen.queryByText("secret gin")).not.toBeInTheDocument();
    expect(localStorage.getItem(copyKey) ?? "").not.toContain("secret gin");

    localStorage.setItem(copyKey, copy);
    open("/bar", { session: null });
    await screen.findByText("Your bar is empty");
    expect(readCopy()).toBeNull();
  });

  it("stays, and says so, when logging out fails for lack of a connection", async () => {
    const mock = await openOffline("/bar");
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByText(/Connect to the internet to sign out/)).toBeInTheDocument();
    expect(mock.client.auth.signOut).not.toHaveBeenCalled();
  });
});
