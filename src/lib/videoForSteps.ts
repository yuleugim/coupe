import type { Cocktail } from "./recipes";

// The video to watch when Coupe has no steps for a recipe.
export const videoForSteps = ({ steps, references }: Cocktail) =>
  steps.length === 0
    ? references.find(({ type, url }) => type === "Video" && url)?.url ?? undefined
    : undefined;
