import { randomUUID } from "node:crypto";
import { getDb } from "../db/client";

export async function logActivity(input: {
  action: string;
  entityType?: string;
  entityId?: string;
  details?: Record<string, unknown>;
  actor?: string;
}) {
  await getDb().execute({
    sql: `INSERT INTO activity_log (id, action, entity_type, entity_id, details, created_at, actor)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      randomUUID(),
      input.action,
      input.entityType ?? null,
      input.entityId ?? null,
      input.details ? JSON.stringify(input.details) : null,
      Date.now(),
      input.actor ?? "owner",
    ],
  });
}
