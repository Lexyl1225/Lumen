"use client";

import { LogOutIcon, UserRoundIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { authClient } from "@/lib/auth-client";

export function UserMenu({ name, email }: { name: string; email: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await authClient.signOut();
    // Drop the offline copy of the last chapter: it may include this reader's highlights.
    navigator.serviceWorker?.controller?.postMessage({ type: "clear" });
    try {
      sessionStorage.removeItem("lumen:widget");
    } catch {}
    router.push("/");
    router.refresh();
  }

  return (
    <Popover>
      <PopoverTrigger className="ml-1 inline-flex size-11 items-center justify-center rounded-full text-ink-soft hover:bg-surface-2">
        <UserRoundIcon className="size-5" aria-hidden />
        <span className="sr-only">Account menu for {name}</span>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2">
        <div className="px-2 py-2">
          <p className="truncate font-medium">{name}</p>
          <p className="truncate text-sm text-muted">{email}</p>
        </div>
        <hr className="my-1 border-rule" />
        <nav className="flex flex-col" aria-label="Account">
          {[
            ["/dashboard", "Dashboard"],
            ["/dashboard/plans", "Reading plans"],
            ["/dashboard/notes", "Notes"],
            ["/dashboard/history", "Study history"],
            ["/dashboard#settings", "Settings"],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="flex min-h-11 items-center rounded-md px-2 text-sm hover:bg-surface-2">
              {label}
            </Link>
          ))}
        </nav>
        <hr className="my-1 border-rule" />
        <button
          type="button"
          onClick={signOut}
          disabled={busy}
          className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-surface-2"
        >
          <LogOutIcon className="size-4" aria-hidden /> {busy ? "Signing out…" : "Sign out"}
        </button>
      </PopoverContent>
    </Popover>
  );
}
