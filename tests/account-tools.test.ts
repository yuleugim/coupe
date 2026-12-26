import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleMcp } from "../worker/mcp";
import { SavedMarks } from "../worker/savedMarks";

// The agent's tools for the shopping list and the recipe marks. The database's
// own rules are in database-access.test.ts.
const config = {
  supabaseUrl: "https://supabase.example.test",
  supabaseAnonKey: "anon-key",
  saveKey: "save-key",
};
const agentToken = `header.${btoa(JSON.stringify({ sub: "someone", client_id: "agent" }))}.signature`;

interface Row {
  id: string;
  name: string;
  normalized_name: string;
}
interface MarksRow {
  recipe_id: string;
  tried: boolean;
  favorite: boolean;
  rating: number | null;
  note: string;
}

let tables: { bar_ingredients: Row[]; shopping_items: Row[] };
let marks: MarksRow[];
const database = vi.fn<typeof fetch>();

const toRow = (name: string): Row => ({ id: `id-${name}`, name, normalized_name: name.toLowerCase() });
const toMarks = (recipe_id: string, values: Partial<MarksRow> = {}): MarksRow => ({
  recipe_id,
  tried: false,
  favorite: false,
  rating: null,
  note: "",
  ...values,
});

beforeEach(() => {
  tables = { bar_ingredients: [], shopping_items: [] };
  marks = [];
  database.mockReset().mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    const table = url.pathname.replace("/rest/v1/", "");
    if (table === "recipe_marks") {
      return init?.method === "GET" ? Response.json(marks) : new Response(null, { status: 201 });
    }
    const name = table as keyof typeof tables;
    if (init?.method === "POST") {
      const rows = (JSON.parse(String(init.body)) as Row[]).map((row) => ({ ...row, id: `id-${row.name}` }));
      tables[name].push(...rows);
      return Response.json(rows, { status: 201 });
    }
    if (init?.method === "DELETE") {
      const ids = /^in\.\((.+)\)$/.exec(url.searchParams.get("id")!)![1].split(",");
      const removed = tables[name].filter(({ id }) => ids.includes(id));
      tables[name] = tables[name].filter(({ id }) => !ids.includes(id));
      return Response.json(removed);
    }
    return Response.json(tables[name]);
  });
  vi.stubGlobal("fetch", database);
  return () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  };
});

function send(name: string, args: object, token: string | null = agentToken) {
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
  const answer = result.content[0].text;
  return result.isError ? { error: answer } : JSON.parse(answer);
}

const writes = () =>
  database.mock.calls
    .filter(([, init]) => init?.method !== "GET")
    .map(([input, init]) => ({
      method: init?.method,
      table: new URL(String(input)).pathname.replace("/rest/v1/", ""),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    }));

const newTools: [string, object][] = [
  ["get_my_shopping_list", {}],
  ["add_to_my_shopping_list", { ingredients: ["gin"] }],
  ["check_off_my_shopping_list", { ingredients: ["gin"] }],
  ["remove_from_my_shopping_list", { ingredients: ["gin"] }],
  ["get_my_recipe_marks", {}],
  ["mark_recipe", { id: "negroni", tried: true }],
];

describe("access to the shopping list and marks", () => {
  it.each(newTools)("%s asks for a login", async (tool, args) => {
    expect((await send(tool, args, null)).status).toBe(401);
    expect(database).not.toHaveBeenCalled();
  });

  it("asks for a new login when the agent was disconnected", async () => {
    database.mockImplementation(async () => new Response(null, { status: 401 }));
    for (const [tool, args] of newTools) expect((await send(tool, args)).status).toBe(401);
  });

  it("reports other refusals and problems without details", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const status of [403, 500]) {
      database.mockImplementation(async () => new Response("secret detail", { status }));
      for (const [tool, args] of newTools) {
        const { error } = await call(tool, args);
        expect(error).toContain("could not finish");
        expect(error).not.toContain("secret");
      }
    }
  });
});

describe("the daily limit", () => {
  const changes: [string, object][] = [
    ["add_to_my_bar", { ingredients: ["campari"] }],
    ["remove_from_my_bar", { ingredients: ["gin"] }],
    ["add_to_my_shopping_list", { ingredients: ["campari"] }],
    ["check_off_my_shopping_list", { ingredients: ["cointreau"] }],
    ["remove_from_my_shopping_list", { ingredients: ["cointreau"] }],
    ["mark_recipe", { id: "negroni", tried: true }],
  ];
  const refuseChanges = (answer: () => Response) =>
    database.mockImplementation(async (input, init) => {
      if (init?.method !== "GET") return answer();
      const table = new URL(String(input)).pathname.replace("/rest/v1/", "");
      return Response.json(table === "recipe_marks" ? marks : tables[table as keyof typeof tables]);
    });

  beforeEach(() => {
    tables = { bar_ingredients: [toRow("Gin")], shopping_items: [toRow("Cointreau")] };
  });

  it("tells the agent to try again the next day, for every kind of change", async () => {
    refuseChanges(() => Response.json({ code: "PT429", message: "No more" }, { status: 429 }));
    for (const [tool, args] of changes) {
      const { error } = await call(tool, args);
      expect(error, tool).toMatch(/^Nothing was changed\..+try again tomorrow/);
    }
    expect(await call("get_my_shopping_list")).toMatchObject({ ingredients: ["Cointreau"] });
  });

  it("isn't blamed when Supabase itself is busy", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    refuseChanges(() => new Response("Too many requests", { status: 429 }));
    const { error } = await call(...changes[0]);
    expect(error).toContain("could not finish");
  });
});

describe("the shopping list", () => {
  it("lists what is on it, without what is in the bar under another name", async () => {
    tables.shopping_items = [toRow("Campari"), toRow("Cointreau")];
    tables.bar_ingredients = [toRow("Triple Sec")];
    expect(await call("get_my_shopping_list")).toMatchObject({ ingredients: ["Campari"] });
  });

  it("adds what is clear, and says what is there already", async () => {
    tables.shopping_items = [toRow("Campari")];
    tables.bar_ingredients = [toRow("Gin")];
    expect(
      await call("add_to_my_shopping_list", {
        ingredients: ["sweet vermouth", "campari", "gin", "ice", "unicorn tears"],
      }),
    ).toMatchObject({
      added: ["Sweet Vermouth"],
      already_on_list: ["Campari"],
      already_in_bar: ["Gin"],
      ask_the_person: [],
      not_recognized: ["unicorn tears"],
      everyone_has: ["ice"],
    });
    expect(writes()).toMatchObject([
      { method: "POST", table: "shopping_items", body: [{ normalized_name: "sweet vermouth" }] },
    ]);
  });

  it("asks which one instead of guessing, and says which are there", async () => {
    tables.shopping_items = [toRow("Dark Rum")];
    tables.bar_ingredients = [toRow("Light Rum")];
    const { ask_the_person } = await call("add_to_my_shopping_list", { ingredients: ["rum"] });
    expect(ask_the_person).toMatchObject([
      { said: "rum", already_on_list: ["Dark Rum"], already_in_bar: ["Light Rum"] },
    ]);
    expect(writes()).toEqual([]);

    await call("add_to_my_shopping_list", { ingredients: ["Overproof Rum"], exact_names: true });
    expect(writes()).toHaveLength(1);
  });

  it("checks things off by adding them to the bar, under the name on the list", async () => {
    tables.shopping_items = [toRow("Dark Rum"), toRow("Cointreau")];
    expect(
      await call("check_off_my_shopping_list", { ingredients: ["rum", "triple sec", "gin"] }),
    ).toMatchObject({ moved_to_bar: ["Cointreau", "Dark Rum"], not_on_list: ["gin"] });
    // The database takes them off the list.
    expect(writes()).toEqual([
      {
        method: "POST",
        table: "bar_ingredients",
        body: [
          { name: "Dark Rum", normalized_name: "dark rum" },
          { name: "Cointreau", normalized_name: "cointreau" },
        ],
      },
    ]);
  });

  it("asks when several things on the list fit", async () => {
    tables.shopping_items = [toRow("Dark Rum"), toRow("Light Rum")];
    for (const tool of ["check_off_my_shopping_list", "remove_from_my_shopping_list"]) {
      const { ask_the_person } = await call(tool, { ingredients: ["rum"] });
      expect(ask_the_person).toEqual([{ said: "rum", could_be: ["Dark Rum", "Light Rum"] }]);
    }
    expect(writes()).toEqual([]);
  });

  it("removes things without adding them to the bar", async () => {
    tables.shopping_items = [toRow("Gin"), toRow("Campari")];
    expect(
      await call("remove_from_my_shopping_list", { ingredients: ["gin", "vodka"] }),
    ).toMatchObject({ removed: ["Gin"], not_on_list: ["vodka"] });
    expect(tables.shopping_items.map(({ name }) => name)).toEqual(["Campari"]);
    expect(tables.bar_ingredients).toEqual([]);
  });

  it.each([["everything"], ["all"], ["*"], [""]])("removes nothing for %j", async (said) => {
    tables.shopping_items = [toRow("Gin")];
    await call("remove_from_my_shopping_list", { ingredients: [said] });
    expect(writes()).toEqual([]);
  });
});

describe("recipe marks", () => {
  beforeEach(() => {
    marks = [
      toMarks("mojito", { tried: true, rating: 2 }),
      toMarks("negroni", { favorite: true, rating: 5, note: "Less syrup" }),
      toMarks("daiquiri", { tried: true, rating: 4 }),
      toMarks("margarita"),
      toMarks("left-the-catalog", { tried: true }),
    ];
  });
  const ids = async (args: object) =>
    (await call("get_my_recipe_marks", args)).cocktails.map(({ id }: { id: string }) => id);

  it("lists them with ratings and notes, favorites and best rated first", async () => {
    const { total, cocktails } = await call("get_my_recipe_marks");
    expect(total).toBe(3);
    expect(cocktails).toHaveLength(3);
    expect(cocktails[0]).toMatchObject({
      id: "negroni",
      name: "Negroni",
      url: expect.stringMatching(/\/recipes\/negroni$/),
      tried: false,
      favorite: true,
      rating: 5,
      note: "Less syrup",
    });
    expect(cocktails.slice(1).map(({ id }: { id: string }) => id)).toEqual(["daiquiri", "mojito"]);
  });

  it("can list only some of them, and says how many there are", async () => {
    expect(await ids({ show: "tried" })).toEqual(["daiquiri", "mojito"]);
    expect(await ids({ show: "favorite" })).toEqual(["negroni"]);
    expect(await ids({ show: "with_note" })).toEqual(["negroni"]);
    expect(await call("get_my_recipe_marks", { show: "rated", limit: 1 })).toMatchObject({
      total: 3,
      cocktails: [{ id: "negroni" }],
    });
  });

  it("sends only the mark that changes", async () => {
    expect(await call("mark_recipe", { id: "negroni", tried: true, favorite: true })).toMatchObject({
      name: "Negroni",
      tried: true,
      favorite: true,
      changed: ["tried"],
    });
    expect(writes()).toEqual([
      { method: "POST", table: "recipe_marks", body: { recipe_id: "negroni", tried: true } },
    ]);
  });

  it("marks a drink found by name", async () => {
    // The first match of several, because the recipe files aren't here.
    const { cocktails } = await call("get_recipe", { name: "Corpse Reviver" });
    const { id, name } = cocktails[0];
    expect(await call("mark_recipe", { id, tried: true })).toMatchObject({ name, changed: ["tried"] });
  });

  it("can take a mark away, and saves nothing when it is already so", async () => {
    expect(await call("mark_recipe", { id: "negroni", favorite: false })).toMatchObject({
      favorite: false,
      changed: ["favorite"],
    });
    expect(writes()).toHaveLength(1);
    expect(await call("mark_recipe", { id: "gimlet", tried: false })).toMatchObject({ changed: [] });
    expect(writes()).toHaveLength(1);
  });

  it("refuses unknown recipes and requests without a mark", async () => {
    expect(await call("mark_recipe", { id: "junk", tried: true })).toHaveProperty("error");
    expect(await call("mark_recipe", { id: "negroni" })).toHaveProperty("error");
    expect(writes()).toEqual([]);
  });

  it("saves a mark, a rating, and a note in one go", async () => {
    expect(
      await call("mark_recipe", { id: "gimlet", tried: true, rating: 4, note: " Less ginger " }),
    ).toMatchObject({
      name: "Gimlet",
      tried: true,
      favorite: false,
      rating: 4,
      note: "Less ginger",
      changed: ["tried", "rating", "note"],
      before: { tried: false, rating: null, note: "" },
    });
    expect(writes().map(({ body }) => body)).toEqual([
      { recipe_id: "gimlet", tried: true, rating: 4, note: "Less ginger" },
    ]);
  });

  it("adds to a note, once, and replaces it only when told to", async () => {
    expect(await call("mark_recipe", { id: "negroni", note: "More ice" })).toMatchObject({
      note: "Less syrup\nMore ice",
      changed: ["note"],
      before: { note: "Less syrup" },
    });
    expect(await call("mark_recipe", { id: "negroni", note: "Less syrup" })).toMatchObject({ changed: [] });
    expect(await call("mark_recipe", { id: "negroni", note: "Bitter", replace_note: true })).toMatchObject({
      note: "Bitter",
      before: { note: "Less syrup" },
    });
    expect(writes().map(({ body }) => body.note)).toEqual(["Less syrup\nMore ice", "Bitter"]);
  });

  it("removes a rating and a note", async () => {
    expect(
      await call("mark_recipe", { id: "negroni", rating: null, note: "", replace_note: true }),
    ).toMatchObject({ rating: null, note: null, before: { rating: 5, note: "Less syrup" } });
    expect(writes().map(({ body }) => body)).toEqual([{ recipe_id: "negroni", rating: null, note: "" }]);
  });

  it("keeps every note when one request writes several about the same drink", async () => {
    const saved = await SavedMarks.load(agentToken, config);
    await Promise.all(["One", "Two"].map((note) => saved.set("gimlet", { note })));
    expect(writes().map(({ body }) => body.note)).toEqual(["One", "One\nTwo"]);
  });

  it("saves nothing when a rating or note isn't allowed", async () => {
    for (const refused of [
      { rating: 0 },
      { rating: 6 },
      { rating: 4.5 },
      { note: "x".repeat(501) },
      { note: "null\0" },
      { note: "" },
    ]) {
      expect(await call("mark_recipe", { id: "negroni", tried: true, ...refused })).toHaveProperty("error");
    }
    // Together with the note that is there, this is one too many.
    expect(await call("mark_recipe", { id: "negroni", tried: true, note: "x".repeat(490) })).toMatchObject({
      nothing_changed: expect.stringContaining("501 characters"),
      note: "Less syrup",
    });
    expect(writes()).toEqual([]);
  });

  it("never logs what someone wrote", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    database.mockImplementation(async (_input, init) =>
      init?.method === "GET"
        ? Response.json(marks)
        : Response.json({ code: "23514", message: "Secret note" }, { status: 400 }),
    );
    expect((await call("mark_recipe", { id: "negroni", note: "Secret note" })).error).toContain("could not finish");
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain("Secret note");
  });
});
