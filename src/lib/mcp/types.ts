import type { ApiKeyScope, AuditSource, UserRole } from "@prisma/client";

/** Identity + permissions under which a tool runs (browser session, or API key via MCP). */
export interface ToolContext {
  userId: string;
  organizationId: string;
  role: UserRole;
  scope: ApiKeyScope;
  source: AuditSource;
  apiKeyId?: string;
}
