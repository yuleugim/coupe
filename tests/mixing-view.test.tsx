import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { getRecipeById } from "../src/lib/recipes";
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
  it("shows the ingredients, glass, garnish, and every step on one page, in that order", async () => {
    const { steps, glass, garnish } = getRecipeById("daiquiri")!;
    const { user } = open("/recipes/daiquiri");
    await user.click(await start());

    const view = await findView("Daiquiri");
    const headings = view.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
    expect(headings).toEqual(["Ingredients", "Glass", "Garnish", "Steps"]);
    for (const text of [...steps, glass, garnish]) expect(view.getByText(text)).toBeInTheDocument();

    await user.click(button("Close mixing view"));
    await viewIsClosed();
    expect(window.location.pathname).toBe("/recipes/daiquiri");
  });

  it("shows the same amounts as the recipe, for its servings and measurements", async () => {
    localStorage.setItem("coupe-measures", "metric");
    const { user } = open("/recipes/daiquiri");
    const recipe = within(await screen.findByRole("region", { name: "Ingredients" }));
    await user.click(button("More servings"));
    const amounts = recipe.getAllByRole("listitem").map((item) => item.firstElementChild!.textContent);
    expect(amounts.some((amount) => /\d ml$/.test(amount!))).toBe(true);

    await user.click(await start());
    const [list] = (await findView("Daiquiri")).getAllByRole("list");
    expect(
      within(list!).getAllByRole("listitem").map((item) => item.firstElementChild!.textContent),
    ).toEqual(amounts);
  });

  it("links to the video when the recipe has no steps", async () => {
    const { user } = open("/recipes/indexotica-gorilla-milk");
    await user.click(await start());
    const view = await findView("Gorilla Milk");
    expect(view.getByRole("link", { name: "Watch video for steps" })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=GA224aeFg7U",
    );
  });

  it("says when the amounts in the steps don't change", async () => {
    const { user } = open("/recipes/blue-hawaii");
    await screen.findByRole("region", { name: "Ingredients" });
    await user.click(button("More servings"));
    await user.click(await start());
    const view = await findView("Blue Hawaii");
    expect(view.getByText(/don't change with the servings/)).toBeInTheDocument();
  });

  it("opens over the recipe panel, and closing it returns there", async () => {
    const { user } = open("/suggestions?q=daiquiri");
    await user.click(await screen.findByRole("link", { name: "Daiquiri" }));
    for (const close of [() => window.history.back(), () => user.click(button("Close mixing view"))]) {
      await user.click(await start());
      await waitFor(() => expect(document.querySelector(".mixing-view")).toBeInTheDocument());
      await close();
      await viewIsClosed();
      expect(screen.getByRole("dialog", { name: "Daiquiri" })).toBeInTheDocument();
      expect(window.location.pathname + window.location.search).toBe("/suggestions?q=daiquiri");
    }
  });

  it("is still open with the same servings after a reload", async () => {
    // How the router keeps its state in the browser's history.
    open("/recipes/daiquiri", { usr: { mixing: { servings: 3 } }, key: "mixing", idx: 1 });
    await findView("Daiquiri");
    expect(screen.getByLabelText("Servings")).toHaveValue(3);
  });
});

describe("a recipe's controls", () => {
  it("are together above the recipe, in the panel and on the full page", async () => {
    const { user } = open("/suggestions?q=daiquiri");
    await user.click(await screen.findByRole("link", { name: "Daiquiri" }));

    const expectTogether = async () => {
      const controls = (await start()).closest<HTMLElement>(".recipe-controls")!;
      const inControls = within(controls);
      const favorite = await inControls.findByRole("button", { name: "Favorite: Daiquiri" });
      for (const name of ["Tried: Daiquiri", "More servings"]) {
        expect(inControls.getByRole("button", { name })).toBeInTheDocument();
      }
      expect(await inControls.findByRole("button", { name: "Add to shopping list" })).toBeInTheDocument();
      expect(favorite.closest(".recipe-actions")).toContainElement(await start());
      const ingredients = screen.getByRole("region", { name: "Ingredients" });
      expect(controls.compareDocumentPosition(ingredients)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    };
    await expectTogether();
    await user.click(screen.getByRole("link", { name: "Full recipe and credits" }));
    await screen.findByRole("region", { name: "Recipe data" });
    await expectTogether();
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
