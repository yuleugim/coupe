import { memo } from "react";
import type { RecipeMark } from "../lib/recipeMarks";
import type { ToggleRecipeMark } from "./useRecipeMarks";

const buttons: {
  mark: RecipeMark;
  label: string;
  // What a click does, shown as the tooltip when there is only an icon.
  add: string;
  remove: string;
  icon: string;
}[] = [
  {
    mark: "tried",
    label: "Tried",
    add: "Mark as tried",
    remove: "Mark as not tried",
    icon: "M4 12.5 9.5 18 20 6.5",
  },
  {
    mark: "favorite",
    label: "Favorite",
    add: "Add to favorites",
    remove: "Remove from favorites",
    icon: "M12 20.5 4.2 12.7a5 5 0 0 1 7.1-7.1l.7.7.7-.7a5 5 0 0 1 7.1 7.1Z",
  },
];

interface RecipeMarkButtonsProps {
  recipeId: string;
  recipeName: string;
  tried: boolean;
  favorite: boolean;
  disabled: boolean;
  iconsOnly?: boolean;
  onToggle: ToggleRecipeMark;
}

export const RecipeMarkButtons = memo(function RecipeMarkButtons({
  recipeId,
  recipeName,
  tried,
  favorite,
  disabled,
  iconsOnly = false,
  onToggle,
}: RecipeMarkButtonsProps) {
  const values = { tried, favorite };

  return (
    <div className={iconsOnly ? "mark-buttons mark-icons" : "mark-buttons"}>
      {buttons.map(({ mark, label, add, remove, icon }) => (
        // The tooltip is beside the button, because themes cut the button's corners.
        <span key={mark} className="mark-button">
          <button
            className={`toggle-button mark-${mark}`}
            type="button"
            aria-label={`${label}: ${recipeName}`}
            aria-pressed={values[mark]}
            disabled={disabled}
            onClick={() => onToggle(recipeId, mark, !values[mark])}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {iconsOnly && mark === "tried" && <circle cx="12" cy="12" r="9" />}
              <path d={iconsOnly && mark === "tried" ? "M7.8 12.4 10.8 15.4 16.4 9.2" : icon} />
            </svg>
            {!iconsOnly && label}
          </button>
          {iconsOnly && (
            <span className="tooltip" aria-hidden="true">{values[mark] ? remove : add}</span>
          )}
        </span>
      ))}
    </div>
  );
});
