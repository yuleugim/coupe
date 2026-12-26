import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { RecipePageState } from "../lib/recipePanel";
import type { Cocktail } from "../lib/recipes";
import { RecipeBasics } from "./RecipeBasics";
import { SidePanel } from "./SidePanel";
import { TastingNotes } from "./TastingNotes";
import type { Bar } from "./useBar";
import { OtherVersions, VersionLine } from "./Versions";

interface RecipePanelProps {
  recipe: Cocktail;
  bar: Bar;
  openedFrom: RecipePageState["openedFrom"];
  markButtons: ReactNode;
  ownNotes: ReactNode;
  missing: ReactNode;
  error: string | null;
  // For a recipe from "Pick for me": why this one, and a button for the next.
  note?: ReactNode;
  pickAnother?: ReactNode;
}

// Shows a recipe over the suggestions. Credits and sources are on the full page.
export function RecipePanel({
  recipe,
  bar,
  openedFrom,
  note,
  pickAnother,
  ...shown
}: RecipePanelProps) {
  return (
    <SidePanel
      title={recipe.name}
      titleNotes={<TastingNotes notes={recipe.tastingNotes} />}
      closeLabel="Close recipe"
      footer={
        <>
          {pickAnother}
          <FullRecipeLink recipe={recipe} openedFrom={openedFrom} />
        </>
      }
    >
      {note}
      <VersionLine recipe={recipe} />
      <RecipeBasics recipe={recipe} heading="h3" {...shown} />
      <OtherVersions recipe={recipe} bar={bar} heading="h3" inPanel />
    </SidePanel>
  );
}

export function FullRecipeLink({
  recipe,
  openedFrom,
}: Pick<RecipePanelProps, "recipe" | "openedFrom">) {
  return (
    <Link
      className="button button-secondary"
      to={`/recipes/${recipe.id}`}
      state={{ openedFrom } satisfies RecipePageState}
    >
      Full recipe and credits
    </Link>
  );
}
