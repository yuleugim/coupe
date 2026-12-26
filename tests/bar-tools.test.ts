import { beforeEach, describe, expect, it, vi } from "vitest";
import { ingredientCatalog } from "../src/lib/ingredients";
import { findNextIngredients } from "../src/lib/nextIngredients";
import { cocktailCatalog } from "../src/lib/recipes";
import { handleLoginMetadata, handleMcp } from "../worker/mcp";

const config = {
  supabaseUrl: "https://supabase.example.test",
  supabaseAnonKey: "anon-key",
  saveKey: "save-key",
};
const agentToken = `header.${btoa(JSON.stringify({ sub: "someone", client_id: "agent" }))}.signature`;
const personToken = `header.${btoa(JSON.stringify({ sub: "someone" }))}.signature`;

interface Row {
  id: string;
  name: string;
  normalized_name: string;
}
interface Suggestion {
  ingredient: string;
  unlocks: number;
}
let bar: Row[];
const database = vi.fn<typeof fetch>();

function fillBar(...names: string[]) {
  bar = names.map((normalized_name, index) => ({
    id: `id-${index}`,
    normalized_name,
    name:
      ingredientCatalog.ingredients.find((item) => item.normalizedName === normalized_name)?.name ??
      normalized_name,
  }));
}

beforeEach(() => {
  fillBar();
  database.mockReset().mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    if (init?.method === "POST") {
      const rows = (JSON.parse(String(init.body)) as Omit<Row, "id">[])
        .filter((row) => !bar.some(({ normalized_name }) => normalized_name === row.normalized_name))
        .map((row) => ({ ...row, id: crypto.randomUUID() }));
      bar.push(...rows);
      return Response.json(rows, { status: 201 });
    }
    if (init?.method === "DELETE") {
      const ids = /^in\.\((.+)\)$/.exec(url.searchParams.get("id")!)![1].split(",");
      const removed = bar.filter(({ id }) => ids.includes(id));
      bar = bar.filter(({ id }) => !ids.includes(id));
      return Response.json(removed);
    }
    return Response.json(bar);
  });
  vi.stubGlobal("fetch", database);
  return () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  };
});

function send(name: string, args: object = {}, token: string | null = agentToken) {
  return handleMcp(
    new Request("https://coupe.example.test/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-11-25",
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    }),
    async () => new Response(null, { status: 404 }),
    config,
  );
}

async function call(name: string, args: object = {}) {
  const response = await send(name, args);
  expect(response.status).toBe(200);
  const text = await response.text();
  const { result } = JSON.parse(/^data: (.+)$/m.exec(text)?.[1] ?? text);
  return result.isError ? { isError: true } : JSON.parse(result.content[0].text);
}

const saved = () => bar.map(({ normalized_name }) => normalized_name).sort();
const writes = () => database.mock.calls.filter(([, init]) => init?.method !== "GET");

describe("connecting an agent to a saved bar", () => {
  it.each([
    "get_my_bar",
    "find_cocktails_for_my_bar",
    "find_similar_cocktails_for_my_bar",
    "suggest_next_ingredients_for_my_bar",
    "add_to_my_bar",
    "remove_from_my_bar",
  ])("%s asks for a login", async (tool) => {
    const response = await send(tool, { ingredients: ["gin"] }, null);
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe(
      'Bearer resource_metadata="https://coupe.example.test/.well-known/oauth-protected-resource/mcp", scope="email"',
    );
    expect(database).not.toHaveBeenCalled();
  });

  it("only takes logins that were given to an agent", async () => {
    const response = await send("get_my_bar", {}, personToken);
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain('error="invalid_token"');
    expect(database).not.toHaveBeenCalled();
  });

  it("asks for a new login when the agent was disconnected", async () => {
    database.mockImplementation(async () => new Response(null, { status: 401 }));
    const response = await send("get_my_bar");
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain('error="invalid_token"');
  });

  it("says where to log in", async () => {
    const response = handleLoginMetadata(
      new Request("https://coupe.example.test/.well-known/oauth-protected-resource/mcp"),
      config,
    );
    expect(await response.json()).toMatchObject({
      resource: "https://coupe.example.test/mcp",
      authorization_servers: ["https://supabase.example.test/auth/v1"],
    });
  });

  it("sends the agent's login and the save key to the database", async () => {
    await call("get_my_bar");
    const headers = new Headers(database.mock.calls[0][1]?.headers);
    expect(headers.get("authorization")).toBe(`Bearer ${agentToken}`);
    expect(headers.get("x-coupe-save-key")).toBe("save-key");
  });

  it("never uses the login for the tools that are open to everyone", async () => {
    await call("find_cocktails", { ingredients: ["gin"] });
    expect(database).not.toHaveBeenCalled();
  });

  it("reports a database problem without details", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    database.mockImplementation(async () => new Response("secret detail", { status: 500 }));
    expect(await call("get_my_bar")).toEqual({ isError: true });
  });
});

describe("reading a saved bar", () => {
  it("lists it", async () => {
    fillBar("gin", "campari");
    expect(await call("get_my_bar")).toMatchObject({ ingredients: ["Gin", "Campari"] });
  });

  it("leaves out water that was saved before, and doesn't add it", async () => {
    fillBar("bourbon whiskey", "honey syrup", "water");
    expect(await call("get_my_bar")).toMatchObject({
      ingredients: ["Bourbon Whiskey", "Honey Syrup"],
    });
    const { cocktails } = await call("find_cocktails_for_my_bar", { max_missing: 0, limit: 25 });
    expect(cocktails.map(({ id }: { id: string }) => id)).toContain("hot-toddy");

    expect(await call("add_to_my_bar", { ingredients: ["ice", "water"] })).toMatchObject({
      added: [],
      not_recognized: [],
      everyone_has: ["ice", "water"],
    });
    expect(writes()).toEqual([]);
  });

  it("finds cocktails with exactly what is saved", async () => {
    fillBar("gin", "campari", "sweet vermouth");
    const { cocktails } = await call("find_cocktails_for_my_bar", { max_missing: 0, limit: 25 });
    expect(cocktails).toContainEqual(expect.objectContaining({ id: "negroni", notes: [], make_first: [] }));
  });

  it("filters what the bar can make by taste and ingredient", async () => {
    fillBar("mezcal", "lime juice", "agave syrup", "triple sec", "gin", "campari", "sweet vermouth");
    const { filters, cocktails } = await call("find_cocktails_for_my_bar", {
      max_missing: 0,
      limit: 25,
      tasting_notes: ["Smoky", "Citrusy"],
      must_include: ["lemon or lime"],
      leave_out: ["egg white"],
    });
    expect(filters.tasting_notes).toEqual(["Smoky", "Citrusy"]);
    expect(cocktails.length).toBeGreaterThan(0);
    for (const { missing, uses } of cocktails) {
      expect(missing).toEqual([]);
      expect(uses).toContain("Lime juice");
    }
    expect(await call("find_cocktails_for_my_bar", { leave_out: ["motor oil"] })).toEqual({ isError: true });
  });

  it("says what each cocktail uses under its saved name, even a brand that was merged", async () => {
    fillBar("tequila blanco", "cointreau", "lime juice", "gin");
    bar[1].name = "Cointreau";
    const { cocktails } = await call("find_cocktails_for_my_bar", { max_missing: 1, limit: 25 });
    const margarita = cocktails.find(({ id }: { id: string }) => id === "margarita");
    expect([...margarita.uses].sort()).toEqual(["Cointreau", "Lime juice", "Tequila Blanco"]);
  });

  it("finds drinks like one that is named, those the bar can make first", async () => {
    fillBar("bourbon whiskey", "campari", "sweet vermouth");
    const { similar_to, can_make, cocktails } = await call("find_similar_cocktails_for_my_bar", { name: "Negroni" });
    expect(similar_to.id).toBe("negroni");
    expect(can_make).toBeGreaterThan(0);
    expect(cocktails).toHaveLength(3);
    expect(cocktails[0]).toMatchObject({ id: "boulevardier", missing: [] });
    expect(await call("find_similar_cocktails_for_my_bar", { name: "Purple Unicorn Fizz" })).toEqual({ isError: true });
  });

  it("suggests the same ingredients to get next as the site", async () => {
    const names = ["gin", "campari", "sweet vermouth", "cointreau", "lemon juice", "sugar"];
    fillBar(...names);
    const { get_next } = await call("suggest_next_ingredients_for_my_bar", { limit: 10 });
    expect(get_next.map(({ ingredient, unlocks }: Suggestion) => [ingredient, unlocks])).toEqual(
      findNextIngredients(cocktailCatalog, names)
        .slice(0, 10)
        .map(({ label, recipeIds }) => [label, recipeIds.size]),
    );
  });

  it("suggests nothing for an empty bar", async () => {
    expect(await call("suggest_next_ingredients_for_my_bar")).toMatchObject({ get_next: [] });
  });

  it("counts saved sugar as syrup that has to be made first", async () => {
    fillBar("light rum", "lime juice", "sugar");
    const { cocktails } = await call("find_cocktails_for_my_bar", { max_missing: 0, limit: 25 });
    const daiquiri = cocktails.find(({ id }: { id: string }) => id === "daiquiri");
    expect(daiquiri.make_first).toMatchObject([{ item: "simple syrup", from: "sugar" }]);
  });
});

describe("adding to a saved bar", () => {
  it("adds what is clear and says what it added", async () => {
    fillBar("gin");
    expect(
      await call("add_to_my_bar", { ingredients: ["campari", "bourbon", "Gin", "unicorn tears"] }),
    ).toMatchObject({
      added: ["Bourbon Whiskey", "Campari"],
      already_in_bar: ["Gin"],
      ask_the_person: [],
      not_recognized: ["unicorn tears"],
    });
    expect(saved()).toEqual(["bourbon whiskey", "campari", "gin"]);
  });

  it.each(["rum", "limes", "vermouth", "whiskey"])("asks which %s instead of guessing", async (said) => {
    const { added, ask_the_person } = await call("add_to_my_bar", { ingredients: [said] });
    expect(added).toEqual([]);
    expect(ask_the_person[0].said).toBe(said);
    expect(ask_the_person[0].could_be.length).toBeGreaterThan(1);
    expect(writes()).toEqual([]);
  });

  it("says which choices are in the bar already, including less common types", async () => {
    fillBar("light rum", "overproof rum", "gin");
    const { ask_the_person } = await call("add_to_my_bar", { ingredients: ["rum"] });
    expect(ask_the_person[0].could_be).toEqual(
      expect.arrayContaining(["Light Rum", "Dark Rum", "Overproof Rum"]),
    );
    expect(ask_the_person[0].already_in_bar).toEqual(["Light Rum", "Overproof Rum"]);
    expect(writes()).toEqual([]);
  });

  it("adds every name it suggests once the person has picked", async () => {
    const { ask_the_person } = await call("add_to_my_bar", { ingredients: ["rum"] });
    const { added } = await call("add_to_my_bar", {
      ingredients: ask_the_person[0].could_be,
      exact_names: true,
    });
    expect(added).toHaveLength(ask_the_person[0].could_be.length);
  });

  it("doesn't add an ingredient when the bar has a brand of it", async () => {
    fillBar("cointreau");
    expect(await call("add_to_my_bar", { ingredients: ["triple sec"] })).toMatchObject({
      added: [],
      already_in_bar: ["Triple Sec"],
    });
    expect(saved()).toEqual(["cointreau"]);
  });

  it("saves sugar as sugar only", async () => {
    await call("add_to_my_bar", { ingredients: ["sugar"] });
    expect(saved()).toEqual(["sugar"]);
  });

  it("refuses more than 10 at a time", async () => {
    expect(await call("add_to_my_bar", { ingredients: Array(11).fill("gin") })).toEqual({ isError: true });
    expect(writes()).toEqual([]);
  });
});

describe("removing from a saved bar", () => {
  it("removes what is clear and says what it removed", async () => {
    fillBar("gin", "sloe gin", "campari");
    expect(await call("remove_from_my_bar", { ingredients: ["gin", "vodka"] })).toMatchObject({
      removed: ["Gin"],
      ask_the_person: [],
      not_in_bar: ["vodka"],
    });
    expect(saved()).toEqual(["campari", "sloe gin"]);
  });

  it("takes a loose word when only one saved ingredient fits", async () => {
    fillBar("gin", "dark rum");
    expect(await call("remove_from_my_bar", { ingredients: ["rum"] })).toMatchObject({
      removed: [expect.stringMatching(/dark rum/i)],
    });
    expect(saved()).toEqual(["gin"]);
  });

  it("asks when several fit, including less common types", async () => {
    fillBar("light rum", "spiced rum");
    const { removed, ask_the_person } = await call("remove_from_my_bar", { ingredients: ["rum"] });
    expect(removed).toEqual([]);
    expect(ask_the_person[0].could_be).toHaveLength(2);
    expect(writes()).toEqual([]);

    await call("remove_from_my_bar", { ingredients: [ask_the_person[0].could_be[1]], exact_names: true });
    expect(saved()).toEqual(["light rum"]);
  });

  it("doesn't take bitters aged in whiskey barrels for whiskey", async () => {
    fillBar("whiskey barrel-aged bitters");
    expect(await call("remove_from_my_bar", { ingredients: ["whiskey"] })).toMatchObject({
      removed: [],
      not_in_bar: ["whiskey"],
    });
    fillBar("islay scotch whiskey");
    expect((await call("remove_from_my_bar", { ingredients: ["scotch"] })).removed).toHaveLength(1);
  });

  it("removes an ingredient that has left the catalog", async () => {
    fillBar("old syrup");
    await call("remove_from_my_bar", { ingredients: ["Old syrup"] });
    expect(saved()).toEqual([]);
  });

  it("finds a saved brand by its own name and by the ingredient it was merged into", async () => {
    for (const said of ["Cointreau", "triple sec"]) {
      fillBar("cointreau", "gin");
      await call("remove_from_my_bar", { ingredients: [said] });
      expect(saved()).toEqual(["gin"]);
    }
    fillBar("cointreau", "triple sec");
    await call("remove_from_my_bar", { ingredients: ["Cointreau"] });
    expect(saved()).toEqual(["triple sec"]);
  });

  it.each([["everything"], ["all"], ["*"], [""]])("removes nothing for %j", async (said) => {
    fillBar("gin", "campari");
    await call("remove_from_my_bar", { ingredients: [said] });
    expect(saved()).toEqual(["campari", "gin"]);
  });

  it("refuses more than 5 at a time", async () => {
    fillBar("gin");
    expect(await call("remove_from_my_bar", { ingredients: Array(6).fill("gin") })).toEqual({ isError: true });
    expect(saved()).toEqual(["gin"]);
  });
});
