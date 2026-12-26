import { useEffect, useMemo, useRef, type MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toShownName } from "../lib/ingredientNames";
import { rankCocktails, toBarNames } from "../lib/matching";
import { findNextIngredients, type NextIngredient } from "../lib/nextIngredients";
import {
  getPanelIngredient,
  getPanelRecipeId,
  isPlainClick,
  type PanelState,
} from "../lib/recipePanel";
import { cocktailCatalog, cocktails, getRecipeById, type Cocktail } from "../lib/recipes";
import { ErrorMessage } from "./ErrorMessage";
import { MakeYourOwn } from "./MakeYourOwn";
import { OwnNotes } from "./OwnNotes";
import { RecipeCard } from "./RecipeCard";
import { RecipeMarkButtons } from "./RecipeMarkButtons";
import { RecipeBasics } from "./RecipeBasics";
import { FullRecipeLink } from "./RecipePanel";
import { AddToShoppingList, MissingIngredients } from "./ShoppingList";
import { SidePanel } from "./SidePanel";
import { TastingNotes } from "./TastingNotes";
import type { Bar } from "./useBar";
import { useRecipeMarks } from "./useRecipeMarks";
import { OtherVersions, VersionLine } from "./Versions";

const suggestedCount = 3;

function countRecipes({ recipeIds }: NextIngredient): string {
  return `${recipeIds.size} more ${recipeIds.size === 1 ? "recipe" : "recipes"}`;
}

// The ingredients that would make the most new cocktails possible. Each opens a
// panel with those cocktails; none is added to the bar.
export function NextIngredients({ bar }: { bar: Bar }) {
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const barNames = useMemo(() => bar.ingredients.map(({ name }) => name), [bar.ingredients]);
  const ingredients = useMemo(() => findNextIngredients(cocktailCatalog, barNames), [barNames]);
  const opened = ingredients.find(({ value }) => value === getPanelIngredient(state));
  // What is on the shopping list is already going to be bought.
  const suggested = useMemo(() => {
    const listed = toBarNames(bar.shopping.map(({ name }) => name));
    return ingredients.filter(({ value }) => !listed.has(value)).slice(0, suggestedCount);
  }, [ingredients, bar.shopping]);

  return (
    <>
      {suggested.length > 0 && (
        <section className="next-ingredients" aria-labelledby="next-ingredients-title">
          <h2 id="next-ingredients-title">What to get next</h2>
          <ul>
            {suggested.map((ingredient) => (
              <li key={ingredient.value}>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() =>
                    navigate(pathname, {
                      state: { panelIngredient: ingredient.value } satisfies PanelState,
                    })
                  }
                >
                  <strong>{toShownName(ingredient.label)}</strong> unlocks {countRecipes(ingredient)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {opened && <NextIngredientPanel ingredient={opened} bar={bar} barNames={barNames} />}
    </>
  );
}

// Lists what the ingredient unlocks, and shows a recipe from that list in its
// place. Each is a step in the browser's history.
function NextIngredientPanel({ ingredient, bar, barNames }: {
  ingredient: NextIngredient;
  bar: Bar;
  barNames: string[];
}) {
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const { marks, ready, error, noteStates, setMark } = useRecipeMarks();
  const list = useRef<HTMLUListElement>(null);
  const recipe = getRecipeById(getPanelRecipeId(state));
  const name = toShownName(ingredient.label);

  // As the cards will be with the ingredient, so they don't all say it is missing.
  const matches = useMemo(
    () =>
      rankCocktails(
        { recipes: cocktails.filter(({ id }) => ingredient.recipeIds.has(id)) },
        [...barNames, ingredient.value],
      ),
    [ingredient, barNames],
  );

  // Back in the list, focus returns to the card that was open.
  const lastRecipeId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!recipe && lastRecipeId.current) {
      list.current
        ?.querySelector<HTMLElement>(`a[href="/recipes/${lastRecipeId.current}"]`)
        ?.focus({ preventScroll: true });
    }
    lastRecipeId.current = recipe?.id;
  }, [recipe]);

  function openRecipe(event: MouseEvent, recipeId: string) {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    navigate(pathname, {
      state: { panelIngredient: ingredient.value, panelRecipe: recipeId } satisfies PanelState,
    });
  }

  function markButtons({ id, name: recipeName }: Cocktail, iconsOnly = false) {
    return (
      <RecipeMarkButtons
        recipeId={id}
        recipeName={recipeName}
        tried={marks.get(id)?.tried ?? false}
        favorite={marks.get(id)?.favorite ?? false}
        disabled={!ready}
        iconsOnly={iconsOnly}
        onToggle={setMark}
      />
    );
  }

  if (recipe) {
    return (
      <SidePanel
        title={recipe.name}
        titleNotes={<TastingNotes notes={recipe.tastingNotes} />}
        closeLabel="Close recipe"
        steps={2}
        back={{ label: `Back to what ${name} unlocks` }}
        footer={
          <FullRecipeLink
            recipe={recipe}
            openedFrom={{ path: pathname, name: "my bar", steps: 3 }}
          />
        }
      >
        <VersionLine recipe={recipe} />
        <RecipeBasics
          recipe={recipe}
          heading="h3"
          markButtons={markButtons(recipe)}
          ownNotes={
            <OwnNotes
              key={recipe.id}
              recipeId={recipe.id}
              marks={marks.get(recipe.id)}
              ready={ready}
              noteState={noteStates.get(recipe.id)}
              onChange={setMark}
            />
          }
          missing={<MissingIngredients recipe={recipe} bar={bar} />}
          error={error}
        />
        <OtherVersions recipe={recipe} bar={bar} heading="h3" inPanel />
      </SidePanel>
    );
  }

  return (
    <SidePanel title={name} closeLabel="Close">
      <div className="next-ingredient-note">
        <p>Unlocks {countRecipes(ingredient)}. It isn't in your bar yet.</p>
        <MakeYourOwn ingredient={{ name: ingredient.label, normalizedName: ingredient.value }} />
        <AddToShoppingList names={[ingredient.value]} bar={bar} />
      </div>
      {error && <ErrorMessage>{error}</ErrorMessage>}
      <ul ref={list} className="suggestion-list" aria-label={`Unlocked by ${name}`}>
        {matches.map((match) => (
          <li key={match.recipe.id}>
            <RecipeCard
              match={match}
              heading="h3"
              status={`Ready with ${name}`}
              markButtons={markButtons(match.recipe, true)}
              onOpen={openRecipe}
            />
          </li>
        ))}
      </ul>
    </SidePanel>
  );
}
