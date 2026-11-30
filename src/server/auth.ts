import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db/client";
import * as schema from "@/db/schema";
import { AuthError, can, hasRole, type Permission, type Role } from "./policy";

const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export const auth = betterAuth({
  appName: "24x7 Lumenous",
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : [],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      rateLimit: schema.rateLimit,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  socialProviders: googleConfigured
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID!,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        },
      }
    : undefined,
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 300, max: 5 },
      "/sign-in/social": { window: 60, max: 10 },
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (created) => {
          const role: Role = adminEmails().has(created.email.toLowerCase()) ? "admin" : "reader";
          await db.insert(schema.userProfile).values({ userId: created.id, role }).onConflictDoNothing();
        },
      },
    },
    session: {
      create: {
        before: async (s) => {
          const [profile] = await db
            .select({ suspendedAt: schema.userProfile.suspendedAt })
            .from(schema.userProfile)
            .where(eq(schema.userProfile.userId, s.userId));
          if (profile?.suspendedAt) {
            throw new APIError("FORBIDDEN", { message: "This account is suspended." });
          }
        },
      },
    },
  },
  plugins: [nextCookies()],
});

export const authProviders = { google: googleConfigured };

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  timezone: string;
  tradition: schema.Tradition;
  uiLanguage: string;
  prefs: schema.ReaderPrefs | null;
}

/**
 * The signed-in user with their profile, or null. Suspended users are treated
 * as signed out everywhere. Memoized per request.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const result = await auth.api.getSession({ headers: await headers() });
  if (!result) return null;
  let [profile] = await db.select().from(schema.userProfile).where(eq(schema.userProfile.userId, result.user.id));
  if (!profile) {
    [profile] = await db
      .insert(schema.userProfile)
      .values({ userId: result.user.id })
      .onConflictDoNothing()
      .returning();
    profile ??= (await db.select().from(schema.userProfile).where(eq(schema.userProfile.userId, result.user.id)))[0];
  }
  if (profile.suspendedAt) return null;
  return {
    id: result.user.id,
    email: result.user.email,
    name: result.user.name,
    role: profile.role,
    timezone: profile.timezone,
    tradition: profile.tradition,
    uiLanguage: profile.uiLanguage,
    prefs: profile.prefs ?? null,
  };
});

/** For Server Actions and Route Handlers: throws AuthError, never trusts a client-sent user id. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthError("unauthenticated");
  return user;
}

export async function requireRole(min: Role): Promise<SessionUser> {
  const user = await requireUser();
  if (!hasRole(user.role, min)) throw new AuthError("forbidden");
  return user;
}

export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) throw new AuthError("forbidden");
  return user;
}

/** For pages and layouts: redirects to /login when signed out, renders 403 when the role is too low. */
export async function requirePagePermission(permission: Permission, returnTo: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  if (!can(user.role, permission)) forbidden();
  return user;
}

export async function requirePageUser(returnTo: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return user;
}
