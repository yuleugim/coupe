import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toShownName } from "../lib/ingredientNames";
import { ingredientCatalog } from "../lib/ingredients";
import { rankCocktails, toCanonicalName } from "../lib/matching";
import type { Cocktail } from "../lib/recipes";
import type { NewShoppingItem, ShoppingItem } from "../lib/shoppingList";
import { ErrorMessage } from "./ErrorMessage";
import type { Bar } from "./useBar";

const labels = new Map(
  ingredientCatalog.ingredients.map(({ name, normalizedName }) => [normalizedName, name]),
);

// What to buy, on My bar. Ticking something off moves it to the bar.
export function ShoppingList({ bar }: { bar: Bar }) {
  const [ticked, setTicked] = useState<string | null>(null);
  const [moved, setMoved] = useState<ShoppingItem | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { shopping, shoppingError, locked } = bar;
  const movedToBar =
    moved && bar.ingredients.find(({ normalized_name }) => normalized_name === moved.normalized_name);
  if (shopping.length === 0 && !movedToBar && !shoppingError) return null;

  // What was clicked goes away, which would lose the keyboard's place.
  const keepFocus = () => heading.current?.focus();

  async function tickOff(item: ShoppingItem) {
    setTicked(item.id);
    if (await bar.add({ label: item.name, value: item.normalized_name })) {
      setMoved(item);
      keepFocus();
    }
    setTicked(null);
  }

  async function undo(item: ShoppingItem, barId: string) {
    // On the list first, so a failure in between loses nothing.
    if (!(await bar.addToShopping([toNewItem(item)]))) return;
    if (await bar.remove(barId)) {
      setMoved(null);
      keepFocus();
    }
  }

  async function remove(item: ShoppingItem) {
    if (await bar.removeFromShopping(item.id)) keepFocus();
  }

  return (
    <section className="shopping-list" aria-labelledby="shopping-list-title">
      <h2 id="shopping-list-title" ref={heading} tabIndex={-1}>Shopping list</h2>
      {shoppingError && <ErrorMessage>{shoppingError}</ErrorMessage>}
      {shopping.length > 0 && (
        <>
          <p>Tick off what you bought to move it to your bar.</p>
          <ul>
            {shopping.map((item) => (
              <li key={item.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={ticked === item.id}
                    disabled={locked}
                    onChange={() => void tickOff(item)}
                  />
                  {toShownName(item.name)}
                </label>
                <button
                  className="button button-small button-secondary"
                  type="button"
                  disabled={locked}
                  aria-label={`Remove ${toShownName(item.name)} from your shopping list`}
                  onClick={() => void remove(item)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="shopping-list-moved">
        <p role="status">{movedToBar && `${toShownName(movedToBar.name)} is now in your bar.`}</p>
        {moved && movedToBar && (
          <button
            className="button button-link"
            type="button"
            disabled={locked}
            onClick={() => void undo(moved, movedToBar.id)}
          >
            Undo
          </button>
        )}
      </div>
    </section>
  );
}

const toNewItem = ({ name, normalized_name }: NewShoppingItem): NewShoppingItem => ({
  name,
  normalized_name,
});

// With a recipe's other controls: which required ingredients aren't in the bar.
export function MissingIngredients({ recipe, bar }: { recipe: Cocktail; bar: Bar }) {
  if (!bar.shoppingReady) return null;
  const barNames = bar.ingredients.map(({ name }) => name);
  const [{ missingRequired }] = rankCocktails({ recipes: [recipe] }, barNames);
  if (missingRequired.length === 0) return null;

  // Something on the list can also be a substitute that the recipe accepts.
  const listNames = bar.shopping.map(({ name }) => name);
  const [{ missingRequired: toAdd }] = rankCocktails({ recipes: [recipe] }, [
    ...barNames,
    ...listNames,
  ]);
  const names = missingRequired.map((name) => toShownName(labels.get(name) ?? name));

  return (
    <div className="missing-ingredients">
      <p><strong>Not in your bar:</strong> {names.join(", ")}</p>
      <AddToShoppingList names={toAdd} bar={bar} />
    </div>
  );
}

// Adds ingredients by their normalized names. Says so when they are on the list.
export function AddToShoppingList({ names, bar }: { names: string[]; bar: Bar }) {
  const justAdded = useRef(false);
  if (!bar.shoppingReady) return null;
  const listed = new Set(bar.shopping.map(({ normalized_name }) => toCanonicalName(normalized_name)));
  const toAdd = names.filter((name) => !listed.has(name));

  async function add() {
    justAdded.current = true;
    const added = await bar.addToShopping(
      toAdd.map((name) => ({ name: labels.get(name) ?? name, normalized_name: name })),
    );
    if (!added) justAdded.current = false;
  }

  return (
    <div className="add-to-shopping-list">
      {toAdd.length > 0 ? (
        <button
          className="button button-secondary"
          type="button"
          disabled={bar.locked}
          onClick={() => void add()}
        >
          Add to shopping list
        </button>
      ) : (
        <p>
          On your{" "}
          <Link
            to="/bar"
            // Takes over from the button, which would lose the keyboard's place.
            ref={(link) => {
              if (link && justAdded.current) link.focus();
              justAdded.current = false;
            }}
          >
            shopping list
          </Link>
        </p>
      )}
      {bar.shoppingError && <ErrorMessage>{bar.shoppingError}</ErrorMessage>}
    </div>
  );
}
