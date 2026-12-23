import type { SupabaseClient } from "@supabase/supabase-js";
import { addBarIngredient, listBarIngredients, removeBarIngredient, type BarIngredient } from "./bar";
import {
  addGuestIngredient,
  readGuestRecord,
  removeGuestIngredient,
  saveGuestMark,
} from "./guestStorage";
import {
  listRecipeMarks,
  saveRecipeMark,
  type RecipeMark,
  type RecipeMarksById,
} from "./recipeMarks";

// Where a person's bar and marks are kept: in their account, or in this
// browser when they use Coupe without one.
export interface SavedData {
  listIngredients(): Promise<BarIngredient[]>;
  addIngredient(name: string, normalizedName: string): Promise<void>;
  removeIngredient(id: string): Promise<void>;
  listMarks(): Promise<RecipeMarksById>;
  saveMark(recipeId: string, mark: RecipeMark, value: boolean): Promise<void>;
}

export function accountData(client: SupabaseClient): SavedData {
  return {
    listIngredients: () => listBarIngredients(client),
    addIngredient: (_name, normalizedName) => addBarIngredient(client, normalizedName),
    removeIngredient: (id) => removeBarIngredient(client, id),
    listMarks: () => listRecipeMarks(client),
    saveMark: (recipeId, mark, value) => saveRecipeMark(client, recipeId, mark, value),
  };
}

export const guestData: SavedData = {
  listIngredients: async () =>
    readGuestRecord().ingredients.sort((a, b) => a.name.localeCompare(b.name)),
  addIngredient: async (name, normalizedName) => addGuestIngredient(name, normalizedName),
  removeIngredient: async (id) => removeGuestIngredient(id),
  listMarks: async () => new Map(Object.entries(readGuestRecord().marks)),
  saveMark: async (recipeId, mark, value) => saveGuestMark(recipeId, mark, value),
};
