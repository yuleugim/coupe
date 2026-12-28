import type { Cocktail } from "../lib/recipes";
import { videoForSteps } from "../lib/videoForSteps";

interface RecipeStepsProps {
  recipe: Cocktail;
  className: string;
  note: string | null;
}

// The steps, or a link to the video for a recipe without any.
export function RecipeSteps({ recipe, className, note }: RecipeStepsProps) {
  const video = videoForSteps(recipe);
  if (video) {
    return (
      <p className="steps-video">
        <a href={video} target="_blank" rel="noreferrer">Watch video for steps</a>
      </p>
    );
  }
  return (
    <>
      <ol className={className}>
        {recipe.steps.map((step, index) => <li key={index}>{step}</li>)}
      </ol>
      {note && <p className="steps-note">{note}</p>}
    </>
  );
}
