import { recipes } from "virtual:recipe-index";
import { findNextIngredients } from "../src/lib/nextIngredients";
import { readIngredients } from "./readIngredients";
import { makeSimpleSyrup } from "./simpleSyrup";

const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));

// Enough for an agent to say what an ingredient is good for.
const examples = 5;

// The same ingredients and numbers as "what to get next" on the site. So sugar
// doesn't count as simple syrup, but someone who has it can make the syrup.
function suggestNext(bar: string[], limit: number) {
  const hasSugar = bar.includes("sugar");
  return {
    get_next: findNextIngredients({ recipes }, bar)
      .slice(0, limit)
      .map(({ value, label, recipeIds }) => ({
        ingredient: label,
        unlocks: recipeIds.size,
        such_as: [...recipeIds].slice(0, examples).map((id) => {
          const { name, version } = recipesById.get(id)!;
          return { id, name, version };
        }),
        make_instead: value === "simple syrup" && hasSugar ? makeSimpleSyrup : undefined,
      })),
  };
}

export function suggestNextIngredients(ingredients: string[], limit: number) {
  const { bar, ...reading } = readIngredients(ingredients);
  // Sugar covers simple syrup in a search, which tells people to make it.
  if (bar.get("simple syrup")?.exact === false) bar.delete("simple syrup");
  return { ...reading, ...suggestNext([...bar.keys()], limit) };
}

export function suggestNextForBar(normalizedNames: string[], limit: number) {
  return suggestNext(normalizedNames, limit);
}
