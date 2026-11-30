import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/server/auth";

export const runtime = "nodejs";

// Better Auth applies its own database-backed rate limits to these routes.
export const { GET, POST } = toNextJsHandler(auth);
