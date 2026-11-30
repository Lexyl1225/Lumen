import { describe, expect, it } from "vitest";
import { can, decideRoleChange, decideSuspension, hasRole, PERMISSION_MIN_ROLE, type Permission } from "@/server/policy";

const ALL = Object.keys(PERMISSION_MIN_ROLE) as Permission[];

describe("role policy", () => {
  it("ranks roles", () => {
    expect(hasRole("admin", "editor")).toBe(true);
    expect(hasRole("editor", "admin")).toBe(false);
    expect(hasRole("reader", "reader")).toBe(true);
    expect(hasRole(null, "reader")).toBe(false);
  });

  it("gives readers no admin permission at all", () => {
    for (const p of ALL) expect(can("reader", p)).toBe(false);
    expect(can(undefined, "admin.access")).toBe(false);
  });

  it("lets editors manage plans and purge the cache, nothing else", () => {
    const allowed = ALL.filter((p) => can("editor", p)).sort();
    expect(allowed).toEqual(["admin.access", "cache.purge", "plans.manage"]);
    expect(can("editor", "roles.change")).toBe(false);
    expect(can("editor", "limits.change")).toBe(false);
    expect(can("editor", "users.suspend")).toBe(false);
  });

  it("gives admins everything", () => {
    for (const p of ALL) expect(can("admin", p)).toBe(true);
  });
});

describe("role changes", () => {
  it("refuses non-admins", () => {
    expect(decideRoleChange({ actorRole: "editor", targetRole: "reader", newRole: "editor", adminCount: 2 }).ok).toBe(false);
  });

  it("cannot demote the last admin", () => {
    const d = decideRoleChange({ actorRole: "admin", targetRole: "admin", newRole: "reader", adminCount: 1 });
    expect(d).toEqual({ ok: false, reason: "Cannot demote the last admin." });
  });

  it("can demote an admin when another remains", () => {
    expect(decideRoleChange({ actorRole: "admin", targetRole: "admin", newRole: "editor", adminCount: 2 }).ok).toBe(true);
  });

  it("can promote readers", () => {
    expect(decideRoleChange({ actorRole: "admin", targetRole: "reader", newRole: "admin", adminCount: 1 }).ok).toBe(true);
  });
});

describe("suspension", () => {
  const base = { actorRole: "admin" as const, actorId: "a", targetId: "b", targetRole: "reader" as const, suspend: true, activeAdminCount: 1 };
  it("lets admins suspend readers", () => expect(decideSuspension(base).ok).toBe(true));
  it("refuses editors", () => expect(decideSuspension({ ...base, actorRole: "editor" }).ok).toBe(false));
  it("refuses self-suspension", () => expect(decideSuspension({ ...base, targetId: "a" }).ok).toBe(false));
  it("refuses suspending the last admin", () =>
    expect(decideSuspension({ ...base, targetRole: "admin", activeAdminCount: 1 }).ok).toBe(false));
});
