import type { AstroCookies } from "astro";
import { randomUUID } from "node:crypto";
import { getDb } from "../db/client";
import { hmac, randomToken } from "../admin/crypto";

export const ANALYTICS_EVENTS = [
  "pageview",
  "engagement",
  "search",
  "exercise_hint",
  "exercise_solution",
  "exercise_done",
] as const;

export type AnalyticsEventType = (typeof ANALYTICS_EVENTS)[number];

export function analyticsSecret(): string | null {
  return process.env.ANALYTICS_HASH_SECRET || process.env.ADMIN_SESSION_SECRET || null;
}

const isProduction = process.env.NODE_ENV === "production";
const VISITOR_COOKIE = isProduction ? "__Host-za_vid" : "za_vid";
const SESSION_COOKIE = isProduction ? "__Host-za_sid" : "za_sid";

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export function anonymousIds(cookies: AstroCookies): { visitor: string; session: string } {
  let visitor = cookies.get(VISITOR_COOKIE)?.value;
  if (!visitor) {
    visitor = randomToken(18);
    cookies.set(VISITOR_COOKIE, visitor, cookieOptions(60 * 60 * 24 * 365));
  }
  let session = cookies.get(SESSION_COOKIE)?.value;
  if (!session) {
    session = randomToken(18);
  }
  // Refresh the session cookie on every event: 30 minutes of inactivity.
  cookies.set(SESSION_COOKIE, session, cookieOptions(60 * 30));
  return { visitor, session };
}

export function hashAnonymous(value: string, secret: string): string {
  return hmac(`analytics:${value}`, secret);
}

export function sanitizeEventId(value: unknown): string {
  if (typeof value === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(value)) return value;
  return randomUUID();
}

export async function recordAnalyticsEvent(input: {
  eventType: AnalyticsEventType;
  eventId: string;
  path: string;
  lang: string | null;
  lessonSlug: string | null;
  visitorHash: string | null;
  sessionHash: string | null;
  device: string;
  browser: string;
  referrerType: string;
  searchQuery?: string | null;
  resultCount?: number | null;
  valueNum?: number | null;
  metadata?: Record<string, unknown> | null;
}) {
  await getDb().execute({
    sql: `INSERT OR IGNORE INTO analytics_events
      (id, event_key, event_type, path, lesson_slug, lang, visitor_hash, session_hash,
       device, browser, referrer_type, search_query, result_count, metadata, value_num, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      randomUUID(),
      input.eventId,
      input.eventType,
      input.path,
      input.lessonSlug,
      input.lang,
      input.visitorHash,
      input.sessionHash,
      input.device,
      input.browser,
      input.referrerType,
      input.searchQuery ?? null,
      input.resultCount ?? null,
      input.metadata ? JSON.stringify(input.metadata) : null,
      input.valueNum ?? null,
      Date.now(),
    ],
  });
}
