import { defineMiddleware } from "astro:middleware";
import { getAdminSession } from "./lib/admin/session";

export const onRequest = defineMiddleware(async (context, next) => {
  const path = context.url.pathname;
  if (!path.startsWith("/control/")) return next();
  if (path === "/control/") return next();

  try {
    const session = await getAdminSession(context.cookies);
    if (!session) return context.redirect("/control/");
  } catch {
    return context.redirect("/control/?error=config");
  }
  return next();
});
