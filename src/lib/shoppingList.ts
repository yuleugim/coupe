import type { SupabaseClient } from "@supabase/supabase-js";
import { saveChange } from "./saveApi";

export interface ShoppingItem {
  id: string;
  name: string;
  normalized_name: string;
}

export type NewShoppingItem = Omit<ShoppingItem, "id">;

export async function listShoppingItems(client: SupabaseClient): Promise<ShoppingItem[]> {
  const { data, error } = await client
    .from("shopping_items")
    .select("id, name, normalized_name")
    .order("name", { ascending: true });

  if (error) throw error;
  return (data ?? []) as ShoppingItem[];
}

export async function addShoppingItems(
  client: SupabaseClient,
  items: NewShoppingItem[],
): Promise<void> {
  await saveChange(client, "POST", "shopping-items", "Could not add to your shopping list.", {
    ingredients: items.map(({ normalized_name }) => normalized_name),
  });
}

export async function removeShoppingItem(client: SupabaseClient, id: string): Promise<void> {
  await saveChange(
    client,
    "DELETE",
    `shopping-items/${encodeURIComponent(id)}`,
    "Could not change your shopping list.",
  );
}
