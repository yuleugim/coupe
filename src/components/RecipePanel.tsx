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
  error: string | null;
}

// Shows a recipe over the suggestions. Credits and sources are on the full page.
export function RecipePanel({ recipe, openedFrom, markButtons, ownNotes, error }: RecipePanelProps) {
  return (
    <SidePanel
      title={recipe.name}
      closeLabel="Close recipe"
      footer={<FullRecipeLink recipe={recipe} openedFrom={openedFrom} />}
    >
      <PanelRecipe recipe={recipe} markButtons={markButtons} ownNotes={ownNotes} error={error} />
    </SidePanel>
  );
}

export function PanelRecipe({
  recipe,
  markButtons,
  ownNotes,
  error,
}: Omit<RecipePanelProps, "openedFrom">) {
  return (
    <>
      <TastingNotes notes={recipe.tastingNotes} />
      {recipe.tags.length > 0 && <p className="tag-list">{recipe.tags.join(" · ")}</p>}
      {markButtons}
      {error && <p className="message message-error" role="alert">{error}</p>}
      {ownNotes}
      <RecipeBasics recipe={recipe} heading="h3" />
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
