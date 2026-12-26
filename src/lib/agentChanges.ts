import type { SupabaseClient } from "@supabase/supabase-js";
import { saveChange } from "./saveApi";

export interface AgentChange {
  id: string;
  client_name: string;
  kind: "bar" | "list" | "tried" | "favorite" | "rating" | "note";
  action: "added" | "removed";
  // For a mark, rating, or note, both names hold the recipe's id.
  name: string;
  normalized_name: string;
  // Whether adding this to the bar took it off the shopping list.
  was_on_list: boolean;
  // The rating or note before and after the change, or null without one.
  old_value: string | null;
  new_value: string | null;
  created_at: string;
  undone_at: string | null;
}

const maxShown = 100;

export async function listAgentChanges(client: SupabaseClient): Promise<AgentChange[]> {
  const { data, error } = await client
    .from("agent_changes")
    .select("id, client_name, kind, action, name, normalized_name, was_on_list, old_value, new_value, created_at, undone_at")
    .order("created_at", { ascending: false })
    .limit(maxShown);

  if (error) throw error;
  return (data ?? []) as AgentChange[];
}

export async function undoAgentChange(client: SupabaseClient, id: string): Promise<void> {
  await saveChange(
    client,
    "POST",
    `agent-changes/${encodeURIComponent(id)}/undo`,
    "Could not undo the change.",
  );
}
