import type { SupabaseClient } from "@supabase/supabase-js";
import { isAlwaysAvailable } from "./alwaysAvailable";
import { addBarIngredient, listBarIngredients, removeBarIngredient, type BarIngredient } from "./bar";
import {
  addGuestIngredient,
  addGuestShoppingItems,
  readGuestRecord,
  removeGuestIngredient,
  removeGuestShoppingItem,
  saveGuestMark,
} from "./guestStorage";
import {
  listRecipeMarks,
  noMarks,
  saveRecipeMark,
  type RecipeMark,
  type RecipeMarks,
  type RecipeMarksById,
} from "./recipeMarks";
import {
  addShoppingItems,
  listShoppingItems,
  removeShoppingItem,
  type NewShoppingItem,
  type ShoppingItem,
} from "./shoppingList";

// Where a person's bar, shopping list, and marks are kept: in their account, or in this
// browser when they use Coupe without one.
export interface SavedData {
  listIngredients(): Promise<BarIngredient[]>;
  // Also takes the ingredient off the shopping list.
  addIngredient(name: string, normalizedName: string): Promise<void>;
  removeIngredient(id: string): Promise<void>;
  listShoppingItems(): Promise<ShoppingItem[]>;
  addShoppingItems(items: NewShoppingItem[]): Promise<void>;
  removeShoppingItem(id: string): Promise<void>;
  listMarks(): Promise<RecipeMarksById>;
  saveMark<Mark extends RecipeMark>(
    recipeId: string,
    mark: Mark,
    value: RecipeMarks[Mark],
  ): Promise<void>;
}

// Water and ice could be saved before Coupe took them for granted. They stay
// where they are, unseen, because they no longer make a difference.
const withoutAlwaysAvailable = (ingredients: BarIngredient[]) =>
  ingredients.filter(({ normalized_name }) => !isAlwaysAvailable(normalized_name));

export function accountData(client: SupabaseClient): SavedData {
  return {
    listIngredients: async () => withoutAlwaysAvailable(await listBarIngredients(client)),
    addIngredient: (_name, normalizedName) => addBarIngredient(client, normalizedName),
    removeIngredient: (id) => removeBarIngredient(client, id),
    listShoppingItems: () => listShoppingItems(client),
    addShoppingItems: (items) => addShoppingItems(client, items),
    removeShoppingItem: (id) => removeShoppingItem(client, id),
    listMarks: () => listRecipeMarks(client),
    saveMark: (recipeId, mark, value) => saveRecipeMark(client, recipeId, mark, value),
  };
}

export const guestData: SavedData = {
  listIngredients: async () =>
    withoutAlwaysAvailable(readGuestRecord().ingredients).sort((a, b) =>
      a.name.localeCompare(b.name),
    ),
  addIngredient: async (name, normalizedName) => addGuestIngredient(name, normalizedName),
  removeIngredient: async (id) => removeGuestIngredient(id),
  listShoppingItems: async () =>
    [...readGuestRecord().shopping].sort((a, b) => a.name.localeCompare(b.name)),
  addShoppingItems: async (items) => addGuestShoppingItems(items),
  removeShoppingItem: async (id) => removeGuestShoppingItem(id),
  listMarks: async () =>
    new Map(
      Object.entries(readGuestRecord().marks).map(([id, marks]) => [id, { ...noMarks, ...marks }]),
    ),
  saveMark: async (recipeId, mark, value) => saveGuestMark(recipeId, mark, value),
};
