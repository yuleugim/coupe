import { createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { createMockSupabase, mockSession, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

function setup(path: string) {
  const mock = createMockSupabase({ session: mockSession });
  setMockClient(mock.client);
  window.history.replaceState({}, "", path);
  render(<App />);
  return { mock, user: userEvent.setup() };
}

const findCard = (name: string) => screen.findByRole("link", { name });
const noPanel = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

describe("recipe panel", () => {
  it("shows what is needed to make the drink and leaves credits to the full page", async () => {
    const { user } = setup("/suggestions?q=amaro+daiquiri");
    await user.click(await findCard("Amaro Daiquiri"));

    const panel = within(await screen.findByRole("dialog", { name: "Amaro Daiquiri" }));
    expect(panel.getByRole("region", { name: "Ingredients" })).toBeInTheDocument();
    expect(panel.getByRole("region", { name: "Steps" })).toBeInTheDocument();
    for (const name of ["Attributions", "References", "Recipe data"]) {
      expect(panel.queryByRole("heading", { name })).not.toBeInTheDocument();
    }
    expect(window.location.pathname + window.location.search).toBe("/suggestions?q=amaro+daiquiri");

    await user.click(panel.getByRole("link", { name: "Full recipe and credits" }));
    expect(await screen.findByRole("region", { name: "Recipe data" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/recipes/amaro-daiquiri");
  });

  it("shows the version a recipe specifies, in the panel and on the full page", async () => {
    const { user } = setup("/suggestions?q=cosmopolitan");
    await user.click(await findCard("Cosmopolitan"));
    const panel = within(await screen.findByRole("dialog"));
    const specified = (text: string) => (_: string, element: Element | null) =>
      element?.tagName === "P" && element.textContent === text;
    expect(panel.getByText("Triple Sec")).toBeInTheDocument();
    expect(panel.getByText(specified("Recipe specifies Cointreau"))).toBeInTheDocument();

    await user.click(panel.getByRole("link", { name: "Full recipe and credits" }));
    await screen.findByRole("region", { name: "Recipe data" });
    expect(screen.getByText(specified("Recipe specifies Cointreau"))).toBeInTheDocument();
  });

  it("shows only real versions, not other names for the same ingredient", async () => {
    setup("/recipes/indexotica-trader-vics-grog");
    await screen.findByRole("region", { name: "Recipe data" });
    expect(screen.getByText("Angostura aromatic bitters")).toBeInTheDocument();
    expect(screen.getByText("Passionfruit syrup")).toBeInTheDocument();
    const versions = [...document.querySelectorAll(".ingredient-variant")].map((line) => line.textContent);
    expect(versions).toEqual(["Recipe specifies Planteray OFTD"]);
  });

  it("closes with its button, a click outside, and the browser's Back", async () => {
    const { user } = setup("/suggestions?q=negroni");

    await user.click(await findCard("Negroni"));
    await user.click(await screen.findByRole("button", { name: "Close recipe" }));
    await noPanel();

    await user.click(await findCard("Negroni"));
    await user.click(await screen.findByRole("heading", { name: "Steps" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("dialog"));
    await noPanel();

    await user.click(await findCard("Negroni"));
    await screen.findByRole("dialog");
    window.history.back();
    await noPanel();
    expect(window.location.search).toBe("?q=negroni");
  });

  it("leaves clicks for a new tab to the browser", async () => {
    setup("/suggestions?q=negroni");
    const link = await findCard("Negroni");
    const click = createEvent.click(link, { ctrlKey: true });
    // Checked last, and then stopped, because jsdom can't open a tab.
    let handled = true;
    window.addEventListener(
      "click",
      (event) => {
        handled = event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );
    fireEvent(link, click);

    expect(handled).toBe(false);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("saves a mark and shows it on the card too", async () => {
    const { mock, user } = setup("/suggestions?q=margarita");
    await user.click(await findCard("Margarita"));
    const panel = within(await screen.findByRole("dialog"));
    const favorite = panel.getByRole("button", { name: "Favorite: Margarita" });
    await waitFor(() => expect(favorite).toBeEnabled());
    await user.click(favorite);

    expect(mock.state.marks).toMatchObject([{ recipe_id: "margarita", favorite: true }]);
    await user.click(panel.getByRole("button", { name: "Close recipe" }));
    await noPanel();
    expect(screen.getByRole("button", { name: "Favorite: Margarita" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});

describe("place in the list", () => {
  let scrollY = 0;

  beforeEach(() => {
    scrollY = 0;
    vi.spyOn(window, "scrollY", "get").mockImplementation(() => scrollY);
    vi.spyOn(window, "scrollTo").mockImplementation(((_x: number, y: number) => {
      scrollY = y;
    }) as typeof window.scrollTo);
    return () => vi.restoreAllMocks();
  });

  function scrollPage(y: number) {
    scrollY = y;
    fireEvent.scroll(window);
  }

  async function openFullPageFromSecondBatch() {
    const { user } = setup("/suggestions?sort=name");
    await user.click(await screen.findByRole("button", { name: "Show more cocktails" }));
    const cards = within(screen.getByRole("list", { name: "Cocktail suggestions" }));
    expect(cards.getAllByRole("article")).toHaveLength(120);
    scrollPage(5000);
    await user.click(cards.getAllByRole("link")[100]!);
    await screen.findByRole("dialog");
    expect(scrollY).toBe(5000);
    await user.click(screen.getByRole("link", { name: "Full recipe and credits" }));
    await screen.findByRole("region", { name: "Recipe data" });
    return { user };
  }

  function expectListAsLeft() {
    const cards = within(screen.getByRole("list", { name: "Cocktail suggestions" }));
    expect(cards.getAllByRole("article")).toHaveLength(120);
    expect(scrollY).toBe(5000);
  }

  it("opens the full recipe at its top and returns to the list with its link", async () => {
    const { user } = await openFullPageFromSecondBatch();
    expect(scrollY).toBe(0);
    scrollPage(300);

    await user.click(screen.getByRole("link", { name: "← Back to suggestions" }));
    await screen.findByRole("list", { name: "Cocktail suggestions" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expectListAsLeft();
  });

  it("returns to the panel, and then the list, with the browser's Back", async () => {
    await openFullPageFromSecondBatch();
    window.history.back();
    await screen.findByRole("dialog");
    await screen.findByRole("list", { name: "Cocktail suggestions" });
    expectListAsLeft();

    window.history.back();
    await noPanel();
    expectListAsLeft();
  });

  it("starts the list over from its top after a click on Suggestions", async () => {
    const { user } = setup("/suggestions?q=gin");
    await findCard("Negroni");
    scrollPage(900);
    await user.click(screen.getByRole("link", { name: "Suggestions" }));
    await waitFor(() => expect(scrollY).toBe(0));
  });
});
