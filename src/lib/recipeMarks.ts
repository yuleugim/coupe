import type { SupabaseClient } from "@supabase/supabase-js";
import { saveChange } from "./saveApi";

export type RecipeMark = "tried" | "favorite";

export interface RecipeMarks {
  tried: boolean;
  favorite: boolean;
}

export type RecipeMarksById = ReadonlyMap<string, RecipeMarks>;

export const noMarks: RecipeMarks = { tried: false, favorite: false };

interface RecipeMarksRow extends RecipeMarks {
  recipe_id: string;
}

export async function listRecipeMarks(client: SupabaseClient): Promise<RecipeMarksById> {
  const { data, error } = await client
    .from("recipe_marks")
    .select("recipe_id, tried, favorite");

  if (error) throw error;
  return new Map(
    ((data ?? []) as RecipeMarksRow[]).map(({ recipe_id, tried, favorite }) => [
      recipe_id,
      { tried, favorite },
    ]),
  );
}

export async function saveRecipeMark(
  client: SupabaseClient,
  recipeId: string,
  mark: RecipeMark,
  value: boolean,
): Promise<void> {
  await saveChange(client, "PUT", "recipe-marks", "Could not save that change.", {
    recipeId,
    mark,
    value,
  });
}
