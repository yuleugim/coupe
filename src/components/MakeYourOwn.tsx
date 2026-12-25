import { toShownName } from "../lib/ingredientNames";
import { getIngredientRecipe } from "../lib/ingredientRecipes";
import type { CocktailIngredient } from "../lib/recipes";

// Under an ingredient that people can make instead of buying. Short recipes fit
// in the subtitle; longer ones open below it.
export function MakeYourOwn({ ingredient }: {
  ingredient: Pick<CocktailIngredient, "name" | "normalizedName">;
}) {
  const recipe = getIngredientRecipe(ingredient);
  if (!recipe) return null;
  const { summary, parts, steps, notes, allergens, credit, video } = recipe;

  return (
    <div className="make-your-own">
      <p>
        <strong>Make your own:</strong> {summary}
      </p>
      {steps.length > 0 && (
        <details>
          <summary aria-label={`Full instructions for ${toShownName(ingredient.name)}`}>Full instructions</summary>
          <ul>
            {parts.map((part) => <li key={part}>{part}</li>)}
          </ul>
          <ol>
            {steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
          {notes.map((note) => <p key={note}>{note}</p>)}
          {allergens && <p>Contains {allergens}.</p>}
          <p>
            Recipe: {credit.url ? (
              <a href={credit.url} target="_blank" rel="noreferrer">{credit.name}</a>
            ) : credit.name}
            {video && <>, <a href={video} target="_blank" rel="noreferrer">video</a></>}.
          </p>
        </details>
      )}
    </div>
  );
}
