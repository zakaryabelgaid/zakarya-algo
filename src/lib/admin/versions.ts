import { randomUUID } from "node:crypto";
import { getDb } from "../db/client";

export async function saveVersion(input: {
  entityType: string;
  entityId: string;
  lang?: string | null;
  operation: string;
  snapshot: unknown;
  actor?: string;
}) {
  await getDb().execute({
    sql: `INSERT INTO content_versions
      (id, entity_type, entity_id, lang, operation, snapshot, created_at, actor)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      randomUUID(),
      input.entityType,
      input.entityId,
      input.lang ?? null,
      input.operation,
      JSON.stringify(input.snapshot),
      Date.now(),
      input.actor ?? "owner",
    ],
  });
}
