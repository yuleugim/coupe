import { Link, useLocation, useParams } from "react-router-dom";
import { RecipeMarkButtons } from "../components/RecipeMarkButtons";
import { useRecipeMarks } from "../components/useRecipeMarks";
import {
  formatIngredientAmount,
  getRecipeById,
  type CocktailIngredient,
} from "../lib/recipes";

interface RecipeLocationState {
  suggestionsSearch?: string;
}

function ingredientFlags(ingredient: CocktailIngredient): string[] {
  const flags: string[] = [];
  if (ingredient.required && !ingredient.optional) flags.push("Required");
  if (ingredient.optional) flags.push("Optional");
  if (ingredient.garnish) flags.push("Garnish");
  return flags;
}

export function RecipeDetailPage() {
  const { recipeId } = useParams();
  const location = useLocation();
  const { marks, ready: marksReady, error: marksError, setMark } = useRecipeMarks();
  const search = (location.state as RecipeLocationState | null)?.suggestionsSearch ?? "";
  const suggestionsPath = `/suggestions${search}`;
  const recipe = getRecipeById(recipeId);

  if (!recipe) {
    return (
      <section className="empty-state">
        <h1>Recipe not found</h1>
        <p>The requested cocktail is not in the Coupe catalog.</p>
        <Link to={suggestionsPath}>Back to suggestions</Link>
      </section>
    );
  }

  const source = recipe.source;

  return (
    <article className="recipe-detail" aria-labelledby="recipe-title">
      <Link to={suggestionsPath} className="back-link">← Back to suggestions</Link>
      <header className="recipe-header">
        <p className="eyebrow">Cocktail recipe</p>
        <h1 id="recipe-title">{recipe.name}</h1>
        {recipe.tags.length > 0 && <p className="tag-list">{recipe.tags.join(" · ")}</p>}
        <RecipeMarkButtons
          recipeId={recipe.id}
          recipeName={recipe.name}
          tried={marks.get(recipe.id)?.tried ?? false}
          favorite={marks.get(recipe.id)?.favorite ?? false}
          disabled={!marksReady}
          onToggle={setMark}
        />
      </header>
      {marksError && <p className="message message-error" role="alert">{marksError}</p>}

      <div className="recipe-meta">
        {recipe.glass && recipe.glass !== "Not specified" && (
          <p><strong>Glass:</strong> {recipe.glass}</p>
        )}
        {recipe.method && <p><strong>Method:</strong> {recipe.method}</p>}
        {recipe.garnish && recipe.garnish !== "Not specified" && (
          <p><strong>Garnish:</strong> {recipe.garnish}</p>
        )}
      </div>

      <section aria-labelledby="ingredients-title">
        <h2 id="ingredients-title">Ingredients</h2>
        <ul className="recipe-ingredients">
          {recipe.ingredients.map((ingredient, index) => (
            <li key={`${ingredient.normalizedName}-${index}`}>
              <div>
                <strong>{ingredient.name}</strong>
                <div className="badge-list">
                  {ingredientFlags(ingredient).map((flag) => (
                    <span className="badge" key={flag}>{flag}</span>
                  ))}
                </div>
                {ingredient.note && <p className="ingredient-note">{ingredient.note}</p>}
              </div>
              <span>{formatIngredientAmount(ingredient)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="steps-title">
        <h2 id="steps-title">Method</h2>
        <ol className="recipe-steps">
          {recipe.steps.map((step, index) => <li key={index}>{step}</li>)}
        </ol>
      </section>

      <section className="source-panel" aria-labelledby="source-title">
        <h2 id="source-title">Source and attribution</h2>
        <p><strong>{source.name}</strong></p>
        <p>
          <a href={source.url} target="_blank" rel="noreferrer">Direct source</a>
          {" · "}
          <a href={source.recipeUrl} target="_blank" rel="noreferrer">Original recipe</a>
        </p>
        <p>{source.attribution}</p>
        <p>{source.reuseNote}</p>
      </section>
    </article>
  );
}
