import type { TastingNote } from "../lib/recipes";

// As many as fit on one line of a phone's card.
const maxOnCard = 3;

function NoteList({ notes }: { notes: TastingNote[] }) {
  return (
    <ul className="tasting-notes" aria-label="Tasting notes">
      {notes.map(({ name }) => <li key={name} data-note={name}>{name}</li>)}
    </ul>
  );
}

interface CardTastingNotesProps {
  notes: TastingNote[];
  // Notes that must show, because the list is filtered by them.
  picked?: string[];
}

export function CardTastingNotes({ notes, picked = [] }: CardTastingNotesProps) {
  if (notes.length === 0) return null;
  const isPicked = ({ name }: TastingNote) => picked.includes(name);
  const pickedFirst = [...notes.filter(isPicked), ...notes.filter((note) => !isPicked(note))];
  const shown = new Set(pickedFirst.slice(0, Math.max(maxOnCard, picked.length)));
  return <NoteList notes={notes.filter((note) => shown.has(note))} />;
}

// Every note, beside the recipe's name.
export function TastingNotes({ notes }: { notes: TastingNote[] }) {
  return notes.length > 0 && <NoteList notes={notes} />;
}
