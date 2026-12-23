import { useCallback, useEffect, useRef, useState } from "react";
import {
  listRecipeMarks,
  noMarks,
  saveRecipeMark,
  type RecipeMark,
  type RecipeMarksById,
} from "../lib/recipeMarks";
import { supabase } from "../lib/supabase";
import { useAuth } from "./AuthProvider";

export type ToggleRecipeMark = (recipeId: string, mark: RecipeMark, value: boolean) => void;

export function useRecipeMarks() {
  const { user } = useAuth();
  const userId = user?.id;
  const [marks, setMarks] = useState<RecipeMarksById>(new Map());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(new Set<string>());

  useEffect(() => {
    if (!supabase || !userId) return;

    let active = true;
    setReady(false);
    listRecipeMarks(supabase)
      .then((loaded) => {
        if (!active) return;
        setMarks(loaded);
        setError(null);
        setReady(true);
      })
      .catch(() => {
        if (active) setError("Could not load your tried and favorite recipes.");
      });
    return () => {
      active = false;
    };
  }, [userId]);

  // Shows the change right away and undoes it if saving fails.
  const setMark = useCallback<ToggleRecipeMark>(
    (recipeId, mark, value) => {
      const key = `${mark}:${recipeId}`;
      if (!supabase || !userId || saving.current.has(key)) return;

      const apply = (nextValue: boolean) =>
        setMarks((current) =>
          new Map(current).set(recipeId, {
            ...(current.get(recipeId) ?? noMarks),
            [mark]: nextValue,
          }),
        );

      saving.current.add(key);
      setError(null);
      apply(value);
      saveRecipeMark(supabase, userId, recipeId, mark, value)
        .catch(() => {
          apply(!value);
          setError("Could not save that change. Please try again.");
        })
        .finally(() => saving.current.delete(key));
    },
    [userId],
  );

  return { marks, ready, error, setMark };
}
