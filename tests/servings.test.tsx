import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { RecipeBasics } from "../src/components/RecipeBasics";
import { showMeasures, type Measures } from "../src/lib/measures";
import { cocktails, getRecipeById, type CocktailIngredient } from "../src/lib/recipes";
import { recipeSize, showServings, stepsGiveAmounts, type RecipeSize } from "../src/lib/servings";
import { createMockSupabase, mockSession, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

const allMeasures = ["original", "metric", "imperial"] as const;

function ingredient(amount: number | null, unit: string | null, name = "gin", note: string | null = null) {
  return { name, normalizedName: name, amount, unit, note } as CocktailIngredient;
}

const makes = (servings: number): RecipeSize => ({ servings, counts: "serving" });

function show(item: CocktailIngredient, from: number, to: number, measures: Measures = "original") {
  return showServings(item, measures, makes(from), to);
}

describe("scaling amounts", () => {
  it.each([
    [0.75, "oz", 1, 2, "1.5 oz", "45 ml", "1½ oz"],
    [0.33, "oz", 1, 3, "1 oz", "30 ml", "1 oz"],
    [2, "oz", 6, 1, "0.33 oz", "10 ml", "⅓ oz"],
    [0.25, "oz", 2, 1, "0.75 tsp", "4 ml", "¾ tsp"],
    [22.5, "ml", 1, 4, "90 ml", "90 ml", "3 oz"],
    [1, "tsp", 1, 6, "2 tbsp", "2 tbsp", "2 tbsp"],
    [1, "tsp", 1, 24, "0.5 cup", "120 ml", "½ cup"],
    [0.5, "cup", 10, 1, "2.5 tsp", "12.5 ml", "2½ tsp"],
    [1.5, "cup", 10, 2, "5 tbsp", "72.5 ml", "5 tbsp"],
  ])("scales %s %s from %s to %s servings", (amount, unit, from, to, ...shown) => {
    const item = ingredient(amount, unit);
    expect(allMeasures.map((measures) => show(item, from, to, measures).amount)).toEqual(shown);
  });

  it.each([
    [4, "dash", 6, 2, "1.5 dashes"], [2, "dash", 6, 1, "less than 0.5 dash"], [1, "drop", 1, 5, "5 drops"],
    [1, "whole", 1, 3, "3 whole"], [6, "whole", 12, 1, "about half"], [25, "whole", 6, 1, "4 whole"],
    [8, "whole", 6, 1, "1 to 2 whole"], [4, "leaves", 6, 1, "less than 1 leaf"],
    [0.25, "whole", 1, 2, "0.5 whole"], [1, "1", 1, 2, "2"],
    [0.5, "tsp", 12, 1, "less than 0.125 tsp"], [1, "splash", 1, 4, "1 splash each"],
  ])("shows %s %s for %s servings, made for %s, as %s", (amount, unit, from, to, shown) => {
    expect(show(ingredient(amount, unit), from, to).amount).toBe(shown);
  });

  it("leaves missing amounts missing", () => {
    expect(show(ingredient(null, null), 1, 4).amount).toBe("Amount not specified");
  });

  it("scales a range, and says what other amounts in a note are for", () => {
    const float = ingredient(0.5, "oz", "rum", "0.5 to 0.75; Floated on top");
    expect(show(float, 1, 2).note).toBe("1 to 1.5; Floated on top");
    expect(show(float, 1, 2, "metric").note).toBe("30 to 45; Floated on top");
    const sugar = ingredient(2, "cube", "sugar", "or 2 teaspoons sugar");
    expect(show(sugar, 1, 2).note).toBe("or 2 teaspoons sugar (for 1 serving)");
    expect(show(ingredient(1, "oz", "syrup", "66 brix"), 1, 2).note).toBe("66 brix");
  });

  it("notices steps that give amounts, but not sizes of glasses", () => {
    expect(stepsGiveAmounts(["Add two dashes of absinthe."])).toBe(true);
    expect(stepsGiveAmounts(["Top with 1½ oz. of soda."])).toBe(true);
    expect(stepsGiveAmounts(["Strain into a 12-ounce Collins glass."])).toBe(false);
    expect(stepsGiveAmounts(["Shake with ice."])).toBe(false);
  });
});

describe("every recipe", () => {
  it("is unchanged at its own size", () => {
    for (const recipe of cocktails) {
      const size = recipeSize(recipe);
      for (const measures of allMeasures) {
        for (const item of recipe.ingredients) {
          expect(showServings(item, measures, size, size.servings)).toEqual(showMeasures(item, measures));
        }
      }
    }
  });

  it("stays close to the exact amount at other sizes", () => {
    const inMl: Record<string, number> = { oz: 30, ml: 1, g: 1, tsp: 5, tbsp: 15, cup: 240, cups: 240 };
    const wrong: string[] = [];
    for (const recipe of cocktails) {
      const size = recipeSize(recipe);
      for (const servings of [1, 2, 3, 4, 7, 12, 99]) {
        if (servings === size.servings) continue;
        for (const item of recipe.ingredients.filter(({ unit }) => unit && unit in inMl)) {
          for (const measures of ["original", "metric"] as const) {
            const { amount } = showServings(item, measures, size, servings);
            if (amount.startsWith("less than")) continue;
            const [value, unit] = amount.split(" ");
            const exact = (item.amount! * inMl[item.unit!] * servings) / size.servings;
            const off = Math.abs(Number(value) * inMl[unit] - exact);
            // Within an eighth, or a quarter of a teaspoon for tiny amounts.
            if (!(off <= Math.max(exact / 8, 1.25))) wrong.push(`${recipe.id} x${servings}: ${amount}`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("counts batches when a pitcher doesn't say how many it serves", () => {
    expect(recipeSize(getRecipeById("sangria")!)).toEqual({ servings: 1, counts: "batch" });
    expect(recipeSize(getRecipeById("negroni")!)).toEqual({ servings: 1, counts: "serving" });
    expect(recipeSize(getRecipeById("indexotica-billingsley-punch")!)).toEqual({ servings: 6, counts: "serving" });
  });
});

describe("servings control", () => {
  function open(path: string) {
    setMockClient(createMockSupabase({ session: mockSession }).client);
    window.history.replaceState({}, "", path);
    render(<App />);
    return userEvent.setup();
  }

  const number = () => screen.findByRole("spinbutton", { name: "Servings" });
  const amounts = () =>
    within(screen.getByRole("region", { name: "Ingredients" }))
      .getAllByRole("listitem")
      .map((item) => item.firstElementChild!.textContent);

  it("scales a punch down, says what stays the same, and resets", async () => {
    const user = open("/recipes/indexotica-billingsley-punch");
    const input = await number();
    expect(input).toHaveValue(6);
    const before = amounts();
    expect(screen.queryByRole("button", { name: /Reset/ })).not.toBeInTheDocument();

    for (let i = 0; i < 3; i++) await user.click(screen.getByRole("button", { name: "Fewer servings" }));
    expect(input).toHaveValue(3);
    expect(amounts()).toEqual(["6 cubes", "2 dashes", "1 oz", "1 oz", "1 oz", "3 oz", "4 oz"]);
    expect(screen.getByText("Amounts for 3 servings")).toBeInTheDocument();
    expect(screen.getByText("Garnish:").parentElement).toHaveTextContent("(for 6 servings)");

    await user.click(screen.getByRole("button", { name: "Reset to 6" }));
    expect(amounts()).toEqual(before);
    expect(input).toHaveFocus();
  });

  it("takes a typed number and keeps it between 1 and 99", async () => {
    const user = open("/recipes/negroni");
    const input = await number();
    const fewer = screen.getByRole("button", { name: "Fewer servings" });
    expect(fewer).toHaveAttribute("aria-disabled", "true");
    await user.click(fewer);
    expect(input).toHaveValue(1);

    await user.clear(input);
    expect(input).toHaveValue(null);
    await user.type(input, "12");
    expect(input).toHaveValue(12);
    await user.type(input, "0");
    expect(input).toHaveValue(99);
    await user.clear(input);
    await user.tab();
    expect(input).toHaveValue(99);
  });

  it("carries over to the full page, but not to another recipe", async () => {
    const user = open("/suggestions?q=amaro+daiquiri");
    await user.click(await screen.findByRole("link", { name: "Amaro Daiquiri" }));
    await number();
    await user.click(screen.getByRole("button", { name: "More servings" }));
    await user.click(screen.getByRole("link", { name: "Full recipe and credits" }));
    await screen.findByRole("region", { name: "Recipe data" });
    expect(await number()).toHaveValue(2);

    for (const path of ["/recipes/margarita", "/recipes/amaro-daiquiri"]) {
      document.body.innerHTML = "";
      open(path);
      expect(await number()).toHaveValue(1);
    }
  });

  it("says when amounts in the steps don't change", async () => {
    const user = open("/recipes/blue-hawaii");
    await number();
    expect(screen.queryByText(/Amounts in the steps/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "More servings" }));
    expect(screen.getByText(/Amounts in the steps .* don't change with the servings/)).toBeInTheDocument();
  });

  it("is left out of the recipe files, which say what the recipe makes", () => {
    const recipe = getRecipeById("indexotica-billingsley-punch")!;
    const html = renderToStaticMarkup(<RecipeBasics recipe={recipe} heading="h2" />);
    expect(html).toContain("</strong> 6 servings");
    expect(html).not.toContain("<input");
  });
});
