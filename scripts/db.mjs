import { createClient } from "@libsql/client";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export function loadEnv(files = [".env.local", ".env"]) {
  for (const file of files) {
    if (!existsSync(file)) continue;
    const source = readFileSync(file, "utf8");
    for (const line of source.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!match) continue;
      let value = match[2].trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[match[1]] === undefined) process.env[match[1]] = value;
    }
  }
}

export function getScriptDb() {
  loadEnv();
  const url = process.env.DATABASE_URL ?? process.env.TURSO_DATABASE_URL ?? "file:.data/zakarya.db";
  if (process.env.VERCEL && url.startsWith("file:")) {
    throw new Error("A file database cannot be used on Vercel.");
  }
  if (url.startsWith("file:")) {
    const file = resolve(url.slice("file:".length));
    mkdirSync(dirname(file), { recursive: true });
  }
  return createClient({
    url,
    authToken: process.env.DATABASE_AUTH_TOKEN ?? process.env.TURSO_AUTH_TOKEN ?? undefined,
  });
}

export function nowMs() {
  return Date.now();
}
