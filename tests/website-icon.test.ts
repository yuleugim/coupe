import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { glassIcons } from "../src/components/RecipeIcon";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

describe("Website icon", () => {
  it("draws the same coupe glass as the recipe cards", () => {
    expect(read("public/favicon.svg")).toContain(`d="${glassIcons.Coupe}"`);
  });

  it("is linked from the page, and every linked file exists", () => {
    const page = new DOMParser().parseFromString(read("index.html"), "text/html");
    const links = [...page.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')];
    const files = links.map((link) => link.getAttribute("href"));

    expect(files).toEqual(["/favicon.ico", "/favicon.svg", "/apple-touch-icon.png"]);
    for (const file of files) expect(existsSync(resolve(process.cwd(), `public${file}`))).toBe(true);
  });
});
