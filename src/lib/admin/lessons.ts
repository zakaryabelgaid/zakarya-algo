import { randomUUID } from "node:crypto";
import { getDb } from "../db/client";

export interface LessonTranslation {
  id: string;
  lang: "fr" | "ar" | "en";
  title: string;
  description: string;
  body: string;
  status: string;
  isOverride: number;
  updatedAt: number;
}

export interface LessonRecord {
  id: string;
  slug: string;
  year: number;
  semester: number | null;
  orderIndex: number;
  minutes: number;
  status: string;
  isOverride: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  translations: Record<string, LessonTranslation>;
}

interface LessonRow {
  id: string;
  slug: string;
  year: number;
  semester: number | null;
  order_index: number;
  minutes: number;
  status: string;
  is_override: number;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  t_id: string | null;
  lang: "fr" | "ar" | "en" | null;
  title: string | null;
  description: string | null;
  body: string | null;
  translation_status: string | null;
  translation_override: number | null;
  translation_updated_at: number | null;
}

function group(rows: LessonRow[]): LessonRecord[] {
  const map = new Map<string, LessonRecord>();
  for (const row of rows) {
    let lesson = map.get(row.id);
    if (!lesson) {
      lesson = {
        id: row.id,
        slug: row.slug,
        year: Number(row.year),
        semester: row.semester === null ? null : Number(row.semester),
        orderIndex: Number(row.order_index),
        minutes: Number(row.minutes),
        status: row.status,
        isOverride: Number(row.is_override),
        createdAt: Number(row.created_at),
        updatedAt: Number(row.updated_at),
        deletedAt: row.deleted_at === null ? null : Number(row.deleted_at),
        translations: {},
      };
      map.set(row.id, lesson);
    }
    if (row.t_id && row.lang) {
      lesson.translations[row.lang] = {
        id: row.t_id,
        lang: row.lang,
        title: row.title ?? "",
        description: row.description ?? "",
        body: row.body ?? "",
        status: row.translation_status ?? "draft",
        isOverride: Number(row.translation_override ?? 0),
        updatedAt: Number(row.translation_updated_at ?? 0),
      };
    }
  }
  return [...map.values()];
}

const SELECT = `SELECT l.*, t.id AS t_id, t.lang, t.title, t.description, t.body,
  t.status AS translation_status, t.is_override AS translation_override,
  t.updated_at AS translation_updated_at
  FROM lessons l
  LEFT JOIN lesson_translations t ON t.lesson_id = l.id`;

export async function listLessons(options: { includeDeleted?: boolean } = {}): Promise<LessonRecord[]> {
  const result = await getDb().execute({
    sql: `${SELECT} ${options.includeDeleted ? "" : "WHERE l.deleted_at IS NULL"} ORDER BY l.order_index, l.slug, t.lang`,
  });
  return group(result.rows as unknown as LessonRow[]);
}

export async function getLesson(slug: string): Promise<LessonRecord | null> {
  const result = await getDb().execute({
    sql: `${SELECT} WHERE l.slug = ? ORDER BY t.lang`,
    args: [slug],
  });
  return group(result.rows as unknown as LessonRow[])[0] ?? null;
}

export async function getLessonById(id: string): Promise<LessonRecord | null> {
  const result = await getDb().execute({
    sql: `${SELECT} WHERE l.id = ? ORDER BY t.lang`,
    args: [id],
  });
  return group(result.rows as unknown as LessonRow[])[0] ?? null;
}

export async function createLesson(input: {
  slug: string;
  year: number;
  semester: number | null;
  orderIndex: number;
  minutes: number;
}): Promise<LessonRecord> {
  const now = Date.now();
  const id = randomUUID();
  await getDb().execute({
    sql: `INSERT INTO lessons (id, slug, year, semester, order_index, minutes, status, is_override, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'draft', 1, ?, ?)`,
    args: [id, input.slug, input.year, input.semester, input.orderIndex, input.minutes, now, now],
  });
  for (const lang of ["fr", "ar", "en"]) {
    await getDb().execute({
      sql: `INSERT INTO lesson_translations
        (id, lesson_id, lang, title, description, body, status, is_override, updated_at)
        VALUES (?, ?, ?, ?, ?, '', 'draft', 1, ?)`,
      args: [randomUUID(), id, lang, "", "", now],
    });
  }
  return (await getLessonById(id)) as LessonRecord;
}

export async function updateLessonMeta(
  lessonId: string,
  input: {
    year: number;
    semester: number | null;
    orderIndex: number;
    minutes: number;
  },
) {
  await getDb().execute({
    sql: `UPDATE lessons SET year = ?, semester = ?, order_index = ?, minutes = ?, is_override = 1, updated_at = ?
      WHERE id = ?`,
    args: [input.year, input.semester, input.orderIndex, input.minutes, Date.now(), lessonId],
  });
}

export async function updateLessonTranslation(input: {
  lessonId: string;
  lang: "fr" | "ar" | "en";
  title: string;
  description: string;
  body: string;
  status: "draft" | "published" | "archived";
}) {
  const now = Date.now();
  await getDb().execute({
    sql: `INSERT INTO lesson_translations
      (id, lesson_id, lang, title, description, body, status, is_override, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT(lesson_id, lang) DO UPDATE SET
        title = excluded.title,
        description = excluded.description,
        body = excluded.body,
        status = excluded.status,
        is_override = 1,
        updated_at = excluded.updated_at`,
    args: [
      randomUUID(),
      input.lessonId,
      input.lang,
      input.title,
      input.description,
      input.body,
      input.status,
      now,
    ],
  });
}

export async function setLessonStatus(lessonId: string, status: "draft" | "published" | "archived") {
  await getDb().execute({
    sql: "UPDATE lessons SET status = ?, is_override = 1, updated_at = ? WHERE id = ?",
    args: [status, Date.now(), lessonId],
  });
}

export async function setTranslationStatus(
  lessonId: string,
  lang: string,
  status: "draft" | "published" | "archived",
) {
  await getDb().execute({
    sql: "UPDATE lesson_translations SET status = ?, is_override = 1, updated_at = ? WHERE lesson_id = ? AND lang = ?",
    args: [status, Date.now(), lessonId, lang],
  });
}

export async function archiveLesson(lessonId: string) {
  const now = Date.now();
  await getDb().execute({
    sql: "UPDATE lessons SET status = 'archived', deleted_at = ?, updated_at = ? WHERE id = ?",
    args: [now, now, lessonId],
  });
}

export async function restoreLesson(lessonId: string) {
  await getDb().execute({
    sql: "UPDATE lessons SET status = 'draft', deleted_at = NULL, updated_at = ? WHERE id = ?",
    args: [Date.now(), lessonId],
  });
}

export async function duplicateLesson(lessonId: string): Promise<LessonRecord> {
  const source = await getLessonById(lessonId);
  if (!source) throw new Error("Lesson not found");
  const slug = `${source.slug}-copie-${Date.now().toString(36).slice(-4)}`;
  const copy = await createLesson({
    slug,
    year: source.year,
    semester: source.semester,
    orderIndex: source.orderIndex + 1,
    minutes: source.minutes,
  });
  for (const [lang, translation] of Object.entries(source.translations)) {
    await updateLessonTranslation({
      lessonId: copy.id,
      lang: lang as "fr" | "ar" | "en",
      title: `${translation.title} (copie)`,
      description: translation.description,
      body: translation.body,
      status: "draft",
    });
  }
  return (await getLessonById(copy.id)) as LessonRecord;
}
