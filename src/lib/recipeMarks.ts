import type { SupabaseClient } from "@supabase/supabase-js";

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

// Sends only the mark being changed, so saving one never overwrites the other.
export async function saveRecipeMark(
  client: SupabaseClient,
  userId: string,
  recipeId: string,
  mark: RecipeMark,
  value: boolean,
): Promise<void> {
  const { error } = await client
    .from("recipe_marks")
    .upsert(
      { user_id: userId, recipe_id: recipeId, [mark]: value },
      { onConflict: "user_id,recipe_id" },
    );
  if (error) throw error;
}
