import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import data from "../src/data/ingredient-recipes.json";
import { RecipeBasics } from "../src/components/RecipeBasics";
import { getIngredientRecipe } from "../src/lib/ingredientRecipes";
import { cocktails, ingredientCatalog, type Cocktail } from "../src/lib/recipes";
import { toAgentRecipe } from "../worker/agentRecipe";

function drinkWith(name: string): Cocktail {
  const [first] = cocktails;
  const ingredient = { ...first.ingredients[0], name, normalizedName: name.toLowerCase(), note: null };
  return { ...first, ingredients: [ingredient] };
}

describe("ingredient recipes", () => {
  it("covers only ingredients that Coupe has, and leaves infused alcohol to buy", () => {
    const known = new Set(ingredientCatalog.ingredients.map(({ normalizedName }) => normalizedName));
    const names = data.recipes.map(({ ingredient }) => ingredient);
    expect(names).toHaveLength(18);
    expect(names.filter((name) => !known.has(name))).toEqual([]);
    expect(names).not.toContain("falernum");
    expect(names).not.toContain("allspice dram");
  });

  it("doesn't say how long anything keeps", () => {
    expect(JSON.stringify(data)).not.toMatch(/\b(keeps|days|weeks?|months?|shelf life)\b/i);
  });

  it.each(["simple syrup", "demerara syrup", "honey syrup", "agave syrup"])(
    "leaves the ratio of %s to the person",
    (normalizedName) => {
      expect(getIngredientRecipe({ normalizedName })?.summary).toContain("at your desired ratio, such as 1:1 or 2:1");
    },
  );
});

describe("make your own, under an ingredient", () => {
  it("fits a short recipe in the subtitle", () => {
    render(<RecipeBasics recipe={drinkWith("Honey syrup")} heading="h2" />, { wrapper: MemoryRouter });
    expect(screen.getByText("Make your own:").parentElement).toHaveTextContent(
      "Make your own: Stir honey and water at your desired ratio, such as 1:1 or 2:1, over low heat until smooth. Let it cool.",
    );
    expect(screen.queryByText("Full instructions")).not.toBeInTheDocument();
  });

  it("opens a longer recipe with amounts, steps, warnings, and credits", async () => {
    render(<RecipeBasics recipe={drinkWith("Orgeat syrup")} heading="h2" />, { wrapper: MemoryRouter });
    const summary = screen.getByText("Full instructions");
    const details = summary.closest("details")!;
    expect(details).not.toHaveAttribute("open");
    await userEvent.click(summary);
    expect(details).toHaveAttribute("open");
    expect(within(details).getByText("200 g blanched almonds, unsalted")).toBeInTheDocument();
    expect(within(details).getByText(/^Contains nuts/)).toBeInTheDocument();
    expect(within(details).getByText(/bitter almonds/)).toBeInTheDocument();
  });

  it("links to the source of a recipe Coupe didn't write", () => {
    render(<RecipeBasics recipe={drinkWith("Lime cordial")} heading="h2" />, { wrapper: MemoryRouter });
    expect(screen.getByText("Indexotica (AGPL-3.0)")).toHaveAttribute(
      "href",
      "https://github.com/sboudrias/cocktails/blob/main/packages/data/data/ingredients/syrup/lime-cordial.json",
    );
  });

  it("shows nothing for an ingredient to buy", () => {
    render(<RecipeBasics recipe={drinkWith("Falernum")} heading="h2" />, { wrapper: MemoryRouter });
    expect(screen.queryByText("Make your own:")).not.toBeInTheDocument();
  });

  it("gives agents only the simple syrup", () => {
    const recipe = cocktails.find(({ id }) => id === "daiquiri")!;
    expect(JSON.stringify(toAgentRecipe(recipe))).not.toContain("Make your own");
    expect(toAgentRecipe(recipe).if_they_only_have_sugar?.make_first.how).toBe(
      "Stir sugar and water at your desired ratio, such as 1:1 or 2:1, over low heat until the sugar dissolves. Let it cool before using it. Measure the syrup, not dry sugar, for the recipe's amount.",
    );
  });
});
