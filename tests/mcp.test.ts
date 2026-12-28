import { afterEach, describe, expect, it, vi } from "vitest";
import { cocktails, tastingNoteNames } from "../src/lib/recipes";
import { toAgentRecipe } from "../worker/agentRecipe";
import worker from "../worker/index";

const readFile = vi.fn(async (url: URL) => {
  const id = /^\/recipe-data\/(.+)\.json$/.exec(url.pathname)?.[1];
  const recipe = cocktails.find((item) => item.id === id);
  return recipe ? Response.json(toAgentRecipe(recipe)) : new Response(null, { status: 404 });
});

afterEach(() => {
  readFile.mockClear();
  vi.restoreAllMocks();
});

function post(body: unknown) {
  return worker.fetch(
    new Request("https://coupe.example.test/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-11-25",
      },
      body: JSON.stringify(body),
    }),
    { ASSETS: { fetch: readFile } },
  );
}

async function request(method: string, params: object = {}) {
  const response = await post({ jsonrpc: "2.0", id: 1, method, params });
  const text = await response.text();
  return JSON.parse(/^data: (.+)$/m.exec(text)?.[1] ?? text);
}

async function callTool(name: string, args: object) {
  const { result } = await request("tools/call", { name, arguments: args });
  const text: string = result.content[0].text;
  return { isError: Boolean(result.isError), text, data: result.isError ? null : JSON.parse(text) };
}

describe("endpoint for AI agents", () => {
  it("offers four tools that need no account and only read", async () => {
    const { result } = await request("tools/list");
    const isOpen = ({ _meta }: { _meta: { securitySchemes: { type: string }[] } }) =>
      _meta.securitySchemes.some(({ type }) => type === "noauth");
    expect(result.tools.filter(isOpen)).toMatchObject([
      { name: "find_cocktails", annotations: { readOnlyHint: true } },
      { name: "get_recipe", annotations: { readOnlyHint: true } },
      { name: "find_similar_cocktails", annotations: { readOnlyHint: true } },
      { name: "suggest_next_ingredients", annotations: { readOnlyHint: true } },
    ]);
  });

  it("suggests what to get next without a login", async () => {
    const { data } = await callTool("suggest_next_ingredients", { ingredients: ["gin", "campari"] });
    expect(data.get_next).toHaveLength(3);
    expect(data.get_next[0]).toMatchObject({
      ingredient: expect.any(String),
      unlocks: expect.any(Number),
      such_as: expect.arrayContaining([{ id: expect.any(String), name: expect.any(String) }]),
    });
    for (const args of [{ ingredients: [] }, { ingredients: ["gin"], limit: 11 }]) {
      expect((await callTool("suggest_next_ingredients", args)).isError).toBe(true);
    }
  });

  it("finds drinks like one that is named, without a login", async () => {
    const { data } = await callTool("find_similar_cocktails", { name: "Negorni" });
    expect(data).toMatchObject({
      spelling_note: expect.stringContaining("Negorni"),
      similar_to: { id: "negroni", name: "Negroni" },
    });
    expect(data.cocktails).toHaveLength(3);

    const { data: byId } = await callTool("find_similar_cocktails", {
      id: "negroni",
      ingredients: ["bourbon", "campari", "sweet vermouth"],
    });
    expect(byId.cocktails).toHaveLength(3);
    expect(byId.cocktails[0]).toMatchObject({ id: "boulevardier", missing: [] });

    const unclear = await callTool("find_similar_cocktails", { name: "Corpse Reviver" });
    expect(unclear.data.several_match).toBe("Corpse Reviver");
    expect((await callTool("find_similar_cocktails", { name: "Purple Unicorn Fizz" })).isError).toBe(true);
    expect((await callTool("find_similar_cocktails", {})).isError).toBe(true);
  });

  it("finds cocktails without a login", async () => {
    const { data } = await callTool("find_cocktails", {
      ingredients: ["rum", "limes", "sugar", "mint", "soda water"],
      max_missing: 0,
      limit: 25,
    });
    expect(data.can_make).toBe(data.cocktails.length);
    expect(data.cocktails.map(({ id }: { id: string }) => id)).toContain("mojito");
  });

  it("answers \"a smoky sour without egg white\" without a list or a login", async () => {
    const { data } = await callTool("find_cocktails", {
      tasting_notes: ["Smoky", "Citrusy"],
      must_include: ["lemon or lime"],
      leave_out: ["egg white"],
      limit: 25,
    });
    expect(data.filters.leave_out[0].counted_as).toContain("egg white");
    expect(data.found).toBeGreaterThan(25);
    expect(data.cocktails).toHaveLength(25);
    expect(data.cocktails.map(({ id }: { id: string }) => id)).toContain("penicillin");
    for (const { ingredients, tasting_notes, estimated_notes } of data.cocktails) {
      expect(ingredients).not.toContain("egg white");
      expect(ingredients.some((name: string) => /lemon|lime/.test(name))).toBe(true);
      expect([...tasting_notes, ...estimated_notes]).toEqual(expect.arrayContaining(["Smoky", "Citrusy"]));
    }
  });

  it("lists the tasting notes, and explains how to turn a sentence into filters", async () => {
    const { result } = await request("tools/list");
    for (const name of ["find_cocktails", "find_cocktails_for_my_bar"]) {
      const tool = result.tools.find((item: { name: string }) => item.name === name);
      expect(tool.inputSchema.properties.tasting_notes.items.enum).toEqual(tastingNoteNames);
      expect(tool.inputSchema.required ?? []).not.toContain("ingredients");
      expect(tool.description).toMatch(/estimated by Coupe/);
    }
  });

  it("explains a filter it can't use, and a search for nothing", async () => {
    const unknown = await callTool("find_cocktails", { leave_out: ["motor oil"] });
    expect(unknown).toMatchObject({ isError: true, text: expect.stringContaining('"motor oil"') });
    expect((await callTool("find_cocktails", {})).text).toMatch(/Give ingredients, tasting_notes/);
    expect((await callTool("find_cocktails", { tasting_notes: ["Sour"] })).isError).toBe(true);
  });

  it("tells agents to have the person turn sugar into syrup first", async () => {
    const { result } = await request("tools/list");
    expect(result.tools[0].description).toMatch(/turn it into syrup first/);
    expect(result.tools[1].description).toMatch(/make the syrup first/);

    const { data } = await callTool("get_recipe", { id: "daiquiri" });
    expect(data.if_they_only_have_sugar.make_first).toMatchObject({ item: "simple syrup", from: "sugar" });
  });

  it("returns a full recipe with its credits", async () => {
    const { data } = await callTool("get_recipe", { id: "mojito" });
    expect(data).toMatchObject({
      name: "Mojito",
      glass: "Highball",
      published_in: [{ title: "IBA" }],
      source: { name: "Bar Assistant data" },
    });
    expect(data.ingredients).toHaveLength(5);
  });

  it("gives the video instead of steps when a recipe has none", async () => {
    const { result } = await request("tools/list");
    expect(result.tools[1].description).toMatch(/steps_in_video[^]*NEVER write steps yourself/);

    const { data } = await callTool("get_recipe", { id: "indexotica-gorilla-milk" });
    expect(data).toMatchObject({
      method: "Shake",
      steps_in_video: "https://www.youtube.com/watch?v=GA224aeFg7U",
    });
    expect(data).not.toHaveProperty("steps");
    expect((await callTool("get_recipe", { id: "mojito" })).data).not.toHaveProperty("steps_in_video");
  });

  it.each([
    ["reno", "Throw"],
    ["indexotica-poniente", "Freeze"],
    ["indexotica-tropical-berry-highball", "Carbonate"],
  ])("gives the preparation of %s", async (id, method) => {
    expect((await callTool("get_recipe", { id })).data).toMatchObject({ method });
  });

  it("gets a recipe by the name of the drink in one call", async () => {
    for (const args of [{ name: "last word" }, { id: "Last Word" }, { id: "last-word" }]) {
      const { data } = await callTool("get_recipe", args);
      expect(data).toMatchObject({ id: "last-word", steps: expect.any(Array) });
      expect(data).not.toHaveProperty("spelling_note");
    }
    const { data } = await callTool("get_recipe", { name: "Negorni" });
    expect(data).toMatchObject({ id: "negroni", spelling_note: expect.stringContaining("Negorni") });
  });

  it("offers a choice instead of guessing which drink is meant", async () => {
    const several = await callTool("get_recipe", { name: "Corpse Reviver" });
    expect(several.data).toMatchObject({ several_match: "Corpse Reviver", total: 10 });
    expect(several.data.cocktails).toHaveLength(8);
    const similar = await callTool("get_recipe", { name: "Godmother" });
    expect(similar.data).toMatchObject({ not_found: "Godmother", similar: [{ id: "godfather" }] });
    const none = await callTool("get_recipe", { name: "Purple Unicorn Fizz" });
    expect(none).toMatchObject({ isError: true, text: expect.stringContaining("no cocktail") });
    expect(readFile).not.toHaveBeenCalled();
  });

  it("links to the source code in every answer", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_SOURCE_CODE_URL", "https://example.test/coupe");
    const { handleMcp } = await import("../worker/mcp");
    for (const params of [
      { name: "find_cocktails", arguments: { ingredients: ["gin"] } },
      { name: "get_recipe", arguments: { id: "mojito" } },
    ]) {
      const response = await handleMcp(
        new Request("https://coupe.example.test/mcp", {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params }),
        }),
        (path) => readFile(new URL(path, "https://coupe.example.test")),
      );
      expect(await response.text()).toContain("https://example.test/coupe");
    }
    vi.unstubAllEnvs();
  });

  it("refuses unknown recipes without looking for a file", async () => {
    for (const id of ["zzz", "../index", "mojito.json"]) {
      expect(await callTool("get_recipe", { id })).toMatchObject({ isError: true });
    }
    expect(await callTool("get_recipe", {})).toMatchObject({ isError: true });
    expect(readFile).not.toHaveBeenCalled();
  });

  it("says so when a recipe file can't be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    readFile.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect((await callTool("get_recipe", { id: "mojito" })).text).toMatch(/Try again later/);
  });

  it.each([
    ["too many ingredients", { ingredients: Array(101).fill("gin") }],
    ["no ingredients", { ingredients: [] }],
    ["a very long ingredient", { ingredients: ["x".repeat(81)] }],
    ["too many missing", { ingredients: ["gin"], max_missing: 4 }],
    ["too many results", { ingredients: ["gin"], limit: 26 }],
  ])("refuses %s", async (_case, args) => {
    expect((await callTool("find_cocktails", args)).isError).toBe(true);
  });

  it("accepts the longest allowed list and refuses larger requests", async () => {
    const search = (ingredients: string[]) =>
      post({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "find_cocktails", arguments: { ingredients } },
      });
    expect((await search(Array(100).fill("x".repeat(80)))).status).toBe(200);
    expect((await search(["x".repeat(20_000)])).status).toBe(413);
  });

  it("takes up to 20 actions in one request", async () => {
    const batch = (length: number) =>
      post(Array.from({ length }, (_, id) => ({ jsonrpc: "2.0", id, method: "tools/list" })));
    expect((await batch(20)).status).toBe(200);

    const refused = await batch(21);
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({
      jsonrpc: "2.0",
      id: null,
      error: { message: expect.stringContaining("at most 20 actions") },
    });
  });

  it("leaves saving to the other endpoint", async () => {
    const response = await worker.fetch(
      new Request("https://coupe.example.test/api/bar-ingredients", { method: "POST" }),
      { ASSETS: { fetch: readFile } },
    );
    expect(response.status).toBe(401);
  });
});
