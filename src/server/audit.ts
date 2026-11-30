import "server-only";
import { db, type Db } from "@/db/client";
import { auditLog } from "@/db/schema";
import type { SessionUser } from "./auth";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Who changed roles, prompts, plans, translation visibility, limits, moderation. */
export async function audit(
  actor: Pick<SessionUser, "id" | "email">,
  action: string,
  target: { type: string; id?: string | number | null },
  detail?: Record<string, unknown>,
  tx: Db | Tx = db,
): Promise<void> {
  await tx.insert(auditLog).values({
    actorId: actor.id,
    actorEmail: actor.email,
    action,
    targetType: target.type,
    targetId: target.id == null ? null : String(target.id),
    detail: detail ?? null,
  });
}
