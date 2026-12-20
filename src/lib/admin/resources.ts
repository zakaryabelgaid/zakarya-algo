import { randomUUID } from "node:crypto";
import { getDb } from "../db/client";

export interface ResourceRecord {
  id: string;
  url: string;
  titleFr: string;
  titleAr: string;
  titleEn: string;
  descriptionFr: string;
  descriptionAr: string;
  descriptionEn: string;
  attribution: string;
  position: number;
  active: boolean;
  updatedAt: number;
}

interface ResourceRow {
  id: string;
  url: string;
  title_fr: string;
  title_ar: string;
  title_en: string;
  description_fr: string;
  description_ar: string;
  description_en: string;
  attribution: string | null;
  position: number;
  active: number;
  updated_at: number;
}

function map(row: ResourceRow): ResourceRecord {
  return {
    id: row.id,
    url: row.url,
    titleFr: row.title_fr,
    titleAr: row.title_ar,
    titleEn: row.title_en,
    descriptionFr: row.description_fr,
    descriptionAr: row.description_ar,
    descriptionEn: row.description_en,
    attribution: row.attribution ?? "",
    position: Number(row.position),
    active: Boolean(row.active),
    updatedAt: Number(row.updated_at),
  };
}

export async function listResources(): Promise<ResourceRecord[]> {
  const result = await getDb().execute(
    "SELECT * FROM resources ORDER BY position, title_fr",
  );
  return (result.rows as unknown as ResourceRow[]).map(map);
}

export async function getPublishedResources(): Promise<ResourceRecord[]> {
  try {
    const result = await getDb().execute(
      "SELECT * FROM resources WHERE active = 1 ORDER BY position, title_fr",
    );
    return (result.rows as unknown as ResourceRow[]).map(map);
  } catch {
    return [];
  }
}

export async function getResource(id: string): Promise<ResourceRecord | null> {
  const result = await getDb().execute({ sql: "SELECT * FROM resources WHERE id = ?", args: [id] });
  const row = result.rows[0] as unknown as ResourceRow | undefined;
  return row ? map(row) : null;
}

export async function saveResource(input: {
  id?: string;
  url: string;
  titleFr: string;
  titleAr: string;
  titleEn: string;
  descriptionFr: string;
  descriptionAr: string;
  descriptionEn: string;
  attribution: string;
  position: number;
  active: boolean;
}): Promise<ResourceRecord> {
  const id = input.id || randomUUID();
  const now = Date.now();
  await getDb().execute({
    sql: `INSERT INTO resources
      (id, url, title_fr, title_ar, title_en, description_fr, description_ar, description_en, attribution, position, active, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        url = excluded.url,
        title_fr = excluded.title_fr,
        title_ar = excluded.title_ar,
        title_en = excluded.title_en,
        description_fr = excluded.description_fr,
        description_ar = excluded.description_ar,
        description_en = excluded.description_en,
        attribution = excluded.attribution,
        position = excluded.position,
        active = excluded.active,
        updated_at = excluded.updated_at`,
    args: [
      id,
      input.url,
      input.titleFr,
      input.titleAr,
      input.titleEn,
      input.descriptionFr,
      input.descriptionAr,
      input.descriptionEn,
      input.attribution,
      input.position,
      input.active ? 1 : 0,
      now,
    ],
  });
  return (await getResource(id)) as ResourceRecord;
}

export async function deleteResource(id: string) {
  await getDb().execute({ sql: "DELETE FROM resources WHERE id = ?", args: [id] });
}
