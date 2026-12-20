import type { APIRoute } from "astro";
import { verifyAdminCredentials } from "../../../lib/admin/auth";
import { getAdminConfig } from "../../../lib/admin/config";
import { hashIp } from "../../../lib/admin/crypto";
import { loginRateLimit, recordLoginAttempt } from "../../../lib/admin/rate-limit";
import { createAdminSession, destroyAdminSession, isSameOrigin } from "../../../lib/admin/session";
import { logActivity } from "../../../lib/admin/activity";
import { errorResponse, HttpError, jsonResponse, readFormOrJson } from "../../../lib/admin/http";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    if (!isSameOrigin(request)) {
      throw new HttpError(403, "invalid_origin", "Invalid origin.");
    }

    const body = await readFormOrJson(request);
    const username = String(body.username ?? "").slice(0, 200);
    const password = String(body.password ?? "").slice(0, 500);
    if (!username || !password) {
      throw new HttpError(400, "invalid_credentials", "Invalid credentials.");
    }

    const config = getAdminConfig();
    const ipHash = hashIp(request, config.sessionSecret);
    const rate = await loginRateLimit(ipHash);
    if (!rate.allowed) {
      return jsonResponse(
        { ok: false, error: "too_many_attempts", retryAfterMs: rate.retryAfterMs },
        429,
        { "retry-after": String(Math.ceil(rate.retryAfterMs / 1000)) },
      );
    }

    const valid = await verifyAdminCredentials(username, password);
    await recordLoginAttempt(ipHash, valid);

    if (!valid) {
      return jsonResponse({ ok: false, error: "invalid_credentials" }, 401);
    }

    await destroyAdminSession(cookies);
    await createAdminSession(cookies, request);
    await logActivity({ action: "admin.login", entityType: "session" });
    return jsonResponse({ ok: true, redirect: "/control/dashboard/" });
  } catch (error) {
    if (error instanceof Error && error.name === "AdminConfigError") {
      return jsonResponse({ ok: false, error: "admin_not_configured" }, 503);
    }
    return errorResponse(error);
  }
};
