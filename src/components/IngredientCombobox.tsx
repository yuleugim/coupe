import { useMemo, useState, type KeyboardEvent } from "react";
import { toShownName } from "../lib/ingredientNames";
import { filterIngredientOptions, type IngredientOption } from "../lib/recipes";

interface IngredientComboboxProps {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  onSelect: (option: IngredientOption) => void;
  disabled?: boolean;
  disabledValues?: readonly string[];
  // Says why those can't be picked.
  disabledNote?: string;
  // Finds the options for what is typed.
  search?: (query: string) => IngredientOption[];
}

export function IngredientCombobox({
  id,
  value,
  onValueChange,
  onSelect,
  disabled = false,
  disabledValues = [],
  disabledNote = "Already in your bar",
  search = filterIngredientOptions,
}: IngredientComboboxProps) {
  const [open, setOpen] = useState(false);
  const [activeValue, setActiveValue] = useState<string | null>(null);
  const listboxId = `${id}-listbox`;
  const noResultsId = `${id}-no-results`;
  const filteredOptions = useMemo(() => search(value), [search, value]);
  const enabledOptions = filteredOptions.filter(
    (option) => !disabledValues.includes(option.value),
  );
  const activeOption = enabledOptions.find((option) => option.value === activeValue);
  const activeIndex = activeOption ? filteredOptions.indexOf(activeOption) : -1;
  const activeDescendant =
    open && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined;

  function firstEnabledOption(query: string): IngredientOption | undefined {
    return search(query).find(
      (option) => !disabledValues.includes(option.value),
    );
  }

  function selectOption(option: IngredientOption) {
    if (disabledValues.includes(option.value)) return;
    onSelect(option);
    setOpen(false);
    setActiveValue(null);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (enabledOptions.length === 0) {
        setActiveValue(null);
        return;
      }

      const direction = event.key === "ArrowDown" ? 1 : -1;
      const currentIndex = enabledOptions.findIndex(
        (option) => option.value === activeValue,
      );
      const nextIndex =
        currentIndex === -1
          ? direction === 1
            ? 0
            : enabledOptions.length - 1
          : (currentIndex + direction + enabledOptions.length) % enabledOptions.length;
      setActiveValue(enabledOptions[nextIndex].value);
      return;
    }

    if (event.key === "Enter" && open) {
      // Picking adds it right away, so Enter needs something typed or chosen first.
      const option = activeOption ?? (value.trim() ? enabledOptions[0] : undefined);
      if (option) {
        event.preventDefault();
        selectOption(option);
      }
      return;
    }

    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      setActiveValue(null);
    }
  }

  return (
    <div className="ingredient-combobox">
      <input
        id={id}
        role="combobox"
        value={value}
        onChange={(event) => {
          const nextValue = event.target.value;
          onValueChange(nextValue);
          setActiveValue(nextValue.trim() ? (firstEnabledOption(nextValue)?.value ?? null) : null);
          setOpen(true);
        }}
        onFocus={() => {
          setActiveValue(value.trim() ? (firstEnabledOption(value)?.value ?? null) : null);
          setOpen(true);
        }}
        onBlur={() => {
          setOpen(false);
          setActiveValue(null);
        }}
        onKeyDown={handleKeyDown}
        placeholder="Search ingredients…"
        autoComplete="off"
        disabled={disabled}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={activeDescendant}
        aria-describedby={open && filteredOptions.length === 0 ? noResultsId : undefined}
      />

      {open && (
        <div className="ingredient-combobox-popup">
          <ul
            id={listboxId}
            className="ingredient-combobox-listbox"
            role="listbox"
            aria-label="Ingredient options"
          >
            {filteredOptions.map((option, index) => {
              const optionDisabled = disabledValues.includes(option.value);
              const isActive = option.value === activeValue;
              return (
                <li
                  id={`${id}-option-${index}`}
                  key={option.value}
                  className={`ingredient-combobox-option${isActive ? " is-active" : ""}`}
                  role="option"
                  aria-selected={isActive}
                  aria-disabled={optionDisabled}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectOption(option)}
                >
                  {toShownName(option.label)}
                  {optionDisabled && (
                    <span className="ingredient-combobox-option-note">
                      {disabledNote}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {filteredOptions.length === 0 && (
            <p id={noResultsId} className="ingredient-combobox-no-results" role="status">
              No ingredients found
            </p>
          )}
        </div>
      )}
    </div>
  );
}
