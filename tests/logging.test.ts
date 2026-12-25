import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as search from "../worker/findCocktails";
import { handleRequest } from "../worker/handleRequest";
import worker from "../worker/index";
import { routeName } from "../worker/log";
import { handleMcp } from "../worker/mcp";

const config = { supabaseUrl: "https://supabase.example.test", supabaseAnonKey: "anon-key" };
const agentToken = `header.${btoa(JSON.stringify({ client_id: "agent" }))}.signature`;
const database = vi.fn<typeof fetch>();
const env = { ASSETS: { fetch: vi.fn(async () => new Response(null, { status: 404 })) } };

beforeEach(() => {
  database.mockReset();
  vi.stubGlobal("fetch", database);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const save = () =>
  handleRequest(
    new Request("https://coupe.example.test/api/recipe-marks", {
      method: "PUT",
      headers: { authorization: "Bearer user-token" },
      body: JSON.stringify({ recipeId: "negroni", mark: "note", value: "Less syrup" }),
    }),
    config,
  );
const callTool = (name: string, args: object = {}) =>
  handleMcp(
    new Request("https://coupe.example.test/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${agentToken}`,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    }),
    async () => new Response(null, { status: 404 }),
    config,
  ).then((response) => response.text());

describe("the Worker's logs", () => {
  it("say why saving failed, without what was saved", async () => {
    database.mockResolvedValue(
      Response.json(
        { code: "23514", message: "refused", details: "Failing row contains (Less syrup)." },
        { status: 400 },
      ),
    );
    expect((await save()).status).toBe(502);
    expect(console.error).toHaveBeenCalledExactlyOnceWith({
      event: "save_failed",
      route: "PUT /api/recipe-marks",
      error: "DatabaseError",
      reason: "Refused",
      status: 400,
      code: "23514",
    });
  });

  it("say when Supabase can't be reached", async () => {
    database.mockRejectedValue(new TypeError("Less syrup"));
    await save();
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ event: "save_failed", reason: "Unreachable" }),
    );
  });

  it("have nothing about mistakes of the sender or an old login", async () => {
    database.mockResolvedValue(new Response(null, { status: 401 }));
    expect((await save()).status).toBe(401);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("name the tool that failed for an agent", async () => {
    database.mockResolvedValue(new Response("Less syrup", { status: 500 }));
    await callTool("get_my_recipe_marks");
    await callTool("get_recipe", { id: "negroni" });
    vi.spyOn(search, "findCocktails").mockImplementation(() => {
      throw new TypeError("Less syrup is not a function");
    });
    await callTool("find_cocktails", { ingredients: ["gin"] });
    expect(vi.mocked(console.error).mock.calls.map(([entry]) => entry)).toEqual([
      expect.objectContaining({ event: "agent_tool_failed", tool: "get_my_recipe_marks", status: 500 }),
      { event: "agent_tool_failed", tool: "get_recipe", status: 404 },
      expect.objectContaining({
        event: "agent_tool_failed",
        tool: "find_cocktails",
        reason: "Called something that is not a function",
      }),
    ]);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("syrup");
  });

  it("say when an agent reached the daily limit", async () => {
    database.mockImplementation(async (_input, init) =>
      init?.method === "GET" ? Response.json([]) : Response.json({ code: "PT429" }, { status: 429 }),
    );
    await callTool("add_to_my_bar", { ingredients: ["gin"] });
    expect(console.warn).toHaveBeenCalledExactlyOnceWith({ event: "agent_daily_limit", tool: "add_to_my_bar" });
    expect(console.error).not.toHaveBeenCalled();
  });

  it("have slow requests, without ids from the address", async () => {
    let now = 0;
    vi.spyOn(Date, "now").mockImplementation(() => (now += 2_500));
    await worker.fetch(new Request("https://coupe.example.test/api/bar-ingredients/some-id?q=1"), env);
    expect(console.warn).toHaveBeenCalledExactlyOnceWith({
      event: "slow_request",
      route: "GET /api/bar-ingredients",
      duration: 2_500,
    });
    expect(routeName(new Request("https://coupe.example.test/api/someone@example.test"))).toBe("GET other");
  });
});

describe("slow changes by agents", () => {
  it("are logged with the tool, although the answer started earlier", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    database.mockImplementation(async (_input, init) => {
      if (init?.method === "GET") return Response.json([]);
      vi.setSystemTime(Date.now() + 3_000);
      return Response.json([{ id: "1", name: "Gin", normalized_name: "gin" }], { status: 201 });
    });
    await callTool("add_to_my_bar", { ingredients: ["gin"] });
    vi.useRealTimers();
    expect(console.warn).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ event: "slow_request", route: "POST /mcp", tool: "add_to_my_bar" }),
    );
  });
});

describe("the health check", () => {
  const check = (method = "GET") =>
    worker.fetch(new Request("https://coupe.example.test/api/health", { method }), env);

  it("answers 200 when agents can find cocktails, without the database", async () => {
    for (const method of ["GET", "HEAD"]) expect((await check(method)).status).toBe(200);
    expect(database).not.toHaveBeenCalled();
    expect((await check("POST")).status).toBe(405);
  });

  it("answers 503 and logs it when they can't", async () => {
    vi.spyOn(search, "findCocktails").mockReturnValue({ cocktails: [] } as never);
    expect((await check()).status).toBe(503);
    expect(console.error).toHaveBeenCalledExactlyOnceWith({ event: "health_check_failed", status: 200 });
  });
});
