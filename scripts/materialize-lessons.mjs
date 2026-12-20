import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { getScriptDb, loadEnv } from "./db.mjs";

const SOURCE = "src/content/lessons";
const TARGET = "src/content-build/lessons";

function walk(dir) {
  const files = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) files.push(...walk(full));
    else if (name.endsWith(".mdx") || name.endsWith(".md")) files.push(full);
  }
  return files;
}

function databaseAvailable() {
  loadEnv();
  if (process.env.DATABASE_URL) return true;
  return fs.existsSync(path.resolve(".data/zakarya.db"));
}

export async function materializeLessons({ logger = console } = {}) {
  fs.rmSync(TARGET, { recursive: true, force: true });
  fs.mkdirSync(TARGET, { recursive: true });
  fs.cpSync(SOURCE, TARGET, { recursive: true });

  if (!databaseAvailable()) {
    logger.log("content: no database configured, using source lessons.");
    return { overrides: 0, removed: 0 };
  }

  let overrides = 0;
  let removed = 0;

  try {
    const db = getScriptDb();
    const rows = await db.execute(
      `SELECT l.id, l.slug, l.year, l.semester, l.order_index, l.minutes, l.status,
              l.is_override AS lesson_override, l.deleted_at,
              t.lang, t.title, t.description, t.body, t.status AS translation_status,
              t.is_override AS translation_override
       FROM lessons l
       JOIN lesson_translations t ON t.lesson_id = l.id`,
    );
    const filesByKey = new Map();
    for (const file of walk(TARGET)) {
      const lang = path.relative(TARGET, file).split(path.sep)[0];
      const parsed = matter(fs.readFileSync(file, "utf8"));
      filesByKey.set(`${lang}:${parsed.data.slug}`, file);
    }

    for (const row of rows.rows) {
      const lang = String(row.lang);
      const key = `${lang}:${row.slug}`;
      const existing = filesByKey.get(key);
      const lessonUnavailable =
        Boolean(row.deleted_at) || (row.lesson_override && row.status !== "published");
      const translationUnavailable =
        row.translation_override && row.translation_status !== "published";

      if (lessonUnavailable || translationUnavailable) {
        if (existing) {
          fs.unlinkSync(existing);
          filesByKey.delete(key);
          removed++;
        }
        continue;
      }

      if (!row.translation_override) continue;

      const target =
        existing ??
        path.join(TARGET, lang, `${String(row.order_index).padStart(2, "0")}-${row.slug}.mdx`);
      fs.mkdirSync(path.dirname(target), { recursive: true });

      const data = {
        slug: String(row.slug),
        order: Number(row.order_index),
        year: Number(row.year),
        semester: row.semester === null ? null : Number(row.semester),
        title: String(row.title),
        description: String(row.description),
        minutes: Number(row.minutes),
      };
      fs.writeFileSync(target, matter.stringify(String(row.body), data), "utf8");
      filesByKey.set(key, target);
      overrides++;
    }
  } catch (error) {
    logger.warn(`content: could not read database overrides (${error.message}); using source lessons.`);
  }

  logger.log(`content: ${overrides} override(s), ${removed} removed file(s).`);
  return { overrides, removed };
}
