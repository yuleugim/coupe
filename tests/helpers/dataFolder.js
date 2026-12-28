import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// A small copy of data/ for testing the scripts, with two recipes.
const ingredients = [
  { name: "Gin" },
  { name: "Lime juice", otherNames: ["Fresh lime"] },
  { name: "Triple Sec", formerNames: ["Cointreau"] },
];
const source = (id, file) => ({ id, file });
export const sour = {
  name: "Test Sour",
  description: "A test drink.",
  ingredients: [
    { name: "Gin", amount: 60, unit: "ml", substitutes: ["vodka"] },
    { name: "Triple Sec", variant: "Cointreau", amount: 30, unit: "ml" },
    { name: "Lime juice", optional: true },
  ],
  method: "Shake",
  steps: ["Shake.", "Strain."],
  ice: "cubes",
  tastingNotes: ["Savory"],
  tags: ["IBA Cocktail"],
  source: source("bar-assistant-data", "data/cocktails/test-sour/data.json"),
};
export const fizz = {
  name: "Test Fizz",
  ingredients: [
    { name: "Gin", variant: "Test Bottle No. 5", amount: 2, unit: "oz", note: "Chilled" },
    { name: "Lime juice", sourceName: "Fresh lime", amount: 1, unit: "oz" },
  ],
  steps: ["Shake all the ingredients with ice."],
  glass: "Highball",
  servedOn: "Over crushed ice",
  servings: 4,
  attributions: [{ role: "Created by", name: "Test Author" }],
  references: [{ type: "Book", title: "Test Book", detail: "page 12" }],
  source: { ...source("indexotica", "recipes/book/Sours, etc/test-fizz.json"), generatedSteps: true, checkedWith: "Book" },
};

export function makeDataFolder({ recipes = {}, list = ingredients, noOriginalSteps = [] } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "coupe-test-"));
  const write = (file, value) =>
    fs.writeFileSync(path.join(dir, file), typeof value === "string" ? value : JSON.stringify(value));
  fs.mkdirSync(path.join(dir, "recipes"));
  fs.copyFileSync(path.resolve("data/sources.json"), path.join(dir, "sources.json"));
  write("ingredients.json", list);
  write("no-original-steps.json", noOriginalSteps);
  write("ingredient-recipes.json", { version: 1, recipes: [] });
  for (const [id, recipe] of Object.entries({ "test-sour": sour, "indexotica-test-fizz": fizz, ...recipes })) {
    write(`recipes/${id}.json`, recipe);
  }
  return dir;
}
