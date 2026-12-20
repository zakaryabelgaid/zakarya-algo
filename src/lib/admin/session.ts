import type { AstroCookies } from "astro";
import { randomUUID } from "node:crypto";
import { getDb } from "../db/client";
import { getAdminConfig } from "./config";
import { hashIp, hashUserAgent, hmac, randomToken, safeEqual } from "./crypto";

const isProduction = process.env.NODE_ENV === "production";
const SESSION_COOKIE = isProduction ? "__Host-zakarya_admin" : "zakarya_admin";
const CSRF_COOKIE = isProduction ? "__Host-zakarya_csrf" : "zakarya_csrf";

export interface AdminSession {
  id: string;
  tokenHash: string;
  csrfHash: string;
  createdAt: number;
  expiresAt: number;
  lastSeenAt: number;
}

export class UnauthorizedError extends Error {
  constructor() {
    super("Authentication required.");
    this.name = "UnauthorizedError";
  }
}

export function isProductionDeployment(): boolean {
  return isProduction;
}

export async function createAdminSession(cookies: AstroCookies, request: Request) {
  const config = getAdminConfig();
  const now = Date.now();
  const token = randomToken(32);
  const csrf = randomToken(24);
  const tokenHash = hmac(token, config.sessionSecret);
  const csrfHash = hmac(csrf, config.sessionSecret);
  const expiresAt = now + config.sessionTtlSeconds * 1000;

  await getDb().execute({
    sql: `INSERT INTO admin_sessions
      (id, token_hash, csrf_hash, created_at, expires_at, last_seen_at, ip_hash, user_agent_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      randomUUID(),
      tokenHash,
      csrfHash,
      now,
      expiresAt,
      now,
      hashIp(request, config.sessionSecret),
      hashUserAgent(request, config.sessionSecret),
    ],
  });

  const common = {
    path: "/",
    sameSite: "lax" as const,
    secure: isProduction,
    maxAge: config.sessionTtlSeconds,
  };
  cookies.set(SESSION_COOKIE, token, { ...common, httpOnly: true });
  cookies.set(CSRF_COOKIE, csrf, { ...common, httpOnly: false });

  return { expiresAt };
}

export async function getAdminSession(
  cookies: AstroCookies,
): Promise<AdminSession | null> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const config = getAdminConfig();
  const tokenHash = hmac(token, config.sessionSecret);
  const result = await getDb().execute({
    sql: `SELECT id, token_hash, csrf_hash, created_at, expires_at, last_seen_at
      FROM admin_sessions WHERE token_hash = ?`,
    args: [tokenHash],
  });
  const row = result.rows[0];
  if (!row) return null;

  const now = Date.now();
  const expiresAt = Number(row.expires_at);
  const lastSeenAt = Number(row.last_seen_at);
  if (expiresAt <= now || lastSeenAt + config.sessionIdleSeconds * 1000 <= now) {
    await getDb().execute({
      sql: "DELETE FROM admin_sessions WHERE token_hash = ?",
      args: [tokenHash],
    });
    cookies.delete(SESSION_COOKIE, { path: "/" });
    cookies.delete(CSRF_COOKIE, { path: "/" });
    return null;
  }

  if (now - lastSeenAt > 60_000) {
    await getDb().execute({
      sql: "UPDATE admin_sessions SET last_seen_at = ? WHERE token_hash = ?",
      args: [now, tokenHash],
    });
  }

  return {
    id: String(row.id),
    tokenHash: String(row.token_hash),
    csrfHash: String(row.csrf_hash),
    createdAt: Number(row.created_at),
    expiresAt,
    lastSeenAt,
  };
}

export async function requireAdminSession(cookies: AstroCookies): Promise<AdminSession> {
  const session = await getAdminSession(cookies);
  if (!session) throw new UnauthorizedError();
  return session;
}

export async function destroyAdminSession(cookies: AstroCookies) {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      const config = getAdminConfig();
      await getDb().execute({
        sql: "DELETE FROM admin_sessions WHERE token_hash = ?",
        args: [hmac(token, config.sessionSecret)],
      });
    } catch {
      /* still clear the cookies */
    }
  }
  cookies.delete(SESSION_COOKIE, { path: "/" });
  cookies.delete(CSRF_COOKIE, { path: "/" });
}

export function getCsrfCookie(cookies: AstroCookies): string | undefined {
  return cookies.get(CSRF_COOKIE)?.value;
}

export async function validateCsrf(
  request: Request,
  session: AdminSession,
  csrfToken: string | null,
): Promise<boolean> {
  if (!csrfToken) return false;
  const config = getAdminConfig();
  const validToken = safeEqual(hmac(csrfToken, config.sessionSecret), session.csrfHash);
  return validToken && isSameOrigin(request);
}

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin) {
    const forwardedHost = request.headers.get("x-forwarded-host");
    const expectedHost = forwardedHost ?? new URL(request.url).host;
    try {
      if (new URL(origin).host !== expectedHost) return false;
    } catch {
      return false;
    }
  }
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && !["same-origin", "none"].includes(fetchSite)) return false;
  return true;
}

export { SESSION_COOKIE, CSRF_COOKIE };
