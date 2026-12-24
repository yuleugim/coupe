import type { SupabaseClient } from "@supabase/supabase-js";
import { saveChange } from "./saveApi";

export interface AgentChange {
  id: string;
  client_name: string;
  action: "added" | "removed";
  name: string;
  normalized_name: string;
  created_at: string;
  undone_at: string | null;
}

const maxShown = 100;

export async function listAgentChanges(client: SupabaseClient): Promise<AgentChange[]> {
  const { data, error } = await client
    .from("agent_changes")
    .select("id, client_name, action, name, normalized_name, created_at, undone_at")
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
