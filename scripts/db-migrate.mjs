import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getScriptDb, nowMs } from "./db.mjs";

const db = getScriptDb();
const dir = "db/migrations";
const files = readdirSync(dir)
  .filter((file) => file.endsWith(".sql"))
  .sort();

await db.execute(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at INTEGER NOT NULL
  )
`);

const result = await db.execute("SELECT version FROM schema_migrations");
const applied = new Set(result.rows.map((row) => String(row.version)));

for (const file of files) {
  if (applied.has(file)) {
    console.log(`skip   ${file}`);
    continue;
  }
  const sql = readFileSync(join(dir, file), "utf8");
  await db.executeMultiple(sql);
  await db.execute({
    sql: "INSERT OR REPLACE INTO schema_migrations (version, applied_at) VALUES (?, ?)",
    args: [file, nowMs()],
  });
  console.log(`apply  ${file}`);
}

console.log("Database migrations complete.");
