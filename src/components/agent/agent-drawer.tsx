"use client";

import * as React from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowUp, Bot, CheckCircle2, FileDown, Loader2, Sparkles, Trash2, TriangleAlert, Wrench } from "lucide-react";
import { Dialog, DialogTrigger, SheetContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TOOL_LABEL: Record<string, string> = {
  search_commodities: "Search commodities",
  get_shipment_status: "Get shipment status",
  create_proforma_invoice: "Create proforma invoice",
  list_trade_documents: "List trade documents",
  update_shipment_milestone: "Update shipment milestone",
};

const SUGGESTIONS: Record<"EXPORTER_ADMIN" | "BUYER", string[]> = {
  EXPORTER_ADMIN: [
    "Which documents are still missing?",
    "Where is shipment SHP-2048?",
    "Show robusta coffee stock and FOB prices",
    "Draft a proforma for Atlas Imports: 19.2 MT CF-ROB-VN-S18, CIF Hamburg",
  ],
  BUYER: [
    "Find Indonesian spices under $10,000/MT FOB",
    "What's the status of PO-24040?",
    "Which documents are pending for my orders?",
    "Draft a proforma for 12 MT of SP-BPE-VN-550 FOB to Hamburg",
  ],
};

type ToolPart = { type: string; state: string; input?: unknown; output?: { ok?: boolean; error?: string; summary?: string; data?: Record<string, unknown> } };

function ToolCard({ part }: { part: ToolPart }) {
  const name = part.type.replace(/^tool-/, "");
  const done = part.state === "output-available";
  const failed = part.state === "output-error" || (done && part.output?.ok === false);
  const pdf = (part.output?.data as { proformaPdfUrl?: string } | undefined)?.proformaPdfUrl;
  return (
    <div className="my-1.5 rounded-lg border border-border bg-surface-subtle px-3 py-2 text-xs">
      <div className="flex items-center gap-2">
        {failed ? <TriangleAlert className="size-3.5 text-status-danger" /> : done ? <CheckCircle2 className="size-3.5 text-status-delivered" /> : <Loader2 className="size-3.5 animate-spin text-primary" />}
        <span className="font-medium text-ink">{TOOL_LABEL[name] ?? name}</span>
        <code className="ml-auto rounded bg-white px-1.5 py-0.5 text-[10px] text-ink-muted">{name}</code>
      </div>
      {done && part.output?.summary && <p className="mt-1 text-ink-muted">{part.output.summary}</p>}
      {failed && <p className="mt-1 text-status-danger">{part.output?.error ?? "Tool failed."}</p>}
      {pdf && (
        <Button asChild size="sm" variant="outline" className="mt-2 h-7 text-xs">
          <a href={pdf} target="_blank" rel="noreferrer">
            <FileDown /> Open proforma PDF
          </a>
        </Button>
      )}
    </div>
  );
}

function Message({ m }: { m: UIMessage }) {
  const isUser = m.role === "user";
  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[92%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed", isUser ? "bg-primary text-white" : "bg-white text-ink ring-1 ring-border")}>
        {m.parts.map((p, i) => {
          if (p.type === "text") {
            return isUser ? (
              <p key={i}>{p.text}</p>
            ) : (
              <div key={i} className="agent-prose">
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: (props) => <a {...props} target="_blank" rel="noreferrer" /> }}>
                  {p.text}
                </ReactMarkdown>
              </div>
            );
          }
          if (p.type.startsWith("tool-")) return <ToolCard key={i} part={p as unknown as ToolPart} />;
          return null;
        })}
      </div>
    </div>
  );
}

export function AgentDrawer({ role }: { role: "EXPORTER_ADMIN" | "BUYER" }) {
  const { messages, sendMessage, status, error, setMessages } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });
  const [input, setInput] = React.useState("");
  const endRef = React.useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    sendMessage({ text: t });
    setInput("");
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="soft" size="sm" className="gap-1.5">
          <Sparkles /> Ask Portline
        </Button>
      </DialogTrigger>
      <SheetContent
        title="Portline Trade Agent"
        subtitle="Same tools as the MCP server · actions are audit-logged"
        headerExtra={
          messages.length > 0 ? (
            <Button variant="ghost" size="icon" aria-label="Clear conversation" onClick={() => setMessages([])}>
              <Trash2 className="size-4" />
            </Button>
          ) : null
        }
      >
        <div className="flex-1 space-y-3 overflow-y-auto bg-background px-4 py-4">
          {messages.length === 0 ? (
            <div className="pt-6 text-center">
              <span className="mx-auto grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
                <Bot className="size-5" />
              </span>
              <p className="mt-3 text-sm font-medium text-ink">How can I help with your trade today?</p>
              <p className="mx-auto mt-1 max-w-[300px] text-xs text-ink-muted">Ask about commodities, shipment milestones or compliance documents — or draft a proforma invoice.</p>
              <div className="mt-5 flex flex-col gap-2">
                {SUGGESTIONS[role].map((s) => (
                  <button key={s} onClick={() => send(s)} className="rounded-lg border border-border bg-white px-3 py-2 text-left text-[13px] text-ink-soft transition hover:border-primary/50 hover:text-ink">
                    <Wrench className="mr-2 inline size-3 text-primary" />
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => <Message key={m.id} m={m} />)
          )}
          {status === "submitted" && (
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <Loader2 className="size-3.5 animate-spin" /> Thinking…
            </div>
          )}
          {error && <p className="rounded-md bg-status-danger-bg p-2.5 text-xs text-status-danger">The agent hit an error: {error.message}</p>}
          <div ref={endRef} />
        </div>
        <form
          className="flex items-end gap-2 border-t border-border bg-white p-3"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            placeholder="Ask Portline…"
            aria-label="Message the Trade Agent"
            className="max-h-32 min-h-10 flex-1 resize-none rounded-md border border-input px-3 py-2 text-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
          <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Send">
            <ArrowUp />
          </Button>
        </form>
      </SheetContent>
    </Dialog>
  );
}
