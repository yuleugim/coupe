import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getMixing, type MixingState } from "../lib/recipePanel";
import type { Cocktail, CocktailIngredient } from "../lib/recipes";
import { useScreenAwake } from "./useScreenAwake";

interface MixingProps {
  recipe: Cocktail;
  servings: number;
  // After a reload, the servings come back from the browser's history.
  onRestoreServings: (servings: number) => void;
  // As the recipe shows them, for the chosen servings and measurements.
  ingredients: { ingredient: CocktailIngredient; shown: { amount: string; note: string | null } }[];
  details: { label: string; value: ReactNode }[];
  // What to say about the amounts in a step, if anything.
  stepNote: (step: string) => string | null;
}

// The button that opens the mixing view, and the view while it is open. It is a
// step in the browser's history, like the panels, so Back closes it. The step it
// is at is kept there too, because phones reload pages that were in the background.
export function Mixing({ servings, onRestoreServings, ...shown }: MixingProps) {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const mixing = getMixing(state);

  useLayoutEffect(() => {
    if (mixing) onRestoreServings(mixing.servings);
    // Only what was open from the start. Later, the recipe has the right number.
  }, []);

  function show(step: number, replace: boolean) {
    navigate(
      { pathname, search },
      { replace, state: { ...state, mixing: { step, servings } } satisfies MixingState },
    );
  }

  return (
    <>
      <button className="button" type="button" aria-haspopup="dialog" onClick={() => show(0, false)}>
        Start mixing
      </button>
      {mixing && <MixingView {...shown} step={mixing.step} onStep={(step) => show(step, true)} />}
    </>
  );
}

interface MixingViewProps extends Omit<MixingProps, "servings" | "onRestoreServings"> {
  step: number;
  onStep: (step: number) => void;
}

// One step at a time, large enough to read from the counter, with the amounts
// below it, because most steps only say "all of the ingredients".
function MixingView({ recipe, ingredients, details, stepNote, step, onStep }: MixingViewProps) {
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const awake = useScreenAwake();
  const { steps } = recipe;
  const current = Math.min(step, steps.length - 1);
  const text = steps[current]!;
  const note = stepNote(text);
  const isLast = current === steps.length - 1;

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

  useEffect(() => {
    body.current!.scrollTop = 0;
  }, [current]);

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

      <div className="mixing-body" ref={body}>
        <div aria-live="polite">
          {steps.length > 1 && <p className="eyebrow">Step {current + 1} of {steps.length}</p>}
          {/* A few steps are whole paragraphs, which would need scrolling. */}
          <p className={text.length > 180 ? "mixing-step mixing-step-long" : "mixing-step"}>{text}</p>
          {note && <p className="steps-note">{note}</p>}
        </div>

        <ul className="mixing-ingredients" aria-label="Ingredients">
          {ingredients.map(({ ingredient, shown }, index) => (
            <li key={index}>
              <span>{shown.amount}</span>
              <div>
                <strong>{ingredient.name}</strong>
                {ingredient.variant && <p>Recipe specifies {ingredient.variant}</p>}
                {ingredient.optional && <p>Optional</p>}
                {shown.note && <p>{shown.note}</p>}
              </div>
            </li>
          ))}
        </ul>

        {details.length > 0 && (
          <div className="mixing-details">
            {details.map(({ label, value }) => (
              <p key={label}><strong>{label}:</strong> {value}</p>
            ))}
          </div>
        )}
        {!awake && (
          <p className="steps-note" role="status">
            Your screen may turn off, because this browser isn't letting Coupe keep it on.
          </p>
        )}
      </div>

      <footer className="mixing-footer">
        {steps.length > 1 && (
          // Not disabled at the start, because that would drop the keyboard's focus.
          <button
            className="button button-secondary"
            type="button"
            aria-disabled={current === 0}
            onClick={() => current > 0 && onStep(current - 1)}
          >
            Back
          </button>
        )}
        <button
          className="button"
          type="button"
          onClick={() => (isLast ? dialog.current?.close() : onStep(current + 1))}
        >
          {isLast ? "Done" : "Next"}
        </button>
      </footer>
    </dialog>
  );
}
