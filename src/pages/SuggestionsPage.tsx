import { useDeferredValue, useEffect, useMemo, useState, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import { AddIngredientForm, BarIngredientList } from "../components/BarEditor";
import { HomeIntro } from "../components/HomeIntro";
import { glassIcons, preparationIcons, RecipeIcon } from "../components/RecipeIcon";
import { NextIngredients } from "../components/NextIngredients";
import { RecipeMarkButtons } from "../components/RecipeMarkButtons";
import { RecipePanel } from "../components/RecipePanel";
import { CardTastingNotes } from "../components/TastingNotes";
import { useRecipeMarks } from "../components/useRecipeMarks";
import { useBar } from "../components/useBar";
import { usePageTitle } from "../components/usePageTitle";
import { rankCocktails } from "../lib/matching";
import { findNextIngredients } from "../lib/nextIngredients";
import { pages } from "../lib/pages";
import { getPanelRecipeId, isPlainClick, type PanelState } from "../lib/recipePanel";
import { cocktailCatalog, getRecipeById, unspecified, type Cocktail } from "../lib/recipes";
import {
  filterMatches,
  pageSize,
  parseSort,
  parseView,
  searchMatches,
  sortMatches,
  sortOptions,
  toSearchString,
  type SuggestionView,
} from "../lib/suggestions";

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
  const navigate = useNavigate();
  const [view, setView] = useState<SuggestionView>(() => parseView(location.search));
  const { query, sort, favoritesOnly, untriedOnly, shown } = view;
  const deferredQuery = useDeferredValue(query);
  const filtering = favoritesOnly || untriedOnly;

  const panelRecipe = getRecipeById(getPanelRecipeId(location.state));

  // Clicking the page's link again starts over from what the URL says.
  useEffect(() => {
    setView(parseView(location.search));
  }, [location.key, location.search]);

  function updateView(changes: Partial<SuggestionView>) {
    const nextView = { ...view, shown: pageSize, ...changes };
    setView(nextView);
    // Written directly because a router navigation on each keystroke would make
    // typing lag. Going back to this page still restores the search.
    window.history.replaceState(
      window.history.state,
      "",
      `${location.pathname}${toSearchString(nextView)}`,
    );
  }

  function openPanel(event: MouseEvent, recipeId: string) {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    navigate(
      { pathname: location.pathname, search: toSearchString(view) },
      { state: { panelRecipe: recipeId } satisfies PanelState },
    );
  }

  function markButtons(recipe: Cocktail, iconsOnly = false) {
    return (
      <RecipeMarkButtons
        recipeId={recipe.id}
        recipeName={recipe.name}
        tried={marks.get(recipe.id)?.tried ?? false}
        favorite={marks.get(recipe.id)?.favorite ?? false}
        disabled={!marksReady}
        iconsOnly={iconsOnly}
        onToggle={setMark}
      />
    );
  }

  const matches = useMemo(
    () => rankCocktails(cocktailCatalog, ingredients.map((ingredient) => ingredient.name)),
    [ingredients],
  );
  const nextIngredients = useMemo(
    () => findNextIngredients(cocktailCatalog, ingredients.map((ingredient) => ingredient.name)),
    [ingredients],
  );
  // Nothing once it is in the bar, so the whole list comes back.
  const selectedNext = nextIngredients.find(({ value }) => value === view.nextIngredient);
  const narrowed = filtering || selectedNext !== undefined;
  const visibleMatches = useMemo(
    () => {
      const possible = selectedNext
        ? matches.filter(({ recipe }) => selectedNext.recipeIds.has(recipe.id))
        : matches;
      const found = searchMatches(possible, deferredQuery);
      // If marks could not be loaded, show everything instead of an empty list.
      const filtered = marksReady
        ? filterMatches(found, marks, { favoritesOnly, untriedOnly })
        : found;
      return sortMatches(filtered, sort);
    },
    [matches, selectedNext, deferredQuery, sort, marks, marksReady, favoritesOnly, untriedOnly],
  );

  const foundCount = visibleMatches.length;
  const showsAll = foundCount === matches.length;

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
              Your bar is empty. Add what you have at home to see the cocktails you can make first, then those that use the most of your bar.
            </div>
          )}
          <NextIngredients
            ingredients={nextIngredients}
            selected={selectedNext}
            onSelect={(nextIngredient) => updateView({ nextIngredient })}
          />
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
          <div className="filter-row">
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
            {/* Always here, so screen readers announce every change to the list. */}
            <p
              className={showsAll || foundCount === 0 ? "visually-hidden" : "result-count"}
              aria-live="polite"
            >
              {showsAll
                ? "Showing all cocktails"
                : `${foundCount} ${foundCount === 1 ? "cocktail" : "cocktails"}`}
            </p>
          </div>
          {foundCount === 0 ? (
            <div className="empty-state">
              <h2>No cocktails found</h2>
              <p>
                {deferredQuery.trim()
                  ? `Nothing matches “${deferredQuery.trim()}”${narrowed ? " with these filters" : ""}.`
                  : "Nothing matches these filters."}
              </p>
              <button
                className="button button-secondary"
                type="button"
                onClick={() => updateView({ query: "", favoritesOnly: false, untriedOnly: false, nextIngredient: null })}
              >
                {narrowed ? "Clear search and filters" : "Clear search"}
              </button>
            </div>
          ) : (
            <>
              <ul className="suggestion-list" aria-label="Cocktail suggestions">
                {visibleMatches.slice(0, shown).map((match) => (
                  <li key={match.recipe.id}>
                    <article className="card suggestion-card">
                      <h2>
                        <Link
                          className="card-link"
                          to={`/recipes/${match.recipe.id}`}
                          aria-haspopup="dialog"
                          onClick={(event) => openPanel(event, match.recipe.id)}
                        >
                          {match.recipe.name}
                        </Link>
                      </h2>
                      <CardTastingNotes notes={match.recipe.tastingNotes} />
                      <CardDetails recipe={match.recipe} />
                      {match.missingRequired.length > 0 && (
                        <p><strong>Missing:</strong> {match.missingRequired.join(", ")}</p>
                      )}
                      {match.missingOptional.length > 0 && (
                        <p className="optional-note"><strong>Optional:</strong> {match.missingOptional.join(", ")}</p>
                      )}
                      <div className="suggestion-footer">
                        <span className={match.ready ? "card-status card-status-ready" : "card-status"}>
                          {match.ready ? "Ready to make" : `${match.missingRequired.length} missing`}
                        </span>
                        {markButtons(match.recipe, true)}
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
              {foundCount > shown && (
                <button
                  className="button button-secondary show-more"
                  type="button"
                  onClick={() => updateView({ shown: shown + pageSize })}
                >
                  Show more cocktails
                </button>
              )}
            </>
          )}
        </>
      )}
      {panelRecipe && (
        <RecipePanel
          key={panelRecipe.id}
          recipe={panelRecipe}
          suggestionsSearch={toSearchString(view)}
          markButtons={markButtons(panelRecipe)}
          error={marksError}
        />
      )}
    </section>
  );
}
