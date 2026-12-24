import { useEffect, useRef, type RefObject } from "react";
import { tastingNoteNames } from "../lib/recipes";
import { noFilters, type SuggestionFilters } from "../lib/suggestions";
import { useDropdown } from "./useDropdown";

interface FilterOption {
  name: string;
  on: boolean;
  // Needs to know what someone tried and likes.
  usesMarks?: boolean;
  isNote?: boolean;
  // What changes when it is switched.
  change: Partial<SuggestionFilters>;
}

function getOptions({ readyOnly, favoritesOnly, untriedOnly, notes }: SuggestionFilters): FilterOption[] {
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
  ];
}

interface FilterMenuProps {
  filters: SuggestionFilters;
  marksReady: boolean;
  foundCount: number;
  dropdown: ReturnType<typeof useDropdown>;
  onChange: (change: Partial<SuggestionFilters>) => void;
}

// Looks like the Sort by list next to it, but stays open to pick several.
export function FilterMenu({ filters, marksReady, foundCount, dropdown, onChange }: FilterMenuProps) {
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
            {choices(options.filter(({ isNote }) => !isNote))}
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
            Show {foundCount} {foundCount === 1 ? "cocktail" : "cocktails"}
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
