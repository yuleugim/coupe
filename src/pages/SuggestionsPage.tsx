import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import { listBarIngredients, type BarIngredientRow } from "../lib/bar";
import { rankCocktails } from "../lib/matching";
import { cocktailCatalog } from "../lib/recipes";
import { supabase } from "../lib/supabase";

export function SuggestionsPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const [ingredients, setIngredients] = useState<BarIngredientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadBar() {
      if (!supabase || !userId) {
        if (active) {
          setError("Your session is not available. Please log in again.");
          setLoading(false);
        }
        return;
      }

      try {
        const rows = await listBarIngredients(supabase);
        if (active) setIngredients(rows);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load your bar.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadBar();
    return () => {
      active = false;
    };
  }, [userId]);

  const matches = useMemo(
    () => rankCocktails(cocktailCatalog, ingredients.map((ingredient) => ingredient.name)),
    [ingredients],
  );

  return (
    <section aria-labelledby="suggestions-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Made from your bar</p>
          <h1 id="suggestions-title">Cocktail suggestions</h1>
        </div>
        <Link className="button button-secondary" to="/bar">Edit my bar</Link>
      </div>

      {error && <p className="message message-error" role="alert">{error}</p>}
      {loading ? (
        <p>Loading your suggestions…</p>
      ) : (
        <>
          {ingredients.length === 0 && (
            <div className="message message-warning" role="status">
              Your bar is empty. Add ingredients to get ready-to-make suggestions; cocktails with fewer missing required ingredients appear first.
            </div>
          )}
          {matches.length === 0 ? (
            <div className="empty-state"><h2>No cocktails found</h2><p>Try adding more ingredients.</p></div>
          ) : (
            <ul className="suggestion-list" aria-label="Cocktail suggestions">
              {matches.map((match) => (
                <li key={match.recipe.id}>
                  <article className="card suggestion-card">
                    <div className="suggestion-heading">
                      <h2>{match.recipe.name}</h2>
                      <span className={match.ready ? "status status-ready" : "status"}>
                        {match.ready ? "Ready to make" : `${match.missingRequired.length} missing required`}
                      </span>
                    </div>
                    {match.missingRequired.length > 0 && (
                      <p><strong>Missing required:</strong> {match.missingRequired.join(", ")}</p>
                    )}
                    {match.missingOptional.length > 0 && (
                      <p className="optional-note"><strong>Optional missing:</strong> {match.missingOptional.join(", ")}</p>
                    )}
                    <Link to={`/recipes/${match.recipe.id}`}>View recipe and sources</Link>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
