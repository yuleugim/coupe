import { useEffect, useRef, useState, type RefObject } from "react";
import { findFilterOptions, type IngredientFilters } from "../lib/ingredientFilters";
import { tastingNoteNames } from "../lib/recipes";
import { noFilters, type SuggestionFilters } from "../lib/suggestions";
import { IngredientCombobox } from "./IngredientCombobox";
import { useDropdown } from "./useDropdown";

interface FilterOption {
  name: string;
  on: boolean;
  // Needs to know what someone tried and likes.
  usesMarks?: boolean;
  isNote?: boolean;
  // Chosen in its own list instead of with a checkbox that is always there.
  isIngredient?: boolean;
  // What changes when it is switched.
  change: Partial<SuggestionFilters>;
}

const withoutName = (names: string[], removed: string) => names.filter((name) => name !== removed);

function getOptions({
  readyOnly,
  favoritesOnly,
  untriedOnly,
  notes,
  mustInclude,
  leaveOut,
}: SuggestionFilters): FilterOption[] {
  return [
    { name: "Ready to make", on: readyOnly, change: { readyOnly: !readyOnly } },
    { name: "Favorites", on: favoritesOnly, usesMarks: true, change: { favoritesOnly: !favoritesOnly } },
    { name: "Not tried", on: untriedOnly, usesMarks: true, change: { untriedOnly: !untriedOnly } },
    ...tastingNoteNames.map((name) => ({
      name,
      on: notes.includes(name),
      isNote: true,
      change: { notes: tastingNoteNames.filter((note) => notes.includes(note) !== (note === name)) },
    })),
    ...mustInclude.map((name) => ({
      name: `With ${name}`,
      on: true,
      isIngredient: true,
      change: { mustInclude: withoutName(mustInclude, name) },
    })),
    ...leaveOut.map((name) => ({
      name: `Without ${name}`,
      on: true,
      isIngredient: true,
      change: { leaveOut: withoutName(leaveOut, name) },
    })),
  ];
}

interface IngredientFilterProps {
  id: string;
  label: string;
  list: keyof IngredientFilters;
  filters: SuggestionFilters;
  onChange: (change: Partial<SuggestionFilters>) => void;
}

// Adds an ingredient as soon as it is picked, and lists the picked ones below.
function IngredientFilter({ id, label, list, filters, onChange }: IngredientFilterProps) {
  const [input, setInput] = useState("");
  const group = useRef<HTMLDivElement>(null);
  const picked = filters[list];

  return (
    <div className="filter-ingredient" role="group" aria-label={label} tabIndex={-1} ref={group}>
      <label htmlFor={id}>{label}</label>
      <IngredientCombobox
        id={id}
        value={input}
        onValueChange={setInput}
        onSelect={({ value }) => {
          setInput("");
          onChange({ [list]: [...picked, value] });
        }}
        search={findFilterOptions}
        disabledValues={[...filters.mustInclude, ...filters.leaveOut]}
        disabledNote="Already picked"
      />
      {picked.length > 0 && (
        <div className="filter-choices">
          {picked.map((name) => (
            <label key={name} className="filter-choice">
              <input
                type="checkbox"
                checked
                onChange={() => {
                  onChange({ [list]: withoutName(picked, name) });
                  // The checkbox goes away, which would lose the keyboard's place.
                  group.current?.focus();
                }}
              />
              {name}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

interface FilterMenuProps {
  filters: SuggestionFilters;
  marksReady: boolean;
  dropdown: ReturnType<typeof useDropdown>;
  onChange: (change: Partial<SuggestionFilters>) => void;
}

// Looks like the Sort by list next to it, but stays open to pick several.
export function FilterMenu({ filters, marksReady, dropdown, onChange }: FilterMenuProps) {
  const { open, setOpen, container, button } = dropdown;
  const menu = useRef<HTMLDivElement>(null);
  const options = getOptions(filters);
  const pickedCount = options.filter(({ on }) => on).length;

  // The menu can start near the bottom of the screen.
  useEffect(() => {
    if (open) menu.current?.scrollIntoView?.({ block: "nearest" });
  }, [open]);

  function choices(shown: FilterOption[]) {
    return (
      <div className="filter-choices">
        {shown.map(({ name, on, usesMarks, isNote, change }) => (
          <label key={name} className="filter-choice" data-note={isNote ? name : undefined}>
            <input
              type="checkbox"
              checked={on}
              disabled={usesMarks && !marksReady}
              onChange={() => onChange(change)}
            />
            {name}
          </label>
        ))}
      </div>
    );
  }

  return (
    <div className="field filter-field" ref={container}>
      <span id="filters-label" className="field-label">Filters</span>
      <button
        ref={button}
        className="filter-menu-button"
        type="button"
        aria-labelledby="filters-label filters-value"
        aria-expanded={open}
        aria-controls={open ? "filter-menu" : undefined}
        onClick={() => setOpen(!open)}
      >
        <span id="filters-value">{pickedCount === 0 ? "None" : `${pickedCount} picked`}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div id="filter-menu" className="filter-menu" ref={menu}>
          <fieldset>
            <legend>Show only</legend>
            {choices(options.filter(({ isNote, isIngredient }) => !isNote && !isIngredient))}
          </fieldset>
          <fieldset aria-describedby="filter-ingredients-help">
            <legend>Ingredients</legend>
            <p id="filter-ingredients-help">Pick exact ones, or a group such as “any rum”.</p>
            <IngredientFilter
              id="filter-with"
              label="Must include"
              list="mustInclude"
              filters={filters}
              onChange={onChange}
            />
            <IngredientFilter
              id="filter-without"
              label="Leave out"
              list="leaveOut"
              filters={filters}
              onChange={onChange}
            />
          </fieldset>
          <fieldset aria-describedby="filter-notes-help">
            <legend>Tasting notes</legend>
            <p id="filter-notes-help">Shows cocktails that have every note you pick.</p>
            {choices(options.filter(({ isNote }) => isNote))}
          </fieldset>
          <button
            className="button"
            type="button"
            onClick={() => {
              setOpen(false);
              button.current?.focus();
            }}
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
}

interface PickedFiltersProps {
  filters: SuggestionFilters;
  // Gets the focus, because the button that was clicked goes away.
  menuButton: RefObject<HTMLButtonElement | null>;
  // Off when the page has its own button to clear them.
  canClear: boolean;
  onChange: (change: Partial<SuggestionFilters>) => void;
}

// The filters that are on, which the closed menu only counts.
export function PickedFilters({ filters, menuButton, canClear, onChange }: PickedFiltersProps) {
  const picked = getOptions(filters).filter(({ on }) => on);
  if (picked.length === 0) return null;

  function change(changes: Partial<SuggestionFilters>) {
    onChange(changes);
    menuButton.current?.focus();
  }

  return (
    <div className="picked-filters" role="group" aria-label="Filters that are on">
      {picked.map(({ name, change: remove }) => (
        <button
          key={name}
          className="toggle-button picked-filter"
          type="button"
          aria-label={`Remove filter: ${name}`}
          onClick={() => change(remove)}
        >
          {name}
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      ))}
      {canClear && (
        <button className="button button-link" type="button" onClick={() => change(noFilters)}>
          Clear filters
        </button>
      )}
    </div>
  );
}
