import { randomUUID } from "node:crypto";
import { getDb } from "../db/client";

export interface CheatSection {
  id: string;
  lang: "fr" | "ar" | "en";
  title: string;
  body: string;
  position: number;
  status: string;
  updatedAt: number;
}

function map(row: Record<string, unknown>): CheatSection {
  return {
    id: String(row.id),
    lang: row.lang as CheatSection["lang"],
    title: String(row.title),
    body: String(row.body),
    position: Number(row.position),
    status: String(row.status),
    updatedAt: Number(row.updated_at),
  };
}

export async function listCheatSections(lang?: string): Promise<CheatSection[]> {
  const result = await getDb().execute({
    sql: lang
      ? "SELECT * FROM cheatsheet_sections WHERE lang = ? ORDER BY position, title"
      : "SELECT * FROM cheatsheet_sections ORDER BY lang, position, title",
    args: lang ? [lang] : [],
  });
  return result.rows.map((row) => map(row as unknown as Record<string, unknown>));
}

export async function getCheatSection(id: string): Promise<CheatSection | null> {
  const result = await getDb().execute({
    sql: "SELECT * FROM cheatsheet_sections WHERE id = ?",
    args: [id],
  });
  const row = result.rows[0];
  return row ? map(row as unknown as Record<string, unknown>) : null;
}

export async function saveCheatSection(input: {
  id?: string;
  lang: "fr" | "ar" | "en";
  title: string;
  body: string;
  position: number;
  status: string;
}): Promise<CheatSection> {
  const id = input.id || randomUUID();
  await getDb().execute({
    sql: `INSERT INTO cheatsheet_sections (id, lang, title, body, position, status, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        lang = excluded.lang, title = excluded.title, body = excluded.body,
        position = excluded.position, status = excluded.status, updated_at = excluded.updated_at`,
    args: [id, input.lang, input.title, input.body, input.position, input.status, Date.now()],
  });
  return (await getCheatSection(id)) as CheatSection;
}

export async function deleteCheatSection(id: string) {
  await getDb().execute({ sql: "DELETE FROM cheatsheet_sections WHERE id = ?", args: [id] });
}

export async function getPublishedCheatSections(lang: string): Promise<CheatSection[]> {
  try {
    const result = await getDb().execute({
      sql: "SELECT * FROM cheatsheet_sections WHERE lang = ? AND status = 'published' ORDER BY position, title",
      args: [lang],
    });
    return result.rows.map((row) => map(row as unknown as Record<string, unknown>));
  } catch {
    return [];
  }
}
