import { createClient, type Client } from "@libsql/client";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

export class DatabaseNotConfiguredError extends Error {
  constructor(message = "The database is not configured.") {
    super(message);
    this.name = "DatabaseNotConfiguredError";
  }
}

let client: Client | undefined;

function localDefaultUrl(): string {
  return "file:.data/zakarya.db";
}

export function databaseUrl(): string | undefined {
  const configured = process.env.DATABASE_URL ?? process.env.TURSO_DATABASE_URL;
  if (configured) return configured;
  if (process.env.VERCEL) return undefined;
  return localDefaultUrl();
}

export function isDatabaseConfigured(): boolean {
  const url = databaseUrl();
  if (!url) return false;
  if (url.startsWith("file:")) {
    return existsSync(resolve(url.slice("file:".length)));
  }
  return true;
}

export function getDb(): Client {
  if (client) return client;

  const url = databaseUrl();
  if (!url) {
    throw new DatabaseNotConfiguredError(
      "DATABASE_URL is missing. Configure a remote libSQL/Turso database in production.",
    );
  }
  if (process.env.VERCEL && url.startsWith("file:")) {
    throw new DatabaseNotConfiguredError(
      "A file database cannot be used on Vercel. Configure a remote libSQL/Turso database.",
    );
  }
  if (url.startsWith("file:")) {
    const filePath = resolve(url.slice("file:".length));
    mkdirSync(dirname(filePath), { recursive: true });
  }

  client = createClient({
    url,
    authToken: process.env.DATABASE_AUTH_TOKEN ?? process.env.TURSO_AUTH_TOKEN ?? undefined,
  });
  return client;
}
