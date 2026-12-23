import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeIngredientName } from "./recipes";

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
  userId: string,
  name: string,
): Promise<BarIngredientRow> {
  const trimmedName = name.trim();
  const normalizedName = normalizeIngredientName(trimmedName);
  if (!normalizedName) throw new Error("Enter an ingredient name.");

  const { data, error } = await client
    .from("bar_ingredients")
    .insert({
      user_id: userId,
      name: trimmedName,
      normalized_name: normalizedName,
    })
    .select(barColumns)
    .single();

  if (error) throw error;
  return data as BarIngredientRow;
}

export async function removeBarIngredient(
  client: SupabaseClient,
  id: string,
): Promise<void> {
  const { error } = await client.from("bar_ingredients").delete().eq("id", id);
  if (error) throw error;
}
