import { describe, expect, it } from "vitest";
import { cocktails, getRecipeById } from "../src/lib/recipes";
import { getDrinkId } from "../src/lib/versions";
import { countMistakes, findByName, toNameWords } from "../worker/findByName";

const names = new Map(cocktails.map(({ id, name }) => [id, name]));

function find(name: string) {
  const result = findByName(name);
  if (result.kind === "found") return names.get(result.id);
  return result.kind === "none" ? [] : result.recipes.map((recipe) => recipe.name);
}

describe("finding a drink by name", () => {
  it.each([
    ["LAST WORD", "Last word"],
    ["the last word", "Last word"],
    ["naked & famous", "Naked and Famous"],
    ["Pina Colada", "Piña Colada"],
    ["pinacolada", "Piña Colada"],
    ["Bees Knees", "Bee’s Knees"],
    ["Whisky Sour", "Whiskey Sour"],
    ["Corpse Reviver No. 2", "Corpse Reviver №2"],
    ["corpse reviver 2", "Corpse Reviver №2"],
    ["Negroni cocktail", "Negroni"],
    ["French 75", "French 75"],
  ])("takes %s for the same name as %s", (name, expected) => {
    expect(findByName(name)).toMatchObject({ kind: "found", misspelled: false });
    expect(find(name)).toBe(expected);
  });

  it.each([
    ["Negorni", "Negroni"],
    ["daquiri", "Daiquiri"],
    ["margherita", "Margarita"],
    ["Old Fashion", "Old Fashioned"],
    ["Manhatten", "Manhattan"],
    ["Tom Colins", "Tom Collins"],
  ])("forgives the spelling of %s", (name, expected) => {
    expect(findByName(name)).toMatchObject({ kind: "found", misspelled: true });
    expect(find(name)).toBe(expected);
  });

  it.each([
    ["Godmother", "Godfather"],
    ["French 85", "French 75"],
    ["Jack Roze", "Jack Rose"],
    ["Mezcal Negroni", "White Mezcal Negroni"],
  ])("only suggests a different drink for %s", (name, expected) => {
    expect(findByName(name).kind).toBe("similar");
    expect(find(name)).toContain(expected);
  });

  it("lists the drinks when several fit", () => {
    expect(findByName("Corpse Reviver")).toMatchObject({ kind: "several" });
    expect(find("Cosmo")).toContain("Cosmopolitan");
    const sours = findByName("sour");
    expect(sours).toMatchObject({ kind: "several", total: expect.any(Number) });
    expect(sours.kind === "several" && sours.total > sours.recipes.length).toBe(true);
    expect(find("sour")).toHaveLength(8);
  });

  it.each(["Purple Unicorn Fizz", "", "the", "!!!", "日本"])("finds nothing for %j", (name) => {
    expect(findByName(name)).toEqual({ kind: "none" });
  });

  it("finds every drink by its own name", () => {
    for (const recipe of cocktails) {
      const id = getDrinkId(recipe);
      const result = findByName(recipe.name);
      if (result.kind === "found") expect(result.misspelled).toBe(false);
      const found = result.kind === "found" ? [result.id] : result.kind === "several" ? result.recipes.map((one) => one.id) : [];
      // A version with another spelling, such as "Vesper Martini", is found by itself.
      expect(found.map((one) => getDrinkId(getRecipeById(one)!))).toContain(id);
    }
  });

  it("finds a version by its name and source", () => {
    const smugglers = { kind: "found", id: "mai-tai-smugglers-cove", misspelled: false };
    expect(findByName("Mai Tai")).toEqual({ kind: "found", id: "mai-tai", misspelled: false });
    expect(findByName("Mai-Tai, Smuggler's Cove")).toEqual(smugglers);
    expect(findByName("smugglers cove mai tai")).toEqual(smugglers);
  });

  it("has room for the words of every name", () => {
    expect(Math.max(...cocktails.map(({ name }) => toNameWords(name).length))).toBeLessThanOrEqual(12);
  });

  it("counts two swapped letters as one mistake", () => {
    expect(countMistakes("negorni", "negroni", 2)).toBe(1);
    expect(countMistakes("martini", "martinez", 2)).toBe(2);
    expect(countMistakes("negroni", "martini", 2)).toBe(Infinity);
  });
});
