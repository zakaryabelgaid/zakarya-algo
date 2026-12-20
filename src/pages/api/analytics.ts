import type { APIRoute } from "astro";
import {
  ANALYTICS_EVENTS,
  analyticsSecret,
  anonymousIds,
  hashAnonymous,
  recordAnalyticsEvent,
  sanitizeEventId,
  type AnalyticsEventType,
} from "../../lib/analytics/collect";
import {
  parseUserAgent,
  referrerType,
  sanitizeLang,
  sanitizeLessonSlug,
  sanitizePath,
  sanitizeSearchQuery,
} from "../../lib/analytics/sanitize";
import { isSameOrigin } from "../../lib/admin/session";
import { getDb } from "../../lib/db/client";

export const prerender = false;

const noContent = () => new Response(null, { status: 204 });

export const POST: APIRoute = async ({ request, cookies }) => {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });
  const secret = analyticsSecret();
  if (!secret) return noContent();

  const raw = await request.text();
  if (raw.length > 8192) return new Response(null, { status: 413 });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return new Response(null, { status: 400 });
  }

  const eventType = String(body.type ?? "");
  if (!ANALYTICS_EVENTS.includes(eventType as AnalyticsEventType)) {
    return new Response(null, { status: 400 });
  }

  const path = sanitizePath(body.path);
  if (!path) return noContent();
  const lang = sanitizeLang(body.lang, path);
  const lessonSlug = sanitizeLessonSlug(body.lessonSlug);
  const eventId = sanitizeEventId(body.eventId);
  const { visitor, session } = anonymousIds(cookies);
  const visitorHash = hashAnonymous(visitor, secret);
  const sessionHash = hashAnonymous(session, secret);

  const recent = await getDb().execute({
    sql: "SELECT COUNT(*) AS total FROM analytics_events WHERE session_hash = ? AND created_at >= ?",
    args: [sessionHash, Date.now() - 60_000],
  });
  if (Number(recent.rows[0]?.total ?? 0) > 120) {
    return new Response(null, { status: 429 });
  }

  const userAgent = parseUserAgent(request.headers.get("user-agent") ?? "");
  const searchQuery = eventType === "search" ? sanitizeSearchQuery(body.query) : null;
  const resultCount =
    eventType === "search" && Number.isFinite(Number(body.resultCount))
      ? Math.max(0, Math.min(100000, Number(body.resultCount)))
      : null;
  const valueNum =
    eventType === "engagement" && Number.isFinite(Number(body.seconds))
      ? Math.max(0, Math.min(3600, Number(body.seconds)))
      : eventType === "exercise_done"
        ? body.done
          ? 1
          : 0
        : null;

  const metadata: Record<string, unknown> = {};
  if (body.exerciseNumber !== undefined) {
    const exerciseNumber = Number(body.exerciseNumber);
    if (Number.isInteger(exerciseNumber) && exerciseNumber > 0 && exerciseNumber < 1000) {
      metadata.exerciseNumber = exerciseNumber;
    }
  }
  if (typeof body.level === "string" && ["easy", "medium", "hard"].includes(body.level)) {
    metadata.level = body.level;
  }
  if (typeof body.exerciseType === "string" && ["write", "predict", "bug"].includes(body.exerciseType)) {
    metadata.exerciseType = body.exerciseType;
  }

  await recordAnalyticsEvent({
    eventType: eventType as AnalyticsEventType,
    eventId,
    path,
    lang,
    lessonSlug,
    visitorHash,
    sessionHash,
    device: userAgent.device,
    browser: userAgent.browser,
    referrerType: referrerType(request),
    searchQuery,
    resultCount,
    valueNum,
    metadata: Object.keys(metadata).length ? metadata : null,
  });

  return noContent();
};
