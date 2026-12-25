import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import {
  createMockSupabase,
  makeBarRow,
  mockSession,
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

function setup(options: MockSupabaseOptions = {}) {
  const mock = createMockSupabase({ session: mockSession, ...options });
  setMockClient(mock.client);
  return mock;
}

function renderBar() {
  window.history.replaceState({}, "", "/bar");
  return render(<App />);
}

describe("bar UI with mocked Supabase queries", () => {
  it("shows the empty state", async () => {
    setup();
    renderBar();

    expect(await screen.findByRole("heading", { name: "Your bar is empty" })).toBeInTheDocument();
  });

  it("loads and sorts synthetic ingredient rows", async () => {
    setup({
      rows: [
        makeBarRow({ id: "row-z", name: "Zest", normalized_name: "zest" }),
        makeBarRow({ id: "row-a", name: "Lime juice", normalized_name: "lime juice" }),
      ],
    });
    renderBar();

    const list = await screen.findByRole("list", { name: "Your bar ingredients" });
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Lime juice");
    expect(items[1]).toHaveTextContent("Zest");
  });

  it("treats a saved brand as the ingredient it was merged into", async () => {
    const user = userEvent.setup();
    setup({ rows: [makeBarRow({ name: "Cointreau", normalized_name: "cointreau" })] });
    renderBar();

    const list = await screen.findByRole("list", { name: "Your bar ingredients" });
    expect(within(list).getByText("Cointreau")).toBeInTheDocument();
    await user.type(screen.getByRole("combobox", { name: "Add an ingredient" }), "cointreau");
    expect(screen.getByRole("option", { name: /^Triple sec/ })).toHaveAttribute("aria-disabled", "true");
  });

  it("filters aliases, and adds a canonical ingredient as soon as it is picked", async () => {
    const user = userEvent.setup();
    const mock = setup();
    renderBar();

    await screen.findByRole("heading", { name: "Your bar is empty" });
    const input = screen.getByRole("combobox", { name: "Add an ingredient" });

    await user.type(input, "lime-juice");
    const option = screen.getByRole("option", { name: "Lime juice" });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.click(option);

    const list = await screen.findByRole("list", { name: "Your bar ingredients" });
    expect(within(list).getByText("Lime juice")).toBeInTheDocument();
    expect(input).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent("Added Lime juice to your bar");
    expect(mock.state.rows).toHaveLength(1);
    expect(mock.state.rows[0]).toMatchObject({
      name: "Lime juice",
      normalized_name: "lime juice",
      user_id: mockSession.user.id,
    });
  });

  it("adds a filtered ingredient with the keyboard", async () => {
    const user = userEvent.setup();
    const mock = setup();
    renderBar();

    await screen.findByRole("heading", { name: "Your bar is empty" });
    const input = screen.getByRole("combobox", { name: "Add an ingredient" });
    await user.type(input, "navy-strength-gin");
    const option = screen.getByRole("option", { name: "Navy strength gin" });

    await user.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute("aria-activedescendant", option.id);
    await user.keyboard("{Enter}");

    // Only what is shown changes, not the name that is saved.
    expect(await screen.findByRole("button", { name: "Remove Navy strength gin" })).toBeInTheDocument();
    expect(mock.state.rows[0]).toMatchObject({ name: "Navy Strength Gin" });
    expect(input).toHaveValue("");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("lists an exact match first and adds it with Enter, but nothing without typing", async () => {
    const user = userEvent.setup();
    const mock = setup();
    renderBar();

    await screen.findByRole("heading", { name: "Your bar is empty" });
    const input = screen.getByRole("combobox", { name: "Add an ingredient" });
    await user.type(input, "gin");
    expect(screen.getAllByRole("option")[0]).toHaveTextContent(/^Gin$/);

    await user.keyboard("{Enter}");
    expect(await screen.findByRole("button", { name: "Remove Gin" })).toBeInTheDocument();

    await user.click(input);
    await user.keyboard("{Enter}");
    expect(mock.state.rows).toHaveLength(1);
  });

  it("saves everything when several are picked quickly, also before the bar has loaded", async () => {
    const user = userEvent.setup();
    const mock = setup();
    renderBar();

    const input = await screen.findByRole("combobox", { name: "Add an ingredient" });
    for (const name of ["Gin", "Campari", "Vodka"]) await user.type(input, `${name}{Enter}`);
    await screen.findByRole("button", { name: "Remove Vodka" });
    expect(mock.state.rows.map(({ name }) => name).sort()).toEqual(["Campari", "Gin", "Vodka"]);
  });

  it("shows a no-results message and closes the dropdown with Escape", async () => {
    const user = userEvent.setup();
    setup();
    renderBar();

    await screen.findByRole("heading", { name: "Your bar is empty" });
    const input = screen.getByRole("combobox", { name: "Add an ingredient" });
    await user.type(input, "not a catalog ingredient");

    expect(screen.getByText("No ingredients found")).toHaveAttribute("role", "status");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("disables ingredients already in the bar", async () => {
    const user = userEvent.setup();
    const mock = setup({
      rows: [makeBarRow({ name: "Lime juice", normalized_name: "lime juice" })],
    });
    renderBar();

    await screen.findByRole("list", { name: "Your bar ingredients" });
    const input = screen.getByRole("combobox", { name: "Add an ingredient" });
    await user.type(input, "lime-juice");
    const option = screen.getByRole("option", { name: /Lime juice/ });

    expect(option).toHaveAttribute("aria-disabled", "true");
    expect(option).toHaveTextContent("Already in your bar");
    await user.click(option);
    await user.keyboard("{Enter}");

    expect(input).toHaveValue("lime-juice");
    expect(mock.state.rows).toHaveLength(1);
  });

  it("removes an ingredient and returns to the empty state", async () => {
    const user = userEvent.setup();
    const mock = setup({ rows: [makeBarRow()] });
    renderBar();

    await user.click(await screen.findByRole("button", { name: "Remove lime juice" }));

    expect(await screen.findByRole("heading", { name: "Your bar is empty" })).toBeInTheDocument();
    expect(mock.state.rows).toHaveLength(0);
  });

  it("shows the load-error fallback", async () => {
    setup({ listError: "Mock list failure" });
    renderBar();

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load your bar.");
  });

  it("shows add and remove error fallbacks", async () => {
    const user = userEvent.setup();
    const mock = setup({ rows: [makeBarRow()], insertError: "Mock insert failure", deleteError: "Mock delete failure" });
    renderBar();

    const input = await screen.findByRole("combobox", { name: "Add an ingredient" });
    await user.type(input, "Gin");
    await user.click(screen.getByRole("option", { name: "Gin" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not add the ingredient.");
    expect(input).toHaveValue("Gin");
    expect(mock.state.rows).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Remove lime juice" }));
    expect(await screen.findByText("Could not remove the ingredient.")).toBeInTheDocument();
    expect(mock.state.rows).toHaveLength(1);
  });

  it("asks to sign in again when the session has expired", async () => {
    const user = userEvent.setup();
    const mock = setup({ rows: [makeBarRow()] });
    renderBar();

    const remove = await screen.findByRole("button", { name: "Remove lime juice" });
    mock.state.session = { ...mockSession, access_token: "" };
    await user.click(remove);

    expect(await screen.findByRole("alert")).toHaveTextContent("Please sign in again.");
    expect(mock.state.rows).toHaveLength(1);
  });
});
