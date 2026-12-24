import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const schema = readFileSync(resolve(process.cwd(), "supabase/schema.sql"), "utf8");
const allPolicies = [...schema.matchAll(/create policy "([^"]+)"[^;]+;/g)].map(([sql, name]) => ({
  name,
  sql,
}));
const isRestrictive = ({ sql }: { sql: string }) => sql.includes("as restrictive");
const policies = allPolicies.filter((policy) => !isRestrictive(policy));
const tables = [...schema.matchAll(/create table if not exists (public\.\w+)/g)].map(([, name]) => name);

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

  // Supabase gives a connected agent the same access as the person.
  it.each(tables)("%s: has a rule for connected agents", (table) => {
    const rules = allPolicies.filter(
      (policy) => isRestrictive(policy) && policy.sql.includes(`on ${table} as restrictive for all`),
    );
    expect(rules).toHaveLength(1);
    expect(rules[0].sql.match(/private\.(is_agent|allow_connected_agent)\(\)/g)).toHaveLength(2);
  });
});
