import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { cocktails } from "../src/lib/recipes";

const rules = readFileSync(resolve(process.cwd(), "public/_redirects"), "utf8")
  .split(/\r?\n/)
  .filter((line) => line && !line.startsWith("#"))
  .map((line) => line.split(" "));

const firstPattern = rules.findIndex(([from]) => from.includes("*"));

// Does what Cloudflare does with these rules: exact addresses above the patterns go
// first, and :splat is what the * stands for.
function follow(address: string) {
  const exact = rules.slice(0, firstPattern).find(([from]) => from === address);
  if (exact) return { address: exact[1], status: exact[2] };
  const fitting = rules.filter(([from]) => from.endsWith("*") && address.startsWith(from.slice(0, -1)));
  // The live site has them in another order, so only one may fit.
  expect(fitting.length).toBeLessThan(2);
  if (fitting.length === 0) return;
  const [[from, to, status]] = fitting;
  return { address: to.replace(":splat", address.slice(from.length - 1)), status };
}

describe("old recipe addresses", () => {
  it("lead to the recipe's new address for good", () => {
    expect(follow("/recipes/indexotica-aku-aku")).toEqual({ address: "/recipes/aku-aku", status: "301" });
    expect(cocktails.map(({ id }) => id)).toContain("aku-aku");
  });

  it.each(["", "/"])("lead to Indexotica's recipe when another one already had the name", (end) => {
    const { address } = follow(`/recipes/indexotica-wray-and-ting${end}`)!;
    const recipe = cocktails.find(({ id }) => address === `/recipes/${id}`);
    expect(recipe).toMatchObject({ name: "Wray & ting", source: { id: "indexotica" } });
  });

  it("are not the address of any recipe today", () => {
    expect(cocktails.filter(({ id }) => follow(`/recipes/${id}`)).map(({ id }) => id)).toEqual([]);
  });
});
