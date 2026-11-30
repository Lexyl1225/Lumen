import "server-only";
/**
 * Pure authorization policy. No I/O — the server enforces it in
 * requireRole()/requirePermission(), and tests exercise it directly.
 */

export type Role = "reader" | "editor" | "admin";

const RANK: Record<Role, number> = { reader: 0, editor: 1, admin: 2 };

export type Permission =
  | "admin.access"
  | "plans.manage"
  | "cache.purge"
  | "overview.view"
  | "users.view"
  | "roles.change"
  | "users.suspend"
  | "limits.change"
  | "prompts.edit"
  | "translations.manage"
  | "moderation.manage"
  | "audit.view";

/** Minimum role per permission. Editors manage plans and purge the cache; nothing else. */
export const PERMISSION_MIN_ROLE: Record<Permission, Role> = {
  "admin.access": "editor",
  "plans.manage": "editor",
  "cache.purge": "editor",
  "overview.view": "admin",
  "users.view": "admin",
  "roles.change": "admin",
  "users.suspend": "admin",
  "limits.change": "admin",
  "prompts.edit": "admin",
  "translations.manage": "admin",
  "moderation.manage": "admin",
  "audit.view": "admin",
};

export function hasRole(role: Role | null | undefined, min: Role): boolean {
  return role != null && RANK[role] >= RANK[min];
}

export function can(role: Role | null | undefined, permission: Permission): boolean {
  return hasRole(role, PERMISSION_MIN_ROLE[permission]);
}

export class AuthError extends Error {
  constructor(
    public readonly code: "unauthenticated" | "forbidden" | "suspended",
    message?: string,
  ) {
    super(message ?? (code === "unauthenticated" ? "Sign in required." : code === "suspended" ? "This account is suspended." : "Not authorized."));
    this.name = "AuthError";
  }
}

export type Decision = { ok: true } | { ok: false; reason: string };

/** Role change rules: admins only, and the last admin can never be demoted. */
export function decideRoleChange(input: {
  actorRole: Role;
  targetRole: Role;
  newRole: Role;
  adminCount: number;
}): Decision {
  if (!can(input.actorRole, "roles.change")) return { ok: false, reason: "Not authorized." };
  if (input.targetRole === input.newRole) return { ok: true };
  if (input.targetRole === "admin" && input.newRole !== "admin" && input.adminCount <= 1) {
    return { ok: false, reason: "Cannot demote the last admin." };
  }
  return { ok: true };
}

/** Suspension rules: admins only, never yourself, never the last active admin. */
export function decideSuspension(input: {
  actorRole: Role;
  actorId: string;
  targetId: string;
  targetRole: Role;
  suspend: boolean;
  activeAdminCount: number;
}): Decision {
  if (!can(input.actorRole, "users.suspend")) return { ok: false, reason: "Not authorized." };
  if (!input.suspend) return { ok: true };
  if (input.actorId === input.targetId) return { ok: false, reason: "You cannot suspend yourself." };
  if (input.targetRole === "admin" && input.activeAdminCount <= 1) {
    return { ok: false, reason: "Cannot suspend the last admin." };
  }
  return { ok: true };
}
