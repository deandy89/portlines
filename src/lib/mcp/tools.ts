import "server-only";
import { z } from "zod";
import type { ApiKeyScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { appUrl, num } from "@/lib/utils";
import { scopeAllows, signPdfParams } from "@/lib/auth";
import {
  createProformaInvoiceInput,
  getShipmentStatusInput,
  listTradeDocumentsInput,
  searchCommoditiesInput,
  updateShipmentMilestoneInput,
} from "@/lib/schemas";
import { MILESTONE_STEPS, DOCUMENT_LABELS } from "@/lib/constants";
import { ServiceError } from "@/lib/services/scope";
import { searchProducts } from "@/lib/services/catalog";
import { createOrderWithProforma, findVisibleOrder } from "@/lib/services/orders";
import { advanceMilestone, currentMilestone, findVisibleShipment } from "@/lib/services/shipments";
import { listDocuments } from "@/lib/services/documents-samples";
import type { ToolContext } from "./types";

/* -------------------------------------------------------------------------- */
/* Tool definition contract                                                    */
/* One definition → registered on the MCP server AND exposed to the AI SDK.    */
/* -------------------------------------------------------------------------- */

export interface ToolResult {
  /** Human-readable summary (what an LLM should relay to the user). */
  summary: string;
  /** Machine-readable payload. */
  data: unknown;
}

export interface PortlineTool<S extends z.AnyZodObject = z.AnyZodObject> {
  name: string;
  title: string;
  description: string;
  requiredScope: ApiKeyScope;
  readOnly: boolean;
  inputSchema: S;
  handler: (ctx: ToolContext, input: z.infer<S>) => Promise<ToolResult>;
}

function defineTool<S extends z.AnyZodObject>(t: PortlineTool<S>) {
  return t;
}

export function pdfUrl(orderId: string, kind: "proforma" | "packing-list", ttl = 60 * 60 * 24 * 7) {
  const { exp, sig } = signPdfParams(orderId, kind, ttl);
  return `${appUrl()}/api/pdf/${orderId}?type=${kind}&exp=${exp}&sig=${sig}`;
}

/* -------------------------------------------------------------------------- */
/* 1. search_commodities                                                       */
/* -------------------------------------------------------------------------- */

const searchCommodities = defineTool({
  name: "search_commodities",
  title: "Search commodities",
  description:
    "Search the Portline export commodity catalog (e.g. green coffee, copra, spices). Returns product SKU, grade, moisture %, MOQ, available stock in metric tons, and FOB/CIF prices per metric ton in USD or EUR. Exporters see their own catalog; buyers see all active listings. Use the returned SKU with create_proforma_invoice.",
  requiredScope: "READ_ONLY",
  readOnly: true,
  inputSchema: searchCommoditiesInput,
  async handler(ctx, input) {
    const rows = await searchProducts(ctx, input);
    const compact = rows.map((p) => ({
      sku: p.sku,
      name: p.name,
      category: p.category,
      origin: p.origin,
      grade: p.grade,
      moisturePct: p.moisturePct,
      moqMt: p.moqMt,
      stockMt: p.stockMt,
      currency: p.currency,
      fobPricePerMt: p.fobPricePerMt,
      cifPricePerMt: p.cifPricePerMt,
      hsCode: p.hsCode,
      packaging: p.packaging,
      status: p.active ? "ACTIVE" : "INACTIVE",
      exporter: p.exporter,
    }));
    return {
      summary: rows.length
        ? `Found ${rows.length} commodity listing(s).`
        : "No commodities matched those filters. Try a broader query.",
      data: { count: rows.length, products: compact },
    };
  },
});

/* -------------------------------------------------------------------------- */
/* 2. get_shipment_status                                                      */
/* -------------------------------------------------------------------------- */

const getShipmentStatus = defineTool({
  name: "get_shipment_status",
  title: "Get shipment status",
  description:
    "Retrieve the real-time shipment tracker for an order: the five export milestones (Order Confirmed, Phytosanitary & Docs Ready, Customs Clearance, Bill of Lading Issued, Goods Received & Reviewed) with completion dates, plus container number, vessel, route, ETD and ETA. Accepts an order number (PO-xxxxx) or shipment code (SHP-xxxx).",
  requiredScope: "READ_ONLY",
  readOnly: true,
  inputSchema: getShipmentStatusInput,
  async handler(ctx, input) {
    const shipment = await findVisibleShipment(ctx, input.orderId);
    if (!shipment) {
      const order = await findVisibleOrder(ctx, input.orderId);
      if (order) {
        return {
          summary: `Order ${order.code} exists (status ${order.status}) but has no shipment yet — it is awaiting exporter approval.`,
          data: { orderCode: order.code, orderStatus: order.status, shipment: null },
        };
      }
      throw new ServiceError(`No order or shipment found for "${input.orderId}".`, "NOT_FOUND");
    }
    const cur = currentMilestone(shipment);
    const milestones = shipment.milestones.map((m) => ({
      step: m.step,
      label: MILESTONE_STEPS.find((s) => s.key === m.step)?.label ?? m.step,
      status: m.completedAt ? "COMPLETED" : cur?.id === m.id ? "CURRENT" : "PENDING",
      completedAt: m.completedAt?.toISOString() ?? null,
      note: m.note,
    }));
    return {
      summary: `${shipment.code} (${shipment.order.code}) ${shipment.originPort} → ${shipment.destPort}: ${shipment.status}. ${
        cur ? `Next milestone: ${MILESTONE_STEPS.find((s) => s.key === cur.step)?.label}.` : "All milestones complete."
      }`,
      data: {
        shipmentCode: shipment.code,
        orderCode: shipment.order.code,
        status: shipment.status,
        route: { from: `${shipment.originPort} (${shipment.originCode})`, to: `${shipment.destPort} (${shipment.destCode})` },
        container: { number: shipment.containerNo, type: shipment.containerType },
        vessel: shipment.vessel ? `${shipment.vessel} ${shipment.voyage ?? ""}`.trim() : null,
        carrier: shipment.carrier,
        etd: shipment.etd?.toISOString() ?? null,
        eta: shipment.eta?.toISOString() ?? null,
        deliveredAt: shipment.deliveredAt?.toISOString() ?? null,
        milestones,
      },
    };
  },
});

/* -------------------------------------------------------------------------- */
/* 3. create_proforma_invoice                                                  */
/* -------------------------------------------------------------------------- */

const createProformaInvoice = defineTool({
  name: "create_proforma_invoice",
  title: "Create proforma invoice",
  description:
    "Draft a new order and Proforma Invoice (status: pending exporter approval) for one or more commodities. Validates MOQ, stock and currency, prices lines at the chosen Incoterm (FOB or CIF), and returns an order summary plus a signed PDF download link valid for 7 days. REQUIRES an API key with READ_WRITE scope. Exporters must pass buyerOrganization; buyers invoice as themselves.",
  requiredScope: "READ_WRITE",
  readOnly: false,
  inputSchema: createProformaInvoiceInput,
  async handler(ctx, input) {
    const order = await createOrderWithProforma(ctx, input);
    const total = num(order.totalAmount);
    const lines = order.items.map((i) => ({
      sku: i.product.sku,
      product: i.product.name,
      quantityMt: num(i.quantityMt),
      unitPrice: num(i.unitPrice),
      lineTotal: Math.round(num(i.unitPrice) * num(i.quantityMt) * 100) / 100,
    }));
    return {
      summary: `Drafted ${order.code} for ${order.buyer.name}: ${lines.length} line(s), total ${order.currency} ${total.toLocaleString("en-US", { minimumFractionDigits: 2 })} (${order.incoterm}). Pending exporter approval.`,
      data: {
        orderId: order.id,
        orderCode: order.code,
        status: order.status,
        exporter: order.exporter.name,
        buyer: order.buyer.name,
        incoterm: order.incoterm,
        currency: order.currency,
        portOfLoading: order.portOfLoading,
        portOfDischarge: order.portOfDischarge,
        paymentTerms: order.paymentTerms,
        totalAmount: total,
        lines,
        proformaPdfUrl: pdfUrl(order.id, "proforma"),
        packingListPdfUrl: pdfUrl(order.id, "packing-list"),
      },
    };
  },
});

/* -------------------------------------------------------------------------- */
/* 4. list_trade_documents                                                     */
/* -------------------------------------------------------------------------- */

const listTradeDocuments = defineTool({
  name: "list_trade_documents",
  title: "List trade documents",
  description:
    "Check the status of export compliance and trade documents (Phytosanitary Certificate, Certificate of Origin, Bill of Lading, Proforma Invoice, Packing List). Filter by order, document type or status. Each result has a status of MISSING, PENDING_REVIEW, APPROVED or ISSUED, plus reference number and due date.",
  requiredScope: "READ_ONLY",
  readOnly: true,
  inputSchema: listTradeDocumentsInput,
  async handler(ctx, input) {
    const docs = await listDocuments(ctx, {
      orderRef: input.orderId,
      type: input.type,
      status: input.status,
      onlyOutstanding: input.onlyOutstanding,
    });
    const items = docs.map((d) => ({
      orderCode: d.order.code,
      type: d.type,
      label: DOCUMENT_LABELS[d.type],
      status: d.status,
      referenceNo: d.referenceNo,
      issuedAt: d.issuedAt?.toISOString() ?? null,
      dueAt: d.dueAt?.toISOString() ?? null,
      buyer: d.order.buyer.name,
    }));
    const outstanding = items.filter((i) => i.status === "MISSING" || i.status === "PENDING_REVIEW").length;
    return {
      summary: `${items.length} document(s) found; ${outstanding} outstanding (missing or pending review).`,
      data: { count: items.length, outstanding, documents: items },
    };
  },
});

/* -------------------------------------------------------------------------- */
/* 5. update_shipment_milestone                                                */
/* -------------------------------------------------------------------------- */

const updateShipmentMilestone = defineTool({
  name: "update_shipment_milestone",
  title: "Update shipment milestone",
  description:
    "Advance the next operational shipment milestone (e.g. Customs Clearance) for an order/shipment, with an optional note and completion timestamp. Document-gated steps (Phytosanitary & Docs Ready, Bill of Lading Issued) advance automatically when the buyer approves documents, and Goods Received requires buyer confirmation. REQUIRES an API key with READ_WRITE scope.",
  requiredScope: "READ_WRITE",
  readOnly: false,
  inputSchema: updateShipmentMilestoneInput,
  async handler(ctx, input) {
    const before = await findVisibleShipment(ctx, input.orderId);
    const prevStep = before ? currentMilestone(before) : null;
    const completedAt = input.completedAt ? new Date(input.completedAt) : undefined;
    const updated = (await advanceMilestone(ctx, input.orderId, { note: input.note, completedAt }))!;
    const next = currentMilestone(updated);
    const prevLabel = prevStep ? (MILESTONE_STEPS.find((s) => s.key === prevStep.step)?.label ?? prevStep.step) : "Milestone";
    const nextLabel = next ? (MILESTONE_STEPS.find((s) => s.key === next.step)?.label ?? next.step) : null;

    return {
      summary: `${updated.code} (${updated.order.code}): marked "${prevLabel}" complete (${updated.status}). ${
        nextLabel ? `Next milestone: ${nextLabel}.` : "All milestones complete."
      }`,
      data: {
        shipmentCode: updated.code,
        orderCode: updated.order.code,
        status: updated.status,
        completedStep: prevStep?.step ?? null,
        nextStep: next?.step ?? null,
        milestones: updated.milestones.map((m) => ({
          step: m.step,
          label: MILESTONE_STEPS.find((s) => s.key === m.step)?.label ?? m.step,
          completedAt: m.completedAt?.toISOString() ?? null,
          note: m.note,
        })),
      },
    };
  },
});

export const portlineTools = [
  searchCommodities,
  getShipmentStatus,
  createProformaInvoice,
  listTradeDocuments,
  updateShipmentMilestone,
] as const;

/* -------------------------------------------------------------------------- */
/* Audited execution wrapper (shared by MCP + Agent)                           */
/* -------------------------------------------------------------------------- */

export class ToolExecutionError extends Error {
  constructor(
    message: string,
    public denied = false,
  ) {
    super(message);
  }
}

function truncate(s: string, n = 400) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

async function writeAudit(
  ctx: ToolContext,
  toolName: string,
  input: unknown,
  status: "SUCCESS" | "ERROR" | "DENIED",
  outputSummary: string,
  durationMs: number,
) {
  try {
    await prisma.aiAuditLog.create({
      data: {
        source: ctx.source,
        toolName,
        scopeUsed: ctx.scope,
        input: (input ?? {}) as object,
        outputSummary: truncate(outputSummary),
        status,
        durationMs,
        apiKeyId: ctx.apiKeyId,
        userId: ctx.userId,
        organizationId: ctx.organizationId,
      },
    });
  } catch (e) {
    console.error("[audit] failed to write audit log", e);
  }
}

/**
 * Validates input, enforces key scope, runs the handler and records an AI Action Audit Log entry.
 * Throws ToolExecutionError with an LLM-friendly message on failure.
 */
export async function executeTool(tool: (typeof portlineTools)[number], ctx: ToolContext, rawInput: unknown): Promise<ToolResult> {
  const started = Date.now();
  if (!scopeAllows(ctx.scope, tool.requiredScope)) {
    const msg = `Permission denied: "${tool.name}" requires a ${tool.requiredScope} API key, but this key is ${ctx.scope}.`;
    await writeAudit(ctx, tool.name, rawInput, "DENIED", msg, Date.now() - started);
    throw new ToolExecutionError(msg, true);
  }
  const parsed = tool.inputSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    const msg = `Invalid input: ${parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ")}`;
    await writeAudit(ctx, tool.name, rawInput, "ERROR", msg, Date.now() - started);
    throw new ToolExecutionError(msg);
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await tool.handler(ctx, parsed.data as any);
    await writeAudit(ctx, tool.name, parsed.data, "SUCCESS", result.summary, Date.now() - started);
    return result;
  } catch (e) {
    const known = e instanceof ServiceError;
    const msg = known ? e.message : "Internal error while executing the tool.";
    if (!known) console.error(`[tool:${tool.name}]`, e);
    await writeAudit(ctx, tool.name, parsed.data, "ERROR", msg, Date.now() - started);
    throw new ToolExecutionError(msg);
  }
}
