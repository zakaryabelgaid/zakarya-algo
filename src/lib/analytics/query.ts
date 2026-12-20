import { getDb } from "../db/client";

export type RangeKey = "today" | "yesterday" | "7d" | "30d" | "90d" | "custom";

export interface DateRange {
  key: RangeKey;
  from: number;
  to: number;
  label: string;
}

const DAY = 24 * 60 * 60 * 1000;

function startOfUtcDay(value: number): number {
  const date = new Date(value);
  date.setUTCHours(0, 0, 0, 0);
  return date.getTime();
}

function parseDate(value: string | null, fallback: number): number {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function resolveRange(
  key: string | null,
  fromParam: string | null,
  toParam: string | null,
): DateRange {
  const now = Date.now();
  const today = startOfUtcDay(now);
  const range = (key || "7d") as RangeKey;

  if (range === "today") return { key: range, from: today, to: now, label: "Today" };
  if (range === "yesterday") {
    return { key: range, from: today - DAY, to: today, label: "Yesterday" };
  }
  if (range === "30d") return { key: range, from: today - 29 * DAY, to: now, label: "Last 30 days" };
  if (range === "90d") return { key: range, from: today - 89 * DAY, to: now, label: "Last 90 days" };
  if (range === "custom") {
    const from = parseDate(fromParam, today - 6 * DAY);
    const toStart = parseDate(toParam, today);
    return {
      key: range,
      from,
      to: toStart + DAY,
      label: `${new Date(from).toISOString().slice(0, 10)} → ${new Date(toStart).toISOString().slice(0, 10)}`,
    };
  }
  return { key: "7d", from: today - 6 * DAY, to: now, label: "Last 7 days" };
}

function number(value: unknown): number {
  return Number(value ?? 0);
}

function change(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

async function scalar(sql: string, args: unknown[] = []): Promise<number> {
  const result = await getDb().execute({ sql, args: args as never[] });
  return number(result.rows[0]?.value);
}

async function metric(
  sql: string,
  args: (string | number | null)[],
  from: number,
  to: number,
): Promise<{ current: number; previous: number; change: number | null }> {
  const current = await scalar(sql, [...args, from, to]);
  const length = to - from;
  const previous = await scalar(sql, [...args, from - length, from]);
  return { current, previous, change: change(current, previous) };
}

export async function getAnalyticsOverview(range: DateRange) {
  const db = getDb();
  const { from, to } = range;
  const now = Date.now();

  const pageviews = await metric(
    "SELECT COUNT(*) AS value FROM analytics_events WHERE event_type = 'pageview' AND created_at >= ? AND created_at < ?",
    [],
    from,
    to,
  );
  const visitors = await metric(
    "SELECT COUNT(DISTINCT visitor_hash) AS value FROM analytics_events WHERE visitor_hash IS NOT NULL AND created_at >= ? AND created_at < ?",
    [],
    from,
    to,
  );
  const sessions = await metric(
    "SELECT COUNT(DISTINCT session_hash) AS value FROM analytics_events WHERE session_hash IS NOT NULL AND created_at >= ? AND created_at < ?",
    [],
    from,
    to,
  );
  const engagement = await metric(
    "SELECT AVG(value_num) AS value FROM analytics_events WHERE event_type = 'engagement' AND value_num IS NOT NULL AND created_at >= ? AND created_at < ?",
    [],
    from,
    to,
  );

  const activeNow = await scalar(
    "SELECT COUNT(DISTINCT session_hash) AS value FROM analytics_events WHERE session_hash IS NOT NULL AND created_at >= ?",
    [now - 5 * 60 * 1000],
  );

  const newVisitors = await scalar(
    `SELECT COUNT(*) AS value FROM (
       SELECT visitor_hash, MIN(created_at) AS first_seen
       FROM analytics_events WHERE visitor_hash IS NOT NULL
       GROUP BY visitor_hash
     ) WHERE first_seen >= ? AND first_seen < ?`,
    [from, to],
  );
  const returning = Math.max(0, visitors.current - newVisitors);

  const seriesResult = await db.execute({
    sql: `SELECT strftime('%Y-%m-%d', created_at / 1000, 'unixepoch') AS day,
                 COUNT(*) AS views
          FROM analytics_events
          WHERE event_type = 'pageview' AND created_at >= ? AND created_at < ?
          GROUP BY day ORDER BY day`,
    args: [from, to],
  });
  const seriesMap = new Map(seriesResult.rows.map((row) => [String(row.day), number(row.views)]));
  const series = [];
  for (let cursor = startOfUtcDay(from); cursor < to; cursor += DAY) {
    const day = new Date(cursor).toISOString().slice(0, 10);
    series.push({ day, views: seriesMap.get(day) ?? 0 });
  }

  const topPagesResult = await db.execute({
    sql: `SELECT path, COUNT(*) AS views FROM analytics_events
          WHERE event_type = 'pageview' AND created_at >= ? AND created_at < ?
          GROUP BY path ORDER BY views DESC LIMIT 8`,
    args: [from, to],
  });
  const topPages = topPagesResult.rows.map((row) => ({
    path: String(row.path),
    views: number(row.views),
  }));

  const topLessonsResult = await db.execute({
    sql: `SELECT a.lesson_slug, COUNT(*) AS views, t.title
          FROM analytics_events a
          LEFT JOIN lessons l ON l.slug = a.lesson_slug
          LEFT JOIN lesson_translations t ON t.lesson_id = l.id AND t.lang = 'fr'
          WHERE a.lesson_slug IS NOT NULL AND a.event_type = 'pageview'
            AND a.created_at >= ? AND a.created_at < ?
          GROUP BY a.lesson_slug ORDER BY views DESC LIMIT 8`,
    args: [from, to],
  });
  const topLessons = topLessonsResult.rows.map((row) => ({
    slug: String(row.lesson_slug),
    title: row.title ? String(row.title) : String(row.lesson_slug),
    views: number(row.views),
  }));

  const group = async (column: string) => {
    const result = await db.execute({
      sql: `SELECT ${column} AS label, COUNT(*) AS total
            FROM analytics_events
            WHERE event_type = 'pageview' AND ${column} IS NOT NULL
              AND created_at >= ? AND created_at < ?
            GROUP BY ${column} ORDER BY total DESC LIMIT 12`,
      args: [from, to],
    });
    return result.rows.map((row) => ({ label: String(row.label), total: number(row.total) }));
  };

  const [languages, devices, browsers, referrers] = await Promise.all([
    group("lang"),
    group("device"),
    group("browser"),
    group("referrer_type"),
  ]);

  const searchesResult = await db.execute({
    sql: `SELECT search_query, COUNT(*) AS total, SUM(CASE WHEN result_count = 0 THEN 1 ELSE 0 END) AS empty
          FROM analytics_events
          WHERE event_type = 'search' AND search_query IS NOT NULL
            AND created_at >= ? AND created_at < ?
          GROUP BY search_query ORDER BY total DESC LIMIT 10`,
    args: [from, to],
  });
  const searches = searchesResult.rows.map((row) => ({
    query: String(row.search_query),
    total: number(row.total),
    empty: number(row.empty),
  }));

  const exerciseResult = await db.execute({
    sql: `SELECT event_type, COUNT(*) AS total FROM analytics_events
          WHERE event_type IN ('exercise_hint', 'exercise_solution', 'exercise_done')
            AND created_at >= ? AND created_at < ?
          GROUP BY event_type`,
    args: [from, to],
  });
  const exerciseMap = Object.fromEntries(
    exerciseResult.rows.map((row) => [String(row.event_type), number(row.total)]),
  );

  const firstData = await db
    .execute("SELECT MIN(created_at) AS first_at FROM analytics_events")
    .then((result) => result.rows[0]?.first_at ?? null);

  return {
    range,
    pageviews,
    visitors,
    sessions,
    engagement: {
      ...engagement,
      current: Math.round(engagement.current),
      previous: Math.round(engagement.previous),
    },
    activeNow,
    newVisitors,
    returning,
    series,
    topPages,
    topLessons,
    languages,
    devices,
    browsers,
    referrers,
    searches,
    exercises: {
      hint: exerciseMap.exercise_hint ?? 0,
      solution: exerciseMap.exercise_solution ?? 0,
      done: exerciseMap.exercise_done ?? 0,
    },
    firstDataAt: firstData ? number(firstData) : null,
  };
}

export type AnalyticsOverview = Awaited<ReturnType<typeof getAnalyticsOverview>>;
