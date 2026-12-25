import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { RecipeArticle } from "../src/components/RecipeArticle";
import { PanelRecipe } from "../src/components/RecipePanel";
import { cocktails, getRecipeById, getShownTags } from "../src/lib/recipes";

const ibaText = /IBA Cocktail|The Unforgettables|Contemporary Classics|New Era Drinks/;
const tagged = cocktails.filter(({ tags }) => tags.includes("IBA Cocktail"));

describe("IBA cocktails", () => {
  it("credit the IBA in the references, not in the tags", () => {
    const { container } = render(<RecipeArticle recipe={getRecipeById("mai-tai")!} />, {
      wrapper: MemoryRouter,
    });
    expect(container.querySelector(".tag-list")).toHaveTextContent(/^Tiki$/);
    expect(container).not.toHaveTextContent(ibaText);
    const references = within(screen.getByRole("region", { name: "References" }));
    expect(references.getByRole("link", { name: "IBA" })).toHaveAttribute(
      "href",
      "https://iba-world.com/mai-tai/",
    );
  });

  it("have no tag line in the panel when nothing else is left", () => {
    const { container } = render(
      <PanelRecipe recipe={getRecipeById("daiquiri")!} markButtons={null} ownNotes={null} missing={null} error={null} />,
      { wrapper: MemoryRouter },
    );
    expect(container.querySelector(".tag-list")).toBeNull();
    expect(container).not.toHaveTextContent(ibaText);
  });

  it("all credit the IBA, and keep the tag that search pages use", () => {
    expect(tagged).toHaveLength(89);
    for (const recipe of tagged) {
      const reference = recipe.references.find(({ title }) => title === "IBA");
      expect(reference, recipe.id).toBeDefined();
      if (reference?.url) expect(reference.url).toMatch(/^https:\/\/iba-world\.com\//);
    }
    expect(cocktails.flatMap(getShownTags).filter((tag) => ibaText.test(tag))).toEqual([]);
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
