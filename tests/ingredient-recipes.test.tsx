import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import data from "../src/data/ingredient-recipes.json";
import { RecipeBasics } from "../src/components/RecipeBasics";
import { getIngredientRecipe } from "../src/lib/ingredientRecipes";
import { cocktails, ingredientCatalog, type Cocktail } from "../src/lib/recipes";
import { toAgentRecipe } from "../worker/agentRecipe";

const summaryOf = (normalizedName: string, note: string | null = null) =>
  getIngredientRecipe({ normalizedName, note })?.summary;

function drinkWith(name: string, note: string | null = null): Cocktail {
  const [first] = cocktails;
  const ingredient = { ...first.ingredients[0], name, normalizedName: name.toLowerCase(), note };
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

  it.each([
    ["simple syrup", null, "equal parts sugar and water"],
    ["simple syrup", "66 brix", "2 parts sugar to 1 part water"],
    ["simple syrup", "60 brix", "3 parts sugar to 2 parts water"],
    ["demerara syrup", "2:1, sugar to water", "2 parts demerara sugar to 1 part water"],
    ["honey syrup", null, "equal parts honey and water"],
    ["honey syrup", "50 brix", "3 parts honey to 2 parts water"],
    ["honey syrup", "2 1/2:1 honey to water", "5 parts honey to 2 parts water"],
    ["honey syrup", "2:1, honey:water", "2 parts honey to 1 part water"],
    ["honey syrup", "3:1, honey to water", "3 parts honey to 1 part water"],
    ["honey syrup", "66 brix", "4 parts honey to 1 part water"],
  ])("gives the strength a drink asks for: %s, %s", (name, note, strength) => {
    expect(summaryOf(name, note)).toContain(`Stir ${strength}, by weight`);
  });

  it("asks for more sugar when a drink uses a rich cinnamon syrup", () => {
    const notes = (note: string | null) =>
      getIngredientRecipe({ normalizedName: "cinnamon syrup", note })?.notes;
    expect(notes(null)).toEqual([]);
    expect(notes("66 brix")).toEqual([expect.stringContaining("twice the sugar")]);
  });
});

describe("make your own, under an ingredient", () => {
  it("fits a short recipe in the subtitle", () => {
    render(<RecipeBasics recipe={drinkWith("Honey syrup")} heading="h2" />);
    expect(screen.getByText("Make your own:").parentElement).toHaveTextContent(
      "Make your own: Stir equal parts honey and water, by weight, over low heat until smooth. Let it cool.",
    );
    expect(screen.queryByText("Full instructions")).not.toBeInTheDocument();
  });

  it("opens a longer recipe with amounts, steps, warnings, and credits", async () => {
    render(<RecipeBasics recipe={drinkWith("Orgeat syrup")} heading="h2" />);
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
    render(<RecipeBasics recipe={drinkWith("Lime cordial")} heading="h2" />);
    expect(screen.getByText("Indexotica (AGPL-3.0)")).toHaveAttribute(
      "href",
      "https://github.com/sboudrias/cocktails/blob/main/packages/data/data/ingredients/syrup/lime-cordial.json",
    );
  });

  it("shows nothing for an ingredient to buy", () => {
    render(<RecipeBasics recipe={drinkWith("Falernum")} heading="h2" />);
    expect(screen.queryByText("Make your own:")).not.toBeInTheDocument();
  });

  it("leaves the answers for agents as they were", () => {
    const recipe = cocktails.find(({ id }) => id === "daiquiri")!;
    expect(JSON.stringify(toAgentRecipe(recipe))).not.toContain("Make your own");
    expect(toAgentRecipe(recipe).if_they_only_have_sugar?.make_first.how).toBe(
      "Stir equal parts sugar and water, by weight, over low heat until the sugar dissolves. Let it cool before using it. Measure the syrup, not dry sugar, for the recipe's amount.",
    );
  });
});
