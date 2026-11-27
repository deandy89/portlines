import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { ApiKeyScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ToolContext } from "@/lib/mcp/types";

export function hashApiKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

export function generateApiKey() {
  const key = `plk_live_${randomBytes(24).toString("base64url")}`;
  return { key, prefix: key.slice(0, 13), keyHash: hashApiKey(key) };
}

export function scopeAllows(granted: ApiKeyScope, required: ApiKeyScope) {
  if (required === "READ_ONLY") return true;
  return granted === "READ_WRITE";
}

export type McpAuthResult =
  | { ok: true; ctx: ToolContext }
  | { ok: false; status: 401 | 403; message: string };

/**
 * Verify `Authorization: Bearer plk_...` against SHA-256 hashed API keys.
 *  - 401 when missing, malformed, or unknown key
 *  - 403 when key has been revoked or expired
 */
export async function verifyMcpBearer(authHeader: string | null): Promise<McpAuthResult> {
  if (!authHeader) {
    return { ok: false, status: 401, message: "Missing Authorization header. Send 'Authorization: Bearer plk_live_…'." };
  }
  const match = /^Bearer\s+(plk_[A-Za-z0-9_-]+)$/i.exec(authHeader.trim());
  if (!match) {
    return { ok: false, status: 401, message: "Invalid Authorization format or API key prefix. Expected 'Bearer plk_live_…'." };
  }

  const apiKey = await prisma.apiKey.findUnique({
    where: { keyHash: hashApiKey(match[1]) },
    include: { user: true },
  });
  if (!apiKey) {
    return { ok: false, status: 401, message: "Invalid Portline API key." };
  }
  if (apiKey.revokedAt) {
    return { ok: false, status: 403, message: "This API key has been revoked." };
  }
  if (apiKey.expiresAt && apiKey.expiresAt.getTime() <= Date.now()) {
    return { ok: false, status: 403, message: "This API key has expired." };
  }

  // Fire and forget; never block auth on bookkeeping.
  prisma.apiKey.update({ where: { id: apiKey.id }, data: { lastUsedAt: new Date() } }).catch(() => {});

  return {
    ok: true,
    ctx: {
      userId: apiKey.userId,
      organizationId: apiKey.organizationId,
      role: apiKey.user.role,
      scope: apiKey.scope,
      source: "MCP",
      apiKeyId: apiKey.id,
    },
  };
}

/** Convenience wrapper returning ToolContext or null. */
export async function authenticateApiKey(authHeader: string | null): Promise<ToolContext | null> {
  const res = await verifyMcpBearer(authHeader);
  return res.ok ? res.ctx : null;
}
