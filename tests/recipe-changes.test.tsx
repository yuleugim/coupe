import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getRecipeById } from "../src/lib/recipes";
import { toAgentRecipe } from "../worker/agentRecipe";

const negroni = getRecipeById("negroni")!;
const changed = { ...negroni, source: { ...negroni.source, changedByCoupe: "2026-12-26" } };
const unchanged = { ...negroni, source: { ...negroni.source, changedByCoupe: undefined } };

async function show(recipe: typeof negroni, sourceCodeUrl: string) {
  vi.stubEnv("VITE_SOURCE_CODE_URL", sourceCodeUrl);
  vi.resetModules();
  const { RecipeArticle } = await import("../src/components/RecipeArticle");
  render(<MemoryRouter><RecipeArticle recipe={recipe} /></MemoryRouter>);
}

afterEach(() => vi.unstubAllEnvs());

describe("a recipe that Coupe changed", () => {
  it("says when, and links to the history of its file", async () => {
    await show(changed, "https://github.com/example/coupe");
    expect(screen.getByText(/Changed by Coupe, December 26, 2026\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See changes" })).toHaveAttribute(
      "href",
      "https://github.com/example/coupe/commits/main/data/recipes/negroni.json",
    );
  });

  it("has no link when the site doesn't say where its code is", async () => {
    await show(changed, "");
    expect(screen.getByText(/Changed by Coupe/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "See changes" })).not.toBeInTheDocument();
  });

  it("says nothing on other recipes", async () => {
    await show(unchanged, "https://github.com/example/coupe");
    expect(screen.queryByText(/Changed by Coupe/)).not.toBeInTheDocument();
  });

  it("gives agents the date", () => {
    expect(toAgentRecipe(changed).source.changedByCoupe).toBe("2026-12-26");
  });
});
