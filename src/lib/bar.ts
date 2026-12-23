import type { SupabaseClient } from "@supabase/supabase-js";
import { saveChange } from "./saveApi";

export interface BarIngredientRow {
  id: string;
  user_id: string;
  name: string;
  normalized_name: string;
  created_at: string;
}

const barColumns = "id, user_id, name, normalized_name, created_at";

export async function listBarIngredients(
  client: SupabaseClient,
): Promise<BarIngredientRow[]> {
  const { data, error } = await client
    .from("bar_ingredients")
    .select(barColumns)
    .order("name", { ascending: true });

  if (error) throw error;
  return (data ?? []) as BarIngredientRow[];
}

export async function addBarIngredient(
  client: SupabaseClient,
  normalizedName: string,
): Promise<void> {
  await saveChange(client, "POST", "bar-ingredients", "Could not add the ingredient.", {
    ingredient: normalizedName,
  });
}

export async function removeBarIngredient(client: SupabaseClient, id: string): Promise<void> {
  await saveChange(
    client,
    "DELETE",
    `bar-ingredients/${encodeURIComponent(id)}`,
    "Could not remove the ingredient.",
  );
}
