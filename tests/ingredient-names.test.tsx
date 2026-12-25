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
    expect(container.querySelector(".back-bar-only")).toHaveAttribute("d", glassIcons.Coupe);
    expect(container.querySelector(".cyberpunk-only")).toHaveAttribute("d", angularGlasses.Coupe);
    rerender(<CardGlass glass="Not specified" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("draws every glass without curves in Cyberpunk, in a form drawnArea can read", () => {
    expect(Object.keys(angularGlasses).sort()).toEqual(Object.keys(glassIcons).sort());
    for (const path of Object.values(angularGlasses)) {
      expect(path).toMatch(/^(?:[ML]-?[\d.]+ -?[\d.]+|[HV]-?[\d.]+|Z)+$/);
    }
  });

  it("cuts the drawing to the glass, so the light behind it is centered on it", () => {
    const { container } = render(<CardGlass glass="Shot" />);
    expect(container.querySelector("svg")).toHaveAttribute("viewBox", "7 7 10 13");
  });

  it("gives the light no position of its own", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
    const rules = [...css.matchAll(/([^{}]*card-glass[^{}]*::(?:before|after)[^{}]*)\{([^}]*)\}/g)];
    expect(rules).toHaveLength(1);
    const [, selector, light] = rules[0];
    expect(selector.trim().endsWith("\n.card-glass::before")).toBe(true);
    expect(light).toContain("top: 50%;");
    expect(light).toContain("left: 50%;");
    expect(light).toContain("transform: translate(-50%, -50%);");
    expect(light).not.toMatch(/\dpx|right|bottom|inset|margin/);
  });

  it("puts an icon beside an error", () => {
    render(<ErrorMessage>Could not save.</ErrorMessage>);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/^Could not save\.$/);
    expect(alert.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
