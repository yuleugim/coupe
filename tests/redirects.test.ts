import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { cocktails } from "../src/lib/recipes";

const rules = readFileSync(resolve(process.cwd(), "public/_redirects"), "utf8")
  .split(/\r?\n/)
  .filter((line) => line && !line.startsWith("#"))
  .map((line) => line.split(" "));

// Does what Cloudflare does with these rules: the first one that fits is used, and
// :splat is what the * stands for.
function follow(address: string) {
  for (const [from, to, status] of rules) {
    const [start, end] = from.split("*");
    if (!address.startsWith(start) || end !== "") continue;
    return { address: to.replace(":splat", address.slice(start.length)), status };
  }
}

describe("old recipe addresses", () => {
  it("lead to the recipe's new address for good", () => {
    expect(follow("/recipes/indexotica-aku-aku")).toEqual({ address: "/recipes/aku-aku", status: "301" });
    expect(cocktails.map(({ id }) => id)).toContain("aku-aku");
  });

  it("lead to Indexotica's recipe when another one already had the name", () => {
    const { address } = follow("/recipes/indexotica-wray-and-ting")!;
    const recipe = cocktails.find(({ id }) => address === `/recipes/${id}`);
    expect(recipe).toMatchObject({ name: "Wray & ting", source: { id: "indexotica" } });
  });

  it("are not the address of any recipe today", () => {
    expect(cocktails.filter(({ id }) => follow(`/recipes/${id}`)).map(({ id }) => id)).toEqual([]);
  });
});
