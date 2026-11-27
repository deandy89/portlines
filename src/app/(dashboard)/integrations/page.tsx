import { RefreshCw } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { PageHeader } from "@/components/dashboard/page-kit";
import { IntegrationPanel } from "@/components/agent/integration-panel";
import { getSessionCtx } from "@/lib/services/page-data";
import { portlineTools } from "@/lib/mcp/tools";
import { appUrl, timeAgo } from "@/lib/utils";

export const metadata = { title: "AI & MCP" };
export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, BadgeTone> = { SUCCESS: "green", ERROR: "red", DENIED: "amber" };

export default async function IntegrationsPage() {
  const { user, ctx } = await getSessionCtx();
  const [keys, logs] = await Promise.all([
    prisma.apiKey.findMany({ where: { organizationId: ctx.organizationId }, orderBy: { createdAt: "desc" } }),
    prisma.aiAuditLog.findMany({ where: { organizationId: ctx.organizationId }, include: { apiKey: true, user: true }, orderBy: { createdAt: "desc" }, take: 25 }),
  ]);

  return (
    <>
      <PageHeader title="AI & MCP Integration" description={`Connect Claude, Gemini or Cursor to ${user.organization.name} with scoped API keys, and review every AI action.`} />
      <IntegrationPanel
        endpoint={`${appUrl()}/api/mcp`}
        keys={keys.map((k) => ({ id: k.id, name: k.name, prefix: k.prefix, scope: k.scope, lastUsedAt: k.lastUsedAt?.toISOString() ?? null, createdAt: k.createdAt.toISOString(), revokedAt: k.revokedAt?.toISOString() ?? null }))}
        tools={portlineTools.map((t) => ({ name: t.name, description: t.description, requiredScope: t.requiredScope }))}
      />

      <Card className="mt-6 overflow-hidden">
        <CardHeader>
          <CardTitle>AI action audit log</CardTitle>
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <RefreshCw className="size-3" /> Latest 25 · reload to refresh
          </span>
        </CardHeader>
        <div className="overflow-x-auto border-t border-border">
          <table className="w-full min-w-[860px] text-left text-[13px]">
            <thead className="bg-surface-subtle text-[11px] uppercase tracking-[0.08em] text-ink-muted">
              <tr>
                <th className="px-5 py-2.5 font-medium">When</th>
                <th className="px-3 py-2.5 font-medium">Source</th>
                <th className="px-3 py-2.5 font-medium">Scope</th>
                <th className="px-3 py-2.5 font-medium">Tool</th>
                <th className="px-3 py-2.5 font-medium">Input</th>
                <th className="px-3 py-2.5 font-medium">Result</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-5 py-2.5 text-right font-medium">ms</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="whitespace-nowrap px-5 py-3 text-ink-muted">{timeAgo(l.createdAt)}</td>
                  <td className="px-3 py-3">
                    <p className="text-ink-soft">{l.source === "MCP" ? "MCP client" : "Trade Agent"}</p>
                    <p className="text-[11px] text-ink-faint">{l.apiKey?.name ?? l.user?.name ?? "—"}</p>
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={(l.scopeUsed ?? l.apiKey?.scope) === "READ_WRITE" ? "amber" : "gray"}>
                      {l.scopeUsed ?? l.apiKey?.scope ?? "READ_WRITE"}
                    </Badge>
                  </td>
                  <td className="px-3 py-3">
                    <code className="rounded bg-secondary px-1.5 py-0.5 text-[12px] text-ink-soft">{l.toolName}</code>
                  </td>
                  <td className="max-w-[220px] px-3 py-3">
                    <code className="line-clamp-2 break-all text-[11px] text-ink-muted">{l.input ? JSON.stringify(l.input) : "—"}</code>
                  </td>
                  <td className="max-w-[300px] px-3 py-3 text-xs text-ink-muted">{l.outputSummary}</td>
                  <td className="px-3 py-3">
                    <Badge tone={STATUS_TONE[l.status]}>{l.status}</Badge>
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums text-ink-muted">{l.durationMs}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-ink-muted">
                    No AI actions recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
