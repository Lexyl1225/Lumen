"use client";

import { useState, useTransition } from "react";
import { Select } from "@/components/ui/input";
import { setUserRole } from "@/server/admin/actions";

export function RoleSelect({ userId, email, role }: { userId: string; email: string; role: string }) {
  const [value, setValue] = useState(role);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <span className="inline-flex flex-col gap-1">
      <label htmlFor={`role-${userId}`} className="sr-only">
        Role for {email}
      </label>
      <Select
        id={`role-${userId}`}
        value={value}
        disabled={pending}
        className="w-32 py-1 text-sm"
        onChange={(e) => {
          const next = e.target.value;
          const prev = value;
          setValue(next);
          start(async () => {
            const r = await setUserRole({ userId, role: next });
            if (!r.ok) {
              setValue(prev);
              setError(r.error);
            } else setError(null);
          });
        }}
      >
        <option value="reader">reader</option>
        <option value="editor">editor</option>
        <option value="admin">admin</option>
      </Select>
      {error ? (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      ) : null}
    </span>
  );
}
