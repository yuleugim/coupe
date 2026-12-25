import { describe, expect, it } from "vitest";
import { addIce, findIce } from "../scripts/ice.cjs";
import cocktailsFile from "../src/data/cocktails.json";

describe("the ice a recipe's steps give the finished drink", () => {
  const read = (steps, method = "Shake") => findIce({ steps: [steps], method });

  it.each([
    ["Shake with ice. Strain into a rocks glass over ice.", "cubes"],
    ["Shake with ice and strain into an ice-filled Collins glass.", "cubes"],
    ["Pour the ingredients into an old fashioned glass filled with ice cubes.", "cubes"],
    ["Stir with ice. Strain into a rocks glass over a large ice cube.", "large"],
    ["Stir with ice, strain over a large rock into a rocks glass.", "large"],
    ["Shake with ice. Strain into a glass filled with crushed ice.", "crushed"],
    ["Muddle in a julep cup. Fill with pebble ice.", "crushed"],
    ["Add everything to a glass, add ice, and stir.", "cubes"],
  ])("reads %j as %s", (steps, ice) => {
    expect(read(steps)).toBe(ice);
  });

  it.each([
    ["only shakes or stirs with it", "Shake with ice cubes. Strain into a chilled coupe."],
    ["stirs over it", "Combine in a mixing glass over ice and stir. Strain into a rocks glass."],
    ["serves without it", "Shake with ice. Pour into a tall glass. Serve without ice."],
    ["takes it out again", "Add crushed ice to a glass. Stir the rest with ice in a mixing glass. Discard the ice from the prepared glass. Strain into the glass."],
    ["has sugar cubes and ice cream", "Drop a sugar cube into a glass. Top with ice cream."],
    ["doesn't say", "Shake."],
  ])("finds none when a recipe %s", (_, steps) => {
    expect(read(steps)).toBeNull();
  });

  it("knows a drink blended with ice from one poured over ice after blending", () => {
    expect(read("Blend with ice until smooth. Pour into a glass.", "Blend")).toBe("blended");
    expect(read("Flash blend with ice. Pour into a glass over crushed ice.", "Blend")).toBe("crushed");
    expect(read("Blend until smooth. Pour into a glass.", "Blend")).toBeNull();
  });

  it("uses the serving style where the source gives one", () => {
    const add = (servedOn) => addIce({ servedOn, steps: ["Serve over crushed ice."] });
    expect(add("Over one large ice cube")).toMatchObject({ ice: "large" });
    expect(add("Up, without ice")).not.toHaveProperty("ice");
    expect(() => add("In a shoe")).toThrow("Unknown serving style");
  });

  it("is in the catalog for well-known drinks", () => {
    const ice = Object.fromEntries(
      ["daiquiri", "negroni", "oaxaca-old-fashioned", "bramble", "sazerac"].map((id) => [id, cocktailsFile.recipes.find((recipe) => recipe.id === id).ice]),
    );
    expect(ice).toEqual({
      daiquiri: undefined,
      negroni: "cubes",
      "oaxaca-old-fashioned": "large",
      bramble: "crushed",
      sazerac: undefined,
    });
  });
});
