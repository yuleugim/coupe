import { toShownName } from "../lib/ingredientNames";
import type { CocktailIngredient } from "../lib/recipes";

export function IngredientName({ ingredient }: { ingredient: CocktailIngredient }) {
  return (
    <>
      <strong>{toShownName(ingredient.name)}</strong>
      {ingredient.optional && <span className="optional-mark"> (optional)</span>}
    </>
  );
}
