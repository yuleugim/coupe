import { useEffect, useRef, useState } from "react";
import { toShownName } from "../lib/ingredientNames";
import { toCanonicalName } from "../lib/matching";
import { ingredientOptions, type IngredientOption } from "../lib/recipes";
import { IngredientCombobox } from "./IngredientCombobox";
import type { Bar } from "./useBar";
import { useReadOnly } from "./useReadOnly";

const savedNamesOf = (bar: Bar) =>
  bar.ingredients.map(({ normalized_name }) => toCanonicalName(normalized_name));

// Adds an ingredient as soon as it is picked.
export function AddIngredientForm({ bar }: { bar: Bar }) {
  const [input, setInput] = useState("");
  const [added, setAdded] = useState<string | null>(null);
  const readOnly = useReadOnly();
  // Picked, but not saved yet: one after the other, and only once the bar has loaded.
  const [waiting, setWaiting] = useState<IngredientOption[]>([]);

  function add(option: IngredientOption) {
    setInput("");
    setAdded(null);
    setWaiting((options) => [...options, option]);
  }

  useEffect(() => {
    const [option, ...others] = waiting;
    if (!option || bar.loading || bar.locked) return;
    setWaiting(others);
    void bar.add(option).then((saved) => {
      if (saved) setAdded(option.label);
      // Still there to try again, unless something else was typed meanwhile.
      else setInput((typed) => typed || toShownName(option.label));
    });
  }, [waiting, bar.loading, bar.locked]);

  return (
    <form className="form-stack" onSubmit={(event) => event.preventDefault()}>
      <label htmlFor="ingredient-name">Add an ingredient</label>
      <IngredientCombobox
        id="ingredient-name"
        value={input}
        onValueChange={setInput}
        onSelect={add}
        disabled={readOnly}
        disabledValues={[...savedNamesOf(bar), ...waiting.map(({ value }) => value)]}
      />
      <p className="visually-hidden" role="status">
        {added && `Added ${toShownName(added)} to your bar`}
      </p>
    </form>
  );
}

const commonNames = ["gin", "vodka", "light rum", "bourbon whiskey", "tequila blanco", "sweet vermouth"];
export const commonIngredients = commonNames.map(
  (name) => ingredientOptions.find(({ value }) => value === name)!,
);

// Bottles many people have, to tap instead of searching for each.
export function CommonIngredients({ bar }: { bar: Bar }) {
  const list = useRef<HTMLUListElement>(null);
  const nextFocus = useRef<number | null>(null);
  // The button that was tapped goes away, which would lose the keyboard's place.
  useEffect(() => {
    if (nextFocus.current === null || bar.locked) return;
    const buttons = list.current?.querySelectorAll("button");
    buttons?.[Math.min(nextFocus.current, buttons.length - 1)]?.focus({ preventScroll: true });
    nextFocus.current = null;
  });
  const savedNames = savedNamesOf(bar);
  const offered = commonIngredients.filter(({ value }) => !savedNames.includes(value));
  if (offered.length === 0) return null;

  async function add(option: IngredientOption, index: number) {
    if (await bar.add(option)) nextFocus.current = index;
  }

  return (
    <div className="common-ingredients">
      <p id="common-ingredients-label">Or tap what you have:</p>
      <ul ref={list} aria-labelledby="common-ingredients-label">
        {offered.map((option, index) => (
          <li key={option.value}>
            <button
              type="button"
              aria-label={`Add ${toShownName(option.label)}`}
              disabled={bar.locked}
              onClick={() => void add(option, index)}
            >
              + {toShownName(option.label)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BarIngredientList({ bar, compact = false }: { bar: Bar; compact?: boolean }) {
  return (
    <ul
      className={compact ? "ingredient-list ingredient-list-compact" : "ingredient-list"}
      aria-label="Your bar ingredients"
    >
      {bar.ingredients.map(({ id, name }) => (
        <li key={id}>
          <span>{toShownName(name)}</span>
          <button
            className="button button-small button-secondary"
            type="button"
            onClick={() => void bar.remove(id)}
            disabled={bar.locked}
            aria-label={`Remove ${toShownName(name)}`}
          >
            {compact ? "×" : "Remove"}
          </button>
        </li>
      ))}
    </ul>
  );
}
