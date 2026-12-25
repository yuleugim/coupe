import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { cocktails, getRecipeById } from "../src/lib/recipes";
import { createMockSupabase, mockSession, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

function open(path: string, state: unknown = {}) {
  setMockClient(createMockSupabase({ session: mockSession }).client);
  window.history.replaceState(state, "", path);
  return { user: userEvent.setup(), ...render(<App />) };
}

const start = () => screen.findByRole("button", { name: "Start mixing" });
const findView = async (name: string) => within(await screen.findByRole("dialog", { name }));
const button = (name: string) => screen.getByRole("button", { name });
const viewIsClosed = () =>
  waitFor(() => expect(document.querySelector(".mixing-view")).not.toBeInTheDocument());

describe("mixing view", () => {
  it("goes through the steps one at a time, with the amounts on each", async () => {
    const { steps } = getRecipeById("daiquiri")!;
    expect(steps).toHaveLength(4);
    const { user } = open("/recipes/daiquiri");
    await user.click(await start());

    const view = await findView("Daiquiri");
    for (const [index, step] of steps.entries()) {
      expect(view.getByText(step)).toBeInTheDocument();
      expect(view.getByText(`Step ${index + 1} of 4`)).toBeInTheDocument();
      expect(view.getByRole("list", { name: "Ingredients" })).toHaveTextContent("Lime juice");
      if (index < 3) await user.click(button("Next"));
    }

    await user.click(button("Back"));
    expect(view.getByText(steps[2]!)).toBeInTheDocument();
    await user.click(button("Next"));
    await user.click(button("Done"));
    await viewIsClosed();
    expect(window.location.pathname).toBe("/recipes/daiquiri");
  });

  it("stays on the first step when there is nothing to go back to", async () => {
    const { user } = open("/recipes/daiquiri");
    await user.click(await start());
    const view = await findView("Daiquiri");
    expect(button("Back")).toHaveAttribute("aria-disabled", "true");
    await user.click(button("Back"));
    expect(view.getByText("Step 1 of 4")).toBeInTheDocument();
  });

  it("has only a Done button for a recipe with one step", async () => {
    const recipe = cocktails.find(({ steps }) => steps.length === 1)!;
    const { user } = open(`/recipes/${recipe.id}`);
    await user.click(await start());
    const view = await findView(recipe.name);
    expect(view.queryByText(/^Step 1/)).not.toBeInTheDocument();
    expect(view.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();
    expect(view.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("shows the same amounts as the recipe, for its servings and measurements", async () => {
    localStorage.setItem("coupe-measures", "metric");
    const { user } = open("/recipes/margarita");
    const recipe = within(await screen.findByRole("region", { name: "Ingredients" }));
    await user.click(button("More servings"));
    const amounts = recipe.getAllByRole("listitem").map((item) => item.lastElementChild!.textContent);
    expect(amounts.some((amount) => /\d ml$/.test(amount!))).toBe(true);

    await user.click(await start());
    const list = within((await findView("Margarita")).getByRole("list", { name: "Ingredients" }));
    expect(list.getAllByRole("listitem").map((item) => item.firstElementChild!.textContent)).toEqual(amounts);
  });

  it("says when the amounts in a step don't change, only on that step", async () => {
    const { steps } = getRecipeById("blue-hawaii")!;
    const { user } = open("/recipes/blue-hawaii");
    await screen.findByRole("region", { name: "Ingredients" });
    await user.click(button("More servings"));
    await user.click(await start());
    const view = await findView("Blue Hawaii");
    const noted: boolean[] = [];
    for (const index of steps.keys()) {
      noted.push(view.queryByText(/don't change with the servings/) !== null);
      if (index < steps.length - 1) await user.click(button("Next"));
    }
    expect(noted).toContain(true);
    expect(noted).toContain(false);
  });

  it("opens over the recipe panel, and closing it returns there", async () => {
    const { user } = open("/suggestions?q=margarita");
    await user.click(await screen.findByRole("link", { name: "Margarita" }));
    await user.click(await start());
    await waitFor(() => expect(document.querySelector(".mixing-view")).toBeInTheDocument());
    await user.click(button("Next"));
    window.history.back();
    await viewIsClosed();
    expect(screen.getByRole("dialog", { name: "Margarita" })).toBeInTheDocument();
    expect(window.location.pathname + window.location.search).toBe("/suggestions?q=margarita");

    await user.click(await start());
    await user.click(button("Close mixing view"));
    await viewIsClosed();
    expect(screen.getByRole("dialog", { name: "Margarita" })).toBeInTheDocument();
  });

  it("is at the same step with the same servings after a reload", async () => {
    // How the router keeps its state in the browser's history.
    open("/recipes/daiquiri", { usr: { mixing: { step: 1, servings: 3 } }, key: "mixing", idx: 1 });
    const view = await findView("Daiquiri");
    expect(view.getByText("Step 2 of 4")).toBeInTheDocument();
    expect(screen.getByLabelText("Servings")).toHaveValue(3);
  });
});

describe("keeping the screen on", () => {
  class Lock extends EventTarget {
    released = false;
    release = vi.fn(async () => {
      this.released = true;
      this.dispatchEvent(new Event("release"));
    });
  }
  let locks: Lock[];
  const request = vi.fn();
  const note = () => screen.queryByText(/Your screen may turn off/);

  function setVisible(state: DocumentVisibilityState) {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  }

  beforeEach(() => {
    locks = [];
    request.mockReset().mockImplementation(async () => {
      locks.push(new Lock());
      return locks.at(-1);
    });
    Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
  });
  afterEach(() => {
    Reflect.deleteProperty(navigator, "wakeLock");
    vi.restoreAllMocks();
  });

  async function startMixing() {
    const { user } = open("/recipes/margarita");
    const opener = await start();
    expect(request).not.toHaveBeenCalled();
    await user.click(opener);
    await findView("Margarita");
    return user;
  }

  it("lasts from opening the view to closing it", async () => {
    const user = await startMixing();
    await waitFor(() => expect(locks).toHaveLength(1));
    await user.click(button("Next"));
    expect(request).toHaveBeenCalledTimes(1);
    expect(locks[0]!.released).toBe(false);
    expect(note()).not.toBeInTheDocument();

    await user.click(button("Close mixing view"));
    await viewIsClosed();
    expect(locks[0]!.released).toBe(true);
  });

  it("starts again after a visit to another app", async () => {
    await startMixing();
    await waitFor(() => expect(locks).toHaveLength(1));
    await act(async () => {
      setVisible("hidden");
      await locks[0]!.release();
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(locks).toHaveLength(1);
    await act(async () => {
      setVisible("visible");
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(locks).toHaveLength(2);
    expect(note()).not.toBeInTheDocument();
  });

  it("says so when the phone refuses, stops, or can't", async () => {
    request.mockRejectedValueOnce(new DOMException("Low battery", "NotAllowedError"));
    await startMixing();
    await waitFor(() => expect(note()).toBeInTheDocument());

    // Allowed the next time, until the phone lets go by itself.
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
    await waitFor(() => expect(note()).not.toBeInTheDocument());
    await act(() => locks[0]!.release());
    expect(note()).toBeInTheDocument();
  });

  it("says so in a browser without the feature", async () => {
    Reflect.deleteProperty(navigator, "wakeLock");
    const { user } = open("/recipes/margarita");
    await user.click(await start());
    await waitFor(() => expect(note()).toBeInTheDocument());
  });
});
