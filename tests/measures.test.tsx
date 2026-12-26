import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import {
  currentMeasures,
  measuresStorageKey,
  showMeasures,
  startMeasures,
  stepsUseOtherMeasures,
  unitFor,
  type Measures,
} from "../src/lib/measures";
import { cocktails, type CocktailIngredient } from "../src/lib/recipes";
import { createMockSupabase, mockSession, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

function ingredient(amount: number | null, unit: string | null, name = "gin", note: string | null = null) {
  return { name, normalizedName: name, amount, unit, note } as CocktailIngredient;
}

const show = (measures: Measures, ...args: Parameters<typeof ingredient>) =>
  showMeasures(ingredient(...args), measures).amount;

describe("converting amounts", () => {
  it.each([
    [0.25, "¼", 7.5], [1 / 3, "⅓", 10], [0.5, "½", 15], [2 / 3, "⅔", 20], [0.75, "¾", 22.5],
    [1, "1", 30], [1.25, "1¼", 37.5], [4 / 3, "1⅓", 40], [1.5, "1½", 45], [5 / 3, "1⅔", 50],
    [1.75, "1¾", 52.5], [2, "2", 60], [2.5, "2½", 75], [3, "3", 90], [4, "4", 120],
  ])("matches %s oz (%s) and %s ml both ways", (ounces, written, ml) => {
    expect(show("metric", ounces, "oz")).toBe(`${ml} ml`);
    expect(show("imperial", ml, "ml")).toBe(`${written} oz`);
  });

  it.each([
    [0.125, "oz", "4 ml"], [0.33, "oz", "10 ml"], [0.375, "oz", "11 ml"], [4.25, "oz", "130 ml"],
    [68, "oz", "2040 ml"], [2, "cup", "480 ml"],
  ])("rounds %s %s to %s", (amount, unit, shown) => {
    expect(show("metric", amount, unit)).toBe(shown);
  });

  it.each([
    [2.5, "½ tsp"], [5, "1 tsp"], [7, "¼ oz"], [12, "⅜ oz"], [25, "⅞ oz"], [1000, "33⅓ oz"],
  ])("rounds %s ml to %s", (amount, shown) => {
    expect(show("imperial", amount, "ml")).toBe(shown);
  });

  it("keeps amounts that are already in the chosen system", () => {
    expect(show("metric", 52, "ml")).toBe("52 ml");
    expect(show("imperial", 2.8, "oz")).toBe("2.8 oz");
    expect(show("imperial", 0.66, "oz")).toBe("⅔ oz");
  });

  it("keeps spoons, dashes, and counted items", () => {
    for (const unit of ["tsp", "tbsp", "barspoons", "dashes", "drops", "parts", "leaves", "grams"]) {
      expect(show("metric", 2, unit)).toBe(`2 ${unit}`);
      expect(show("imperial", 2, unit)).toBe(`2 ${unit}`);
    }
    expect(show("metric", null, null)).toBe("Amount not specified");
  });

  it.each([
    [3, "dash", "3 dashes"], [1, "dashes", "1 dash"], [0.5, "dash", "0.5 dash"], [1.5, "dash", "1.5 dashes"],
    [2, "drop", "2 drops"], [1, "leaves", "1 leaf"], [12, "leaf", "12 leaves"], [2, "cup", "2 cups"],
    [2, "oz", "2 oz"], [3, "whole", "3 whole"],
  ])("writes %s %s as %s", (amount, unit, shown) => {
    expect(show("original", amount, unit)).toBe(shown);
  });

  it("weighs solids instead of pouring them", () => {
    expect(show("metric", 8, "oz", "sugar")).toBe("240 g");
    expect(show("metric", 0.5, "cup", "sugar")).toBe("0.5 cup");
    expect(show("metric", 1, "cup", "crushed ice")).toBe("1 cup");
  });

  it("converts a range in the note along with the amount", () => {
    const float = ingredient(0.5, "oz", "rum", "Hamilton 151; 0.5 to 0.75; Floated on top");
    expect(showMeasures(float, "metric").note).toBe("Hamilton 151; 15 to 22.5; Floated on top");
    expect(showMeasures(float, "original").note).toBe(float.note);
    expect(showMeasures(ingredient(2, "dash", "bitters", "2 to 3"), "metric").note).toBe("2 to 3");
  });

  it("notices steps that use the other system", () => {
    expect(stepsUseOtherMeasures(["Top with 1½ oz. of soda."], "metric")).toBe(true);
    expect(stepsUseOtherMeasures(["Strain into a 12-ounce glass."], "metric")).toBe(true);
    expect(stepsUseOtherMeasures(["Add 100 ml water."], "metric")).toBe(false);
    expect(stepsUseOtherMeasures(["Add 100 ml water."], "imperial")).toBe(true);
    expect(stepsUseOtherMeasures(["Add 2 oz soda."], "original")).toBe(false);
  });
});

describe("every recipe", () => {
  const inMl: Record<string, number> = { oz: 30, ml: 1, g: 1, tsp: 5, cup: 240, cups: 240 };
  const fractionValues: Record<string, number> = {
    "⅛": 1 / 8, "¼": 1 / 4, "⅓": 1 / 3, "⅜": 3 / 8, "½": 1 / 2, "⅝": 5 / 8, "⅔": 2 / 3, "¾": 3 / 4, "⅞": 7 / 8,
  };

  function toMl(shown: string): number {
    const [, number, fraction, unit] = shown.match(/^([\d.]*)([^\d. ]?) (.+)$/)!;
    return (Number(number) + (fractionValues[fraction] ?? 0)) * inMl[unit];
  }

  it("shows its own amounts by default", () => {
    for (const item of cocktails.flatMap((recipe) => recipe.ingredients)) {
      const missing = item.note ? "" : "Amount not specified";
      const written = item.amount === null ? missing : `${item.amount} ${unitFor(item.amount, item.unit!)}`;
      expect(showMeasures(item, "original")).toEqual({ amount: written, note: item.note });
    }
  });

  it.each(["metric", "imperial"] as const)("keeps its proportions and has no odd amounts in %s", (measures) => {
    for (const recipe of cocktails) {
      const poured = recipe.ingredients.filter(({ unit }) => unit && unit in inMl);
      const before = poured.map(({ amount, unit }) => amount! * inMl[unit!]);
      const after = poured.map((item) => {
        const { amount } = showMeasures(item, measures);
        if (item.unit === (measures === "metric" ? "oz" : "ml")) {
          expect(amount, recipe.id).toMatch(measures === "metric" ? /^\d+(\.5)? (ml|g)$/ : /^\d*[⅛¼⅓⅜½⅝⅔¾⅞]? (oz|tsp)$/);
        }
        return toMl(amount);
      });
      const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
      before.forEach((value, index) => {
        const change = Math.abs(after[index] / sum(after) - value / sum(before));
        expect(change, `${recipe.id}: ${poured[index].name}`).toBeLessThan(0.016);
      });
    }
  });
});

describe("measurements setting", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    act(() => startMeasures());
  });

  function open(path: string) {
    startMeasures();
    setMockClient(createMockSupabase({ session: mockSession }).client);
    window.history.replaceState({}, "", path);
    render(<App />);
  }

  async function choose(name: string) {
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Settings" }));
    await user.click(screen.getByRole("radio", { name }));
  }

  // 7 Long Years mixes ounces and millilitres.
  const amounts = async () => {
    const list = within(await screen.findByRole("region", { name: "Ingredients" }));
    return list.getAllByRole("listitem").map((item) => item.firstElementChild!.textContent);
  };

  it("changes an open recipe right away and is kept for the next visit", async () => {
    open("/recipes/7-long-years");
    expect(await amounts()).toEqual(expect.arrayContaining(["0.75 oz", "22.5 ml"]));

    await choose("Metric (ml)");
    expect((await amounts()).join()).not.toContain("oz");
    await userEvent.click(screen.getByRole("radio", { name: "Imperial (oz)" }));
    expect((await amounts()).join()).not.toContain("ml");
    expect(await amounts()).toContain("¾ oz");
    expect(localStorage.getItem(measuresStorageKey)).toBe("imperial");

    cleanup();
    open("/recipes/7-long-years");
    expect((await amounts()).join()).not.toContain("ml");
  });

  it("says when the steps use other measures", async () => {
    open("/recipes/blue-hawaii");
    await screen.findByRole("region", { name: "Steps" });
    expect(screen.queryByText(/Amounts in the steps/)).not.toBeInTheDocument();
    await choose("Metric (ml)");
    expect(screen.getByText(/Amounts in the steps/)).toBeInTheDocument();
  });

  it("still changes the amounts when the browser blocks saving", async () => {
    open("/recipes/7-long-years");
    await amounts();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    await choose("Metric (ml)");
    expect((await amounts()).join()).not.toContain("oz");
    expect(screen.getByRole("alert")).toHaveTextContent("did not allow Coupe to save");
  });

  it("falls back to the source's amounts when the saved choice is unknown", () => {
    localStorage.setItem(measuresStorageKey, "stone");
    startMeasures();
    expect(currentMeasures()).toBe("original");
  });
});
