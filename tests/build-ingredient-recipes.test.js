import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { buildIngredientRecipes } from "../scripts/build-ingredient-recipes.cjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "coupe-test-"));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

function write(file, data) {
  const target = path.join(dir, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(data));
}

const quantity = (amount, unit) => ({ amount, unit });
const cordial = {
  ingredients: [
    { name: "Lime juice", technique: { technique: "clarification" }, quantity: quantity(250, "gram") },
    { name: "Salt", quantity: quantity(0.25, "tsp") },
    { name: "Sugar", quantity: quantity(2, "part") },
  ],
  instructions: ["The source's steps."],
};
write("packages/data/data/ingredients/syrup/video.json", {
  ...cordial,
  refs: [{ type: "youtube", videoId: "abc123" }],
});
write("packages/data/data/ingredients/syrup/book.json", {
  ...cordial,
  refs: [{ type: "book", title: "Test Book", page: 1 }],
});
write("data/ingredients/spiced/data.json", {
  description: "Unknown wording.\n\n- 1 cup sugar\n- 1/2 ounce ounce rum\n\nMore unknown wording.",
});

const catalog = { ingredients: [{ normalizedName: "test syrup" }] };
const build = (entry, name = "test syrup") =>
  buildIngredientRecipes({ indexotica: dir, "bar-assistant": dir }, catalog, {
    [name]: { summary: "Mix.", ...entry },
  }).recipes[0];

describe("ingredient recipe generator", () => {
  it("takes amounts, steps, and credits from Indexotica", () => {
    expect(build({ from: "indexotica", record: "syrup/video" })).toMatchObject({
      parts: ["250 g clarified lime juice", "1/4 tsp salt", "2 parts sugar"],
      steps: ["The source's steps."],
      credit: { name: "Indexotica (AGPL-3.0)" },
      video: "https://www.youtube.com/watch?v=abc123",
    });
  });

  it("doesn't copy steps from books or wording from Bar Assistant", () => {
    expect(build({ from: "indexotica", record: "syrup/book" }).steps).toEqual([]);
    const recipe = build({ from: "bar-assistant", record: "spiced", steps: ["Our step."] });
    expect(recipe.parts).toEqual(["1 cup sugar", "1/2 ounce rum"]);
    expect(JSON.stringify(recipe)).not.toContain("wording");
  });

  it("stops when an ingredient was renamed or a source dropped its recipe", () => {
    expect(() => build({ from: "coupe" }, "old name")).toThrow("unknown ingredient: old name");
    expect(() => build({ from: "indexotica", record: "syrup/gone" })).toThrow("no longer has the recipe");
    expect(() => build({ from: "coupe", steps: ["Mix."] })).toThrow("no amounts");
  });
});
