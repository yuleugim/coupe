import { useCallback, useEffect, useState } from "react";
import type { OAuthGrant } from "@supabase/supabase-js";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import { ErrorMessage } from "../components/ErrorMessage";
import { usePageTitle } from "../components/usePageTitle";
import { listAgentChanges, undoAgentChange, type AgentChange } from "../lib/agentChanges";
import { listBarIngredients } from "../lib/bar";
import { toShownName } from "../lib/ingredientNames";
import { pages } from "../lib/pages";
import { listRecipeMarks, type RecipeMarksById } from "../lib/recipeMarks";
import { listShoppingItems } from "../lib/shoppingList";
import { requireSupabase } from "../lib/supabase";

interface Loaded {
  agents: OAuthGrant[];
  changes: AgentChange[];
  // Normalized names of what is in the bar and on the shopping list now.
  bar: Set<string>;
  list: Set<string>;
  marks: RecipeMarksById;
  recipeNames: Map<string, string>;
}

const formatDay = (time: string) => new Date(time).toLocaleDateString("en", { dateStyle: "medium" });
const formatTime = (time: string) =>
  new Date(time).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" });

async function load(): Promise<Loaded> {
  const client = requireSupabase();
  const [grants, changes, bar, list, marks] = await Promise.all([
    client.auth.oauth.listGrants(),
    listAgentChanges(client),
    listBarIngredients(client),
    listShoppingItems(client),
    listRecipeMarks(client),
  ]);
  // Supabase answers this while sign-in for agents is switched off.
  if (grants.error && grants.error.code !== "feature_disabled") throw grants.error;
  return {
    agents: grants.data ?? [],
    changes,
    bar: new Set(bar.map(({ normalized_name }) => normalized_name)),
    list: new Set(list.map(({ normalized_name }) => normalized_name)),
    marks,
    recipeNames: await findRecipeNames(changes),
  };
}

const isAboutRecipe = ({ kind }: AgentChange) => kind !== "bar" && kind !== "list";
const countStars = (rating: string | null) => `${rating} ${rating === "1" ? "star" : "stars"}`;

// The recipes are several MB, so they load only when a change is about one.
async function findRecipeNames(changes: AgentChange[]): Promise<Map<string, string>> {
  const ids = new Set(changes.filter(isAboutRecipe).map(({ name }) => name));
  if (ids.size === 0) return new Map();
  const { getRecipeById } = await import("../lib/recipes");
  return new Map([...ids].map((id) => [id, getRecipeById(id)?.name ?? id]));
}

function describe(change: AgentChange, recipeNames: Map<string, string>) {
  const { kind, action, was_on_list, old_value, new_value } = change;
  const added = action === "added";
  const recipe = recipeNames.get(change.name) ?? change.name;
  const name = toShownName(change.name);
  switch (kind) {
    case "bar":
      if (added && was_on_list) return `Moved ${name} from your shopping list to your bar`;
      return added ? `Added ${name} to your bar` : `Removed ${name} from your bar`;
    case "list":
      return added ? `Added ${name} to your shopping list` : `Removed ${name} from your shopping list`;
    case "tried":
      return added ? `Marked ${recipe} as tried` : `Marked ${recipe} as not tried`;
    case "favorite":
      return added ? `Added ${recipe} to your favorites` : `Removed ${recipe} from your favorites`;
    case "rating":
      if (!added) return `Removed your rating of ${recipe}, which was ${countStars(old_value)}`;
      return old_value
        ? `Changed your rating of ${recipe} from ${old_value} to ${countStars(new_value)}`
        : `Rated ${recipe} ${countStars(new_value)}`;
    case "note":
      if (!added) return `Removed your note on ${recipe}: “${old_value}”`;
      return old_value
        ? `Changed your note on ${recipe} from “${old_value}” to “${new_value}”`
        : `Wrote a note on ${recipe}: “${new_value}”`;
  }
}

// Whether things are still as the agent left them. Someone may have changed
// them back or again since.
function isAsLeft(change: AgentChange, { bar, list, marks }: Loaded) {
  const { kind, action, normalized_name, new_value } = change;
  const added = action === "added";
  switch (kind) {
    case "bar":
      return bar.has(normalized_name) === added;
    case "list":
      // What was bought since doesn't need to go back on the list.
      return list.has(normalized_name) === added && (added || !bar.has(normalized_name));
    case "rating":
      return (marks.get(normalized_name)?.rating ?? null) === (new_value && Number(new_value));
    case "note":
      return (marks.get(normalized_name)?.note ?? "") === (new_value ?? "");
    default:
      return (marks.get(normalized_name)?.[kind] ?? false) === added;
  }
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

      {error && <ErrorMessage>{error}</ErrorMessage>}
      {!user ? (
        <p>
          <Link to="/login" state={{ from: location }}>Sign in</Link> to see which agents can use
          your account.
        </p>
      ) : !loaded ? (
        !error && <p>Loading your agents…</p>
      ) : (
        <>
          {loaded.agents.length === 0 ? (
            <p className="empty-note">No agents are connected.</p>
          ) : (
            <>
              <p>
                These can see and change your bar, your shopping list, your tried and favorite
                cocktails, and your ratings and notes.
              </p>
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
          <p>What agents changed in your account in the last 30 days, newest first.</p>
          {loaded.changes.length === 0 ? (
            <p className="empty-note">Agents haven't changed anything.</p>
          ) : (
            <ul className="ingredient-list agent-list" aria-label="Recent changes by agents">
              {loaded.changes.map((change) => {
                const description = describe(change, loaded.recipeNames);
                const canUndo = !change.undone_at && isAsLeft(change, loaded);
                return (
                  <li key={change.id}>
                    <span>
                      {description}
                      <small>{change.client_name}, {formatTime(change.created_at)}</small>
                    </span>
                    {canUndo ? (
                      <button
                        className="button button-small button-secondary"
                        type="button"
                        disabled={saving}
                        onClick={() => void undo(change)}
                        aria-label={`Undo: ${description}`}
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
