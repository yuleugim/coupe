import type { CocktailIngredient } from "../src/lib/recipes";

export interface MakeFirst {
  item: string;
  from: string;
  how: string;
}

// Recipes give the strength as a ratio or in Brix, the share of sugar by weight.
// Without one, equal parts is the usual simple syrup.
function sugarToWater(note: string | null | undefined): string {
  if (note && /\b66 brix|\b2:1/i.test(note)) return "2 parts sugar to 1 part water";
  if (note && /\b60 brix/i.test(note)) return "3 parts sugar to 2 parts water";
  return "equal parts sugar and water";
}

// Someone who has only sugar has to turn it into syrup before making the drink.
export function makeSimpleSyrup({ note }: Pick<CocktailIngredient, "note">): MakeFirst {
  return {
    item: "simple syrup",
    from: "sugar",
    how: `Stir ${sugarToWater(note)}, by weight, over low heat until the sugar dissolves. Let it cool before using it. Measure the syrup, not dry sugar, for the recipe's amount.`,
  };
}
