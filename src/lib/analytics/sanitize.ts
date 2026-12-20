export function sanitizePath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.split("?")[0].split("#")[0];
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  if (path.startsWith("/control") || path.startsWith("/_control") || path.startsWith("/api")) {
    return null;
  }
  return path.slice(0, 300);
}

export function sanitizeLang(value: unknown, path: string | null): string | null {
  if (value === "fr" || value === "ar" || value === "en") return value;
  const first = path?.split("/").filter(Boolean)[0];
  return first === "fr" || first === "ar" || first === "en" ? first : null;
}

export function sanitizeLessonSlug(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return /^[a-z0-9-]{1,80}$/.test(value) ? value : null;
}

export function sanitizeSearchQuery(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const clean = value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return clean || null;
}

export function parseUserAgent(userAgent: string): { device: string; browser: string } {
  const ua = userAgent.toLowerCase();
  const device =
    /ipad|tablet|playbook|silk|android(?!.*mobile)/.test(ua)
      ? "tablet"
      : /mobile|iphone|ipod|android/.test(ua)
        ? "mobile"
        : "desktop";
  const browser =
    /edg\//.test(ua)
      ? "Edge"
      : /firefox|fxios/.test(ua)
        ? "Firefox"
        : /chrome|crios/.test(ua)
          ? "Chrome"
          : /safari/.test(ua)
            ? "Safari"
            : "Other";
  return { device, browser };
}

export function referrerType(request: Request): string {
  const referer = request.headers.get("referer");
  if (!referer) return "direct";
  try {
    const host = new URL(referer).hostname.toLowerCase();
    const requestHost = new URL(request.url).hostname.toLowerCase();
    if (host === requestHost) return "internal";
    if (/google|bing|duckduckgo|yahoo|qwant|ecosia|brave/.test(host)) return "search";
    if (/facebook|instagram|linkedin|twitter|x\.com|tiktok|youtube|reddit/.test(host)) return "social";
    return "external";
  } catch {
    return "external";
  }
}
