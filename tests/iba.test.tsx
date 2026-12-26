import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { RecipeArticle } from "../src/components/RecipeArticle";
import { cocktails, getRecipeById } from "../src/lib/recipes";

const ibaText = /IBA Cocktail|The Unforgettables|Contemporary Classics|New Era Drinks/;
const tagged = cocktails.filter(({ tags }) => tags.includes("IBA Cocktail"));

describe("IBA cocktails", () => {
  it("credit the IBA in the references, without its tags", () => {
    const { container } = render(<RecipeArticle recipe={getRecipeById("mai-tai")!} />, {
      wrapper: MemoryRouter,
    });
    expect(container).not.toHaveTextContent(ibaText);
    const references = within(screen.getByRole("region", { name: "References" }));
    expect(references.getByRole("link", { name: "IBA" })).toHaveAttribute(
      "href",
      "https://iba-world.com/mai-tai/",
    );
  });

  it("all credit the IBA, and keep the tag that search pages use", () => {
    expect(tagged).toHaveLength(89);
    for (const recipe of tagged) {
      const reference = recipe.references.find(({ title }) => title === "IBA");
      expect(reference, recipe.id).toBeDefined();
      if (reference?.url) expect(reference.url).toMatch(/^https:\/\/iba-world\.com\//);
    }
  });

  it("link to pages that moved, and have no link when the page is gone", () => {
    expect(getRecipeById("aviation")?.references[0]?.url).toBe("https://iba-world.com/iba-cocktail/aviation/");
    const gone = tagged.filter(({ references }) => references[0]?.url === null);
    expect(gone.map(({ id }) => id)).toEqual(["barracuda", "golden-dream", "yellow-bird"]);

    render(<RecipeArticle recipe={getRecipeById("barracuda")!} />, { wrapper: MemoryRouter });
    const references = screen.getByRole("region", { name: "References" });
    expect(references).toHaveTextContent(/Website IBA$/);
    expect(within(references).queryByRole("link")).toBeNull();
  });
});
