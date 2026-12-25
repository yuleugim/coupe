import type { MatchableRecipe } from "../src/lib/matching";
import type { Cocktail } from "../src/lib/recipes";

export type IndexedRecipe = MatchableRecipe & {
  // Tasting notes, strongest first. Each list is left out when it is empty.
  notes?: string[];
  estimatedNotes?: string[];
};

export function toIndexedRecipe({ id, name, ingredients, tastingNotes }: Cocktail): IndexedRecipe {
  const notes = tastingNotes.filter((note) => !note.estimated).map((note) => note.name);
  const estimatedNotes = tastingNotes.filter((note) => note.estimated).map((note) => note.name);
  return {
    id,
    name,
    ingredients: ingredients.map(({ normalizedName, optional, substitutes }) => ({
      normalizedName,
      optional,
      ...(substitutes?.length && { substitutes }),
    })),
    ...(notes.length && { notes }),
    ...(estimatedNotes.length && { estimatedNotes }),
  };
}
