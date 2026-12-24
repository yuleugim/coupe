import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { pages, siteAddress } from "../src/lib/pages";
import { cocktails } from "../src/lib/recipes";
import { createPageFiles } from "../worker/pageFiles";
import { createMockSupabase, setMockClient } from "./helpers/mockSupabase";

vi.mock("../src/lib/supabase", async () => {
  const { mockSupabase } = await import("./helpers/mockSupabase");
  return {
    supabase: mockSupabase,
    isSupabaseConfigured: true,
    requireSupabase: () => mockSupabase,
  };
});

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
let files: Map<string, string>;

function open(fileName: string) {
  const page = new DOMParser().parseFromString(files.get(fileName)!, "text/html");
  const content = (selector: string) => page.querySelector(selector)?.getAttribute("content");
  return {
    title: page.title,
    text: page.getElementById("root")!.textContent,
    heading: page.querySelector("h1")?.textContent,
    description: content('meta[name="description"]'),
    sharedTitle: content('meta[property="og:title"]'),
    robots: content('meta[name="robots"]'),
    canonical: page.querySelector('link[rel="canonical"]')?.getAttribute("href"),
  };
}

beforeAll(() => {
  files = new Map(
    createPageFiles(read("index.html")).map(({ fileName, source }) => [fileName, source]),
  );
});

describe("page files", () => {
  it("has one for every address in the app and every recipe", () => {
    const routes = [...read("src/App.tsx").matchAll(/path="(\/[^":]*)"/g)].map(([, path]) => path);
    expect(routes.sort()).toEqual(Object.keys(pages).sort());

    const htmlFiles = [...files.keys()].filter((name) => name.endsWith(".html"));
    expect(htmlFiles).toHaveLength(routes.length + cocktails.length + 1);
    // Cloudflare's free plan allows 20,000 files.
    expect(files.size).toBeLessThan(19_000);
  });

  it("gives a recipe its own title, description and text", () => {
    const page = open("recipes/negroni.html");
    expect(page).toMatchObject({
      title: "Negroni recipe | Coupe",
      sharedTitle: "Negroni recipe | Coupe",
      heading: "Negroni",
      canonical: `${siteAddress}/recipes/negroni`,
      robots: undefined,
    });
    expect(page.description).toMatch(/^How to make Negroni with .*Campari/);
    for (const text of ["Ingredients", "Campari", "Steps", "Recipe data"]) {
      expect(page.text).toContain(text);
    }
    expect(page.text).not.toContain("What cocktails can I make?");
  });

  it("keeps the home page's introduction", () => {
    expect(open("index.html")).toMatchObject({
      title: pages["/"].title,
      heading: "What cocktails can I make?",
      canonical: `${siteAddress}/`,
      robots: undefined,
    });
    expect(files.get("index.html")).toContain('<meta name="google-site-verification" content="');
    // `npm run dev` shows index.html as it is.
    expect(read("index.html")).toContain(`<title>${pages["/"].title}</title>`);
    expect(read("index.html")).toContain(`content="${pages["/"].description}"`);
  });

  it("keeps special characters in names intact", () => {
    const recipe = cocktails.find(({ name }) => /[&"]/.test(name))!;
    expect(open(`recipes/${recipe.id}.html`).title).toBe(`${recipe.name} recipe | Coupe`);
  });

  it("lists only the pages that search engines may show in the sitemap", () => {
    const listed = [...files.get("sitemap.xml")!.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) =>
      url.slice(siteAddress.length),
    );
    const allowed = [...files.keys()]
      .filter((name) => name.endsWith(".html") && open(name).robots !== "noindex")
      .map((name) => `/${name.replace(/(^index)?\.html$/, "")}`);

    expect(listed.sort()).toEqual(allowed.sort());
    expect(listed).toEqual(expect.arrayContaining(["/", "/privacy", "/recipes/negroni"]));
    expect(listed.length).toBeLessThan(cocktails.length / 10);
    expect(files.get("robots.txt")).toContain(`Sitemap: ${siteAddress}/sitemap.xml`);
  });

  it("has a not found page that search engines skip", () => {
    expect(open("404.html")).toMatchObject({ heading: "Page not found", robots: "noindex" });
  });
});

describe("page titles in the app", () => {
  it.each([
    ["/", "What cocktails can I make?", pages["/"].title],
    ["/bar", "Ingredients I have", "My bar | Coupe"],
    ["/recipes/negroni", "Negroni", "Negroni recipe | Coupe"],
    ["/recipes/nothing", "Recipe not found", "Page not found | Coupe"],
    ["/nothing", "Page not found", "Page not found | Coupe"],
  ])("sets the title of %s", async (path, heading, title) => {
    setMockClient(createMockSupabase({ session: null }).client);
    window.history.replaceState({}, "", path);
    render(<App />);

    await waitFor(() => expect(document.title).toBe(title));
    expect(screen.getByRole("heading", { name: heading, level: 1 })).toBeInTheDocument();
    expect(window.location.pathname).toBe(path);
  });
});
