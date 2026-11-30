import "server-only";
import { createHash } from "node:crypto";

/** Best-effort client IP from proxy headers. Only ever stored hashed. */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip") || headers.get("cf-connecting-ip") || "unknown";
}

export function hashIp(ip: string): string {
  return createHash("sha256")
    .update(`${process.env.IP_HASH_SALT ?? "lumen"}:${ip}`)
    .digest("hex")
    .slice(0, 32);
}
