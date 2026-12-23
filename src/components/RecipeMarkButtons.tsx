import { memo } from "react";
import type { RecipeMark } from "../lib/recipeMarks";
import type { ToggleRecipeMark } from "./useRecipeMarks";

const buttons: { mark: RecipeMark; label: string; icon: string }[] = [
  { mark: "tried", label: "Tried", icon: "M4 12.5 9.5 18 20 6.5" },
  {
    mark: "favorite",
    label: "Favorite",
    icon: "M12 20.5 4.2 12.7a5 5 0 0 1 7.1-7.1l.7.7.7-.7a5 5 0 0 1 7.1 7.1Z",
  },
];

interface RecipeMarkButtonsProps {
  recipeId: string;
  recipeName: string;
  tried: boolean;
  favorite: boolean;
  disabled: boolean;
  onToggle: ToggleRecipeMark;
}

export const RecipeMarkButtons = memo(function RecipeMarkButtons({
  recipeId,
  recipeName,
  tried,
  favorite,
  disabled,
  onToggle,
}: RecipeMarkButtonsProps) {
  const values = { tried, favorite };

  return (
    <div className="mark-buttons">
      {buttons.map(({ mark, label, icon }) => (
        <button
          key={mark}
          className={`toggle-button mark-${mark}`}
          type="button"
          aria-label={`${label}: ${recipeName}`}
          aria-pressed={values[mark]}
          disabled={disabled}
          onClick={() => onToggle(recipeId, mark, !values[mark])}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={icon} />
          </svg>
          {label}
        </button>
      ))}
    </div>
  );
});
