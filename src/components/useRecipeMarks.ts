import { useCallback, useEffect, useRef, useState } from "react";
import { noMarks, type RecipeMark, type RecipeMarksById } from "../lib/recipeMarks";
import { useSavedData } from "./useSavedData";

export type ToggleRecipeMark = (recipeId: string, mark: RecipeMark, value: boolean) => void;

export function useRecipeMarks() {
  const savedData = useSavedData();
  const [marks, setMarks] = useState<RecipeMarksById>(new Map());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(new Set<string>());

  useEffect(() => {
    if (!savedData) return;

    let active = true;
    setReady(false);
    savedData
      .listMarks()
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
  }, [savedData]);

  // Shows the change right away and undoes it if saving fails.
  const setMark = useCallback<ToggleRecipeMark>(
    (recipeId, mark, value) => {
      const key = `${mark}:${recipeId}`;
      if (!savedData || saving.current.has(key)) return;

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
      savedData
        .saveMark(recipeId, mark, value)
        .catch(() => {
          apply(!value);
          setError("Could not save that change. Please try again.");
        })
        .finally(() => saving.current.delete(key));
    },
    [savedData],
  );

  return { marks, ready, error, setMark };
}
