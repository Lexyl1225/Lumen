import type { Metadata } from "next";
import Link from "next/link";
import { requirePagePermission } from "@/server/auth";
import { can, type Permission } from "@/server/policy";

export const runtime = "nodejs";
export const metadata: Metadata = { title: "Admin · Lumen", robots: { index: false, follow: false } };

const SECTIONS: Array<{ href: string; label: string; permission: Permission }> = [
  { href: "/admin", label: "Overview", permission: "admin.access" },
  { href: "/admin/users", label: "Users", permission: "users.view" },
  { href: "/admin/translations", label: "Translations", permission: "translations.manage" },
  { href: "/admin/plans", label: "Plans", permission: "plans.manage" },
  { href: "/admin/bot", label: "Bot", permission: "cache.purge" },
  { href: "/admin/moderation", label: "Moderation", permission: "moderation.manage" },
  { href: "/admin/audit", label: "Audit log", permission: "audit.view" },
];

/**
 * Refuses to render for readers (403) and signed-out visitors (login).
 * Every page and Server Action below re-checks its own permission: layouts
 * and pages render in parallel, so this check alone is not the gate.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePagePermission("admin.access", "/admin");
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 bottom-safe">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-serif text-2xl font-semibold">Administration</h1>
        <p className="text-sm text-muted">
          {user.email} · {user.role}
        </p>
      </div>
      <nav aria-label="Admin sections" className="mt-4 flex gap-1 overflow-x-auto border-b border-rule">
        {SECTIONS.filter((s) => can(user.role, s.permission)).map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="inline-flex min-h-11 shrink-0 items-center rounded-t-md px-3 text-sm font-medium text-ink-soft hover:bg-surface-2 hover:text-ink"
          >
            {s.label}
          </Link>
        ))}
      </nav>
      <div className="mt-6">{children}</div>
    </div>
  );
}
