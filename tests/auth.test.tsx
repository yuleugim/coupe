import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import {
  createMockSupabase,
  mockPassword,
  mockSession,
  mockUser,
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

  it("shows the mocked invalid-credentials error", async () => {
    const user = userEvent.setup();
    setup(null);
    renderAt("/login");

    await user.type(await screen.findByLabelText("Email"), "wrong@example.test");
    await user.type(screen.getByLabelText("Password"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid login credentials");
  });

  it("signs in, returns to the requested bar page, and signs out", async () => {
    const user = userEvent.setup();
    const mock = setup(null);
    renderAt("/bar");

    await user.type(await screen.findByLabelText("Email"), mockUser.email);
    await user.type(screen.getByLabelText("Password"), mockPassword);
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByRole("heading", { name: "Ingredients I have" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/bar");
    expect(mock.client.auth.signInWithPassword).toHaveBeenCalledWith({
      email: mockUser.email,
      password: mockPassword,
    });

    await user.click(screen.getByRole("button", { name: "Log out" }));

    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
    expect(mock.client.auth.signOut).toHaveBeenCalledOnce();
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

  it("does not offer email sign-up, because confirmation emails can't be sent", async () => {
    setup(null);
    renderAt("/login");

    await screen.findByRole("button", { name: "Log in" });
    expect(screen.queryByRole("button", { name: /sign up/i })).not.toBeInTheDocument();
  });
});
