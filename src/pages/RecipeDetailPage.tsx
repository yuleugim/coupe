import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { OwnNotes } from "../components/OwnNotes";
import { RecipeArticle } from "../components/RecipeArticle";
import { RecipeMarkButtons } from "../components/RecipeMarkButtons";
import { SimilarDrinks } from "../components/SimilarDrinks";
import { MissingIngredients } from "../components/ShoppingList";
import { useBar } from "../components/useBar";
import { usePageTitle } from "../components/usePageTitle";
import { useRecipeMarks } from "../components/useRecipeMarks";
import { notFoundPage, recipePage } from "../lib/pages";
import { getOpenedFrom, isPlainClick } from "../lib/recipePanel";
import { getRecipeById, type Cocktail } from "../lib/recipes";

export function RecipeDetailPage() {
  const { recipeId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { marks, ready: marksReady, readOnly, error: marksError, noteStates, setMark } = useRecipeMarks();
  const bar = useBar();
  const openedFrom = getOpenedFrom(location.state);
  const { path: backPath, name: backName } = openedFrom ?? {
    path: "/suggestions",
    name: "suggestions",
  };
  const recipe = getRecipeById(recipeId);
  usePageTitle((recipe ? recipePage(recipe) : notFoundPage).title);

  if (!recipe) {
    return (
      <section className="empty-state">
        <h1>Recipe not found</h1>
        <p>The requested cocktail is not in the Coupe catalog.</p>
        <Link to={backPath}>Back to {backName}</Link>
      </section>
    );
  }

  function markButtons({ id, name }: Cocktail, iconsOnly = false) {
    return (
      <RecipeMarkButtons
        recipeId={id}
        recipeName={name}
        tried={marks.get(id)?.tried ?? false}
        favorite={marks.get(id)?.favorite ?? false}
        disabled={!marksReady || readOnly}
        iconsOnly={iconsOnly}
        onToggle={setMark}
      />
    );
  }

  return (
    <RecipeArticle
      recipe={recipe}
      bar={bar}
      backLink={
        <Link
          to={backPath}
          className="back-link"
          onClick={(event) => {
            if (!openedFrom || !isPlainClick(event)) return;
            // Past the panel that opened this page, to the page as it was left.
            event.preventDefault();
            navigate(-openedFrom.steps);
          }}
        >
          ← Back to {backName}
        </Link>
      }
      markButtons={markButtons(recipe)}
      ownNotes={
        <OwnNotes
          key={recipe.id}
          recipeId={recipe.id}
          marks={marks.get(recipe.id)}
          ready={marksReady}
          noteState={noteStates.get(recipe.id)}
          onChange={setMark}
        />
      }
      missing={<MissingIngredients recipe={recipe} bar={bar} />}
      error={marksError}
      similar={
        <SimilarDrinks
          recipe={recipe}
          bar={bar}
          openedFrom={openedFrom}
          markButtons={(similar) => markButtons(similar, true)}
        />
      }
    />
  );
}
