import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const schema = readFileSync(resolve(process.cwd(), "supabase/schema.sql"), "utf8");
const policies = [...schema.matchAll(/create policy "([^"]+)"[^;]+;/g)].map(([sql, name]) => ({
  name,
  sql,
}));

// Checks the text of the schema only. It does not run it in a database.
describe("database rules", () => {
  it.each(policies)("$name: limits it to their own rows", ({ sql }) => {
    expect(sql).toContain("to authenticated");
    const conditions = sql.match(/(using|with check) \(/g)!;
    expect(sql.match(/auth\.uid\(\) = user_id/g)).toHaveLength(conditions.length);
  });

  it.each(policies.filter(({ sql }) => !sql.includes("for select")))(
    "$name: requires the save key",
    ({ sql }) => {
      const conditions = sql.match(/(using|with check) \(/g)!;
      expect(sql.match(/and \(select private\.require_save_key\(\)\)/g)).toHaveLength(
        conditions.length,
      );
    },
  );
});
