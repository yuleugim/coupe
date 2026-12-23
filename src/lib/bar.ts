import type { SupabaseClient } from "@supabase/supabase-js";
import { saveChange } from "./saveApi";

export interface BarIngredient {
  id: string;
  name: string;
  normalized_name: string;
}

export async function listBarIngredients(
  client: SupabaseClient,
): Promise<BarIngredient[]> {
  const { data, error } = await client
    .from("bar_ingredients")
    .select("id, name, normalized_name")
    .order("name", { ascending: true });

  if (error) throw error;
  return (data ?? []) as BarIngredient[];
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
