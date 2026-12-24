import type { SupabaseClient } from "@supabase/supabase-js";
import { saveChange } from "./saveApi";

export interface RecipeMarks {
  tried: boolean;
  favorite: boolean;
  // From 1 to maxRating, or null without one.
  rating: number | null;
  // The person's own words, or empty.
  note: string;
}

export type RecipeMark = keyof RecipeMarks;

// The database has the same limits.
export const maxRating = 5;
export const maxNoteLength = 500;

export type RecipeMarksById = ReadonlyMap<string, RecipeMarks>;

export const noMarks: RecipeMarks = { tried: false, favorite: false, rating: null, note: "" };

interface RecipeMarksRow extends RecipeMarks {
  recipe_id: string;
}

export async function listRecipeMarks(client: SupabaseClient): Promise<RecipeMarksById> {
  const { data, error } = await client
    .from("recipe_marks")
    .select("recipe_id, tried, favorite, rating, note");

  if (error) throw error;
  return new Map(
    ((data ?? []) as RecipeMarksRow[]).map(({ recipe_id, tried, favorite, rating, note }) => [
      recipe_id,
      { tried, favorite, rating, note },
    ]),
  );
}

export async function saveRecipeMark<Mark extends RecipeMark>(
  client: SupabaseClient,
  recipeId: string,
  mark: Mark,
  value: RecipeMarks[Mark],
): Promise<void> {
  await saveChange(client, "PUT", "recipe-marks", "Could not save that change.", {
    recipeId,
    mark,
    value,
  });
}
