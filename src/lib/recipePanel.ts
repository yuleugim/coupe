import type { MouseEvent } from "react";

// The recipe panel is a step in the browser's history, so Back closes it. The
// address stays that of the list behind it.
export interface PanelState {
  panelRecipe: string;
}

export function getPanelRecipeId(state: unknown): string | undefined {
  return (state as Partial<PanelState> | null)?.panelRecipe;
}

// What a recipe page knows about the list and panel it was opened from.
export interface RecipePageState {
  suggestionsSearch: string;
}

export function getSuggestionsSearch(state: unknown): string | undefined {
  return (state as Partial<RecipePageState> | null)?.suggestionsSearch;
}

// Other clicks on a link open a new tab or window, which is left to the browser.
export function isPlainClick(event: MouseEvent): boolean {
  return (
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
  );
}
