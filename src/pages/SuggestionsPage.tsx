import { useDeferredValue, useEffect, useMemo, useState, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../components/AuthProvider";
import { AddIngredientForm, BarIngredientList, CommonIngredients } from "../components/BarEditor";
import { ErrorMessage } from "../components/ErrorMessage";
import { HomeIntro } from "../components/HomeIntro";
import { OwnNotes } from "../components/OwnNotes";
import { PickAnotherButton, PickButton, PickNote } from "../components/PickDrink";
import { RecipeCard } from "../components/RecipeCard";
import { RecipeMarkButtons } from "../components/RecipeMarkButtons";
import { RecipePanel } from "../components/RecipePanel";
import { MissingIngredients } from "../components/ShoppingList";
import { FilterMenu, PickedFilters } from "../components/SuggestionFilters";
import { useDropdown } from "../components/useDropdown";
import { useRecipeMarks } from "../components/useRecipeMarks";
import { useBar } from "../components/useBar";
import { usePageTitle } from "../components/usePageTitle";
import { rankWithFilters } from "../lib/ingredientFilters";
import { pages } from "../lib/pages";
import { getPickPool, pickDrink } from "../lib/pickDrink";
import { getPanelRecipeId, isPicked, isPlainClick, type PanelState } from "../lib/recipePanel";
import { drinkCount, getRecipeById, type Cocktail } from "../lib/recipes";
import {
  filterMatches,
  noFilters,
  pageSize,
  parseSort,
  parseView,
  searchMatches,
  sortMatches,
  sortOptions,
  toSearchString,
  type SuggestionView,
} from "../lib/suggestions";
import { onePerDrink } from "../lib/versions";

export function SuggestionsPage() {
  const { isGuest } = useAuth();
  usePageTitle(pages[isGuest ? "/" : "/suggestions"].title);
  const bar = useBar();
  const { ingredients, loading, error } = bar;
  const { marks, ready: marksReady, readOnly, error: marksError, noteStates, setMark } = useRecipeMarks();
  const location = useLocation();
  const navigate = useNavigate();
  const [view, setView] = useState<SuggestionView>(() => parseView(location.search));
  const { query, sort, readyOnly, favoritesOnly, untriedOnly, notes, mustInclude, leaveOut, shown } = view;
  const deferredQuery = useDeferredValue(query);
  const filteringByMarks = favoritesOnly || untriedOnly;
  const filteringByIngredients = mustInclude.length + leaveOut.length > 0;
  const filtering = readyOnly || filteringByMarks || notes.length > 0 || filteringByIngredients;
  const filterMenu = useDropdown();
  // Stays until they leave the page, so they can tap several. The introduction stays
  // just as long, because without it the buttons would move away from the finger.
  const [offersCommon, setOffersCommon] = useState(false);
  if (isGuest && !offersCommon && !loading && !error && ingredients.length === 0) {
    setOffersCommon(true);
  }

  const panelRecipe = getRecipeById(getPanelRecipeId(location.state));
  const picked = isPicked(location.state);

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

  function clearAll() {
    updateView({ ...noFilters, query: "" });
    // The button that was clicked goes away, which would lose the keyboard's place.
    filterMenu.button.current?.focus();
  }

  function openPanel(event: MouseEvent, recipeId: string) {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    navigate(
      { pathname: location.pathname, search: toSearchString(view) },
      { state: { panelRecipe: recipeId } satisfies PanelState },
    );
  }

  // Picking another takes the place of the last one, so Back still closes the panel.
  function pick() {
    const match = pickDrink(visibleMatches, marks);
    if (!match) return;
    navigate(
      { pathname: location.pathname, search: toSearchString(view) },
      {
        replace: Boolean(panelRecipe),
        state: { panelRecipe: match.recipe.id, picked: true } satisfies PanelState,
      },
    );
  }

  function markButtons(recipe: Cocktail, iconsOnly = false) {
    return (
      <RecipeMarkButtons
        recipeId={recipe.id}
        recipeName={recipe.name}
        tried={marks.get(recipe.id)?.tried ?? false}
        favorite={marks.get(recipe.id)?.favorite ?? false}
        disabled={!marksReady || readOnly}
        iconsOnly={iconsOnly}
        onToggle={setMark}
      />
    );
  }

  const { matches, hints } = useMemo(
    () => rankWithFilters(ingredients.map(({ name }) => name), { mustInclude, leaveOut }),
    [ingredients, mustInclude, leaveOut],
  );
  const visibleMatches = useMemo(
    () => {
      const found = searchMatches(matches, deferredQuery);
      // If marks could not be loaded, ignore their filters instead of showing an empty list.
      const filtered = filterMatches(found, marks, {
        readyOnly,
        favoritesOnly: favoritesOnly && marksReady,
        untriedOnly: untriedOnly && marksReady,
        notes,
      });
      // After filtering, so a card shows a version that has what they asked for.
      return sortMatches(onePerDrink(filtered), sort);
    },
    [matches, deferredQuery, sort, marks, marksReady, readyOnly, favoritesOnly, untriedOnly, notes],
  );

  const foundCount = visibleMatches.length;
  const showsAll = foundCount === drinkCount;
  const needsBar = readyOnly && ingredients.length === 0 && !error;

  return (
    <section aria-labelledby="suggestions-title">
      {isGuest ? (
        <>
          <HomeIntro short={ingredients.length > 0 && !offersCommon} />
          <AddIngredientForm bar={bar} />
          {offersCommon && <CommonIngredients bar={bar} />}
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

      {error && <ErrorMessage>{error}</ErrorMessage>}
      {marksError && <ErrorMessage>{marksError}</ErrorMessage>}
      {loading || (filteringByMarks && !marksReady && !marksError) ? (
        <p>Loading your suggestions…</p>
      ) : (
        <>
          {!isGuest && ingredients.length === 0 && !needsBar && (
            <div className="message message-warning" role="status">
              Your bar is empty. Add what you have at home to see the cocktails you can make first, then those that are missing the least.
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
            <FilterMenu
              filters={view}
              marksReady={marksReady}
              dropdown={filterMenu}
              onChange={updateView}
            />
            <PickButton disabled={foundCount === 0} onClick={pick} />
          </form>
          <div className="filter-row">
            <PickedFilters
              filters={view}
              menuButton={filterMenu.button}
              canClear={foundCount > 0}
              onChange={updateView}
            />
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
              <h2>{needsBar ? "Your bar is empty" : "No cocktails found"}</h2>
              <p>
                {needsBar
                  ? "Add what you have at home to see the cocktails that are ready to make."
                  : deferredQuery.trim()
                    ? `Nothing matches “${deferredQuery.trim()}”${filtering ? " with these filters" : ""}.`
                    : filteringByIngredients
                      ? "Nothing matches these filters. Try removing an ingredient."
                      : notes.length > 1
                        ? "Nothing matches these filters. Try picking fewer tasting notes."
                        : "Nothing matches these filters."}
              </p>
              <div className="empty-state-buttons">
                {needsBar && !isGuest && <Link className="button" to="/bar">Add ingredients</Link>}
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={clearAll}
                >
                  {filtering ? "Clear search and filters" : "Clear search"}
                </button>
              </div>
            </div>
          ) : (
            <>
              <ul className="suggestion-list" aria-label="Cocktail suggestions">
                {visibleMatches.slice(0, shown).map((match) => (
                  <li key={match.recipe.id}>
                    <RecipeCard
                      match={match}
                      heading="h2"
                      pickedNotes={notes}
                      hints={hints.get(match.recipe.id)}
                      markButtons={markButtons(match.recipe, true)}
                      onOpen={openPanel}
                    />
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
          // Stays open while picking, so the button to pick another keeps the focus.
          key={picked ? "picked" : panelRecipe.id}
          recipe={panelRecipe}
          bar={bar}
          openedFrom={{
            path: `/suggestions${toSearchString(view)}`,
            name: "suggestions",
            steps: 2,
          }}
          markButtons={markButtons(panelRecipe)}
          ownNotes={
            <OwnNotes
              key={panelRecipe.id}
              recipeId={panelRecipe.id}
              marks={marks.get(panelRecipe.id)}
              ready={marksReady}
              noteState={noteStates.get(panelRecipe.id)}
              onChange={setMark}
            />
          }
          missing={<MissingIngredients recipe={panelRecipe} bar={bar} />}
          error={marksError}
          note={
            picked && (
              <PickNote
                recipe={panelRecipe}
                matches={visibleMatches}
                barIsEmpty={ingredients.length === 0}
              />
            )
          }
          pickAnother={
            picked && getPickPool(visibleMatches).length > 1 && <PickAnotherButton onClick={pick} />
          }
        />
      )}
    </section>
  );
}
