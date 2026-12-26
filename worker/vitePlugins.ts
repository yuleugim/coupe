import { readFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv, runnerImport, type Plugin } from "vite";
import { isAlwaysAvailable } from "../src/lib/alwaysAvailable.ts";
import { getDrinkId, groupVersions } from "../src/lib/versions.ts";
import { readVisitsToken } from "../src/lib/visitsToken.ts";
import type { CocktailCatalog, IngredientCatalog } from "../src/lib/recipes";
import { toAgentRecipe } from "./agentRecipe.ts";
import { toIndexedRecipe } from "./recipeIndex.ts";
import { createServiceWorker } from "./serviceWorkerFile.ts";
import { createHeadersFile, type HeaderSettings } from "./siteHeaders.ts";

const moduleId = "virtual:saveable-items";
const recipeIndexId = "virtual:recipe-index";
const readData = (file: string) =>
  JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), "utf8"));

// Builds the recipe data again when a file in data/ is saved during `npm run dev`. The
// page then reloads, because it uses the built files.
export function recipeData(): Plugin {
  return {
    name: "coupe-recipe-data",
    apply: "serve",
    configureServer(server) {
      const folder = fileURLToPath(new URL("../data/", import.meta.url));
      const { build } = createRequire(import.meta.url)("../scripts/build-data.cjs");
      let timer: ReturnType<typeof setTimeout> | undefined;
      server.watcher.on("all", (_event, file) => {
        if (!resolve(file).startsWith(folder)) return;
        // Saving many files at once builds once.
        clearTimeout(timer);
        timer = setTimeout(() => {
          try {
            build({ log: (text: string) => server.config.logger.info(text) });
          } catch (cause) {
            server.config.logger.error(cause instanceof Error ? cause.message : String(cause));
          }
        }, 200);
      });
    },
  };
}

// Gives the endpoint only the names and ids from the catalogs. They are taken
// from the same files the app uses, so there is no second list to keep updated,
// and the Worker doesn't have to load several MB of recipes.
export function saveableItems(): Plugin {
  return {
    name: "coupe-saveable-items",
    resolveId: (id) => (id === moduleId ? `\0${moduleId}` : undefined),
    load(id) {
      if (id !== `\0${moduleId}`) return;
      const { ingredients } = readData("ingredients.json") as IngredientCatalog;
      const { recipes } = readData("cocktails.json") as CocktailCatalog;
      const names = ingredients
        .filter(({ normalizedName }) => !isAlwaysAvailable(normalizedName))
        .map(({ normalizedName, name }) => [normalizedName, name]);
      const formerNames = ingredients
        .flatMap((ingredient) => ingredient.formerNames ?? [])
        .map((name) => [name.toLowerCase(), name]);
      return [
        `export const formerIngredients = ${JSON.stringify(formerNames)};`,
        `export const ingredients = ${JSON.stringify(names)};`,
        `export const recipeIds = ${JSON.stringify(recipes.map(({ id: recipeId }) => recipeId))};`,
      ].join("\n");
    },
  };
}

// Adds a file for every page, the sitemap, and robots.txt to the built site.
export function pageFiles(): Plugin {
  return {
    name: "coupe-page-files",
    apply: "build",
    generateBundle: {
      order: "post",
      async handler(_options, bundle) {
        const index = bundle["index.html"];
        // The build of the endpoint has no pages.
        if (index?.type !== "asset") return;
        const { module } = await runnerImport<typeof import("./pageFiles")>(
          fileURLToPath(new URL("./pageFiles.tsx", import.meta.url)),
        );
        for (const { fileName, source } of module.createPageFiles(String(index.source))) {
          if (fileName === "index.html") index.source = source;
          else this.emitFile({ type: "asset", fileName, source });
        }
      },
    },
  };
}

// Writes the headers that Cloudflare adds to every page. Goes after pageFiles, which
// finishes index.html.
export function siteHeaders(): Plugin {
  let settings: HeaderSettings = {};
  return {
    name: "coupe-site-headers",
    apply: "build",
    configResolved(config) {
      settings = {
        // The same setting that src/lib/supabase.ts connects to.
        supabaseUrl: config.env.VITE_SUPABASE_URL,
        countsVisits: readVisitsToken(config.env.VITE_WEB_ANALYTICS_TOKEN) !== null,
      };
    },
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const index = bundle["index.html"];
        // The build of the endpoint has no pages.
        if (index?.type !== "asset") return;
        const source = createHeadersFile(String(index.source), settings);
        this.emitFile({ type: "asset", fileName: "_headers", source });
      },
    },
  };
}

// Writes the service worker for the installed app. Goes after pageFiles, which
// finishes index.html.
export function offlineApp(): Plugin {
  return {
    name: "coupe-offline-app",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const index = bundle["index.html"];
        // The build of the endpoint has no pages.
        if (index?.type !== "asset") return;
        const files = Object.keys(bundle)
          .filter((name) => name.startsWith("assets/") && !name.endsWith(".map"))
          .sort()
          .map((name) => `/${name}`);
        const code = readFileSync(new URL("../src/serviceWorker.js", import.meta.url), "utf8");
        const source = createServiceWorker(code, files, String(index.source));
        this.emitFile({ type: "asset", fileName: "sw.js", source });
      },
    },
  };
}

// Gives the endpoint for agents only what matching needs from each recipe.
export function recipeIndex(): Plugin {
  return {
    name: "coupe-recipe-index",
    resolveId: (id) => (id === recipeIndexId ? `\0${recipeIndexId}` : undefined),
    load(id) {
      if (id !== `\0${recipeIndexId}`) return;
      const { recipes } = readData("cocktails.json") as CocktailCatalog;
      return `export const recipes = ${JSON.stringify(recipes.map(toIndexedRecipe))};`;
    },
  };
}

// Writes each full recipe to its own file next to the site. The endpoint sends
// one of them at a time, because reading the whole catalog would take longer
// than a request may on Cloudflare's free plan.
export function recipeFiles(): Plugin {
  let isSiteBuild = false;
  return {
    name: "coupe-recipe-files",
    apply: "build",
    configResolved(config) {
      isSiteBuild = !config.build.ssr;
    },
    generateBundle() {
      if (!isSiteBuild) return;
      const { recipes } = readData("cocktails.json") as CocktailCatalog;
      const drinks = groupVersions(recipes);
      for (const recipe of recipes) {
        this.emitFile({
          type: "asset",
          fileName: `recipe-data/${recipe.id}.json`,
          source: JSON.stringify(toAgentRecipe(recipe, drinks.get(getDrinkId(recipe)))),
        });
      }
    },
  };
}

// Runs the endpoint inside `npm run dev`, with COUPE_SAVE_KEY from .env.local.
export function devEndpoint(): Plugin {
  return {
    name: "coupe-dev-endpoint",
    apply: "serve",
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, "COUPE_");
      server.middlewares.use(async (request, response, next) => {
        if (!request.url?.startsWith("/api/")) return next();
        try {
          const { default: worker } = await server.ssrLoadModule("/worker/index.ts");
          const result: Response = await worker.fetch(await toRequest(request), env);
          response.writeHead(result.status, Object.fromEntries(result.headers));
          response.end(await result.text());
        } catch (cause) {
          next(cause);
        }
      });
    },
  };
}

async function toRequest(request: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return new Request(new URL(request.url ?? "/", "http://localhost"), {
    method: request.method,
    headers: { authorization: request.headers.authorization ?? "" },
    body: chunks.length > 0 ? Buffer.concat(chunks).toString() : undefined,
  });
}
