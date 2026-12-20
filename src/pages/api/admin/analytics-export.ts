import type { APIRoute } from "astro";
import { requireAdminApi } from "../../../lib/admin/guard";
import { errorResponse, requireMethod } from "../../../lib/admin/http";
import { getDb } from "../../../lib/db/client";
import { resolveRange } from "../../../lib/analytics/query";

export const prerender = false;

const csvCell = (value: unknown) => {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const GET: APIRoute = async (context) => {
  try {
    requireMethod(context.request, "GET");
    await requireAdminApi(context, { csrf: false });

    const range = resolveRange(
      context.url.searchParams.get("range"),
      context.url.searchParams.get("from"),
      context.url.searchParams.get("to"),
    );

    const result = await getDb().execute({
      sql: `SELECT strftime('%Y-%m-%d', created_at / 1000, 'unixepoch') AS day,
        SUM(CASE WHEN event_type = 'pageview' THEN 1 ELSE 0 END) AS pageviews,
        COUNT(DISTINCT visitor_hash) AS visitors,
        COUNT(DISTINCT session_hash) AS sessions,
        ROUND(AVG(CASE WHEN event_type = 'engagement' THEN value_num END), 1) AS avg_engagement_seconds
        FROM analytics_events
        WHERE created_at >= ? AND created_at < ?
        GROUP BY day ORDER BY day`,
      args: [range.from, range.to],
    });

    const lines = [
      "date,pageviews,visitors,sessions,avg_engagement_seconds",
      ...result.rows.map((row) =>
        [row.day, row.pageviews, row.visitors, row.sessions, row.avg_engagement_seconds]
          .map(csvCell)
          .join(","),
      ),
    ];

    return new Response(lines.join("\n"), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="zakarya-algo-analytics-${range.key}.csv"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
};
