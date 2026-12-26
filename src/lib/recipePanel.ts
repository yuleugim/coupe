import type { MouseEvent } from "react";

// What a panel shows is a step in the browser's history, so Back returns to what
// was there before. The address stays that of the page behind it.
export interface PanelState {
  // On My bar: the ingredient whose cocktails are listed.
  panelIngredient?: string;
  // Takes the place of that list, if there is one.
  panelRecipe?: string;
  // On the suggestions: "Pick for me" chose that recipe.
  picked?: boolean;
}

// The mixing view over a recipe, whether that is in a panel or on its own page.
export interface MixingState {
  mixing: { servings: number };
}

const readState = (state: unknown) =>
  state as Partial<PanelState & RecipePageState & MixingState> | null;

export const getPanelRecipeId = (state: unknown) => readState(state)?.panelRecipe;
export const getPanelIngredient = (state: unknown) => readState(state)?.panelIngredient;
export const isPicked = (state: unknown) => Boolean(readState(state)?.picked);
export const getMixing = (state: unknown) => readState(state)?.mixing;
export const hasPanel = (state: unknown) =>
  Boolean(getPanelRecipeId(state) ?? getPanelIngredient(state) ?? getMixing(state));

// What a recipe page knows about the page and panel it was opened from.
export interface RecipePageState {
  openedFrom: {
    path: string;
    name: string;
    // How far back that page is, past its panel.
    steps: number;
  };
}

export const getOpenedFrom = (state: unknown) => readState(state)?.openedFrom;

// Other clicks on a link open a new tab or window, which is left to the browser.
export function isPlainClick(event: MouseEvent): boolean {
  return (
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
  );
}
