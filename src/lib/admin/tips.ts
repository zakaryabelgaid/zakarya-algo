import { randomUUID } from "node:crypto";
import { getDb } from "../db/client";

export interface TipRecord {
  id: string;
  lang: "fr" | "ar" | "en";
  title: string;
  ordered: boolean;
  items: string[];
  position: number;
  status: string;
  updatedAt: number;
}

function map(row: Record<string, unknown>): TipRecord {
  let items: string[] = [];
  try {
    items = JSON.parse(String(row.items ?? "[]")) as string[];
  } catch {
    items = [];
  }
  return {
    id: String(row.id),
    lang: row.lang as TipRecord["lang"],
    title: String(row.title),
    ordered: Boolean(row.ordered),
    items,
    position: Number(row.position),
    status: String(row.status),
    updatedAt: Number(row.updated_at),
  };
}

export async function listTips(lang?: string): Promise<TipRecord[]> {
  const result = await getDb().execute({
    sql: lang
      ? "SELECT * FROM study_tips WHERE lang = ? ORDER BY position, title"
      : "SELECT * FROM study_tips ORDER BY lang, position, title",
    args: lang ? [lang] : [],
  });
  return result.rows.map((row) => map(row as unknown as Record<string, unknown>));
}

export async function getTip(id: string): Promise<TipRecord | null> {
  const result = await getDb().execute({ sql: "SELECT * FROM study_tips WHERE id = ?", args: [id] });
  const row = result.rows[0];
  return row ? map(row as unknown as Record<string, unknown>) : null;
}

export async function saveTip(input: {
  id?: string;
  lang: "fr" | "ar" | "en";
  title: string;
  ordered: boolean;
  items: string[];
  position: number;
  status: string;
}): Promise<TipRecord> {
  const id = input.id || randomUUID();
  await getDb().execute({
    sql: `INSERT INTO study_tips (id, lang, title, ordered, items, position, status, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        lang = excluded.lang, title = excluded.title, ordered = excluded.ordered,
        items = excluded.items, position = excluded.position, status = excluded.status,
        updated_at = excluded.updated_at`,
    args: [
      id,
      input.lang,
      input.title,
      input.ordered ? 1 : 0,
      JSON.stringify(input.items),
      input.position,
      input.status,
      Date.now(),
    ],
  });
  return (await getTip(id)) as TipRecord;
}

export async function deleteTip(id: string) {
  await getDb().execute({ sql: "DELETE FROM study_tips WHERE id = ?", args: [id] });
}

export async function getPublishedTips(lang: string): Promise<TipRecord[]> {
  try {
    const result = await getDb().execute({
      sql: "SELECT * FROM study_tips WHERE lang = ? AND status = 'published' ORDER BY position, title",
      args: [lang],
    });
    return result.rows.map((row) => map(row as unknown as Record<string, unknown>));
  } catch {
    return [];
  }
}
