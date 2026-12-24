import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Runs the schema in a real Postgres, with stand-ins for what Supabase adds.
const supabaseParts = `
  create role anon;
  create role authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key);
  create table auth.sessions (id uuid, user_id uuid, oauth_client_id uuid);
  create table auth.oauth_clients (id uuid, client_name text);
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as
    $$ select (auth.jwt() ->> 'sub')::uuid $$;
  create schema cron;
  create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
`;
const schema = readFileSync(resolve(process.cwd(), "supabase/schema.sql"), "utf8").replace(
  "create extension if not exists pg_cron;",
  "",
);
const ana = "00000000-0000-4000-8000-00000000000a";
const ben = "00000000-0000-4000-8000-00000000000b";

let database: PGlite;
let saveKey: string;

beforeAll(async () => {
  database = await PGlite.create();
  await database.exec(supabaseParts);
  await database.exec(schema);
  await database.query("insert into auth.users values ($1), ($2)", [ana, ben]);
  const { rows } = await database.query<{ key: string }>(
    "select private.new_save_key('test') as key",
  );
  saveKey = rows[0].key;
  await as(ana, "insert into recipe_marks (recipe_id, tried, rating, note) values ('negroni', true, 4, 'Ana only')");
}, 60_000);
afterAll(() => database.close());

interface Login {
  key?: string;
  agent?: boolean;
}

// Sends one statement the way Supabase's API does for a signed-in person.
function as(userId: string, sql: string, { key = saveKey, agent = false }: Login = {}) {
  return database.transaction(async (transaction) => {
    const claims = { sub: userId, ...(agent && { client_id: ben, session_id: ben }) };
    await transaction.query(
      "select set_config('request.jwt.claims', $1, true), set_config('request.headers', $2, true)",
      [JSON.stringify(claims), JSON.stringify({ "x-coupe-save-key": key })],
    );
    await transaction.exec("set local role authenticated");
    return transaction.query<Record<string, unknown>>(sql);
  });
}

const anasNote = async () =>
  (await as(ana, "select rating, note from recipe_marks where recipe_id = 'negroni'")).rows;

describe("ratings and notes in the database", () => {
  it("can be read by the person who wrote them", async () => {
    expect(await anasNote()).toEqual([{ rating: 4, note: "Ana only" }]);
  });

  it("can't be read by another account", async () => {
    expect((await as(ben, "select * from recipe_marks")).rows).toEqual([]);
  });

  it("can't be changed, removed, or added by another account", async () => {
    const changed = await as(ben, "update recipe_marks set note = 'Ben', rating = 1");
    const removed = await as(ben, "delete from recipe_marks");
    expect([changed.affectedRows, removed.affectedRows]).toEqual([0, 0]);
    await expect(
      as(ben, `insert into recipe_marks (user_id, recipe_id, note) values ('${ana}', 'gimlet', 'Ben')`),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(ben, `insert into recipe_marks (user_id, recipe_id, note) values ('${ana}', 'negroni', 'Ben')
        on conflict (user_id, recipe_id) do update set note = excluded.note`),
    ).rejects.toThrow(/row-level security/);
    expect(await anasNote()).toEqual([{ rating: 4, note: "Ana only" }]);
  });

  it("can't be read or changed by a person's own agent", async () => {
    expect((await as(ana, "select * from recipe_marks", { agent: true })).rows).toEqual([]);
    const changed = await as(ana, "update recipe_marks set note = 'Agent'", { agent: true });
    expect(changed.affectedRows).toBe(0);
    await expect(
      as(ana, "insert into recipe_marks (recipe_id, note) values ('gimlet', 'Agent')", { agent: true }),
    ).rejects.toThrow(/row-level security/);
  });

  it("can't be read without logging in", async () => {
    const read = database.transaction(async (transaction) => {
      await transaction.exec("set local role anon");
      return transaction.query("select * from recipe_marks");
    });
    expect((await read).rows).toEqual([]);
  });

  it("can only be changed through Coupe", async () => {
    await expect(
      as(ana, "update recipe_marks set note = 'Direct'", { key: "wrong" }),
    ).rejects.toThrow("Changes must be saved through Coupe.");
  });

  it.each([
    ["a rating of 0", "rating = 0"],
    ["a rating of 6", "rating = 6"],
    ["a note over 500 characters", "note = repeat('x', 501)"],
  ])("refuses %s", async (_name, change) => {
    await expect(as(ana, `update recipe_marks set ${change}`)).rejects.toThrow(/check constraint/);
  });

  it("are added to a project that already has marks, which stay as they were", async () => {
    await database.exec("alter table recipe_marks drop column rating, drop column note");
    await database.exec(schema);
    const { rows } = await as(ana, "select recipe_id, tried, favorite, rating, note from recipe_marks");
    expect(rows).toEqual([
      { recipe_id: "negroni", tried: true, favorite: false, rating: null, note: "" },
    ]);
  });
});
