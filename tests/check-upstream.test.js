import { describe, expect, it } from "vitest";
import { compareUpstream, formatUpstream, layouts, recipeKey } from "../scripts/check-upstream.cjs";

const layout = layouts.indexotica;
const file = (name) => `packages/data/data/recipes/book/test/${name}.json`;
const own = (name, more) => ({ id: `indexotica-${name}`, name, source: { file: file(name) }, ...more });
const compare = (before, after, ours) =>
  compareUpstream(new Map(Object.entries(before)), new Map(Object.entries(after)), ours, layout);

describe("changes in the sources", () => {
  it("lists only the parts of a recipe that differ, and whether Coupe changed it too", () => {
    const old = { name: "Fizz", glass: "coupe", steps: ["Shake.", "Strain."] };
    const recipe = { ...old, steps: ["Shake.", "Fine strain."] };
    const ours = [own("fizz", { changes: [{ date: "2026-12-26", what: "x" }] })];
    const { changed } = compare({ [file("fizz")]: old }, { [file("fizz")]: recipe }, ours);
    expect(changed).toEqual([
      {
        id: "indexotica-fizz",
        file: file("fizz"),
        edited: true,
        lines: ['steps - "Strain."', 'steps + "Fine strain."'],
      },
    ]);
  });

  it("tells a new drink from another version of one Coupe has", () => {
    const after = { [file("a")]: { name: "The Zombie (1930)" }, [file("b")]: { name: "Brand New" } };
    expect(compare({}, after, [own("zombie")]).added).toEqual([
      { file: file("a"), name: "The Zombie (1930)", existing: "indexotica-zombie" },
      { file: file("b"), name: "Brand New", existing: null },
    ]);
    expect(recipeKey("Corpse Reviver #2")).toBe(recipeKey("Corpse Reviver No. 2"));
  });

  it("knows a moved recipe from a removed one", () => {
    const moved = file("fizz").replace("/test/", "/other/");
    const before = { [file("fizz")]: { name: "Fizz" }, [file("sour")]: { name: "Sour" } };
    const result = compare(before, { [moved]: { name: "Fizz" } }, [own("fizz"), own("sour")]);
    expect(result.moved).toEqual([{ id: "indexotica-fizz", from: file("fizz"), to: moved }]);
    expect(result.removed).toEqual([{ id: "indexotica-sour", file: file("sour") }]);
    expect(result.added).toEqual([]);
  });

  it("only counts changes to recipes that Coupe left out, and says when there is nothing", () => {
    const result = compare({ [file("x")]: { name: "X" } }, { [file("x")]: { name: "Y" } }, []);
    expect(formatUpstream(result, "https://example.com/")).toContain("Coupe doesn't have: 1");
    expect(formatUpstream(compare({}, {}, []), "")).toContain("No recipe changed.");
  });
});
