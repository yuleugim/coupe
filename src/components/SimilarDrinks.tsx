import { useMemo, type ReactNode } from "react";
import { toIndexedRecipe } from "../../worker/recipeIndex";
import { rankCocktails } from "../lib/matching";
import type { RecipePageState } from "../lib/recipePanel";
import { cocktails, getRecipeById, type Cocktail } from "../lib/recipes";
import { createSimilarSearch, orderSimilar, similarCount } from "../lib/similarDrinks";
import { RecipeCard } from "./RecipeCard";
import type { Bar } from "./useBar";

// Agents search the same list, so both find the same drinks. Made when the
// first recipe page needs it.
let findSimilarIds: ReturnType<typeof createSimilarSearch> | undefined;

interface SimilarDrinksProps {
  recipe: Cocktail;
  bar: Bar;
  openedFrom: RecipePageState["openedFrom"] | undefined;
  markButtons: (recipe: Cocktail) => ReactNode;
}

// On a recipe's own page: close drinks, those someone can make first.
export function SimilarDrinks({ recipe, bar, openedFrom, markButtons }: SimilarDrinksProps) {
  const { ingredients, loading } = bar;
  const matches = useMemo(() => {
    findSimilarIds ??= createSimilarSearch(cocktails.map(toIndexedRecipe));
    const ids = findSimilarIds(recipe.id);
    const similar = rankCocktails(
      { recipes: ids.map((id) => getRecipeById(id)!) },
      ingredients.map(({ name }) => name),
    );
    return orderSimilar(similar, ids).slice(0, similarCount);
  }, [recipe, ingredients]);
  // Waits for the bar, so the cards don't change places.
  if (loading || matches.length === 0) return null;

  return (
    <section className="similar-drinks" aria-labelledby="similar-title">
      <h2 id="similar-title">Similar drinks</h2>
      <ul className="suggestion-list" aria-labelledby="similar-title">
        {matches.map((match) => (
          <li key={match.recipe.id}>
            <RecipeCard
              match={match}
              heading="h3"
              markButtons={markButtons(match.recipe)}
              // One page further from where the first recipe was opened.
              linkState={openedFrom && { openedFrom: { ...openedFrom, steps: openedFrom.steps + 1 } }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
