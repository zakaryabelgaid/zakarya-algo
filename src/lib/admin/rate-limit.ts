import { randomUUID } from "node:crypto";
import { getDb } from "../db/client";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

export async function loginRateLimit(ipHash: string): Promise<{
  allowed: boolean;
  retryAfterMs: number;
}> {
  const since = Date.now() - WINDOW_MS;
  const result = await getDb().execute({
    sql: `SELECT COUNT(*) AS failures, MIN(attempted_at) AS first_at
      FROM login_attempts
      WHERE ip_hash = ? AND success = 0 AND attempted_at >= ?`,
    args: [ipHash, since],
  });
  const failures = Number(result.rows[0]?.failures ?? 0);
  const firstAt = Number(result.rows[0]?.first_at ?? Date.now());
  return {
    allowed: failures < MAX_FAILURES,
    retryAfterMs: failures < MAX_FAILURES ? 0 : Math.max(0, firstAt + WINDOW_MS - Date.now()),
  };
}

export async function recordLoginAttempt(ipHash: string, success: boolean) {
  const db = getDb();
  await db.execute({
    sql: "INSERT INTO login_attempts (id, ip_hash, attempted_at, success) VALUES (?, ?, ?, ?)",
    args: [randomUUID(), ipHash, Date.now(), success ? 1 : 0],
  });
  if (success) {
    await db.execute({ sql: "DELETE FROM login_attempts WHERE ip_hash = ? AND success = 0", args: [ipHash] });
  }
}
