import { randomUUID } from "node:crypto";
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  type UIMessage,
} from "ai";
import { google } from "@ai-sdk/google";
import { anthropic } from "@ai-sdk/anthropic";
import { getSession, sessionToolContext } from "@/lib/auth";
import { buildAiTools } from "@/lib/mcp/ai-tools";
import { portlineTools, executeTool, ToolExecutionError } from "@/lib/mcp/tools";
import { formatMoney } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function pickModel() {
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    return {
      provider: "google" as const,
      modelId: process.env.AI_MODEL_GOOGLE || "gemini-3.8-flash",
      model: google(process.env.AI_MODEL_GOOGLE || "gemini-3.8-flash"),
    };
  }
  if (process.env.ANTHROPIC_API_KEY) {
    return {
      provider: "anthropic" as const,
      modelId: process.env.AI_MODEL_ANTHROPIC || "claude-sonnet-4-5",
      model: anthropic(process.env.AI_MODEL_ANTHROPIC || "claude-sonnet-4-5"),
    };
  }
  return null;
}

export async function POST(req: Request) {
  const user = await getSession();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const { messages }: { messages: UIMessage[] } = await req.json();
  const ctx = sessionToolContext(user);
  const picked = pickModel();

  if (!picked) return offlineAgent(messages, ctx);

  const system = [
    `You are the Portline Trade Agent, an assistant for B2B agricultural export trade.`,
    `Today is ${new Date().toISOString().slice(0, 10)}. The signed-in user is ${user.name} (${user.title ?? user.role}) at ${user.organization.name}, acting as ${
      user.role === "EXPORTER_ADMIN" ? "an EXPORTER (seller)" : "an international BUYER"
    }.`,
    `Always use the provided tools for catalog, shipment and document facts — never invent SKUs, prices, order numbers or statuses.`,
    `Before calling create_proforma_invoice, confirm SKU, quantity (MT), Incoterm and destination port with the user if any are missing.`,
    user.role === "EXPORTER_ADMIN"
      ? `When drafting an invoice you must supply buyerOrganization (e.g. "Atlas Imports").`
      : `When drafting an invoice you are the buyer; do not pass buyerOrganization.`,
    `After a tool returns a PDF link, present it as a markdown link. Keep answers concise; use short tables for lists. Prices are per metric ton (MT).`,
  ].join("\n");

  console.info("[chat] starting stream", { provider: picked.provider, modelId: picked.modelId });
  const result = streamText({
    model: picked.model,
    system,
    messages: convertToModelMessages(messages),
    tools: buildAiTools(ctx),
    stopWhen: stepCountIs(6),
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(35_000),
    ...(picked.provider === "google"
      ? { providerOptions: { google: { thinkingConfig: { thinkingLevel: "minimal" } } } }
      : {}),
    onError: ({ error }) => {
      console.error("[chat] stream error:", error);
    },
  });
  return result.toUIMessageStreamResponse({
    onError: (error) => {
      if (error instanceof Error) return error.message;
      return "Trade Agent failed to respond. Check your LLM API key or model configuration.";
    },
  });
}

/* -------------------------------------------------------------------------- */
/* Offline fallback — no LLM key configured. Routes simple intents to the same */
/* shared tools so the panel is still demoable. Clearly labelled to the user.  */
/* -------------------------------------------------------------------------- */

function lastUserText(messages: UIMessage[]) {
  const m = [...messages].reverse().find((x) => x.role === "user");
  return (m?.parts ?? []).map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();
}

const KEYWORDS = ["coffee", "robusta", "arabica", "copra", "coconut", "pepper", "clove", "nutmeg", "cinnamon", "ginger", "vanilla", "cocoa", "cashew", "turmeric", "spice"];

async function offlineAnswer(text: string, ctx: Parameters<typeof executeTool>[1]) {
  const lower = text.toLowerCase();
  const order = /\b(PO-\d+|SHP-\d+)\b/i.exec(text)?.[1];
  const header = "_Offline mode — set `GOOGLE_GENERATIVE_AI_API_KEY` or `ANTHROPIC_API_KEY` for full natural-language reasoning. Showing a direct tool result:_\n\n";
  const tool = (name: string) => portlineTools.find((t) => t.name === name)!;
  try {
    if (/document|phyto|certificate|origin|bill of lading|b\/l|compliance/.test(lower)) {
      const r = await executeTool(tool("list_trade_documents"), ctx, {
        orderId: order,
        onlyOutstanding: /missing|pending|outstanding|need/.test(lower),
      });
      const d = r.data as { documents: { orderCode: string; label: string; status: string; dueAt: string | null }[] };
      const rows = d.documents.slice(0, 15).map((x) => `| ${x.orderCode} | ${x.label} | ${x.status} | ${x.dueAt ? x.dueAt.slice(0, 10) : "—"} |`);
      return `${header}**${r.summary}**\n\n| Order | Document | Status | Due |\n|---|---|---|---|\n${rows.join("\n")}`;
    }
    if (order || /shipment|track|container|eta/.test(lower)) {
      if (!order) return `${header}Which order or shipment should I track? Give me an ID like **PO-24031** or **SHP-2048**.`;
      const r = await executeTool(tool("get_shipment_status"), ctx, { orderId: order });
      const d = r.data as { milestones?: { label: string; status: string }[]; eta?: string | null; container?: { number: string | null } };
      const steps = (d.milestones ?? []).map((m) => `- ${m.status === "COMPLETED" ? "✅" : m.status === "CURRENT" ? "🔵" : "⚪"} ${m.label}`).join("\n");
      return `${header}**${r.summary}**\n\n${steps}\n\nContainer: ${d.container?.number ?? "TBA"} · ETA: ${d.eta?.slice(0, 10) ?? "TBA"}`;
    }
    if (/invoice|proforma|draft|create order/.test(lower)) {
      return `${header}Drafting an invoice requires the language model to parse your request. Add an LLM API key, or use the **New order** form in the dashboard.`;
    }
    const q = KEYWORDS.find((k) => lower.includes(k));
    const r = await executeTool(tool("search_commodities"), ctx, { query: q, limit: 8 });
    const d = r.data as { products: { sku: string; name: string; grade: string; stockMt: number; fobPricePerMt: number; currency: "USD" | "EUR" }[] };
    const rows = d.products.map((p) => `| ${p.sku} | ${p.name} | ${p.grade} | ${p.stockMt} MT | ${formatMoney(p.fobPricePerMt, p.currency, true)} |`);
    return `${header}**${r.summary}**\n\n| SKU | Product | Grade | Stock | FOB / MT |\n|---|---|---|---|---|\n${rows.join("\n")}`;
  } catch (e) {
    return `${header}⚠️ ${e instanceof ToolExecutionError ? e.message : "Something went wrong."}`;
  }
}

function offlineAgent(messages: UIMessage[], ctx: Parameters<typeof executeTool>[1]) {
  const stream = createUIMessageStream({
    async execute({ writer }) {
      const id = randomUUID();
      const text = await offlineAnswer(lastUserText(messages), ctx);
      writer.write({ type: "text-start", id });
      writer.write({ type: "text-delta", id, delta: text });
      writer.write({ type: "text-end", id });
    },
  });
  return createUIMessageStreamResponse({ stream });
}
