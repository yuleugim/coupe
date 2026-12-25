import { useState, type FormEvent } from "react";
import { toCanonicalName } from "../lib/matching";
import type { IngredientOption } from "../lib/recipes";
import { IngredientCombobox } from "./IngredientCombobox";
import type { Bar } from "./useBar";

export function AddIngredientForm({ bar }: { bar: Bar }) {
  const [input, setInput] = useState("");
  const [selected, setSelected] = useState<IngredientOption | null>(null);
  const savedNames = bar.ingredients.map(({ normalized_name }) => toCanonicalName(normalized_name));
  const isDuplicate = selected !== null && savedNames.includes(selected.value);
  const disabled = bar.loading || bar.locked;

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || isDuplicate || disabled) return;
    if (await bar.add(selected)) {
      setInput("");
      setSelected(null);
    }
  }

  return (
    <>
      <form className="form-stack add-ingredient-form" onSubmit={handleAdd}>
        <label htmlFor="ingredient-name">Add an ingredient</label>
        <div className="form-row">
          <IngredientCombobox
            id="ingredient-name"
            value={input}
            selectedValue={selected?.value ?? null}
            onValueChange={(value) => {
              setInput(value);
              setSelected(null);
            }}
            onSelect={(option) => {
              setInput(option.label);
              setSelected(option);
            }}
            disabledValues={savedNames}
          />
          <button
            className="button"
            type="submit"
            disabled={disabled || !selected || isDuplicate}
          >
            {bar.saving ? "Saving…" : "Add"}
          </button>
        </div>
      </form>

      {isDuplicate && (
        <p className="message message-warning" role="alert">
          That ingredient is already in your bar.
        </p>
      )}
    </>
  );
}

export function BarIngredientList({ bar, compact = false }: { bar: Bar; compact?: boolean }) {
  return (
    <ul
      className={compact ? "ingredient-list ingredient-list-compact" : "ingredient-list"}
      aria-label="Your bar ingredients"
    >
      {bar.ingredients.map((ingredient) => (
        <li key={ingredient.id}>
          <span>{ingredient.name}</span>
          <button
            className="button button-small button-secondary"
            type="button"
            onClick={() => void bar.remove(ingredient.id)}
            disabled={bar.locked}
            aria-label={`Remove ${ingredient.name}`}
          >
            {compact ? "×" : "Remove"}
          </button>
        </li>
      ))}
    </ul>
  );
}
