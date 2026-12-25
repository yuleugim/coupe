import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cocktails, ingredientOptions } from "../src/lib/recipes";
import { handleRequest } from "../worker/handleRequest";

const config = {
  supabaseUrl: "https://supabase.example.test",
  supabaseAnonKey: "anon-key",
  saveKey: "save-key",
};
const database = vi.fn<typeof fetch>();

beforeEach(() => {
  database.mockReset().mockImplementation(async () => new Response(null, { status: 201 }));
  vi.stubGlobal("fetch", database);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function send(method: string, path: string, body?: unknown, authorization = "Bearer user-token") {
  const request = new Request(`https://coupe.example.test/api/${path}`, {
    method,
    headers: authorization ? { authorization } : {},
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return handleRequest(request, config);
}

function sentToDatabase() {
  expect(database).toHaveBeenCalledTimes(1);
  const [url, init] = database.mock.calls[0];
  return {
    url: String(url),
    method: init?.method,
    headers: new Headers(init?.headers),
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  };
}

describe("save endpoint", () => {
  it("saves a known ingredient as the person who sent it", async () => {
    expect((await send("POST", "bar-ingredients", { ingredient: "lime juice" })).status).toBe(204);

    const { url, method, headers, body } = sentToDatabase();
    expect(method).toBe("POST");
    expect(url).toBe(
      "https://supabase.example.test/rest/v1/bar_ingredients?on_conflict=user_id,normalized_name",
    );
    expect(body).toEqual({ name: "Lime juice", normalized_name: "lime juice" });
    expect(headers.get("authorization")).toBe("Bearer user-token");
    expect(headers.get("apikey")).toBe("anon-key");
    expect(headers.get("x-coupe-save-key")).toBe("save-key");
  });

  it("still saves a brand that was merged, under the name the person knows", async () => {
    expect((await send("POST", "bar-ingredients", { ingredient: "cointreau" })).status).toBe(204);
    expect(sentToDatabase().body).toEqual({ name: "Cointreau", normalized_name: "cointreau" });
  });

  it("sends only the mark that changed", async () => {
    const change = { recipeId: "negroni", mark: "favorite", value: true };
    expect((await send("PUT", "recipe-marks", change)).status).toBe(204);
    expect(sentToDatabase().body).toEqual({ recipe_id: "negroni", favorite: true });
  });

  it.each([
    ["a rating", "rating", 4],
    ["the removal of a rating", "rating", null],
    ["a note", "note", "Less syrup next time.\n“Très bon” 🍸"],
    ["the removal of a note", "note", ""],
    ["the longest note, in characters of several bytes", "note", "\n語".repeat(250)],
  ])("saves %s without touching the marks", async (_name, mark, value) => {
    const change = { recipeId: "negroni", mark, value };
    expect((await send("PUT", "recipe-marks", change)).status).toBe(204);
    const { url, body } = sentToDatabase();
    expect(url).toContain("/recipe_marks?on_conflict=user_id,recipe_id");
    expect(body).toEqual({ recipe_id: "negroni", [mark]: value });
  });

  it("removes one ingredient by its id", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect((await send("DELETE", `bar-ingredients/${id}`)).status).toBe(204);
    const { url, method } = sentToDatabase();
    expect(method).toBe("DELETE");
    expect(url).toBe(`https://supabase.example.test/rest/v1/bar_ingredients?id=eq.${id}`);
  });

  it("adds several ingredients to the shopping list at once", async () => {
    const ingredients = ["gin", "lime juice"];
    expect((await send("POST", "shopping-items", { ingredients })).status).toBe(204);
    const { url, method, headers, body } = sentToDatabase();
    expect(method).toBe("POST");
    expect(url).toContain("/shopping_items?on_conflict=user_id,normalized_name");
    expect(headers.get("prefer")).toContain("ignore-duplicates");
    expect(body).toEqual([
      { name: "Gin", normalized_name: "gin" },
      { name: "Lime juice", normalized_name: "lime juice" },
    ]);
  });

  it("removes one item from the shopping list by its id", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect((await send("DELETE", `shopping-items/${id}`)).status).toBe(204);
    const { url, method } = sentToDatabase();
    expect(method).toBe("DELETE");
    expect(url).toBe(`https://supabase.example.test/rest/v1/shopping_items?id=eq.${id}`);
  });

  it("ignores extra fields, such as another person's id", async () => {
    await send("POST", "bar-ingredients", {
      ingredient: "gin",
      name: "junk",
      user_id: "someone-else",
    });
    expect(sentToDatabase().body).toEqual({ name: "Gin", normalized_name: "gin" });
  });

  it.each([
    ["an unknown ingredient", "POST", "bar-ingredients", { ingredient: "junk" }, 400],
    ["a built-in object name", "POST", "bar-ingredients", { ingredient: "constructor" }, 400],
    ["an ingredient that is not text", "POST", "bar-ingredients", { ingredient: ["gin"] }, 400],
    ["a shopping list with one unknown ingredient", "POST", "shopping-items", { ingredients: ["gin", "junk"] }, 400],
    ["water on a shopping list", "POST", "shopping-items", { ingredients: ["water"] }, 400],
    ["an empty shopping list", "POST", "shopping-items", { ingredients: [] }, 400],
    ["a shopping list that is not a list", "POST", "shopping-items", { ingredients: "gin" }, 400],
    ["a shopping list that is too long", "POST", "shopping-items", { ingredients: Array(51).fill("gin") }, 400],
    ["a shopping item id that adds a filter", "DELETE", "shopping-items/1&or=(id.neq.1)", undefined, 400],
    ["removing the whole shopping list", "DELETE", "shopping-items", undefined, 404],
    ["an unknown recipe", "PUT", "recipe-marks", { recipeId: "junk", mark: "tried", value: true }, 400],
    ["an unknown mark", "PUT", "recipe-marks", { recipeId: "negroni", mark: "user_id", value: true }, 400],
    ["a mark that is not true or false", "PUT", "recipe-marks", { recipeId: "negroni", mark: "tried", value: "yes" }, 400],
    ["a rating of no stars", "PUT", "recipe-marks", { recipeId: "negroni", mark: "rating", value: 0 }, 400],
    ["a rating above five", "PUT", "recipe-marks", { recipeId: "negroni", mark: "rating", value: 6 }, 400],
    ["half a star", "PUT", "recipe-marks", { recipeId: "negroni", mark: "rating", value: 2.5 }, 400],
    ["a rating that is text", "PUT", "recipe-marks", { recipeId: "negroni", mark: "rating", value: "5" }, 400],
    ["a note that is not text", "PUT", "recipe-marks", { recipeId: "negroni", mark: "note", value: null }, 400],
    ["a note that is too long", "PUT", "recipe-marks", { recipeId: "negroni", mark: "note", value: "x".repeat(501) }, 400],
    ["a note the database can't store", "PUT", "recipe-marks", { recipeId: "negroni", mark: "note", value: "a\0b" }, 400],
    ["an id that adds a filter", "DELETE", "bar-ingredients/1&or=(id.neq.1)", undefined, 400],
    ["a change id that is not one", "POST", "agent-changes/all/undo", undefined, 400],
    ["invalid JSON", "POST", "bar-ingredients", "{", 400],
    ["JSON that is not an object", "POST", "bar-ingredients", "null", 400],
    ["a huge request", "POST", "bar-ingredients", { ingredient: "x".repeat(5_000) }, 413],
    ["an unknown address", "POST", "users", {}, 404],
    ["removing every ingredient", "DELETE", "bar-ingredients", undefined, 404],
  ])("refuses %s", async (_name, method, path, body, status) => {
    expect((await send(method, path, body)).status).toBe(status);
    expect(database).not.toHaveBeenCalled();
  });

  it("refuses a request without a login", async () => {
    const response = await send("POST", "bar-ingredients", { ingredient: "gin" }, "");
    expect(response.status).toBe(401);
    expect(database).not.toHaveBeenCalled();
  });

  it("undoes one agent change by its id", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect((await send("POST", `agent-changes/${id}/undo`)).status).toBe(204);
    const { url, body } = sentToDatabase();
    expect(url).toBe("https://supabase.example.test/rest/v1/rpc/undo_agent_change");
    expect(body).toEqual({ change_id: id });
  });

  it("refuses the login of a connected agent", async () => {
    const payload = btoa(JSON.stringify({ sub: "someone", client_id: "agent" }));
    for (const [method, path, body] of [
      ["POST", "bar-ingredients", { ingredient: "gin" }],
      ["POST", "shopping-items", { ingredients: ["gin"] }],
      ["PUT", "recipe-marks", { recipeId: "negroni", mark: "tried", value: true }],
      ["PUT", "recipe-marks", { recipeId: "negroni", mark: "note", value: "Mine" }],
      ["POST", "agent-changes/00000000-0000-4000-8000-000000000001/undo", undefined],
    ] as const) {
      const response = await send(method, path, body, `Bearer header.${payload}.signature`);
      expect(response.status).toBe(403);
    }
    expect(database).not.toHaveBeenCalled();
  });

  it("reports an expired login", async () => {
    database.mockImplementation(async () => new Response(null, { status: 401 }));
    expect((await send("POST", "bar-ingredients", { ingredient: "gin" })).status).toBe(401);
  });

  it("hides database errors from the browser", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    database.mockImplementation(async () => new Response("secret detail", { status: 403 }));
    const response = await send("POST", "bar-ingredients", { ingredient: "gin" });
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Could not save the change." });
  });

  it("refuses water and ice, which everyone has", async () => {
    for (const ingredient of ["water", "crushed ice"]) {
      expect((await send("POST", "bar-ingredients", { ingredient })).status).toBe(400);
    }
    expect(database).not.toHaveBeenCalled();
  });

  it("accepts every ingredient that people can pick and every recipe", async () => {
    const responses = await Promise.all([
      ...ingredientOptions.map(({ value }) =>
        send("POST", "bar-ingredients", { ingredient: value }),
      ),
      ...cocktails.map(({ id }) =>
        send("PUT", "recipe-marks", { recipeId: id, mark: "tried", value: true }),
      ),
    ]);
    expect(responses.filter(({ status }) => status !== 204)).toEqual([]);
  });
});
