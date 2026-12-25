import { useCallback, useEffect, useMemo, useState } from "react";
import type { BarIngredient } from "../lib/bar";
import { toBarNames, toCanonicalName } from "../lib/matching";
import type { IngredientOption } from "../lib/recipes";
import type { NewShoppingItem, ShoppingItem } from "../lib/shoppingList";
import { useSavedData } from "./useSavedData";

// The ingredients someone has and those on their shopping list, together because
// what gets into the bar leaves the list.
export function useBar() {
  const savedData = useSavedData();
  const [ingredients, setIngredients] = useState<BarIngredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Null until it is loaded. Kept apart from the bar, which works without it.
  const [savedShopping, setSavedShopping] = useState<ShoppingItem[] | null>(null);
  const [shoppingError, setShoppingError] = useState<string | null>(null);
  const [barLoaded, setBarLoaded] = useState(false);

  useEffect(() => {
    if (!savedData) {
      setError("Your session is not available. Please log in again.");
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setBarLoaded(false);
    setSavedShopping(null);
    setShoppingError(null);
    savedData
      .listIngredients()
      .then((loaded) => {
        if (!active) return;
        setIngredients(loaded);
        setBarLoaded(true);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load your bar.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    savedData
      .listShoppingItems()
      .then((loaded) => {
        if (active) setSavedShopping(loaded);
      })
      .catch(() => {
        if (active) setShoppingError("Could not load your shopping list.");
      });
    return () => {
      active = false;
    };
  }, [savedData]);

  // Returns whether the change was saved.
  const change = useCallback(
    async (save: () => Promise<void>, failure: string): Promise<boolean> => {
      if (!savedData) return false;
      setSaving(true);
      setError(null);
      try {
        await save();
        const [loaded, shopping] = await Promise.all([
          savedData.listIngredients(),
          // The change itself worked, so this keeps the list as it was.
          savedData.listShoppingItems().catch(() => null),
        ]);
        setIngredients(loaded);
        if (shopping) setSavedShopping(shopping);
        return true;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : failure);
        return false;
      } finally {
        setSaving(false);
      }
    },
    [savedData],
  );

  const changeShopping = useCallback(
    async (save: () => Promise<void>, failure: string): Promise<boolean> => {
      if (!savedData) return false;
      setSaving(true);
      setShoppingError(null);
      try {
        await save();
        setSavedShopping(await savedData.listShoppingItems());
        return true;
      } catch (cause) {
        setShoppingError(cause instanceof Error ? cause.message : failure);
        return false;
      } finally {
        setSaving(false);
      }
    },
    [savedData],
  );

  // Something can be in both under two names, from before those were merged.
  const shopping = useMemo(() => {
    const owned = toBarNames(ingredients.map(({ name }) => name));
    return (savedShopping ?? []).filter(
      ({ normalized_name }) => !owned.has(toCanonicalName(normalized_name)),
    );
  }, [ingredients, savedShopping]);

  return {
    ingredients,
    loading,
    saving,
    error,
    add: ({ label, value }: Pick<IngredientOption, "label" | "value">) =>
      change(async () => savedData?.addIngredient(label, value), "Could not add the ingredient."),
    remove: (id: string) =>
      change(async () => savedData?.removeIngredient(id), "Could not remove the ingredient."),
    shopping,
    // Whether both are loaded, so it is known what is missing.
    shoppingReady: barLoaded && savedShopping !== null,
    shoppingError,
    addToShopping: (items: NewShoppingItem[]) =>
      changeShopping(
        async () => savedData?.addShoppingItems(items),
        "Could not add to your shopping list.",
      ),
    removeFromShopping: (id: string) =>
      changeShopping(
        async () => savedData?.removeShoppingItem(id),
        "Could not change your shopping list.",
      ),
  };
}

export type Bar = ReturnType<typeof useBar>;
