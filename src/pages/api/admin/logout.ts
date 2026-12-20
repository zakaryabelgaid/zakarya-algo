import type { APIRoute } from "astro";
import { requireAdminApi } from "../../../lib/admin/guard";
import { destroyAdminSession } from "../../../lib/admin/session";
import { logActivity } from "../../../lib/admin/activity";
import { errorResponse, jsonResponse, requireMethod } from "../../../lib/admin/http";

export const prerender = false;

export const POST: APIRoute = async (context) => {
  try {
    requireMethod(context.request, "POST");
    await requireAdminApi(context);
    await destroyAdminSession(context.cookies);
    await logActivity({ action: "admin.logout", entityType: "session" });
    return jsonResponse({ ok: true, redirect: "/control/" });
  } catch (error) {
    return errorResponse(error);
  }
};
