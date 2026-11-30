import { RoleSelect } from "@/components/admin/RoleSelect";
import { ActionButton } from "@/components/ui/action-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setUserSuspended } from "@/server/admin/actions";
import { searchUsers } from "@/server/admin/queries";
import { requirePagePermission } from "@/server/auth";

export const runtime = "nodejs";

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requirePagePermission("users.view", "/admin/users");
  const q = ((await searchParams).q ?? "").slice(0, 100);
  const users = await searchUsers(q);

  return (
    <section>
      <form className="flex gap-2" role="search">
        <label htmlFor="user-q" className="sr-only">
          Search users by email or name
        </label>
        <Input id="user-q" name="q" defaultValue={q} placeholder="Email or name" className="max-w-sm" />
        <Button type="submit">Search</Button>
      </form>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-rule text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="py-2 pr-3 font-semibold">User</th>
              <th className="py-2 pr-3 font-semibold">Joined</th>
              <th className="py-2 pr-3 font-semibold">Role</th>
              <th className="py-2 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="py-2 pr-3">
                  <div className="font-medium">{u.name}</div>
                  <div className="text-muted">{u.email}</div>
                </td>
                <td className="py-2 pr-3 text-muted">{u.createdAt.toISOString().slice(0, 10)}</td>
                <td className="py-2 pr-3">
                  <RoleSelect userId={u.id} email={u.email} role={u.role} />
                </td>
                <td className="py-2">
                  {u.id === me.id ? (
                    <span className="text-muted">You</span>
                  ) : (
                    <ActionButton
                      action={setUserSuspended}
                      input={{ userId: u.id, suspend: !u.suspendedAt }}
                      size="sm"
                      variant={u.suspendedAt ? "secondary" : "quiet"}
                      className="min-h-11"
                      confirm={u.suspendedAt ? undefined : `Suspend ${u.email}? They will be signed out.`}
                    >
                      {u.suspendedAt ? "Unsuspend" : "Suspend"}
                    </ActionButton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {users.length === 0 ? <p className="mt-4 text-muted">No users match.</p> : null}
      </div>
    </section>
  );
}
