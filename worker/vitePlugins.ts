import { readFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { loadEnv, type Plugin } from "vite";
import type { CocktailCatalog, IngredientCatalog } from "../src/lib/recipes";

const moduleId = "virtual:saveable-items";
const readData = (file: string) =>
  JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), "utf8"));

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
      const names = ingredients.map(({ normalizedName, name }) => [normalizedName, name]);
      return [
        `export const ingredients = ${JSON.stringify(names)};`,
        `export const recipeIds = ${JSON.stringify(recipes.map(({ id: recipeId }) => recipeId))};`,
      ].join("\n");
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
