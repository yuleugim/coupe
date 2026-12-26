import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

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
  create function public.rls_auto_enable() returns event_trigger language plpgsql security definer as $$
    declare command record;
    begin
      for command in select * from pg_event_trigger_ddl_commands() where command_tag = 'CREATE TABLE' loop
        execute format('alter table %s enable row level security', command.object_identity);
      end loop;
    end $$;
  create event trigger ensure_rls on ddl_command_end when tag in ('CREATE TABLE') execute function public.rls_auto_enable();
  grant execute on function public.rls_auto_enable() to anon, authenticated;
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

// Connects the agent to someone's account.
async function connect(userId: string) {
  await database.exec("delete from auth.sessions");
  await database.query("insert into auth.sessions values ($1, $2, $1)", [ben, userId]);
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

  it("can't be read without logging in", async () => {
    const read = database.transaction(async (transaction) => {
      await transaction.exec("set local role anon");
      return transaction.query("select * from recipe_marks");
    });
    await expect(read).rejects.toThrow(/permission denied/);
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

describe("permissions in the database", () => {
  it("gives visitors who aren't signed in nothing, in any table", async () => {
    const { rows } = await database.query<{ name: string; allowed: boolean }>(`
      select relname as name,
        has_table_privilege('anon', oid, 'select, insert, update, delete, truncate, references, trigger')
          or has_any_column_privilege('anon', oid, 'select, insert, update, references') as allowed
      from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`);
    expect(rows).toEqual(
      ["agent_changes", "bar_ingredients", "recipe_marks", "shopping_items"].map((name) => ({
        name,
        allowed: false,
      })),
    );
  });

  it("lets people call only the function that undoes a change", async () => {
    const { rows } = await database.query(`
      select proname as name, has_function_privilege('anon', oid, 'execute') as visitors,
        has_function_privilege('authenticated', oid, 'execute') as people
      from pg_proc where pronamespace = 'public'::regnamespace order by proname`);
    expect(rows).toEqual([
      { name: "rls_auto_enable", visitors: false, people: false },
      { name: "undo_agent_change", visitors: false, people: true },
    ]);
  });

  it("still switches on row level security for a new table, whoever creates it", async () => {
    await database.exec(`
      create role builder;
      grant create, usage on schema public to builder;
      set role builder;
      create table public.new_table (id int);
      reset role;`);
    const { rows } = await database.query(
      "select relrowsecurity as enabled from pg_class where relname = 'new_table'",
    );
    await database.exec("drop table public.new_table");
    expect(rows).toEqual([{ enabled: true }]);
  });

  it("can be set up in a project without Supabase's own function", async () => {
    await database.exec("drop event trigger ensure_rls; drop function public.rls_auto_enable()");
    await expect(database.exec(schema)).resolves.toBeDefined();
  });
});

describe("shopping lists in the database", () => {
  const add = (name: string) =>
    `insert into shopping_items (name, normalized_name) values ('${name}', '${name}')`;
  const list = async (userId: string) =>
    (await as(userId, "select name from shopping_items order by name")).rows.map(({ name }) => name);

  beforeEach(async () => {
    await database.exec("delete from shopping_items; delete from bar_ingredients");
    await as(ana, add("gin"));
    await as(ana, add("campari"));
    await as(ben, add("gin"));
  });

  it("can't be read, changed, or added to by another account", async () => {
    expect(await list(ben)).toEqual(["gin"]);
    await as(ben, "delete from shopping_items");
    expect(await list(ana)).toEqual(["campari", "gin"]);
    await expect(
      as(ben, `insert into shopping_items (user_id, name, normalized_name) values ('${ana}', 'rum', 'rum')`),
    ).rejects.toThrow(/row-level security/);
  });

  it("can only be changed through Coupe", async () => {
    for (const change of [add("rum"), "delete from shopping_items"]) {
      await expect(as(ana, change, { key: "wrong" })).rejects.toThrow(
        "Changes must be saved through Coupe.",
      );
    }
  });

  it("lose what gets into that person's bar, and nothing else", async () => {
    await as(ana, "insert into bar_ingredients (name, normalized_name) values ('gin', 'gin')");
    expect(await list(ana)).toEqual(["campari"]);
    expect(await list(ben)).toEqual(["gin"]);
  });

  it("also lose what an agent adds to the bar", async () => {
    await connect(ana);
    await as(ana, "insert into bar_ingredients (name, normalized_name) values ('gin', 'gin')", {
      agent: true,
    });
    expect(await list(ana)).toEqual(["campari"]);
  });

  it("stay as they are when the schema runs again", async () => {
    await database.exec(schema);
    expect(await list(ana)).toEqual(["campari", "gin"]);
  });
});

describe("connected agents in the database", () => {
  const agent = { agent: true };
  const asAgent = (sql: string, login: Login = {}) => as(ana, sql, { ...agent, ...login });
  const add = (table: string, name: string) =>
    `insert into ${table} (name, normalized_name) values ('${name}', '${name}')`;
  const names = async (table: string) =>
    (await as(ana, `select name from ${table} order by name`)).rows.map(({ name }) => name);
  const marks = async () =>
    (await as(ana, "select recipe_id, tried, favorite, rating, note from recipe_marks order by recipe_id"))
      .rows;
  const changes = async () =>
    (
      await as(
        ana,
        "select id, kind, action, name, was_on_list from agent_changes where undone_at is null order by created_at desc",
      )
    ).rows;
  const undoLast = async () => {
    const [{ id }] = await changes();
    await as(ana, `select undo_agent_change('${id}')`);
  };
  const mark = (column: string, value: boolean) =>
    `insert into recipe_marks (recipe_id, ${column}) values ('negroni', ${value})
     on conflict (user_id, recipe_id) do update set ${column} = excluded.${column}`;

  beforeEach(async () => {
    await database.exec(
      "delete from shopping_items; delete from bar_ingredients; delete from recipe_marks; delete from agent_changes",
    );
    await connect(ana);
    await as(ana, add("bar_ingredients", "vodka"));
    await as(ana, "insert into recipe_marks (recipe_id, rating, note) values ('negroni', 4, 'Mine')");
    await as(ana, add("shopping_items", "gin"));
  });

  it("lose all access when disconnected", async () => {
    await database.exec("delete from auth.sessions");
    for (const table of ["bar_ingredients", "shopping_items", "recipe_marks"]) {
      await expect(asAgent(`select * from ${table}`)).rejects.toMatchObject({ code: "PT401" });
    }
  });

  it("need Coupe's own tools", async () => {
    for (const table of ["shopping_items", "recipe_marks"]) {
      await expect(asAgent(`select * from ${table}`, { key: "wrong" })).rejects.toThrow(
        "Agents must use Coupe's own tools.",
      );
    }
  });

  it("only see that person's data", async () => {
    await as(ben, add("shopping_items", "rum"));
    await as(ben, "insert into recipe_marks (recipe_id, note) values ('gimlet', 'Ben only')");
    expect((await asAgent("select name from shopping_items")).rows).toEqual([{ name: "gin" }]);
    expect((await asAgent("select note from recipe_marks")).rows).toEqual([{ note: "Mine" }]);
  });

  it("can mark a recipe without touching its rating and note, which can be undone", async () => {
    await asAgent(mark("tried", true));
    expect(await marks()).toEqual([
      { recipe_id: "negroni", tried: true, favorite: false, rating: 4, note: "Mine" },
    ]);
    expect(await changes()).toMatchObject([{ kind: "tried", action: "added", name: "negroni" }]);

    await as(ana, mark("favorite", true));
    await undoLast();
    expect(await marks()).toEqual([
      { recipe_id: "negroni", tried: false, favorite: true, rating: 4, note: "Mine" },
    ]);

    await asAgent(mark("favorite", false));
    expect(await changes()).toMatchObject([{ kind: "favorite", action: "removed" }]);
    await undoLast();
    expect(await marks()).toMatchObject([{ favorite: true, note: "Mine" }]);
  });

  it("can mark a recipe that has no marks yet, and leave no note when nothing changes", async () => {
    await asAgent("insert into recipe_marks (recipe_id, tried, favorite) values ('gimlet', true, true)");
    expect((await changes()).map(({ kind }) => kind).sort()).toEqual(["favorite", "tried"]);
    await asAgent("update recipe_marks set tried = true where recipe_id = 'gimlet'");
    expect(await changes()).toHaveLength(2);
  });

  it("can change ratings and notes, which can be undone one by one", async () => {
    await asAgent("update recipe_marks set rating = 2, note = 'Agent'");
    expect(await marks()).toMatchObject([{ rating: 2, note: "Agent" }]);
    const values = "select id, kind, action, old_value, new_value from agent_changes order by kind";
    const { rows } = await as(ana, values);
    expect(rows).toMatchObject([
      { kind: "note", action: "added", old_value: "Mine", new_value: "Agent" },
      { kind: "rating", action: "added", old_value: "4", new_value: "2" },
    ]);
    await as(ana, `select undo_agent_change('${rows[0].id}')`);
    expect(await marks()).toMatchObject([{ rating: 2, note: "Mine" }]);
    await as(ana, `select undo_agent_change('${rows[1].id}')`);
    expect(await marks()).toMatchObject([{ rating: 4, note: "Mine" }]);
  });

  it("can remove a rating and a note, which can be undone", async () => {
    for (const change of ["rating = null", "note = ''"]) {
      await asAgent(`update recipe_marks set ${change}`);
      expect(await changes()).toMatchObject([{ action: "removed", name: "negroni" }]);
      await undoLast();
      expect(await marks()).toMatchObject([{ rating: 4, note: "Mine" }]);
    }
  });

  it("can log a new drink, which can be undone", async () => {
    await asAgent("insert into recipe_marks (recipe_id, tried, rating, note) values ('gimlet', true, 5, 'Agent')");
    expect((await changes()).map(({ kind }) => kind).sort()).toEqual(["note", "rating", "tried"]);
    for (let left = 3; left > 0; left--) await undoLast();
    expect((await marks())[0]).toEqual({
      recipe_id: "gimlet",
      tried: false,
      favorite: false,
      rating: null,
      note: "",
    });
  });

  it("never lose a newer rating or note to an undo", async () => {
    for (const [agents, own] of [
      ["note = 'Agent'", "note = 'Newer'"],
      ["rating = 1", "rating = 5"],
    ]) {
      await asAgent(`update recipe_marks set ${agents}`);
      await as(ana, `update recipe_marks set ${own}`);
      await undoLast();
      // It isn't marked as undone either.
      expect(await changes()).not.toEqual([]);
    }
    expect(await marks()).toMatchObject([{ rating: 5, note: "Newer" }]);
  });

  it("can't undo or see changes in another account", async () => {
    await asAgent("update recipe_marks set note = 'Agent'");
    const [{ id }] = await changes();
    await as(ben, `select undo_agent_change('${id}')`);
    expect((await as(ben, "select * from agent_changes")).rows).toEqual([]);
    await expect(asAgent(`select undo_agent_change('${id}')`)).resolves.toBeDefined();
    expect(await marks()).toMatchObject([{ note: "Agent" }]);
  });

  it("can change ratings and notes in a project that didn't allow it before", async () => {
    // As the schema was before.
    await database.exec(`
      alter table agent_changes drop column old_value, drop column new_value;
      alter table agent_changes drop constraint agent_changes_kind_check;
      alter table agent_changes add constraint agent_changes_kind_check
        check (kind in ('bar', 'list', 'tried', 'favorite'));
      create function private.protect_ratings_and_notes() returns trigger language plpgsql as
        $$ begin raise exception 'Not allowed'; end $$;
      create trigger protect_ratings_and_notes before insert or update on recipe_marks
        for each row execute function private.protect_ratings_and_notes();`);
    await database.exec(schema);
    await asAgent("update recipe_marks set rating = 1");
    await undoLast();
    expect(await marks()).toMatchObject([{ rating: 4, note: "Mine" }]);
  });

  it("can't delete marks, because ratings and notes would go with them", async () => {
    expect((await asAgent("delete from recipe_marks")).affectedRows).toBe(0);
    expect(await marks()).toHaveLength(1);
  });

  it("can change the shopping list, which can be undone", async () => {
    await asAgent(add("shopping_items", "rum"));
    expect(await changes()).toMatchObject([{ kind: "list", action: "added", name: "rum" }]);
    await undoLast();
    expect(await names("shopping_items")).toEqual(["gin"]);

    await asAgent("delete from shopping_items where name = 'gin'");
    expect(await changes()).toMatchObject([{ kind: "list", action: "removed", name: "gin" }]);
    await undoLast();
    expect(await names("shopping_items")).toEqual(["gin"]);
  });

  it("move something to the bar as one change, and undoing it puts it back on the list", async () => {
    await asAgent(add("bar_ingredients", "gin"));
    expect(await names("shopping_items")).toEqual([]);
    expect(await changes()).toMatchObject([
      { kind: "bar", action: "added", name: "gin", was_on_list: true },
    ]);
    await undoLast();
    expect(await names("bar_ingredients")).toEqual(["vodka"]);
    expect(await names("shopping_items")).toEqual(["gin"]);
  });

  it("have bar changes undone as before", async () => {
    await asAgent(add("bar_ingredients", "rum"));
    await undoLast();
    expect([await names("bar_ingredients"), await names("shopping_items")]).toEqual([["vodka"], ["gin"]]);
    await as(ana, add("bar_ingredients", "rum"));
    await asAgent("delete from bar_ingredients where name = 'rum'");
    await undoLast();
    expect(await names("bar_ingredients")).toEqual(["rum", "vodka"]);
  });

  describe("after 1,000 changes in a day", () => {
    // Midnight UTC, whatever time zone the database is in.
    const today = "date_trunc('day', now(), 'UTC')";
    const fill = (count: number, person = ana, at = today) =>
      database.exec(`insert into agent_changes (user_id, client_name, action, name, normalized_name, created_at)
        select '${person}', 'Agent', 'added', 'filler', 'filler', ${at} from generate_series(1, ${count})`);
    const countChanges = async () =>
      (await database.query<{ total: number }>("select count(*)::int as total from agent_changes")).rows[0].total;

    it("can make the last one, and then no kind of change", async () => {
      await fill(999);
      await asAgent(add("bar_ingredients", "rum"));
      for (const sql of [
        add("bar_ingredients", "gin"),
        "delete from bar_ingredients",
        add("shopping_items", "campari"),
        "delete from shopping_items",
        mark("tried", true),
        "update recipe_marks set rating = 1",
        "update recipe_marks set note = 'Agent'",
      ]) {
        await expect(asAgent(sql)).rejects.toMatchObject({ code: "PT429" });
      }
      expect(await names("bar_ingredients")).toEqual(["rum", "vodka"]);
      expect(await names("shopping_items")).toEqual(["gin"]);
      expect(await marks()).toMatchObject([{ tried: false, rating: 4, note: "Mine" }]);
      // Every earlier change is still there to undo.
      expect(await countChanges()).toBe(1_000);
    });

    it("can't save part of what goes over", async () => {
      await fill(999);
      await expect(
        asAgent("insert into bar_ingredients (name, normalized_name) values ('rum', 'rum'), ('gin', 'gin')"),
      ).rejects.toMatchObject({ code: "PT429" });
      expect(await names("bar_ingredients")).toEqual(["vodka"]);
      expect(await countChanges()).toBe(999);
    });

    it("can still read, and people can still change and undo everything", async () => {
      await asAgent(add("bar_ingredients", "rum"));
      await fill(999);
      expect((await asAgent("select name from shopping_items")).rows).toEqual([{ name: "gin" }]);
      await as(ana, add("bar_ingredients", "gin"));
      const { rows } = await as(ana, "select id from agent_changes where name = 'rum'");
      await as(ana, `select undo_agent_change('${rows[0].id}')`);
      expect(await names("bar_ingredients")).toEqual(["gin", "vodka"]);
      // Undoing doesn't make room for more.
      await expect(asAgent(add("bar_ingredients", "rum"))).rejects.toMatchObject({ code: "PT429" });
    });

    it("can go on the next day, and in other accounts", async () => {
      await fill(1_000, ana, `${today} - interval '1 second'`);
      await fill(1_000, ben);
      await asAgent(add("bar_ingredients", "rum"));
      expect(await names("bar_ingredients")).toEqual(["rum", "vodka"]);
    });
  });

  it("leave no trace of what people change themselves", async () => {
    await as(ana, add("shopping_items", "rum"));
    await as(ana, add("bar_ingredients", "rum"));
    await as(ana, mark("tried", true));
    expect(await changes()).toEqual([]);
  });
});
