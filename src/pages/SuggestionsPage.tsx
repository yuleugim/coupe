import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import { RecipeMarkButtons } from "../components/RecipeMarkButtons";
import { useRecipeMarks } from "../components/useRecipeMarks";
import { listBarIngredients, type BarIngredientRow } from "../lib/bar";
import { rankCocktails } from "../lib/matching";
import { cocktailCatalog } from "../lib/recipes";
import {
  parseSort,
  searchMatches,
  sortMatches,
  sortOptions,
  type SuggestionSort,
} from "../lib/suggestions";
import { supabase } from "../lib/supabase";

function toSearchString(query: string, sort: SuggestionSort): string {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (sort !== "match") params.set("sort", sort);
  const search = params.toString();
  return search ? `?${search}` : "";
}

export function SuggestionsPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const [ingredients, setIngredients] = useState<BarIngredientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { marks, ready: marksReady, error: marksError, setMark } = useRecipeMarks();
  const location = useLocation();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SuggestionSort>("match");
  const deferredQuery = useDeferredValue(query);

  // Opening the page, or clicking its link again, starts from what the URL says.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setQuery(params.get("q") ?? "");
    setSort(parseSort(params.get("sort")));
  }, [location.key, location.search]);

  function updateView(nextQuery: string, nextSort: SuggestionSort) {
    setQuery(nextQuery);
    setSort(nextSort);
    // Written directly because a router navigation on each keystroke would make
    // typing lag. Going back to this page still restores the search.
    window.history.replaceState(
      window.history.state,
      "",
      `${location.pathname}${toSearchString(nextQuery, nextSort)}`,
    );
  }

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
  const visibleMatches = useMemo(
    () => sortMatches(searchMatches(matches, deferredQuery), sort),
    [matches, deferredQuery, sort],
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
      {marksError && <p className="message message-error" role="alert">{marksError}</p>}
      {loading ? (
        <p>Loading your suggestions…</p>
      ) : (
        <>
          {ingredients.length === 0 && (
            <div className="message message-warning" role="status">
              Your bar is empty. Add ingredients to get ready-to-make suggestions; cocktails with fewer missing required ingredients appear first.
            </div>
          )}
          <form className="suggestion-controls" role="search" onSubmit={(event) => event.preventDefault()}>
            <div className="field field-grow">
              <label htmlFor="suggestion-search">Search</label>
              <input
                id="suggestion-search"
                type="search"
                value={query}
                onChange={(event) => updateView(event.target.value, sort)}
                placeholder="Cocktail or ingredient…"
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label htmlFor="suggestion-sort">Sort by</label>
              <select
                id="suggestion-sort"
                value={sort}
                onChange={(event) => updateView(query, parseSort(event.target.value))}
              >
                {sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
          </form>
          <p className="result-count" aria-live="polite">
            {visibleMatches.length === matches.length
              ? `${matches.length} cocktails`
              : `${visibleMatches.length} of ${matches.length} cocktails`}
          </p>
          {visibleMatches.length === 0 ? (
            <div className="empty-state">
              <h2>No cocktails found</h2>
              <p>Nothing matches “{deferredQuery.trim()}”.</p>
              <button
                className="button button-secondary"
                type="button"
                onClick={() => updateView("", sort)}
              >
                Clear search
              </button>
            </div>
          ) : (
            <ul className="suggestion-list" aria-label="Cocktail suggestions">
              {visibleMatches.map((match) => (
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
                    <div className="suggestion-footer">
                      <Link
                        to={`/recipes/${match.recipe.id}`}
                        state={{ suggestionsSearch: toSearchString(query, sort) }}
                      >
                        View recipe and sources
                      </Link>
                      <RecipeMarkButtons
                        recipeId={match.recipe.id}
                        recipeName={match.recipe.name}
                        tried={marks.get(match.recipe.id)?.tried ?? false}
                        favorite={marks.get(match.recipe.id)?.favorite ?? false}
                        disabled={!marksReady}
                        onToggle={setMark}
                      />
                    </div>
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
