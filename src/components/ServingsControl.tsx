import { useRef, useState } from "react";
import { countServings, maxServings, type RecipeSize } from "../lib/servings";

interface ServingsControlProps {
  size: RecipeSize;
  servings: number;
  onChange: (servings: number) => void;
}

// Sits next to the ingredients heading: two buttons, and a number to type over.
export function ServingsControl({ size, servings, onChange }: ServingsControlProps) {
  // What is typed, until it is a number of servings.
  const [draft, setDraft] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const plural = size.counts === "batch" ? "batches" : "servings";
  const changed = servings !== size.servings;

  function change(value: number) {
    setDraft(null);
    onChange(Math.min(Math.max(value, 1), maxServings));
  }

  function step(by: number, label: string, path: string) {
    const atEnd = servings + by < 1 || servings + by > maxServings;
    return (
      // Not disabled at the end, because that would drop the keyboard's focus.
      <button type="button" aria-label={label} aria-disabled={atEnd} onClick={() => change(servings + by)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
      </button>
    );
  }

  return (
    <div className="servings">
      <label htmlFor="servings">{size.counts === "batch" ? "Batches" : "Servings"}</label>
      <div className="servings-stepper">
        {step(-1, `Fewer ${plural}`, "M6 12h12")}
        <input
          id="servings"
          ref={input}
          type="number"
          inputMode="numeric"
          min={1}
          max={maxServings}
          value={draft ?? servings}
          onChange={({ target }) => {
            const typed = Number(target.value);
            if (Number.isInteger(typed) && typed >= 1) change(typed);
            else setDraft(target.value);
          }}
          onBlur={() => setDraft(null)}
          // Scrolling the page would change the number.
          onWheel={({ currentTarget }) => currentTarget.blur()}
        />
        {step(1, `More ${plural}`, "M6 12h12M12 6v12")}
      </div>
      {/* On a line below, so the buttons stay under the finger when it appears. */}
      {changed && (
        <button
          className="button button-link servings-reset"
          type="button"
          onClick={() => {
            change(size.servings);
            // This button goes away.
            input.current?.focus();
          }}
        >
          Reset to {size.servings}
        </button>
      )}
      <span className="visually-hidden" role="status">
        {changed && `Amounts for ${countServings(servings, size.counts)}`}
      </span>
    </div>
  );
}
