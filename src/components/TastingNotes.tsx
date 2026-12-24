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

function describeEstimates(notes: TastingNote[]): string | null {
  const estimated = notes.filter((note) => note.estimated).map(({ name }) => name);
  if (estimated.length === 0) return null;
  if (estimated.length === notes.length) return "Estimated from the ingredients";
  const names = new Intl.ListFormat("en").format(estimated);
  return `${names} ${estimated.length === 1 ? "is" : "are"} estimated from the ingredients`;
}

// Every note, and which of them the source doesn't give.
export function TastingNotes({ notes }: { notes: TastingNote[] }) {
  if (notes.length === 0) return null;
  const estimates = describeEstimates(notes);
  return (
    <div className="recipe-tasting-notes">
      <NoteList notes={notes} />
      {estimates && <p>{estimates}</p>}
    </div>
  );
}
