import { useCallback, useEffect, useState } from "react";
import type { BarIngredient } from "../lib/bar";
import type { IngredientOption } from "../lib/recipes";
import { useSavedData } from "./useSavedData";

// The ingredients someone has, and the changes they can make to them.
export function useBar() {
  const savedData = useSavedData();
  const [ingredients, setIngredients] = useState<BarIngredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!savedData) {
      setError("Your session is not available. Please log in again.");
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    savedData
      .listIngredients()
      .then((loaded) => {
        if (active) setIngredients(loaded);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load your bar.");
      })
      .finally(() => {
        if (active) setLoading(false);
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
        setIngredients(await savedData.listIngredients());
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

  return {
    ingredients,
    loading,
    saving,
    error,
    add: ({ label, value }: IngredientOption) =>
      change(async () => savedData?.addIngredient(label, value), "Could not add the ingredient."),
    remove: (id: string) =>
      change(async () => savedData?.removeIngredient(id), "Could not remove the ingredient."),
  };
}

export type Bar = ReturnType<typeof useBar>;
