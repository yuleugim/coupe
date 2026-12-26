import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { RecipeArticle } from "../src/components/RecipeArticle";
import { getRecipeById } from "../src/lib/recipes";
import { toAgentRecipe } from "../worker/agentRecipe";

it("tells people and agents what Coupe changed in a recipe", () => {
  const negroni = getRecipeById("negroni")!;
  const changes = [{ date: "2026-12-26", what: "Added the ice." }];
  const recipe = { ...negroni, source: { ...negroni.source, changes } };
  render(<MemoryRouter><RecipeArticle recipe={recipe} /></MemoryRouter>);

  expect(screen.getByText("Changed by Coupe on 2026-12-26: Added the ice.")).toBeInTheDocument();
  expect(toAgentRecipe(recipe).source.changes).toEqual(changes);
});
