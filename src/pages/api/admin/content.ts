import type { APIRoute } from "astro";
import { z } from "zod";
import { requireAdminApi } from "../../../lib/admin/guard";
import { errorResponse, HttpError, jsonResponse, readJsonBody, requireMethod } from "../../../lib/admin/http";
import { logActivity } from "../../../lib/admin/activity";
import { saveVersion } from "../../../lib/admin/versions";
import {
  archiveLesson,
  createLesson,
  duplicateLesson,
  getLesson,
  getLessonById,
  restoreLesson,
  setLessonStatus,
  setTranslationStatus,
  updateLessonMeta,
  updateLessonTranslation,
} from "../../../lib/admin/lessons";
import { deleteResource, getResource, saveResource } from "../../../lib/admin/resources";
import { getSetting, setSetting } from "../../../lib/admin/settings";
import { deleteTip, getTip, saveTip } from "../../../lib/admin/tips";
import { deleteCheatSection, getCheatSection, saveCheatSection } from "../../../lib/admin/cheatsheet";
import { triggerDeployHook } from "../../../lib/admin/deploy";
import { getDb } from "../../../lib/db/client";

export const prerender = false;

const lang = z.enum(["fr", "ar", "en"]);
const status = z.enum(["draft", "published", "archived"]);
const semester = z.preprocess(
  (value) => (value === "" || value === "null" || value === undefined ? null : value),
  z.union([z.null(), z.coerce.number().int().min(1).max(2)]),
);

function assertFound<T>(value: T | null, code: string): T {
  if (!value) throw new HttpError(404, code, "Not found.");
  return value;
}

async function publishMessage(): Promise<string> {
  const triggered = await triggerDeployHook();
  return triggered
    ? "Published. A public-site rebuild has been triggered."
    : "Published. The public site updates on the next deployment.";
}

export const POST: APIRoute = async (context) => {
  try {
    requireMethod(context.request, "POST");
    await requireAdminApi(context);
    const body = await readJsonBody<Record<string, unknown>>(context.request);
    const entity = String(body.entity ?? "");
    const action = String(body.action ?? "");
    const data = (
      body.data && typeof body.data === "object" ? body.data : body
    ) as Record<string, unknown>;

    switch (`${entity}.${action}`) {
      case "lesson.meta.update": {
        const parsed = z
          .object({
            lessonId: z.string().min(1),
            year: z.coerce.number().int().min(1).max(2),
            semester,
            orderIndex: z.coerce.number().int().min(1).max(999),
            minutes: z.coerce.number().int().min(1).max(600),
          })
          .parse(data);
        const current = assertFound(await getLessonById(parsed.lessonId), "lesson_not_found");
        await saveVersion({
          entityType: "lesson",
          entityId: current.id,
          operation: "update_meta",
          snapshot: { kind: "lesson", lesson: current },
        });
        await updateLessonMeta(current.id, parsed);
        await logActivity({
          action: "lesson.meta.update",
          entityType: "lesson",
          entityId: current.id,
          details: { slug: current.slug },
        });
        return jsonResponse({ ok: true, message: "Lesson details saved." });
      }

      case "lesson.translation.update": {
        const parsed = z
          .object({
            lessonId: z.string().min(1),
            lang,
            title: z.string().trim().min(1).max(200),
            description: z.string().trim().max(500),
            body: z.string().max(2_000_000),
            status,
          })
          .parse(data);
        const current = assertFound(await getLessonById(parsed.lessonId), "lesson_not_found");
        await saveVersion({
          entityType: "lesson",
          entityId: current.id,
          lang: parsed.lang,
          operation: "update_translation",
          snapshot: { kind: "lesson", lesson: current },
        });
        await updateLessonTranslation(parsed);
        await logActivity({
          action: "lesson.translation.update",
          entityType: "lesson",
          entityId: current.id,
          details: { slug: current.slug, lang: parsed.lang, status: parsed.status },
        });
        return jsonResponse({ ok: true, message: "Translation saved." });
      }

      case "lesson.translation.status": {
        const parsed = z
          .object({ lessonId: z.string().min(1), lang, status: z.enum(["draft", "published"]) })
          .parse(data);
        const current = assertFound(await getLessonById(parsed.lessonId), "lesson_not_found");
        await saveVersion({
          entityType: "lesson",
          entityId: current.id,
          lang: parsed.lang,
          operation: "translation_status",
          snapshot: { kind: "lesson", lesson: current },
        });
        await setTranslationStatus(current.id, parsed.lang, parsed.status);
        await logActivity({
          action: `lesson.translation.${parsed.status}`,
          entityType: "lesson",
          entityId: current.id,
          details: { slug: current.slug, lang: parsed.lang },
        });
        return jsonResponse({
          ok: true,
          message: parsed.status === "published" ? await publishMessage() : "Translation unpublished.",
        });
      }

      case "lesson.status": {
        const parsed = z
          .object({ lessonId: z.string().min(1), status: z.enum(["draft", "published", "archived"]) })
          .parse(data);
        const current = assertFound(await getLessonById(parsed.lessonId), "lesson_not_found");
        await saveVersion({
          entityType: "lesson",
          entityId: current.id,
          operation: "status",
          snapshot: { kind: "lesson", lesson: current },
        });
        await setLessonStatus(current.id, parsed.status);
        await logActivity({
          action: `lesson.${parsed.status}`,
          entityType: "lesson",
          entityId: current.id,
          details: { slug: current.slug },
        });
        return jsonResponse({
          ok: true,
          message: parsed.status === "published" ? await publishMessage() : "Lesson status updated.",
        });
      }

      case "lesson.archive": {
        const parsed = z.object({ lessonId: z.string().min(1) }).parse(data);
        const current = assertFound(await getLessonById(parsed.lessonId), "lesson_not_found");
        await saveVersion({
          entityType: "lesson",
          entityId: current.id,
          operation: "archive",
          snapshot: { kind: "lesson", lesson: current },
        });
        await archiveLesson(current.id);
        await logActivity({
          action: "lesson.archive",
          entityType: "lesson",
          entityId: current.id,
          details: { slug: current.slug },
        });
        return jsonResponse({ ok: true, message: "Lesson archived.", redirect: "/control/lessons/" });
      }

      case "lesson.restore": {
        const parsed = z.object({ lessonId: z.string().min(1) }).parse(data);
        const current = assertFound(await getLessonById(parsed.lessonId), "lesson_not_found");
        await restoreLesson(current.id);
        await logActivity({
          action: "lesson.restore",
          entityType: "lesson",
          entityId: current.id,
          details: { slug: current.slug },
        });
        return jsonResponse({ ok: true, message: "Lesson restored as draft." });
      }

      case "lesson.duplicate": {
        const parsed = z.object({ lessonId: z.string().min(1) }).parse(data);
        const copy = await duplicateLesson(parsed.lessonId);
        await logActivity({
          action: "lesson.duplicate",
          entityType: "lesson",
          entityId: copy.id,
          details: { slug: copy.slug },
        });
        return jsonResponse({
          ok: true,
          message: "Lesson duplicated as draft.",
          redirect: `/control/lessons/${copy.slug}/`,
        });
      }

      case "lesson.create": {
        const parsed = z
          .object({
            slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).min(2).max(80),
            year: z.coerce.number().int().min(1).max(2),
            semester,
            orderIndex: z.coerce.number().int().min(1).max(999),
            minutes: z.coerce.number().int().min(1).max(600),
          })
          .parse(data);
        const exists = await getLesson(parsed.slug);
        if (exists) throw new HttpError(409, "slug_exists", "This slug already exists.");
        const lesson = await createLesson(parsed);
        await logActivity({
          action: "lesson.create",
          entityType: "lesson",
          entityId: lesson.id,
          details: { slug: lesson.slug },
        });
        return jsonResponse({
          ok: true,
          message: "Draft lesson created.",
          redirect: `/control/lessons/${lesson.slug}/`,
        });
      }

      case "resource.save": {
        const parsed = z
          .object({
            id: z.string().optional(),
            url: z.string().url().max(1000),
            titleFr: z.string().trim().min(1).max(200),
            titleAr: z.string().trim().min(1).max(200),
            titleEn: z.string().trim().min(1).max(200),
            descriptionFr: z.string().trim().max(500),
            descriptionAr: z.string().trim().max(500),
            descriptionEn: z.string().trim().max(500),
            attribution: z.string().trim().max(200),
            position: z.coerce.number().int().min(0).max(999),
            active: z.boolean(),
          })
          .parse(data);
        if (parsed.id) {
          const current = assertFound(await getResource(parsed.id), "resource_not_found");
          await saveVersion({
            entityType: "resource",
            entityId: current.id,
            operation: "update",
            snapshot: { kind: "resource", resource: current },
          });
        }
        const resource = await saveResource(parsed);
        await logActivity({
          action: parsed.id ? "resource.update" : "resource.create",
          entityType: "resource",
          entityId: resource.id,
          details: { title: resource.titleEn },
        });
        return jsonResponse({ ok: true, message: "Resource saved." });
      }

      case "resource.delete": {
        const parsed = z.object({ id: z.string().min(1) }).parse(data);
        const current = assertFound(await getResource(parsed.id), "resource_not_found");
        await saveVersion({
          entityType: "resource",
          entityId: current.id,
          operation: "delete",
          snapshot: { kind: "resource", resource: current },
        });
        await deleteResource(current.id);
        await logActivity({
          action: "resource.delete",
          entityType: "resource",
          entityId: current.id,
          details: { title: current.titleEn },
        });
        return jsonResponse({ ok: true, message: "Resource deleted." });
      }

      case "tip.save": {
        const parsed = z
          .object({
            id: z.string().optional(),
            lang,
            title: z.string().trim().min(1).max(200),
            ordered: z.boolean(),
            items: z.preprocess(
              (value) =>
                Array.isArray(value)
                  ? value
                  : String(value ?? "")
                      .split(/\r?\n/)
                      .map((line) => line.trim())
                      .filter(Boolean),
              z.array(z.string().max(2000)).max(200),
            ),
            position: z.coerce.number().int().min(0).max(999),
            status: z.enum(["draft", "published", "archived"]),
          })
          .parse(data);
        if (parsed.id) {
          const current = assertFound(await getTip(parsed.id), "tip_not_found");
          await saveVersion({
            entityType: "tip",
            entityId: current.id,
            operation: "update",
            snapshot: { kind: "tip", tip: current },
          });
        }
        const tip = await saveTip(parsed);
        await logActivity({
          action: parsed.id ? "tip.update" : "tip.create",
          entityType: "tip",
          entityId: tip.id,
          details: { lang: tip.lang },
        });
        return jsonResponse({ ok: true, message: "Study tip saved." });
      }

      case "tip.delete": {
        const parsed = z.object({ id: z.string().min(1) }).parse(data);
        const current = assertFound(await getTip(parsed.id), "tip_not_found");
        await saveVersion({
          entityType: "tip",
          entityId: current.id,
          operation: "delete",
          snapshot: { kind: "tip", tip: current },
        });
        await deleteTip(current.id);
        await logActivity({ action: "tip.delete", entityType: "tip", entityId: current.id });
        return jsonResponse({ ok: true, message: "Study tip deleted." });
      }

      case "cheat.save": {
        const parsed = z
          .object({
            id: z.string().optional(),
            lang,
            title: z.string().trim().min(1).max(200),
            body: z.string().max(500_000),
            position: z.coerce.number().int().min(0).max(999),
            status: z.enum(["draft", "published", "archived"]),
          })
          .parse(data);
        if (parsed.id) {
          const current = assertFound(await getCheatSection(parsed.id), "cheat_not_found");
          await saveVersion({
            entityType: "cheat",
            entityId: current.id,
            operation: "update",
            snapshot: { kind: "cheat", cheat: current },
          });
        }
        const section = await saveCheatSection(parsed);
        await logActivity({
          action: parsed.id ? "cheat.update" : "cheat.create",
          entityType: "cheat",
          entityId: section.id,
          details: { lang: section.lang },
        });
        return jsonResponse({ ok: true, message: "Cheat sheet section saved." });
      }

      case "cheat.delete": {
        const parsed = z.object({ id: z.string().min(1) }).parse(data);
        const current = assertFound(await getCheatSection(parsed.id), "cheat_not_found");
        await saveVersion({
          entityType: "cheat",
          entityId: current.id,
          operation: "delete",
          snapshot: { kind: "cheat", cheat: current },
        });
        await deleteCheatSection(current.id);
        await logActivity({ action: "cheat.delete", entityType: "cheat", entityId: current.id });
        return jsonResponse({ ok: true, message: "Cheat sheet section deleted." });
      }

      case "setting.saveMany": {
        const values = Object.fromEntries(
          Object.entries(data).filter(([key]) => key !== "entity" && key !== "action"),
        );
        const parsed = z
          .record(z.string().min(1).max(120), z.string().max(5000))
          .parse(values);
        for (const [key, value] of Object.entries(parsed)) {
          const previous = await getSetting(key, "");
          if (previous === value) continue;
          await saveVersion({
            entityType: "setting",
            entityId: key,
            operation: "update",
            snapshot: { kind: "setting", key, value: previous },
          });
          await setSetting(key, value);
        }
        await logActivity({
          action: "setting.update",
          entityType: "setting",
          details: { keys: Object.keys(parsed) },
        });
        return jsonResponse({ ok: true, message: "Settings saved." });
      }

      case "setting.save": {
        const parsed = z
          .object({ key: z.string().trim().min(1).max(120), value: z.string().max(5000) })
          .parse(data);
        const previous = await getSetting(parsed.key, "");
        await saveVersion({
          entityType: "setting",
          entityId: parsed.key,
          operation: "update",
          snapshot: { kind: "setting", key: parsed.key, value: previous },
        });
        await setSetting(parsed.key, parsed.value);
        await logActivity({
          action: "setting.update",
          entityType: "setting",
          entityId: parsed.key,
        });
        return jsonResponse({ ok: true, message: "Setting saved." });
      }

      case "version.restore": {
        const parsed = z.object({ versionId: z.string().min(1) }).parse(data);
        const result = await getDb().execute({
          sql: "SELECT * FROM content_versions WHERE id = ?",
          args: [parsed.versionId],
        });
        const row = result.rows[0];
        if (!row) throw new HttpError(404, "version_not_found", "Version not found.");
        const snapshot = JSON.parse(String(row.snapshot)) as Record<string, unknown>;
        if (snapshot.kind === "lesson" && snapshot.lesson) {
          const lesson = snapshot.lesson as Awaited<ReturnType<typeof getLessonById>>;
          if (!lesson) throw new HttpError(400, "invalid_version", "Invalid version.");
          const current = await getLessonById(lesson.id);
          if (current) {
            await saveVersion({
              entityType: "lesson",
              entityId: current.id,
              operation: "before_restore",
              snapshot: { kind: "lesson", lesson: current },
            });
          }
          await updateLessonMeta(lesson.id, {
            year: lesson.year,
            semester: lesson.semester,
            orderIndex: lesson.orderIndex,
            minutes: lesson.minutes,
          });
          for (const translation of Object.values(lesson.translations)) {
            await updateLessonTranslation({
              lessonId: lesson.id,
              lang: translation.lang,
              title: translation.title,
              description: translation.description,
              body: translation.body,
              status: translation.status as "draft" | "published" | "archived",
            });
          }
          await logActivity({
            action: "version.restore",
            entityType: "lesson",
            entityId: lesson.id,
            details: { versionId: parsed.versionId },
          });
          return jsonResponse({
            ok: true,
            message: "Version restored.",
            redirect: `/control/lessons/${lesson.slug}/`,
          });
        }
        if (snapshot.kind === "resource" && snapshot.resource) {
          const resource = snapshot.resource as Awaited<ReturnType<typeof getResource>>;
          if (!resource) throw new HttpError(400, "invalid_version", "Invalid version.");
          await saveResource(resource);
          await logActivity({
            action: "version.restore",
            entityType: "resource",
            entityId: resource.id,
            details: { versionId: parsed.versionId },
          });
          return jsonResponse({ ok: true, message: "Resource version restored." });
        }
        if (snapshot.kind === "setting" && typeof snapshot.key === "string") {
          await setSetting(snapshot.key, String(snapshot.value ?? ""));
          return jsonResponse({ ok: true, message: "Setting version restored." });
        }
        throw new HttpError(400, "unsupported_version", "This version cannot be restored automatically.");
      }

      default:
        throw new HttpError(400, "unknown_operation", "Unknown operation.");
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonResponse({ ok: false, error: "validation_error" }, 400);
    }
    return errorResponse(error);
  }
};
