"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { AlertTriangle, Check, Copy, KeyRound, Loader2, Plus, ShieldCheck, ShieldAlert } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/input";
import { ActionButton } from "@/components/dashboard/action-button";
import { createApiKeyAction, revokeApiKeyAction, type ActionResult } from "@/app/actions";
import { cn, timeAgo } from "@/lib/utils";

export function CopyButton({ text, label = "Copy", className }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={className}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }}
    >
      {copied ? <Check className="text-status-delivered" /> : <Copy />} {copied ? "Copied" : label}
    </Button>
  );
}

export interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  scope: "READ_ONLY" | "READ_WRITE";
  lastUsedAt: string | null;
  createdAt: string;
  revokedAt: string | null;
}

export interface ToolRow {
  name: string;
  description: string;
  requiredScope: "READ_ONLY" | "READ_WRITE";
}

type NewKey = { key: string; name: string; scope: string };

export function IntegrationPanel({ endpoint, keys, tools }: { endpoint: string; keys: ApiKeyRow[]; tools: ToolRow[] }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<ActionResult<NewKey> | null, FormData>(createApiKeyAction, null);
  const [tab, setTab] = React.useState<"claude" | "cursor" | "curl">("claude");
  const formRef = React.useRef<HTMLFormElement>(null);
  const fresh = state?.ok ? state.data : undefined;
  const fe = state && !state.ok ? state.fieldErrors : undefined;

  React.useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      router.refresh();
    }
  }, [state, router]);

  const keyForSnippet = fresh?.key ?? "plk_live_YOUR_API_KEY";
  const snippets = {
    claude: JSON.stringify(
      {
        mcpServers: {
          portline: {
            command: "npx",
            args: ["-y", "mcp-remote", endpoint, "--header", "Authorization:${PORTLINE_AUTH}"],
            env: { PORTLINE_AUTH: `Bearer ${keyForSnippet}` },
          },
        },
      },
      null,
      2,
    ),
    cursor: JSON.stringify({ mcpServers: { portline: { url: endpoint, headers: { Authorization: `Bearer ${keyForSnippet}` } } } }, null, 2),
    curl: `curl -X POST ${endpoint} \\\n  -H "Authorization: Bearer ${keyForSnippet}" \\\n  -H "Content-Type: application/json" \\\n  -H "Accept: application/json, text/event-stream" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`,
  } as const;
  const active = keys.filter((k) => !k.revokedAt);
  const revoked = keys.filter((k) => k.revokedAt);

  return (
    <div className="space-y-6">
      {/* Endpoint + tools */}
      <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Remote MCP server</CardTitle>
            <Badge tone="green">Streamable HTTP</Badge>
          </CardHeader>
          <div className="space-y-4 px-5 pb-5">
            <div>
              <p className="label-caps mb-1.5">Endpoint</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-md bg-secondary px-3 py-2 text-[13px] text-ink">{endpoint}</code>
                <CopyButton text={endpoint} />
              </div>
            </div>
            <p className="text-[13px] leading-relaxed text-ink-muted">
              Authenticate with <code className="rounded bg-secondary px-1">Authorization: Bearer &lt;API key&gt;</code>. Keys are shown once, stored hashed, and can be revoked instantly. Every tool call lands in the audit log below.
            </p>
          </div>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Exposed tools</CardTitle>
            <span className="text-xs text-ink-muted">{tools.length} tools · shared with the in-app agent</span>
          </CardHeader>
          <ul className="divide-y divide-border border-t border-border">
            {tools.map((t) => (
              <li key={t.name} className="flex items-start gap-3 px-5 py-3">
                <code className="mt-0.5 rounded bg-primary-soft px-1.5 py-0.5 text-[12px] font-medium text-primary">{t.name}</code>
                <p className="line-clamp-2 flex-1 text-xs text-ink-muted">{t.description.split(".")[0]}.</p>
                <Badge tone={t.requiredScope === "READ_WRITE" ? "amber" : "gray"}>{t.requiredScope === "READ_WRITE" ? "READ_WRITE" : "READ_ONLY"}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* API keys */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-primary" /> API keys
          </CardTitle>
        </CardHeader>
        <div className="space-y-5 px-5 pb-5">
          <form ref={formRef} action={action} className="flex flex-wrap items-end gap-3">
            <Field label="Key name" error={fe?.name} className="min-w-[220px] flex-1">
              <Input name="name" placeholder="e.g. Claude Desktop — laptop" required />
            </Field>
            <Field label="Scope" className="w-64">
              <Select name="scope" defaultValue="READ_ONLY">
                <option value="READ_ONLY">READ_ONLY — search & track</option>
                <option value="READ_WRITE">READ_WRITE — can draft invoices</option>
              </Select>
            </Field>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Plus />} Generate key
            </Button>
          </form>
          {state && !state.ok && !fe && <p className="text-sm text-status-danger">{state.error}</p>}

          {fresh && (
            <div className="rounded-lg border border-status-delivered/30 bg-status-delivered-bg p-4" role="status">
              <p className="flex items-center gap-2 text-[13px] font-medium text-status-delivered">
                <ShieldCheck className="size-4" /> “{fresh.name}” created — copy it now, it won&apos;t be shown again.
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-md bg-white px-3 py-2 font-mono text-[13px] text-ink ring-1 ring-border">{fresh.key}</code>
                <CopyButton text={fresh.key} label="Copy key" />
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="bg-surface-subtle text-[11px] uppercase tracking-[0.08em] text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Name</th>
                  <th className="px-4 py-2.5 font-medium">Key</th>
                  <th className="px-4 py-2.5 font-medium">Scope</th>
                  <th className="px-4 py-2.5 font-medium">Last used</th>
                  <th className="px-4 py-2.5 font-medium">Created</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[...active, ...revoked].map((k) => (
                  <tr key={k.id} className={cn(k.revokedAt && "opacity-50")}>
                    <td className="px-4 py-3 font-medium text-ink">{k.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted">{k.prefix}••••••••</td>
                    <td className="px-4 py-3">
                      <Badge tone={k.scope === "READ_WRITE" ? "amber" : "gray"}>{k.scope}</Badge>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{k.lastUsedAt ? timeAgo(k.lastUsedAt) : "Never"}</td>
                    <td className="px-4 py-3 text-ink-muted">{timeAgo(k.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      {k.revokedAt ? (
                        <Badge tone="red">Revoked</Badge>
                      ) : (
                        <ActionButton size="sm" variant="outline" action={revokeApiKeyAction.bind(null, k.id)}>
                          Revoke
                        </ActionButton>
                      )}
                    </td>
                  </tr>
                ))}
                {keys.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-ink-muted">
                      No API keys yet. Generate one above to connect an AI client.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="flex items-start gap-2 text-xs text-ink-muted">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
            READ_WRITE keys can create orders and proforma invoices on your behalf. Prefer READ_ONLY unless the client needs to draft documents.
          </p>
        </div>
      </Card>

      {/* Config */}
      <Card>
        <CardHeader>
          <CardTitle>mcp_config.json</CardTitle>
          <div className="flex gap-1 rounded-lg bg-secondary p-1" role="tablist">
            {([
              ["claude", "Claude Desktop"],
              ["cursor", "Cursor / Gemini CLI"],
              ["curl", "cURL test"],
            ] as const).map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("rounded-md px-3 py-1 text-xs font-medium transition", tab === k ? "bg-white text-ink shadow-card" : "text-ink-muted hover:text-ink")}>
                {label}
              </button>
            ))}
          </div>
        </CardHeader>
        <div className="px-5 pb-5">
          <div className="relative">
            <pre className="overflow-x-auto rounded-lg bg-[#16202B] p-4 font-mono text-[12.5px] leading-relaxed text-[#D6E2F5]">{snippets[tab]}</pre>
            <CopyButton
              text={snippets[tab]}
              label={tab === "curl" ? "Copy cURL" : "Copy MCP Config (JSON)"}
              className="absolute right-3 top-3 border-white/10 bg-white/10 text-white hover:bg-white/20"
            />
          </div>
          <p className="mt-3 flex items-start gap-2 text-xs text-ink-muted">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-status-customs" />
            {fresh ? "The snippet above already contains your new key." : "Replace plk_live_YOUR_API_KEY with a key generated above."}{" "}
            {tab === "claude" && "Claude Desktop connects to remote servers through the mcp-remote bridge (requires Node.js)."}
          </p>
          <div className="mt-5 border-t border-border pt-4">
            <p className="label-caps mb-2.5">Example prompts for Claude / Gemini</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                "Search Portline for Robusta coffee stock and FOB price per MT.",
                "Check the shipment milestones and ETA for SHP-2048.",
                "List all missing or pending-review trade documents across active orders.",
                "Draft a CIF Hamburg proforma invoice for Atlas Imports: 19.2 MT of CF-ROB-VN-S18.",
                "Advance Customs Clearance on PO-24046 with note 'PEB customs cleared at Tanjung Priok'.",
              ].map((prompt) => (
                <div key={prompt} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-subtle px-3 py-2 text-xs text-ink-soft">
                  <span className="line-clamp-2">{prompt}</span>
                  <CopyButton text={prompt} label="Copy" className="h-7 shrink-0 px-2 text-[11px]" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
