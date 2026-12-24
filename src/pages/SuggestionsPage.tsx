import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import { AddIngredientForm, BarIngredientList } from "../components/BarEditor";
import { HomeIntro } from "../components/HomeIntro";
import { glassIcons, preparationIcons, RecipeIcon } from "../components/RecipeIcon";
import { RecipeMarkButtons } from "../components/RecipeMarkButtons";
import { useRecipeMarks } from "../components/useRecipeMarks";
import { useBar } from "../components/useBar";
import { usePageTitle } from "../components/usePageTitle";
import { rankCocktails } from "../lib/matching";
import { pages } from "../lib/pages";
import { cocktailCatalog, unspecified, type Cocktail } from "../lib/recipes";
import {
  filterMatches,
  parseSort,
  parseView,
  searchMatches,
  sortMatches,
  sortOptions,
  toSearchString,
  type SuggestionView,
} from "../lib/suggestions";

// Drawing thousands of cards at once makes the page slow, so show some at a time.
const pageSize = 60;

function CardDetails({ recipe }: { recipe: Cocktail }) {
  const details = [
    { label: "Preparation", value: recipe.method, icon: preparationIcons[recipe.method] },
    { label: "Glass", value: recipe.glass, icon: glassIcons[recipe.glass] },
  ].filter(({ value }) => value !== unspecified);
  if (details.length === 0) return null;

  return (
    <ul className="card-details" aria-label="Preparation and glass">
      {details.map(({ label, value, icon }) => (
        <li key={label}><RecipeIcon path={icon} />{value}</li>
      ))}
    </ul>
  );
}

export function SuggestionsPage() {
  const { isGuest } = useAuth();
  usePageTitle(pages[isGuest ? "/" : "/suggestions"].title);
  const bar = useBar();
  const { ingredients, loading, error } = bar;
  const { marks, ready: marksReady, error: marksError, setMark } = useRecipeMarks();
  const location = useLocation();
  const [view, setView] = useState<SuggestionView>(() => parseView(location.search));
  const { query, sort, favoritesOnly, untriedOnly } = view;
  const deferredQuery = useDeferredValue(query);
  const [shownCount, setShownCount] = useState(pageSize);
  const filtering = favoritesOnly || untriedOnly;

  // Clicking the page's link again starts over from what the URL says.
  useEffect(() => {
    setView(parseView(location.search));
    setShownCount(pageSize);
  }, [location.key, location.search]);

  function updateView(changes: Partial<SuggestionView>) {
    const nextView = { ...view, ...changes };
    setView(nextView);
    setShownCount(pageSize);
    // Written directly because a router navigation on each keystroke would make
    // typing lag. Going back to this page still restores the search.
    window.history.replaceState(
      window.history.state,
      "",
      `${location.pathname}${toSearchString(nextView)}`,
    );
  }

  const matches = useMemo(
    () => rankCocktails(cocktailCatalog, ingredients.map((ingredient) => ingredient.name)),
    [ingredients],
  );
  const visibleMatches = useMemo(
    () => {
      const found = searchMatches(matches, deferredQuery);
      // If marks could not be loaded, show everything instead of an empty list.
      const filtered = marksReady
        ? filterMatches(found, marks, { favoritesOnly, untriedOnly })
        : found;
      return sortMatches(filtered, sort);
    },
    [matches, deferredQuery, sort, marks, marksReady, favoritesOnly, untriedOnly],
  );

  const usingBarCount = visibleMatches.filter((match) => match.usedCount > 0).length;

  return (
    <section aria-labelledby="suggestions-title">
      {isGuest ? (
        <>
          <HomeIntro />
          <AddIngredientForm bar={bar} />
          {ingredients.length > 0 && (
            <>
              <BarIngredientList bar={bar} compact />
              <p className="home-note">
                Saved only in this browser. <Link to="/login" state={{ from: location }}>Sign in</Link>{" "}
                to keep your bar and use it on all your devices.
              </p>
            </>
          )}
        </>
      ) : (
        <div className="page-heading">
          <div>
            <p className="eyebrow">Made from your bar</p>
            <h1 id="suggestions-title">Cocktail suggestions</h1>
          </div>
          <Link className="button button-secondary" to="/bar">Edit my bar</Link>
        </div>
      )}

      {error && <p className="message message-error" role="alert">{error}</p>}
      {marksError && <p className="message message-error" role="alert">{marksError}</p>}
      {loading || (filtering && !marksReady && !marksError) ? (
        <p>Loading your suggestions…</p>
      ) : (
        <>
          {!isGuest && ingredients.length === 0 && (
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
                onChange={(event) => updateView({ query: event.target.value })}
                placeholder="Cocktail or ingredient…"
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label htmlFor="suggestion-sort">Sort by</label>
              <select
                id="suggestion-sort"
                value={sort}
                onChange={(event) => updateView({ sort: parseSort(event.target.value) })}
              >
                {sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
          </form>
          <div className="filter-buttons" role="group" aria-label="Show only">
            <button
              className="toggle-button"
              type="button"
              aria-pressed={favoritesOnly}
              disabled={!marksReady}
              onClick={() => updateView({ favoritesOnly: !favoritesOnly })}
            >
              Favorites
            </button>
            <button
              className="toggle-button"
              type="button"
              aria-pressed={untriedOnly}
              disabled={!marksReady}
              onClick={() => updateView({ untriedOnly: !untriedOnly })}
            >
              Not tried
            </button>
          </div>
          <p className="result-count" aria-live="polite">
            {visibleMatches.length === matches.length
              ? `${matches.length} cocktails`
              : `${visibleMatches.length} of ${matches.length} cocktails`}
            {ingredients.length > 0 && visibleMatches.length > 0 && (
              <span>{` · ${usingBarCount} ${usingBarCount === 1 ? "uses" : "use"} something from your bar`}</span>
            )}
          </p>
          {visibleMatches.length === 0 ? (
            <div className="empty-state">
              <h2>No cocktails found</h2>
              <p>
                {deferredQuery.trim()
                  ? `Nothing matches “${deferredQuery.trim()}”${filtering ? " with these filters" : ""}.`
                  : "Nothing matches these filters."}
              </p>
              <button
                className="button button-secondary"
                type="button"
                onClick={() => updateView({ query: "", favoritesOnly: false, untriedOnly: false })}
              >
                {filtering ? "Clear search and filters" : "Clear search"}
              </button>
            </div>
          ) : (
            <>
              <ul className="suggestion-list" aria-label="Cocktail suggestions">
                {visibleMatches.slice(0, shownCount).map((match) => (
                  <li key={match.recipe.id}>
                    <article className="card suggestion-card">
                      <div className="suggestion-heading">
                        <h2>
                          <Link
                            className="card-link"
                            to={`/recipes/${match.recipe.id}`}
                            state={{ suggestionsSearch: toSearchString(view) }}
                          >
                            {match.recipe.name}
                          </Link>
                        </h2>
                        <span className={match.ready ? "status status-ready" : "status"}>
                          {match.ready ? "Ready to make" : `${match.missingRequired.length} missing required`}
                        </span>
                      </div>
                      <CardDetails recipe={match.recipe} />
                      {match.missingRequired.length > 0 && (
                        <p><strong>Missing required:</strong> {match.missingRequired.join(", ")}</p>
                      )}
                      {match.missingOptional.length > 0 && (
                        <p className="optional-note"><strong>Optional missing:</strong> {match.missingOptional.join(", ")}</p>
                      )}
                      <div className="suggestion-footer">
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
              {visibleMatches.length > shownCount && (
                <button
                  className="button button-secondary show-more"
                  type="button"
                  onClick={() => setShownCount(shownCount + pageSize)}
                >
                  Show more cocktails
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
