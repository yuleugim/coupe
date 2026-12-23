import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import {
  createMockSupabase,
  mockSession,
  setMockClient,
} from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

function setup(session: typeof mockSession | null = null) {
  const mock = createMockSupabase({ session });
  setMockClient(mock.client);
  return mock;
}

function renderAt(path: string) {
  window.history.replaceState({}, "", path);
  return render(<App />);
}

describe("authentication UI with a synthetic Supabase user", () => {
  it("redirects a signed-out user from a protected page to login", async () => {
    setup(null);
    renderAt("/bar");

    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
  });

  it("returns to login after logging out", async () => {
    const user = userEvent.setup();
    const mock = setup(mockSession);
    renderAt("/bar");

    expect(await screen.findByRole("heading", { name: "Ingredients I have" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Log out" }));

    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
    expect(mock.client.auth.signOut).toHaveBeenCalledOnce();
  });

  it("skips the login page when already logged in", async () => {
    setup(mockSession);
    renderAt("/login");

    expect(await screen.findByRole("button", { name: "Log out" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/suggestions");
  });

  it("starts Google sign-in and asks to return to the requested page", async () => {
    const user = userEvent.setup();
    const mock = setup(null);
    renderAt("/bar");

    await user.click(await screen.findByRole("button", { name: "Continue with Google" }));

    expect(mock.client.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/bar` },
    });
  });

  it("shows an error when Google sign-in can't start", async () => {
    const user = userEvent.setup();
    const mock = setup(null);
    mock.client.auth.signInWithOAuth.mockResolvedValueOnce({
      data: { provider: "google", url: "" },
      error: new Error("Unsupported provider: provider is not enabled"),
    });
    renderAt("/login");

    const button = await screen.findByRole("button", { name: "Continue with Google" });
    await user.click(button);

    expect(await screen.findByRole("alert")).toHaveTextContent("provider is not enabled");
    expect(button).toBeEnabled();
  });

  it("shows why Google sign-in failed after the redirect back", async () => {
    setup(null);
    renderAt("/bar#error=access_denied&error_description=The+user+denied+access");

    expect(await screen.findByRole("alert")).toHaveTextContent("The user denied access");
    expect(window.location.pathname).toBe("/login");
  });

  it("offers Google sign-in or no account, and no password", async () => {
    setup(null);
    renderAt("/login");

    expect(await screen.findByRole("button", { name: "Continue with Google" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Continue without an account" })).toBeEnabled();
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  });
});
