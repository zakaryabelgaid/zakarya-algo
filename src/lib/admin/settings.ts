import { getDb } from "../db/client";

export async function getSettings(): Promise<Record<string, string>> {
  const result = await getDb().execute("SELECT key, value FROM settings ORDER BY key");
  return Object.fromEntries(result.rows.map((row) => [String(row.key), String(row.value)]));
}

export async function getSetting(key: string, fallback = ""): Promise<string> {
  const result = await getDb().execute({
    sql: "SELECT value FROM settings WHERE key = ?",
    args: [key],
  });
  return result.rows[0] ? String(result.rows[0].value) : fallback;
}

export async function setSetting(key: string, value: string) {
  await getDb().execute({
    sql: `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    args: [key, value, Date.now()],
  });
}
