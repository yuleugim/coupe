import type { RecipeMatch } from "../lib/matching";
import type { Cocktail } from "../lib/recipes";

// Opens a random cocktail from the list, one that is ready to make if there is any.
export function PickButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button
      className="button button-secondary pick-button"
      type="button"
      aria-haspopup="dialog"
      disabled={disabled}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 4h16v16H4Z" />
        <path
          d="M8.5 8.5v.01M15.5 8.5v.01M12 12v.01M8.5 15.5v.01M15.5 15.5v.01"
          strokeWidth="2.8"
        />
      </svg>
      Pick for me
    </button>
  );
}

export function PickAnotherButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="button button-secondary pick-another" type="button" onClick={onClick}>
      Pick another
    </button>
  );
}

interface PickNoteProps {
  recipe: Cocktail;
  // What it was picked from.
  matches: RecipeMatch[];
  barIsEmpty: boolean;
}

// Why the picked cocktail can't be made now, when nothing in the list can.
export function PickNote({ recipe, matches, barIsEmpty }: PickNoteProps) {
  return (
    <>
      {/* The panel stays open for the next one, which screen readers wouldn't notice. */}
      <p className="visually-hidden" role="status">{recipe.name}</p>
      {!matches.some(({ ready }) => ready) && (
        <p className="message">
          {barIsEmpty
            ? "Your bar is empty, so this can be any cocktail. Add what you have at home to get one you can make now."
            : "Nothing in the list is ready to make, so this one needs something you don't have yet."}
        </p>
      )}
    </>
  );
}
