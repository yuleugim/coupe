import { describe, expect, it } from "vitest";
import { addGlassAndIce, findIce, iceKinds, usualIce } from "../scripts/ice.cjs";
import checkedIce from "../scripts/checked-ice.json";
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
    ["Chill a rocks glass and fill it with ice, preferably a large cube. Stir the rest with ice. Strain into the glass.", "large"],
    ["Stir with ice. Turn the rocks glass upright, add a large ice cube, and strain the drink into the glass.", "large"],
    ["Shake with ice, then add the wine to the shaker before straining it into a glass filled with ice.", "cubes"],
  ])("reads %j as %s", (steps, ice) => {
    expect(read(steps)).toBe(ice);
  });

  it.each([
    ["only shakes or stirs with it", "Shake with ice cubes. Strain into a chilled coupe."],
    ["stirs over it", "Combine in a mixing glass over ice and stir. Strain into a rocks glass."],
    ["serves without it", "Shake with ice. Pour into a tall glass. Serve without ice."],
    ["takes it out again", "Add crushed ice to a glass. Stir the rest with ice in a mixing glass. Discard the ice from the prepared glass. Strain into the glass."],
    ["has sugar cubes and ice cream", "Drop a sugar cube into a glass. Top with ice cream."],
    ["has it only for another way to serve", "Strain into any glass. If serving in a lowball glass, add one large ice cube."],
    ["has it only when served on the rocks", "Shake with ice. Strain into a cobbler glass. If served “On the rocks”, strain into an old fashioned glass filled with ice."],
    ["fills a stirring glass with it", "Add all ingredients to a stirring glass, fill with ice, stir and strain."],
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
    const add = (servedOn) => addGlassAndIce({ servedOn, glass: "Lowball", steps: ["Serve over crushed ice."] });
    expect(add("Over one large ice cube")).toMatchObject({ ice: "large" });
    expect(add("Up, without ice")).not.toHaveProperty("ice");
    expect(() => add("In a shoe")).toThrow("Unknown serving style");
  });

  it.each(Object.entries(checkedIce))("uses what a person checked for %s: %s", (id, ice) => {
    expect([null, ...iceKinds]).toContain(ice);
    const recipe = cocktailsFile.recipes.find((candidate) => candidate.id === id);
    expect(recipe).toBeDefined();
    expect(recipe.ice ?? null).toBe(ice);
  });

  it("leaves ice out of a hot drink, even where the source lists some", () => {
    const hot = addGlassAndIce({ servedOn: "Over ice cubes", glass: "Highball", steps: ["Build with hot 7 Up."] });
    expect(hot).toEqual({ servedOn: "Up, without ice", glass: "Highball", steps: ["Build with hot 7 Up."] });
  });

  it("knows a drink blended with ice from its ingredients", () => {
    const steps = ["Blend until smooth.", "Pour into a glass."];
    expect(findIce({ steps, method: "Blend", ingredients: [{ name: "Crushed ice" }] })).toBe("blended");
    expect(findIce({ steps, method: "Blend", ingredients: [{ name: "Ice cream" }] })).toBeNull();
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

describe("the ice of a recipe that doesn't say what it is served over", () => {
  const ice = (steps, glass = "Lowball", name = "Test") =>
    addGlassAndIce({ name, glass, steps: [steps], method: "Shake" }).ice;

  it("comes along from the shaker when nothing strains it out", () => {
    expect(ice("Shake with ice. Pour unstrained into the glass.")).toBe("cubes");
    expect(ice("Whip shake with crushed ice. Pour into the glass.")).toBe("crushed");
  });

  it.each([
    ["Shake with ice. Strain into the glass.", "Lowball"],
    ["Shake with ice. Pour into the glass. Serve without ice.", "Highball"],
    ["Shake until you no longer hear the ice. Pour into the glass.", "Highball"],
    ["Stir gently with ice and pour.", "Champagne"],
    ["Stir in a mixing glass with ice. Pour the drink into the glass.", "Not specified"],
  ])("is left out for %j in the glass %s", (steps, glass) => {
    expect(ice(steps, glass)).toBeUndefined();
  });

  it("is what the description says is in the glass", () => {
    const describe = (description) =>
      addGlassAndIce({ name: "Test", glass: "Lowball", steps: ["Squeeze a lemon slice into the glass."], description }).ice;
    expect(describe("The liqueur is poured into an ice-filled glass.")).toBe("cubes");
    expect(describe("It is stirred very briefly with ice.")).toBeUndefined();
  });

  it("is what drinks with that name usually have, but not in a coupe", () => {
    expect(ice("Shake and strain.", "Lowball", "House Mai-Tai")).toBe("crushed");
    expect(ice("Combine all.", "Wine", "Campari Spritz")).toBe("cubes");
    expect(ice("Shake and strain.", "Coupe", "House Mai-Tai")).toBeUndefined();
  });

  it.each(usualIce)("agrees with at least 7 in 10 other recipes: $name", ({ name, ice: usual }) => {
    const known = cocktailsFile.recipes.filter((recipe) => name.test(recipe.name) && (recipe.ice || recipe.servedOn));
    expect(known.filter((recipe) => recipe.ice === usual).length / known.length).toBeGreaterThanOrEqual(0.7);
  });
});
