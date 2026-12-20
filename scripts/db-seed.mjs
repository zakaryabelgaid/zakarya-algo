import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import matter from "gray-matter";
import { getScriptDb, nowMs } from "./db.mjs";

const db = getScriptDb();
const root = "src/content/lessons";
const timestamp = nowMs();
let lessonsAdded = 0;
let translationsAdded = 0;

const files = [];
for (const lang of readdirSync(root)) {
  const dir = join(root, lang);
  for (const name of readdirSync(dir)) {
    if (name.endsWith(".mdx") || name.endsWith(".md")) files.push({ lang, name, path: join(dir, name) });
  }
}

for (const file of files.sort((a, b) => a.name.localeCompare(b.name))) {
  const parsed = matter(readFileSync(file.path, "utf8"));
  const data = parsed.data;
  const slug = String(data.slug);

  let lessonResult = await db.execute({
    sql: `INSERT INTO lessons
      (id, slug, year, semester, order_index, minutes, status, is_override, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'published', 0, ?, ?)
      ON CONFLICT(slug) DO NOTHING`,
    args: [
      randomUUID(),
      slug,
      Number(data.year),
      data.semester === null || data.semester === undefined ? null : Number(data.semester),
      Number(data.order),
      Number(data.minutes ?? 20),
      timestamp,
      timestamp,
    ],
  });
  lessonsAdded += lessonResult.rowsAffected;

  const lessonRow = (
    await db.execute({ sql: "SELECT id FROM lessons WHERE slug = ?", args: [slug] })
  ).rows[0];
  if (!lessonRow) throw new Error(`Could not seed lesson ${slug}`);

  const translationResult = await db.execute({
    sql: `INSERT INTO lesson_translations
      (id, lesson_id, lang, title, description, body, status, is_override, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'published', 0, ?)
      ON CONFLICT(lesson_id, lang) DO NOTHING`,
    args: [
      randomUUID(),
      String(lessonRow.id),
      file.lang,
      String(data.title),
      String(data.description),
      parsed.content,
      timestamp,
    ],
  });
  translationsAdded += translationResult.rowsAffected;
}

const resourceCount = await db.execute("SELECT COUNT(*) AS count FROM resources");
if (Number(resourceCount.rows[0]?.count ?? 0) === 0) {
  await db.execute({
    sql: `INSERT INTO resources
      (id, url, title_fr, title_ar, title_en, description_fr, description_ar, description_en, attribution, position, active, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`,
    args: [
      randomUUID(),
      "https://sites.google.com/site/informatiquemessabihi/?pli=1&authuser=0",
      "Examens, TD & TP · M. Messabihi",
      "امتحانات، TD وTP · الأستاذ مسابيحي",
      "Exams, TD & TP · Mr Messabihi",
      "Ressources de l'ancien professeur M. Messabihi : examens, fiches de TD et TP. Certains contenus peuvent différer légèrement du programme actuel.",
      "موارد الأستاذ السابق مسابيحي: امتحانات، أوراق TD وTP. قد تختلف بعض المحتويات قليلًا عن البرنامج الحالي.",
      "Resources from former professor Mr Messabihi: exams, TD sheets and practical work. Some content may differ slightly from the current program.",
      "Mr Messabihi",
      timestamp,
    ],
  });
}

console.log(`Seeded ${lessonsAdded} lesson(s) and ${translationsAdded} translation(s).`);
