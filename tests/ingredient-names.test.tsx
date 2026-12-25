import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ErrorMessage } from "../src/components/ErrorMessage";
import { angularGlasses, CardGlass, glassIcons } from "../src/components/RecipeIcon";
import { toShownName } from "../src/lib/ingredientNames";
import { toCanonicalName } from "../src/lib/matching";
import { ingredientCatalog } from "../src/lib/ingredients";

describe("ingredient names as shown", () => {
  it.each([
    ["Light Rum", "Light rum"],
    ["Navy Strength Gin", "Navy strength gin"],
    ["Crème de Cacao (White)", "Crème de cacao (white)"],
    ["Strawberry-Balsamic Gastrique", "Strawberry-balsamic gastrique"],
    // Places and people keep their capital, and products their whole name.
    ["Blended Scotch Whisky", "Blended Scotch whisky"],
    ["Old Tom Gin", "Old Tom gin"],
    ["Lillet Blanc", "Lillet Blanc"],
    ["Green Chartreuse", "Green Chartreuse"],
    ["Giffard Apéritif Syrup", "Giffard Apéritif Syrup"],
    ["Lime juice", "Lime juice"],
  ])("writes %s as %s", (name, shown) => {
    expect(toShownName(name)).toBe(shown);
  });

  it("differ only in capitals, so they still mean the same ingredient", () => {
    for (const { name, normalizedName } of ingredientCatalog.ingredients) {
      expect(toShownName(name).toLowerCase()).toBe(name.toLowerCase());
      expect(toCanonicalName(toShownName(name))).toBe(normalizedName);
    }
  });
});

describe("drawings", () => {
  it("shows a large glass only when the recipe names one", () => {
    const { container, rerender } = render(<CardGlass glass="Coupe" />);
    expect(container.querySelector(".back-bar-only > path")).toHaveAttribute("d", glassIcons.Coupe);
    expect(container.querySelector(".cyberpunk-only > path")).toHaveAttribute("d", angularGlasses.Coupe);
    rerender(<CardGlass glass="Not specified" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("draws every glass without curves in Cyberpunk, in a form drawnArea can read", () => {
    expect(Object.keys(angularGlasses).sort()).toEqual(Object.keys(glassIcons).sort());
    for (const path of Object.values(angularGlasses)) {
      expect(path).toMatch(/^(?:[ML]-?[\d.]+ -?[\d.]+|[HV]-?[\d.]+|Z)+$/);
    }
  });

  it("fills the bowl of every glass, below its rim and inside its outline", () => {
    for (const glass of Object.keys(glassIcons)) {
      const { container, unmount } = render(<CardGlass glass={glass} />);
      const drinks = container.querySelectorAll(".drink");
      expect(drinks, glass).toHaveLength(2);
      [glassIcons, angularGlasses].forEach((drawings, index) => {
        const bowl = drinks[index].querySelector("path")!.getAttribute("d")!;
        expect(bowl, glass).toMatch(/^M[^M]+z$/i);
        expect(drawings[glass].startsWith(bowl), glass).toBe(true);
      });
      const [, y, , height] = container.querySelector(".card-glass")!.getAttribute("viewBox")!.split(" ").map(Number);
      const [, top, , depth] = drinks[0].querySelector("svg")!.getAttribute("viewBox")!.split(" ").map(Number);
      expect(top, glass).toBeGreaterThan(y);
      expect(depth, glass).toBeGreaterThan(3);
      expect(top + depth, glass).toBeLessThanOrEqual(y + height);
      unmount();
    }
  });

  it("leaves the light its place inside the glass", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
    expect(css).not.toMatch(/card-glass[^{}]*::(?:before|after)/);
    const drink = css.match(/\.card-glass \.drink \{([^}]*)\}/)![1];
    expect(drink).not.toMatch(/position|top|right|bottom|left|transform|inset/);
  });

  it("puts an icon beside an error", () => {
    render(<ErrorMessage>Could not save.</ErrorMessage>);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/^Could not save\.$/);
    expect(alert.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
