import type { APIContext } from "astro";
import { HttpError } from "./http";
import {
  requireAdminSession,
  validateCsrf,
  UnauthorizedError,
  type AdminSession,
} from "./session";

export async function requireAdminApi(
  context: APIContext,
  options: { csrf?: boolean } = {},
): Promise<AdminSession> {
  let session: AdminSession;
  try {
    session = await requireAdminSession(context.cookies);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      throw new HttpError(401, "unauthorized", "Authentication required.");
    }
    throw error;
  }
  if (options.csrf === false) return session;

  const csrfToken =
    context.request.headers.get("x-csrf-token") ??
    context.request.headers.get("x-xsrf-token") ??
    null;
  const valid = await validateCsrf(context.request, session, csrfToken);
  if (!valid) throw new HttpError(403, "invalid_csrf", "Invalid request token.");
  return session;
}
