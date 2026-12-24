import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { recipeIds } from "virtual:saveable-items";
import { siteAddress } from "../src/lib/pages";
import { sourceCodeUrl } from "../src/lib/sourceCode";
import { findCocktails } from "./findCocktails";

// Reads a file from the built site.
export type ReadSiteFile = (path: string) => Promise<Response>;

// Enough for the longest allowed ingredient list.
const maxRequestLength = 20_000;
const knownRecipeIds = new Set(recipeIds);
const readOnly = { readOnlyHint: true, openWorldHint: false };

const instructions = `Coupe (${siteAddress}) finds cocktails that people can make with what they have at home. Start with find_cocktails, then use get_recipe for the drink they pick. Credit Coupe and the recipe's source when you share a recipe.`;

const findDescription = `Finds cocktails that can be made from a list of ingredients, those they can make now first, then those that use the most of what they have.

Name types rather than brands ("bourbon", not a label). Broad words such as "rum" or "whiskey" count as the common types.

In the answer:
- make_first: the person has to make this before the drink. ALWAYS tell them, with the instructions, before the recipe's steps. Sugar counts as simple syrup only this way: they have to turn it into syrup first, and must not use dry sugar instead.
- notes: where the recipe is more specific than what they said. Mention it, and offer to check which type they have.
- unclear: ask the person which one they have, then search again.
- not_recognized: these were ignored. Try a more common name.
- missing: what they would need to buy.`;

const recipeDescription = `Gets a full cocktail recipe by the id that find_cocktails returns: amounts, steps, glass, garnish, and credits.

If the person has sugar but no simple syrup, and the recipe has if_they_only_have_sugar, tell them to make the syrup first, with those instructions.`;

// Coupe's recipes are under the AGPL, which asks that people who use it over a
// network are offered the source code.
function answer(content: object) {
  const text = JSON.stringify({ ...content, coupe_source_code: sourceCodeUrl ?? undefined });
  return { content: [{ type: "text" as const, text }] };
}

function failure(text: string) {
  return { content: [{ type: "text" as const, text }], isError: true };
}

function createServer(readSiteFile: ReadSiteFile): McpServer {
  const server = new McpServer(
    { name: "coupe", title: "Coupe", version: "1.0.0", websiteUrl: siteAddress },
    { instructions },
  );

  server.registerTool(
    "find_cocktails",
    {
      title: "Find cocktails",
      description: findDescription,
      annotations: readOnly,
      inputSchema: z.object({
        ingredients: z
          .array(z.string().max(80))
          .min(1)
          .max(100)
          .describe("What the person has, one ingredient per item, without amounts."),
        max_missing: z
          .number()
          .int()
          .min(0)
          .max(3)
          .default(1)
          .describe("How many ingredients a cocktail may be short of. 0 lists only what they can make."),
        limit: z.number().int().min(1).max(25).default(10).describe("How many cocktails to list."),
      }),
    },
    ({ ingredients, max_missing, limit }) =>
      answer(findCocktails({ ingredients, maxMissing: max_missing, limit })),
  );

  server.registerTool(
    "get_recipe",
    {
      title: "Get a recipe",
      description: recipeDescription,
      annotations: readOnly,
      inputSchema: z.object({
        id: z.string().max(200).describe('A recipe id from find_cocktails, such as "mojito".'),
      }),
    },
    async ({ id }) => {
      if (!knownRecipeIds.has(id)) {
        return failure("There is no recipe with this id. Use an id from find_cocktails.");
      }
      const file = await readSiteFile(`/recipe-data/${id}.json`);
      if (!file.ok) {
        console.error(`Recipe file for ${id} answered ${file.status}`);
        return failure("Coupe could not load this recipe. Try again later.");
      }
      return answer((await file.json()) as object);
    },
  );

  return server;
}

// Answers AI agents. It is open to everyone and only reads the public recipes:
// it never gets the save key or anything from Supabase.
export function handleMcp(request: Request, readSiteFile: ReadSiteFile): Promise<Response> {
  const handler = createMcpHandler(() => createServer(readSiteFile), {
    maxRequestBodySize: maxRequestLength,
  });
  return handler.fetch(request);
}
