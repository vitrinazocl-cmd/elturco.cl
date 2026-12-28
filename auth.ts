import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

export const SESSION_COOKIE_NAME = "elturco_session";
export const CART_COOKIE_NAME = "elturco_cart";
const SESSION_TTL_DAYS = 14;
const MAX_FAILED_ATTEMPTS = 8;
const LOCKOUT_WINDOW_MINUTES = 15;

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production") {
    return "elturco-prod-fallback-change-env-auth-secret-2027";
  }
  return "elturco-local-fallback-secret-2027-dev";
}

export function hashToken(token: string): string {
  return crypto.createHmac("sha256", getAuthSecret()).update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 11);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export function parseCookies(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

export function serializeCookie(
  name: string,
  value: string,
  options: { maxAgeSeconds?: number; expires?: Date; secure?: boolean } = {}
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (options.maxAgeSeconds !== undefined) {
    parts.push(`Max-Age=${Math.floor(options.maxAgeSeconds)}`);
  }
  if (options.expires) {
    parts.push(`Expires=${options.expires.toUTCString()}`);
  }
  if (options.secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export async function isRateLimited(identifier: string): Promise<boolean> {
  const cutoff = new Date(Date.now() - LOCKOUT_WINDOW_MINUTES * 60 * 1000);
  const failures = await prisma.authAttempt.count({
    where: {
      identifier: identifier.toLowerCase(),
      success: false,
      createdAt: { gte: cutoff },
    },
  });
  return failures >= MAX_FAILED_ATTEMPTS;
}

export async function recordAuthAttempt(identifier: string, success: boolean): Promise<void> {
  await prisma.authAttempt.create({
    data: {
      identifier: identifier.toLowerCase(),
      success,
    },
  });
}

export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  rut: string;
  role: string;
  businessName: string;
  businessGiro: string;
  wholesaleStatus: string;
  wholesaleDiscountPct: number;
}

export async function createSessionRecord(userId: string, ipAddress = "", userAgent = "", isHttps = false) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      ipAddress,
      userAgent: userAgent.slice(0, 250),
      expiresAt,
    },
  });

  return {
    expiresAt,
    cookieHeader: serializeCookie(SESSION_COOKIE_NAME, rawToken, {
      expires: expiresAt,
      secure: isHttps,
    }),
  };
}

export async function destroySessionFromRequest(req: Request, isHttps = false): Promise<string> {
  const cookies = parseCookies(req.headers.get("cookie"));
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (rawToken) {
    await prisma.session.deleteMany({
      where: { tokenHash: hashToken(rawToken) },
    });
  }
  return serializeCookie(SESSION_COOKIE_NAME, "", { maxAgeSeconds: 0, secure: isHttps });
}

export async function getUserFromRequest(req: Request): Promise<SessionUser | null> {
  const cookies = parseCookies(req.headers.get("cookie"));
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!session || session.expiresAt < new Date() || !session.user.isActive) {
    if (session && session.expiresAt < new Date()) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    }
    return null;
  }

  const u = session.user;
  return {
    id: u.id,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    phone: u.phone,
    rut: u.rut,
    role: u.role,
    businessName: u.businessName,
    businessGiro: u.businessGiro,
    wholesaleStatus: u.wholesaleStatus,
    wholesaleDiscountPct: u.wholesaleDiscountPct,
  };
}

export function isAdminRole(role: string | undefined | null): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "STAFF";
}

export async function requireAdminFromRequest(req: Request): Promise<SessionUser | null> {
  const user = await getUserFromRequest(req);
  if (!user || !isAdminRole(user.role)) return null;
  return user;
}

export function getOrCreateCartTokenFromRequest(
  req: Request,
  isHttps = false
): { token: string; setCookieHeader?: string } {
  const cookies = parseCookies(req.headers.get("cookie"));
  const existing = cookies[CART_COOKIE_NAME];
  if (existing && existing.length >= 16) {
    return { token: existing };
  }
  const fresh = crypto.randomBytes(24).toString("hex");
  return {
    token: fresh,
    setCookieHeader: serializeCookie(CART_COOKIE_NAME, fresh, {
      maxAgeSeconds: 60 * 60 * 24 * 30,
      secure: isHttps,
    }),
  };
}

export async function logAudit(params: {
  actor?: SessionUser | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  diff?: unknown;
}) {
  await prisma.auditLog.create({
    data: {
      actorId: params.actor?.id ?? null,
      actorEmail: params.actor?.email ?? "system",
      actorRole: params.actor?.role ?? "SYSTEM",
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      summary: params.summary,
      diffJson: JSON.stringify(params.diff ?? {}),
    },
  });
}
