import { Link, useLocation, useParams } from "react-router-dom";
import { RecipeArticle } from "../components/RecipeArticle";
import { RecipeMarkButtons } from "../components/RecipeMarkButtons";
import { usePageTitle } from "../components/usePageTitle";
import { useRecipeMarks } from "../components/useRecipeMarks";
import { notFoundPage, recipePage } from "../lib/pages";
import { getRecipeById } from "../lib/recipes";

interface RecipeLocationState {
  suggestionsSearch?: string;
}

export function RecipeDetailPage() {
  const { recipeId } = useParams();
  const location = useLocation();
  const { marks, ready: marksReady, error: marksError, setMark } = useRecipeMarks();
  const search = (location.state as RecipeLocationState | null)?.suggestionsSearch ?? "";
  const suggestionsPath = `/suggestions${search}`;
  const recipe = getRecipeById(recipeId);
  usePageTitle((recipe ? recipePage(recipe) : notFoundPage).title);

  if (!recipe) {
    return (
      <section className="empty-state">
        <h1>Recipe not found</h1>
        <p>The requested cocktail is not in the Coupe catalog.</p>
        <Link to={suggestionsPath}>Back to suggestions</Link>
      </section>
    );
  }

  return (
    <RecipeArticle
      recipe={recipe}
      backLink={<Link to={suggestionsPath} className="back-link">← Back to suggestions</Link>}
      markButtons={
        <RecipeMarkButtons
          recipeId={recipe.id}
          recipeName={recipe.name}
          tried={marks.get(recipe.id)?.tried ?? false}
          favorite={marks.get(recipe.id)?.favorite ?? false}
          disabled={!marksReady}
          onToggle={setMark}
        />
      }
      error={marksError}
    />
  );
}
