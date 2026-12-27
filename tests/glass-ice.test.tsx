import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { RecipeArticle } from "../src/components/RecipeArticle";
import { angularGlasses, CardGlass, glassIcons } from "../src/components/RecipeIcon";
import { cocktails, getRecipeById, unspecified, type Ice } from "../src/lib/recipes";

const kinds: Ice[] = ["cubes", "large", "crushed", "blended"];

describe("the ice in a card's glass", () => {
  const draw = (glass: string, ice?: Ice) => render(<CardGlass glass={glass} ice={ice} />).container;

  it("draws none unless the recipe has some", () => {
    expect(draw("Lowball").querySelector(".ice")).toBeNull();
    // It used to have a cube whatever the recipe said.
    expect(glassIcons.Lowball).toBe("M4.5 7h15l-1.2 13H5.7ZM5 11h14");
  });

  it("draws every kind in every glass, in both looks", () => {
    for (const glass of Object.keys(glassIcons)) {
      for (const ice of kinds) {
        const { container, unmount } = render(<CardGlass glass={glass} ice={ice} />);
        const groups = container.querySelectorAll(".ice");
        expect(groups, `${ice} in ${glass}`).toHaveLength(2);
        for (const group of groups) {
          expect(group.querySelector("rect, path.slush, path.shard"), `${ice} in ${glass}`).not.toBeNull();
          expect(group.innerHTML, `${ice} in ${glass}`).not.toMatch(/NaN|Infinity/);
        }
        unmount();
      }
    }
  });

  it("draws one large cube, or at least two small ones", () => {
    for (const glass of Object.keys(glassIcons)) {
      const count = (ice: Ice) => draw(glass, ice).querySelectorAll(".back-bar-only .ice-cube").length;
      expect(count("large"), glass).toBe(1);
      expect(count("cubes"), glass).toBeGreaterThan(1);
    }
  });

  it("cuts crushed ice off at the glass, each with its own shape", () => {
    const { container } = render(
      <>
        <CardGlass glass="Lowball" ice="crushed" />
        <CardGlass glass="Coupe" ice="crushed" />
      </>,
    );
    const ids = [...container.querySelectorAll("clipPath")].map(({ id }) => id);
    expect(new Set(ids).size).toBe(4);
    for (const id of ids) expect(container.querySelector(`[clip-path="url(#${id})"]`)).not.toBeNull();
    expect(container.querySelector("clipPath path")).toHaveAttribute("d", "M4.5 7h15l-1.2 13H5.7Z");
  });

  it("fills the glass to the rim with crushed ice, and shows no line for the drink", () => {
    const outline = (ice?: Ice) => draw("Highball", ice).querySelector(".back-bar-only > path")!.getAttribute("d");
    expect(outline("cubes")).toBe(glassIcons.Highball);
    expect(outline("crushed")).toBe("M7 3h10l-.7 18H7.7Z");
  });

  it("only knows kinds of ice that can be drawn", () => {
    for (const { id, ice } of cocktails) if (ice) expect(kinds, id).toContain(ice);
  });
});

// The lowest point where a line or curve of a drawing ends
function lowestPoint(path: string) {
  let [y, start, lowest] = [0, 0, 0];
  for (const [, command, values] of path.matchAll(/([a-z])([^a-z]*)/gi)) {
    const numbers = (values.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    const kind = command.toUpperCase();
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, A: 7, Z: 0 }[kind];
    if (size === undefined || (size && numbers.length % size)) throw new Error(`Can't read ${command}${values}`);
    if (kind === "Z") y = start;
    else if (kind !== "H") {
      for (let end = size - 1; end < numbers.length; end += size) {
        y = command === kind ? numbers[end] : y + numbers[end];
        if (kind === "M" && end === size - 1) start = y;
        lowest = Math.max(lowest, y);
      }
    }
  }
  return lowest;
}

describe("a large glass on its shelf", () => {
  it("reaches the lower edge of its picture, in both looks", () => {
    for (const glass of Object.keys(glassIcons)) {
      const { container, unmount } = render(<CardGlass glass={glass} />);
      const picture = container.querySelector(".card-glass")!;
      const [, y, , height] = picture.getAttribute("viewBox")!.split(" ").map(Number);
      expect(lowestPoint(glassIcons[glass]), glass).toBeCloseTo(y + height);
      expect(lowestPoint(angularGlasses[glass]), glass).toBeCloseTo(y + height);
      // Room left by rounding goes above the glass.
      expect(picture, glass).toHaveAttribute("preserveAspectRatio", "xMidYMax meet");
      unmount();
    }
  });

  it("overlaps the shelf on cards and recipe pages, so no gap can show", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
    expect(css).toContain("--glass-foot: calc(1em / 48 - 1px);");
    expect(css).toMatch(/\.suggestion-footer \.card-glass \{[^}]*bottom: calc\(var\(--glass-foot\) - var\(--footer-raise\)\);/);
    expect(css).toMatch(/\.recipe-header \.card-glass \{[^}]*margin: \S+ \S+ var\(--glass-foot\) auto;/);
  });
});

describe("the large glass on a recipe page", () => {
  const open = (id: string) =>
    render(<RecipeArticle recipe={getRecipeById(id)!} />, { wrapper: MemoryRouter }).container;

  it("stands beside the name, with the recipe's ice", () => {
    const page = open("negroni");
    expect(page.querySelectorAll(".recipe-header .card-glass")).toHaveLength(1);
    expect(page.querySelectorAll(".recipe-header .back-bar-only .ice-cube").length).toBeGreaterThan(1);
  });

  it("has no ice when the recipe has none", () => {
    const page = open("sazerac");
    expect(page.querySelector(".recipe-header .card-glass")).not.toBeNull();
    expect(page.querySelector(".ice")).toBeNull();
  });

  it("leaves the small icon beside the glass's name without ice", () => {
    const page = open("bramble");
    expect(page.querySelector(".recipe-meta .recipe-icon")).not.toBeNull();
    expect(page.querySelector(".recipe-meta .ice")).toBeNull();
  });

  it("is left out when the recipe names no glass", () => {
    // Every recipe names one for now, so this one is made up.
    const recipe = { ...getRecipeById("negroni")!, glass: unspecified };
    const { container } = render(<RecipeArticle recipe={recipe} />, { wrapper: MemoryRouter });
    expect(container.querySelector(".card-glass")).toBeNull();
  });
});
