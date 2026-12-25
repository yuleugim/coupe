import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getMixing, type MixingState } from "../lib/recipePanel";
import type { Cocktail, CocktailIngredient } from "../lib/recipes";
import { IngredientName } from "./IngredientName";
import { useScreenAwake } from "./useScreenAwake";

interface MixingViewProps {
  recipe: Cocktail;
  // As the recipe shows them, for the chosen servings and measurements.
  ingredients: { ingredient: CocktailIngredient; shown: { amount: string; note: string | null } }[];
  // Such as the glass and the garnish.
  details: { label: string; value: ReactNode }[];
  stepsNote: string | null;
}

interface MixingProps extends MixingViewProps {
  servings: number;
  // After a reload, the servings come back from the browser's history.
  onRestoreServings: (servings: number) => void;
}

// The button that opens the mixing view, and the view while it is open. It is a
// step in the browser's history, like the panels, so Back closes it. The servings
// are kept there too, because phones reload pages that were in the background.
export function Mixing({ servings, onRestoreServings, ...shown }: MixingProps) {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const mixing = getMixing(state);

  useLayoutEffect(() => {
    if (mixing) onRestoreServings(mixing.servings);
    // Only what was open from the start. Later, the recipe has the right number.
  }, []);

  return (
    <>
      <button
        className="button"
        type="button"
        aria-haspopup="dialog"
        onClick={() =>
          navigate(
            { pathname, search },
            { state: { ...state, mixing: { servings } } satisfies MixingState },
          )
        }
      >
        Start mixing
      </button>
      {mixing && <MixingView {...shown} />}
    </>
  );
}

// The recipe on one page, in the order it is needed and large enough to read
// from the counter.
function MixingView({ recipe, ingredients, details, stepsNote }: MixingViewProps) {
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const awake = useScreenAwake();

  // As in SidePanel: closing steps back in the history, which removes the view.
  useLayoutEffect(() => {
    const element = dialog.current!;
    const goBack = () => navigate(-1);
    element.showModal();
    element.addEventListener("close", goBack);
    return () => {
      element.removeEventListener("close", goBack);
      element.close();
    };
  }, []);

  return (
    <dialog ref={dialog} className="mixing-view" aria-labelledby="mixing-title">
      <header className="mixing-header">
        <h2 id="mixing-title">{recipe.name}</h2>
        <button
          className="button button-secondary icon-button"
          type="button"
          aria-label="Close mixing view"
          title="Close"
          onClick={() => dialog.current?.close()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </header>

      <div className="mixing-body">
        {!awake && (
          <p className="steps-note" role="status">
            Your screen may turn off, because this browser isn't letting Coupe keep it on.
          </p>
        )}
        <section>
          <h3>Ingredients</h3>
          <ul className="mixing-ingredients">
            {ingredients.map(({ ingredient, shown }, index) => (
              <li key={index}>
                <span>{shown.amount}</span>
                <div>
                  <IngredientName ingredient={ingredient} />
                  {ingredient.variant && <p>Recipe specifies {ingredient.variant}</p>}
                  {shown.note && <p>{shown.note}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
        {details.map(({ label, value }) => (
          <section key={label}>
            <h3>{label}</h3>
            <p>{value}</p>
          </section>
        ))}
        <section>
          <h3>Steps</h3>
          <ol className="mixing-steps">
            {recipe.steps.map((step, index) => <li key={index}>{step}</li>)}
          </ol>
          {stepsNote && <p className="steps-note">{stepsNote}</p>}
        </section>
      </div>
    </dialog>
  );
}
