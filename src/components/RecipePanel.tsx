import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { RecipePageState } from "../lib/recipePanel";
import type { Cocktail } from "../lib/recipes";
import { RecipeBasics } from "./RecipeBasics";
import { TastingNotes } from "./TastingNotes";

interface RecipePanelProps {
  recipe: Cocktail;
  suggestionsSearch: string;
  markButtons: ReactNode;
  error: string | null;
}

// Shows a recipe over the suggestions. Credits and sources are on the full page.
export function RecipePanel({ recipe, suggestionsSearch, markButtons, error }: RecipePanelProps) {
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);

  // The browser keeps focus inside, closes on Escape, and returns focus to the
  // card. Closing steps back in the history, which then removes the panel.
  useLayoutEffect(() => {
    const element = dialog.current!;
    const goBack = () => navigate(-1);
    element.showModal();
    element.addEventListener("close", goBack);
    return () => {
      element.removeEventListener("close", goBack);
      element.close();
    };
    // `navigate` changes with the address, which must not reopen the panel.
  }, []);

  // The panel's content covers the dialog, so only the area around it counts.
  // Pressing must start there too, so selecting text past the edge is safe.
  const isOutside = (event: MouseEvent) => event.target === dialog.current;

  return (
    <dialog
      ref={dialog}
      className="recipe-panel"
      aria-labelledby="panel-title"
      onMouseDown={(event) => {
        pressedOutside.current = isOutside(event);
      }}
      onClick={(event) => {
        if (pressedOutside.current && isOutside(event)) dialog.current?.close();
      }}
    >
      <div className="recipe-panel-content">
        <header className="recipe-panel-header">
          <h2 id="panel-title">{recipe.name}</h2>
          <button
            className="button button-secondary icon-button"
            type="button"
            aria-label="Close recipe"
            title="Close"
            onClick={() => dialog.current?.close()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        <div className="recipe-panel-body">
          <TastingNotes notes={recipe.tastingNotes} />
          {recipe.tags.length > 0 && <p className="tag-list">{recipe.tags.join(" · ")}</p>}
          {markButtons}
          {error && <p className="message message-error" role="alert">{error}</p>}
          <RecipeBasics recipe={recipe} heading="h3" />
        </div>
        <footer className="recipe-panel-footer">
          <Link
            className="button button-secondary"
            to={`/recipes/${recipe.id}`}
            state={{ suggestionsSearch } satisfies RecipePageState}
          >
            Full recipe and credits
          </Link>
        </footer>
      </div>
    </dialog>
  );
}
