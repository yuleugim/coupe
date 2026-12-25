import { useCallback, useEffect, useId, useRef, useState } from "react";
import { maxNoteLength, maxRating, noMarks, type RecipeMarks } from "../lib/recipeMarks";
import { useAuth } from "./AuthProvider";
import { useReadOnly } from "./useReadOnly";
import type { NoteState, SetRecipeMark } from "./useRecipeMarks";

const starPath = "m12 3.2 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1-5.4-3-5.4 3 1.1-6.1-4.5-4.2 6.1-.8Z";
const stars = Array.from({ length: maxRating }, (_, index) => index + 1);
// How long after the last key a note is saved.
const saveDelay = 1_000;

interface OwnNotesProps {
  recipeId: string;
  marks: RecipeMarks | undefined;
  ready: boolean;
  noteState: NoteState | undefined;
  onChange: SetRecipeMark;
}

// A person's own rating and note. They come up once a drink is marked as tried,
// and stay when that is undone, so what someone wrote never disappears.
export function OwnNotes({ recipeId, marks = noMarks, ready, noteState, onChange }: OwnNotesProps) {
  const [writing, setWriting] = useState(false);
  const saveNote = useCallback(
    (note: string) => onChange(recipeId, "note", note),
    [recipeId, onChange],
  );
  const { tried, rating, note } = marks;
  if (!ready || !(tried || rating || note || writing)) return null;

  return (
    <section className="own-notes" aria-label="Your rating and note">
      <Rating rating={rating} onChange={(value) => onChange(recipeId, "rating", value)} />
      <Note note={note} state={noteState} onSave={saveNote} onWriting={setWriting} />
    </section>
  );
}

function Rating({ rating, onChange }: {
  rating: number | null;
  onChange: (rating: number | null) => void;
}) {
  const name = useId();
  const readOnly = useReadOnly();
  const group = useRef<HTMLFieldSetElement>(null);

  return (
    <fieldset ref={group} className="rating" disabled={readOnly}>
      <legend>Your rating</legend>
      <div className="rating-stars">
        {stars.map((star) => (
          <label key={star} data-filled={rating !== null && star <= rating}>
            <input
              className="visually-hidden"
              type="radio"
              name={name}
              aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
              checked={star === rating}
              onChange={() => onChange(star)}
            />
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={starPath} /></svg>
          </label>
        ))}
        {rating !== null && (
          <button
            className="button button-link"
            type="button"
            aria-label="Clear rating"
            onClick={() => {
              onChange(null);
              // This button goes away.
              group.current?.querySelector("input")?.focus();
            }}
          >
            Clear
          </button>
        )}
      </div>
    </fieldset>
  );
}

// Saves by itself: shortly after typing stops, and when leaving the box or the recipe.
function Note({ note, state, onSave, onWriting }: {
  note: string;
  state: NoteState | undefined;
  onSave: (note: string) => void;
  onWriting: (writing: boolean) => void;
}) {
  const { isGuest } = useAuth();
  const readOnly = useReadOnly();
  const id = useId();
  const [text, setText] = useState(note);
  const unsaved = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const save = useCallback(() => {
    window.clearTimeout(timer.current);
    if (unsaved.current === null) return;
    onSave(unsaved.current.trim());
    unsaved.current = null;
  }, [onSave]);
  useEffect(() => save, [save]);

  return (
    <div className="own-note">
      <label htmlFor={id}>Your note</label>
      <textarea
        id={id}
        rows={2}
        maxLength={maxNoteLength}
        readOnly={readOnly}
        placeholder="Such as “less syrup next time”"
        aria-describedby={`${id}-hint`}
        value={text}
        onChange={({ target }) => {
          setText(target.value);
          unsaved.current = target.value;
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(save, saveDelay);
        }}
        onFocus={() => onWriting(true)}
        onBlur={() => {
          save();
          onWriting(false);
        }}
      />
      <div className="own-note-footer">
        <p id={`${id}-hint`}>
          {isGuest ? "Saved only in this browser." : "Only you can see your rating and note."}
        </p>
        <p role="status">{state === "saved" && text.trim() === note && "Saved"}</p>
        {state === "failed" && (
          <button className="button button-link" type="button" onClick={() => onSave(text.trim())}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
