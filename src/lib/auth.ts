import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ToolContext } from "@/lib/mcp/types";
export { hashApiKey, generateApiKey, scopeAllows, authenticateApiKey, verifyMcpBearer } from "@/lib/mcp/auth";

const COOKIE = "portline_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be set (>= 16 chars).");
    return "portline-dev-secret-do-not-use-in-production";
  }
  return s;
}

/* ------------------------------------------------------------------ */
/* Browser sessions                                                    */
/* ------------------------------------------------------------------ */

export async function createSession(userId: string) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(new TextEncoder().encode(secret()));
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function getSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret()));
    const userId = payload.uid as string | undefined;
    if (!userId) return null;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { organization: true },
    });
    return user;
  } catch {
    return null;
  }
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export async function requireSession(): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect("/login");
  return user;
}

export function isExporter(role: UserRole) {
  return role === "EXPORTER_ADMIN";
}

/** Browser sessions get full READ_WRITE rights for their own role. */
export function sessionToolContext(user: SessionUser): ToolContext {
  return {
    userId: user.id,
    organizationId: user.organizationId,
    role: user.role,
    scope: "READ_WRITE",
    source: "AGENT",
  };
}

/* ------------------------------------------------------------------ */
/* Signed, expiring PDF links (so MCP clients can hand users a URL)    */
/* ------------------------------------------------------------------ */

import type { PdfKind } from "@/lib/constants";
export type { PdfKind };

function pdfSig(orderId: string, kind: PdfKind, exp: number) {
  return createHmac("sha256", secret()).update(`${orderId}.${kind}.${exp}`).digest("base64url");
}

export function signPdfParams(orderId: string, kind: PdfKind, ttlSeconds = 60 * 60 * 24) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  return { exp, sig: pdfSig(orderId, kind, exp) };
}

export function verifyPdfParams(orderId: string, kind: PdfKind, exp: number, sig: string) {
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = Buffer.from(pdfSig(orderId, kind, exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
