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

  it("shows signup confirmation without creating a real account", async () => {
    const user = userEvent.setup();
    const mock = setup(null);
    renderAt("/login");

    await user.click(await screen.findByRole("button", { name: "Need an account? Sign up" }));
    await user.type(screen.getByLabelText("Email"), mockUser.email);
    await user.type(screen.getByLabelText("Password"), mockPassword);
    await user.click(screen.getByRole("button", { name: "Sign up" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Account created");
    expect(mock.client.auth.signUp).toHaveBeenCalledWith({
      email: mockUser.email,
      password: mockPassword,
    });
  });
});
