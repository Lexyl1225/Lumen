/**
 * Bootstrap or repair roles from the command line (writes an audit row).
 *
 *   npm run role:grant -- someone@example.com admin
 */
import { eq } from "drizzle-orm";
import { auditLog, user, userProfile } from "../src/db/schema";
import { connect } from "./lib/db";

async function main() {
  const [email, role] = process.argv.slice(2);
  if (!email || !["reader", "editor", "admin"].includes(role)) {
    throw new Error("usage: npm run role:grant -- <email> <reader|editor|admin>");
  }
  const { db, close } = connect();
  try {
    const [u] = await db.select({ id: user.id }).from(user).where(eq(user.email, email.toLowerCase()));
    if (!u) throw new Error(`No user with email ${email}. Sign up first.`);
    await db
      .insert(userProfile)
      .values({ userId: u.id, role: role as "reader" | "editor" | "admin" })
      .onConflictDoUpdate({ target: userProfile.userId, set: { role: role as "reader" | "editor" | "admin" } });
    await db.insert(auditLog).values({
      actorId: null,
      actorEmail: "cli",
      action: "role.change",
      targetType: "user",
      targetId: u.id,
      detail: { to: role, via: "scripts/grant-role.ts" },
    });
    console.log(`✓ ${email} is now ${role}`);
  } finally {
    await close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
