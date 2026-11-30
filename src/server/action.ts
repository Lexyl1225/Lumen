import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { AuthError } from "./policy";

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; code: "unauthenticated" | "forbidden" | "suspended" | "invalid" | "conflict" | "error"; error: string };

export class ActionError extends Error {
  constructor(
    message: string,
    public readonly code: "invalid" | "conflict" | "forbidden" = "invalid",
  ) {
    super(message);
  }
}

/**
 * Validates input with Zod, runs the handler, and maps failures to a typed
 * result. Every Server Action goes through this.
 */
export async function runAction<S extends z.ZodType, T>(
  schema: S,
  raw: unknown,
  handler: (input: z.output<S>) => Promise<T>,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, code: "invalid", error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }
  try {
    return { ok: true, data: await handler(parsed.data) };
  } catch (err) {
    unstable_rethrow(err);
    if (err instanceof AuthError) return { ok: false, code: err.code, error: err.message };
    if (err instanceof ActionError) return { ok: false, code: err.code, error: err.message };
    console.error("[action]", err);
    return { ok: false, code: "error", error: "Something went wrong. Please try again." };
  }
}
