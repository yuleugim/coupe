import { useCallback, useEffect, useRef, useState } from "react";
import { useAccountReloads } from "../lib/connection";
import {
  noMarks,
  type RecipeMark,
  type RecipeMarks,
  type RecipeMarksById,
} from "../lib/recipeMarks";
import { useReadOnly } from "./useReadOnly";
import { useSavedData } from "./useSavedData";

export type SetRecipeMark = <Mark extends RecipeMark>(
  recipeId: string,
  mark: Mark,
  value: RecipeMarks[Mark],
) => void;

export type NoteState = "saved" | "failed";

// The last save of each mark that is still going on. Kept outside the pages, so
// the next page waits for a note that is saved while leaving this one.
const saves = new Map<string, Promise<void>>();

export function useRecipeMarks() {
  const savedData = useSavedData();
  const readOnly = useReadOnly();
  const reloads = useAccountReloads();
  const loadedFrom = useRef<typeof savedData>(null);
  const [marks, setMarks] = useState<RecipeMarksById>(new Map());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteStates, setNoteStates] = useState<ReadonlyMap<string, NoteState>>(new Map());
  // The marks as they are saved, to go back to when a change can't be.
  const saved = useRef(new Map<string, RecipeMarks>());

  useEffect(() => {
    if (!savedData) return;

    let active = true;
    // Loading the same account again keeps the page, and a note being written, as they are.
    if (loadedFrom.current !== savedData) {
      loadedFrom.current = savedData;
      setReady(false);
      setNoteStates(new Map());
    }
    Promise.allSettled(saves.values())
      .then(() => savedData.listMarks())
      .then((loaded) => {
        if (!active) return;
        saved.current = new Map(loaded);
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
  }, [savedData, reloads]);

  // Shows the change right away. If saving fails, it is undone, except for a
  // note, because nobody wants to write that again.
  const setMark = useCallback<SetRecipeMark>(
    (recipeId, mark, value) => {
      if (!savedData) return;

      const change = (current: RecipeMarksById, nextValue: typeof value) =>
        new Map(current).set(recipeId, {
          ...(current.get(recipeId) ?? noMarks),
          [mark]: nextValue,
        });
      const showNoteState = (state?: NoteState) => {
        if (mark !== "note") return;
        setNoteStates((current) => {
          const next = new Map(current);
          if (state) next.set(recipeId, state);
          else next.delete(recipeId);
          return next;
        });
      };

      setError(null);
      setMarks((current) => change(current, value));
      showNoteState();

      // One at a time, so an earlier change never replaces a later one.
      const key = `${mark}:${recipeId}`;
      const save = (saves.get(key) ?? Promise.resolve())
        .catch(() => {})
        .then(() => savedData.saveMark(recipeId, mark, value));
      saves.set(key, save);
      const isLast = () => saves.get(key) === save;
      save
        .then(
          () => {
            saved.current = change(saved.current, value);
            if (isLast()) showNoteState("saved");
          },
          () => {
            if (!isLast()) return;
            if (mark === "note") {
              showNoteState("failed");
              setError("Could not save your note.");
              return;
            }
            const before = (saved.current.get(recipeId) ?? noMarks)[mark];
            setMarks((current) => change(current, before));
            setError("Could not save that change. Please try again.");
          },
        )
        .finally(() => {
          if (isLast()) saves.delete(key);
        });
    },
    [savedData],
  );

  return { marks, ready, readOnly, error, noteStates, setMark };
}
