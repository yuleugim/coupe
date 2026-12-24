import type { CocktailIngredient } from "../src/lib/recipes";
import { sugarToWater } from "../src/lib/syrupStrength.ts";

export interface MakeFirst {
  item: string;
  from: string;
  how: string;
}

// Someone who has only sugar has to turn it into syrup before making the drink.
export function makeSimpleSyrup({ note }: Pick<CocktailIngredient, "note">): MakeFirst {
  return {
    item: "simple syrup",
    from: "sugar",
    how: `Stir ${sugarToWater(note)}, by weight, over low heat until the sugar dissolves. Let it cool before using it. Measure the syrup, not dry sugar, for the recipe's amount.`,
  };
}
