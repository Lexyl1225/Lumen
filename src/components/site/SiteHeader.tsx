import { BookOpenIcon, LayoutDashboardIcon, SearchIcon, ShieldIcon } from "lucide-react";
import Link from "next/link";
import type { SessionUser } from "@/server/auth";
import { hasRole } from "@/server/policy";
import { UserMenu } from "./UserMenu";

function NavLink({ href, label, icon }: { href: string; label: string; icon: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-ink-soft hover:bg-surface-2 hover:text-ink sm:px-3"
    >
      <span aria-hidden className="[&_svg]:size-[18px]">
        {icon}
      </span>
      <span className="sr-only sm:not-sr-only">{label}</span>
    </Link>
  );
}

export function SiteHeader({ user }: { user: SessionUser | null }) {
  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-bg/95 backdrop-blur supports-[backdrop-filter]:bg-bg/85">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-4">
        <Link href="/" className="mr-auto flex min-h-11 items-baseline gap-1.5 rounded-md pr-2" aria-label="24x7 Lumenous, home">
          <span className="font-serif text-xl font-semibold tracking-tight text-ink">Lumenous</span>
          <span className="text-[0.7rem] font-semibold tracking-[0.14em] text-accent">24x7</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-0.5">
          <NavLink href="/read" label="Read" icon={<BookOpenIcon />} />
          <NavLink href="/search" label="Search" icon={<SearchIcon />} />
          {user ? <NavLink href="/dashboard" label="Dashboard" icon={<LayoutDashboardIcon />} /> : null}
          {user && hasRole(user.role, "editor") ? <NavLink href="/admin" label="Admin" icon={<ShieldIcon />} /> : null}
        </nav>
        {user ? (
          <UserMenu name={user.name} email={user.email} />
        ) : (
          <Link
            href="/login"
            className="ml-1 inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-accent hover:bg-accent-wash"
          >
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
