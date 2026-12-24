import type { NextIngredient } from "../lib/nextIngredients";
import { MakeYourOwn } from "./MakeYourOwn";

const suggestedCount = 3;

// The ingredients that would make the most new cocktails possible. Choosing one
// shows those cocktails in the list; it doesn't add anything to the bar.
export function NextIngredients({ ingredients, selected, onSelect }: {
  ingredients: NextIngredient[];
  selected: NextIngredient | undefined;
  onSelect: (value: string | null) => void;
}) {
  if (ingredients.length === 0) return null;
  const suggested = ingredients.slice(0, suggestedCount);
  // Still shown when the bar changed and others now come first.
  if (selected && !suggested.includes(selected)) suggested.push(selected);

  return (
    <section className="next-ingredients" aria-labelledby="next-ingredients-title">
      <h2 id="next-ingredients-title">What to get next</h2>
      <div className="filter-buttons">
        {suggested.map((ingredient) => (
          <button
            key={ingredient.value}
            className="toggle-button"
            type="button"
            aria-pressed={ingredient === selected}
            onClick={() => onSelect(ingredient === selected ? null : ingredient.value)}
          >
            {ingredient.label} <span>{ingredient.recipeIds.size} more</span>
          </button>
        ))}
      </div>
      {selected && (
        <div className="next-ingredients-note">
          <p>
            Showing what you could also make with {selected.label}. It isn't in your bar yet.
          </p>
          <MakeYourOwn ingredient={{ name: selected.label, normalizedName: selected.value }} />
        </div>
      )}
    </section>
  );
}
