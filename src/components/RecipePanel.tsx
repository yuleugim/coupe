import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { RecipePageState } from "../lib/recipePanel";
import type { Cocktail } from "../lib/recipes";
import { RecipeBasics } from "./RecipeBasics";
import { SidePanel } from "./SidePanel";
import { TastingNotes } from "./TastingNotes";

interface RecipePanelProps {
  recipe: Cocktail;
  openedFrom: RecipePageState["openedFrom"];
  markButtons: ReactNode;
  ownNotes: ReactNode;
  missing: ReactNode;
  error: string | null;
}

// Shows a recipe over the suggestions. Credits and sources are on the full page.
export function RecipePanel({ recipe, openedFrom, ...shown }: RecipePanelProps) {
  return (
    <SidePanel
      title={recipe.name}
      titleNotes={<TastingNotes notes={recipe.tastingNotes} />}
      closeLabel="Close recipe"
      footer={<FullRecipeLink recipe={recipe} openedFrom={openedFrom} />}
    >
      <PanelRecipe recipe={recipe} {...shown} />
    </SidePanel>
  );
}

export function PanelRecipe({ recipe, ...shown }: Omit<RecipePanelProps, "openedFrom">) {
  return (
    <>
      {recipe.tags.length > 0 && <p className="tag-list">{recipe.tags.join(" · ")}</p>}
      <RecipeBasics recipe={recipe} heading="h3" {...shown} />
    </>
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
