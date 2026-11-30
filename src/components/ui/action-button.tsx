"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, type ButtonProps } from "./button";

type Result = { ok: true; data: unknown } | { ok: false; error: string };

/** Calls a Server Action with a fixed input; shows pending and error states inline. */
export function ActionButton<I>({
  action,
  input,
  confirm,
  done,
  children,
  ...button
}: Omit<ButtonProps, "onClick" | "action"> & {
  action: (input: I) => Promise<Result>;
  input: I;
  confirm?: string;
  done?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        {...button}
        disabled={pending || button.disabled}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => {
            const r = await action(input);
            setMessage(r.ok ? (done ? { ok: true, text: done } : null) : { ok: false, text: r.error });
            if (r.ok) router.refresh();
          });
        }}
      >
        {pending ? "Working…" : children}
      </Button>
      {message ? (
        <span role="status" className={message.ok ? "text-xs text-success" : "text-xs text-danger"}>
          {message.text}
        </span>
      ) : null}
    </span>
  );
}
