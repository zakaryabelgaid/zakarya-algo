export class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

export function jsonResponse(data: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    return jsonResponse({ ok: false, error: error.code }, error.status);
  }
  if (error instanceof Error && error.name === "UnauthorizedError") {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401);
  }
  if (error instanceof Error && error.name === "AdminConfigError") {
    return jsonResponse({ ok: false, error: "admin_not_configured" }, 503);
  }
  if (error instanceof Error && error.name === "DatabaseNotConfiguredError") {
    return jsonResponse({ ok: false, error: "database_not_configured" }, 503);
  }
  return jsonResponse({ ok: false, error: "internal_error" }, 500);
}

export async function readJsonBody<T = unknown>(request: Request, maxBytes = 256_000): Promise<T> {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maxBytes) throw new HttpError(413, "payload_too_large", "Payload too large.");
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, "payload_too_large", "Payload too large.");
  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, "invalid_json", "Invalid JSON.");
  }
}

export async function readFormOrJson(request: Request): Promise<Record<string, unknown>> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) return readJsonBody(request);
  const form = await request.formData();
  return Object.fromEntries(form.entries());
}

export function requireMethod(request: Request, method: string) {
  if (request.method !== method) throw new HttpError(405, "method_not_allowed", "Method not allowed.");
}
