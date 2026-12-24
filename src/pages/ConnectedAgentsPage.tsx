import { useCallback, useEffect, useState } from "react";
import type { OAuthGrant } from "@supabase/supabase-js";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import { usePageTitle } from "../components/usePageTitle";
import { listAgentChanges, undoAgentChange, type AgentChange } from "../lib/agentChanges";
import { listBarIngredients } from "../lib/bar";
import { pages } from "../lib/pages";
import { requireSupabase } from "../lib/supabase";

interface Loaded {
  agents: OAuthGrant[];
  changes: AgentChange[];
  // Normalized names of what is in the bar now.
  bar: Set<string>;
}

const formatDay = (time: string) => new Date(time).toLocaleDateString("en", { dateStyle: "medium" });
const formatTime = (time: string) =>
  new Date(time).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" });

async function load(): Promise<Loaded> {
  const client = requireSupabase();
  const [grants, changes, bar] = await Promise.all([
    client.auth.oauth.listGrants(),
    listAgentChanges(client),
    listBarIngredients(client),
  ]);
  // Supabase answers this while sign-in for agents is switched off.
  if (grants.error && grants.error.code !== "feature_disabled") throw grants.error;
  return {
    agents: grants.data ?? [],
    changes,
    bar: new Set(bar.map(({ normalized_name }) => normalized_name)),
  };
}

export function ConnectedAgentsPage() {
  usePageTitle(pages["/connected-agents"].title);
  const { user } = useAuth();
  const location = useLocation();
  const userId = user?.id;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setLoaded(await load());
    } catch {
      setError("Could not load your connected agents. Reload the page to try again.");
    }
  }, []);

  useEffect(() => {
    if (userId) void refresh();
  }, [userId, refresh]);

  async function save(change: () => Promise<void>, failure: string) {
    setSaving(true);
    setError(null);
    try {
      await change();
      await refresh();
    } catch {
      setError(failure);
    } finally {
      setSaving(false);
    }
  }

  const disconnect = ({ client }: OAuthGrant) =>
    save(async () => {
      const { error: revokeError } = await requireSupabase().auth.oauth.revokeGrant({
        clientId: client.id,
      });
      if (revokeError) throw revokeError;
    }, `Could not disconnect ${client.name}. Try again.`);

  const undo = ({ id }: AgentChange) =>
    save(() => undoAgentChange(requireSupabase(), id), "Could not undo the change. Try again.");

  return (
    <section aria-labelledby="connected-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">AI agents</p>
          <h1 id="connected-title">Connected agents</h1>
        </div>
        <Link className="button button-secondary" to="/bar">My bar</Link>
      </div>

      {error && <p className="message message-error" role="alert">{error}</p>}
      {!user ? (
        <p>
          <Link to="/login" state={{ from: location }}>Sign in</Link> to see which agents can use
          your bar.
        </p>
      ) : !loaded ? (
        !error && <p>Loading your agents…</p>
      ) : (
        <>
          {loaded.agents.length === 0 ? (
            <p className="empty-note">No agents are connected.</p>
          ) : (
            <>
              <p>These can see your bar, and add and remove ingredients.</p>
              <ul className="ingredient-list agent-list" aria-label="Connected agents">
                {loaded.agents.map((grant) => (
                  <li key={grant.client.id}>
                    <span>
                      {grant.client.name || "Unnamed agent"}
                      <small>Connected {formatDay(grant.granted_at)}</small>
                    </span>
                    <button
                      className="button button-small button-secondary"
                      type="button"
                      disabled={saving}
                      onClick={() => void disconnect(grant)}
                      aria-label={`Disconnect ${grant.client.name}, connected ${formatDay(grant.granted_at)}`}
                    >
                      Disconnect
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h2 className="agent-changes-title">Recent changes by agents</h2>
          <p>What agents changed in your bar in the last 30 days, newest first.</p>
          {loaded.changes.length === 0 ? (
            <p className="empty-note">Agents haven't changed anything.</p>
          ) : (
            <ul className="ingredient-list agent-list" aria-label="Recent changes by agents">
              {loaded.changes.map((change) => {
                const inBar = loaded.bar.has(change.normalized_name);
                // Someone may have changed it back or again since.
                const canUndo = !change.undone_at && inBar === (change.action === "added");
                return (
                  <li key={change.id}>
                    <span>
                      {change.action === "added" ? "Added" : "Removed"} {change.name}
                      <small>{change.client_name}, {formatTime(change.created_at)}</small>
                    </span>
                    {canUndo ? (
                      <button
                        className="button button-small button-secondary"
                        type="button"
                        disabled={saving}
                        onClick={() => void undo(change)}
                        aria-label={`Undo: ${change.action} ${change.name}`}
                      >
                        Undo
                      </button>
                    ) : (
                      change.undone_at && <span className="agent-change-undone">Undone</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
