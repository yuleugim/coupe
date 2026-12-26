import { recipes } from "virtual:recipe-index";
import { maxNoteLength, noMarks, type RecipeMarks } from "../src/lib/recipeMarks";
import { recipeUrl } from "./agentRecipe";
import { sendToDatabase, type SaveConfig } from "./database";

interface MarksRow extends RecipeMarks {
  recipe_id: string;
}

export const markFilters = ["all", "tried", "favorite", "rated", "with_note"] as const;
export type MarkFilter = (typeof markFilters)[number];

// What an agent asks for. Whatever is left out stays as it is.
export interface WantedMarks extends Partial<RecipeMarks> {
  // Otherwise a note is added below the one that is there.
  replaceNote?: boolean;
}

const markNames = ["tried", "favorite", "rating", "note"] as const;

const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));

const isShown: Record<MarkFilter, (row: MarksRow) => boolean> = {
  all: ({ tried, favorite, rating, note }) => tried || favorite || rating !== null || note !== "",
  tried: ({ tried }) => tried,
  favorite: ({ favorite }) => favorite,
  rated: ({ rating }) => rating !== null,
  with_note: ({ note }) => note !== "",
};

// Favorites first, then the best rated.
const compare = (a: MarksRow, b: MarksRow) =>
  Number(b.favorite) - Number(a.favorite) ||
  (b.rating ?? 0) - (a.rating ?? 0) ||
  a.recipe_id.localeCompare(b.recipe_id);

// Adds a line, unless it is there already, such as when an agent tries again.
function addToNote(note: string, line: string): string {
  if (note === "") return line;
  return `\n${note}\n`.includes(`\n${line}\n`) ? note : `${note}\n${line}`;
}

// What one person marked, rated, and noted, as a connected agent may use it.
export class SavedMarks {
  // One request can hold several changes to the same drink. Each has to see the
  // one before, or it would write over that one's note.
  private lastChange: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly rows: MarksRow[],
    private readonly token: string,
    private readonly config: SaveConfig,
  ) {}

  // Throws a LoginError when the agent is not, or no longer, connected.
  static async load(token: string, config: SaveConfig): Promise<SavedMarks> {
    const response = await sendToDatabase(
      { method: "GET", path: "recipe_marks?select=recipe_id,tried,favorite,rating,note" },
      token,
      config,
    );
    // A recipe can leave the catalog. The site doesn't show its marks either.
    const rows = ((await response.json()) as MarksRow[]).filter(({ recipe_id }) =>
      recipesById.has(recipe_id),
    );
    return new SavedMarks(rows, token, config);
  }

  list(filter: MarkFilter, limit: number) {
    const shown = this.rows.filter(isShown[filter]).sort(compare);
    return {
      total: shown.length,
      cocktails: shown.slice(0, limit).map(({ recipe_id, tried, favorite, rating, note }) => ({
        id: recipe_id,
        name: recipesById.get(recipe_id)!.name,
        version: recipesById.get(recipe_id)!.version,
        url: recipeUrl(recipe_id),
        tried,
        favorite,
        rating,
        note: note || null,
      })),
    };
  }

  // The recipe has to be in the catalog.
  set(recipeId: string, wanted: WantedMarks): Promise<object> {
    const change = this.lastChange.then(() => this.save(recipeId, wanted));
    this.lastChange = change.catch(() => {});
    return change;
  }

  private async save(recipeId: string, { replaceNote, ...wanted }: WantedMarks) {
    const saved = this.rows.find(({ recipe_id }) => recipe_id === recipeId);
    const { tried, favorite, rating, note } = saved ?? noMarks;
    const before: RecipeMarks = { tried, favorite, rating, note };
    const after: RecipeMarks = {
      tried: wanted.tried ?? tried,
      favorite: wanted.favorite ?? favorite,
      rating: wanted.rating === undefined ? rating : wanted.rating,
      note:
        wanted.note === undefined ? note : replaceNote ? wanted.note : addToNote(note, wanted.note),
    };
    if (after.note.length > maxNoteLength) {
      return {
        nothing_changed: `With this, the note would be ${after.note.length} characters long, and ${maxNoteLength} is the most. Ask the person how to shorten it, then send the whole new note with replace_note.`,
        note,
      };
    }

    const changed = markNames.filter((mark) => after[mark] !== before[mark]);
    const pick = (marks: RecipeMarks) =>
      Object.fromEntries(changed.map((mark) => [mark, marks[mark]]));
    if (changed.length > 0) {
      // Sends only what changes, so it never overwrites anything else.
      await sendToDatabase(
        {
          method: "POST",
          path: "recipe_marks?on_conflict=user_id,recipe_id",
          prefer: "resolution=merge-duplicates,return=minimal",
          body: { recipe_id: recipeId, ...pick(after) },
        },
        this.token,
        this.config,
      );
      if (saved) Object.assign(saved, after);
      else this.rows.push({ recipe_id: recipeId, ...after });
    }
    return {
      id: recipeId,
      name: recipesById.get(recipeId)?.name,
      version: recipesById.get(recipeId)?.version,
      ...after,
      note: after.note || null,
      changed,
      before: pick(before),
    };
  }
}
