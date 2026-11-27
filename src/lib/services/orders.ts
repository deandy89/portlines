import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ToolContext } from "@/lib/mcp/types";
import { num } from "@/lib/utils";
import { MILESTONE_STEPS } from "@/lib/constants";
import { ServiceError, defaultLoadingPort, isExporterCtx, orderScope, splitPort } from "./scope";
import { bolReadyState, docsReadyState } from "./shipments";
import { deriveShipmentStatus } from "@/lib/shipment-status";
import type { z } from "zod";
import type { createProformaInvoiceInput } from "@/lib/schemas";

type CreateOrderInput = z.infer<typeof createProformaInvoiceInput>;

const BAG_TARE_KG = 0.8;

function bagWeightKg(packaging: string) {
  const m = /(\d+(?:\.\d+)?)\s*kg/i.exec(packaging);
  return m ? Number(m[1]) : 50;
}

async function nextCode(kind: "order" | "shipment") {
  if (kind === "order") {
    const last = await prisma.order.findFirst({ orderBy: { code: "desc" }, select: { code: true } });
    const n = last ? Number(last.code.replace(/\D/g, "")) : 24000;
    return `PO-${n + 1}`;
  }
  const last = await prisma.shipment.findFirst({ orderBy: { code: "desc" }, select: { code: true } });
  const n = last ? Number(last.code.replace(/\D/g, "")) : 2000;
  return `SHP-${n + 1}`;
}

/** Resolve an order by internal id or human code, honoring the caller's visibility scope. */
export async function findVisibleOrder(ctx: ToolContext, ref: string) {
  const r = ref.trim();
  return prisma.order.findFirst({
    where: { AND: [orderScope(ctx), { OR: [{ id: r }, { code: { equals: r, mode: "insensitive" } }] }] },
    include: orderInclude,
  });
}

export const orderInclude = {
  exporter: true,
  buyer: true,
  items: { include: { product: true } },
  shipment: { include: { milestones: { orderBy: { position: "asc" } } } },
  documents: true,
} satisfies Prisma.OrderInclude;

export type OrderFull = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

/** Draft a new order + proforma invoice (status PENDING_APPROVAL). Used by MCP, the Agent and the UI. */
export async function createOrderWithProforma(ctx: ToolContext, input: CreateOrderInput) {
  // 1. Resolve products
  const skus = [...new Set(input.items.map((i) => i.sku.trim().toUpperCase()))];
  const products = await prisma.product.findMany({
    where: { sku: { in: skus }, active: true },
  });
  const missing = skus.filter((s) => !products.find((p) => p.sku.toUpperCase() === s));
  if (missing.length) {
    throw new ServiceError(
      `Unknown or inactive SKU(s): ${missing.join(", ")}. Use search_commodities to find valid SKUs.`,
      "NOT_FOUND",
    );
  }
  const exporterIds = new Set(products.map((p) => p.exporterId));
  if (exporterIds.size > 1) throw new ServiceError("All line items must be from the same exporter.");
  const exporterOrgId = [...exporterIds][0];
  const currencies = new Set(products.map((p) => p.currency));
  if (currencies.size > 1) throw new ServiceError("All line items must share one currency (USD or EUR). Create separate invoices.");
  const currency = products[0].currency;

  // 2. Resolve parties + permissions
  let buyerOrgId: string;
  if (isExporterCtx(ctx)) {
    if (exporterOrgId !== ctx.organizationId) throw new ServiceError("You can only invoice products from your own catalog.", "FORBIDDEN");
    if (!input.buyerOrganization) {
      throw new ServiceError("buyerOrganization is required when an exporter drafts a proforma invoice.");
    }
    const b = input.buyerOrganization.trim();
    const buyer = await prisma.organization.findFirst({
      where: { type: "BUYER", OR: [{ id: b }, { name: { contains: b, mode: "insensitive" } }] },
    });
    if (!buyer) throw new ServiceError(`No buyer organization matches "${b}".`, "NOT_FOUND");
    buyerOrgId = buyer.id;
  } else {
    buyerOrgId = ctx.organizationId;
  }

  // 3. Build line items with validation
  const bySku = new Map(products.map((p) => [p.sku.toUpperCase(), p]));
  const lines = input.items.map((i) => {
    const p = bySku.get(i.sku.trim().toUpperCase())!;
    if (i.quantityMt < num(p.moqMt)) {
      throw new ServiceError(`${p.name}: ${i.quantityMt} MT is below the MOQ of ${num(p.moqMt)} MT.`);
    }
    if (i.quantityMt > num(p.stockMt)) {
      throw new ServiceError(`${p.name}: only ${num(p.stockMt)} MT in stock (requested ${i.quantityMt} MT).`);
    }
    const unitPrice = input.incoterm === "CIF" ? num(p.cifPrice) : num(p.fobPrice);
    const netKg = i.quantityMt * 1000;
    const bagKg = bagWeightKg(p.packaging);
    const bags = Math.ceil(netKg / bagKg);
    return {
      productId: p.id,
      quantityMt: i.quantityMt,
      unitPrice,
      bags,
      netWeightKg: netKg,
      grossWeightKg: Math.round((netKg + bags * BAG_TARE_KG) * 100) / 100,
      total: Math.round(unitPrice * i.quantityMt * 100) / 100,
    };
  });
  const totalAmount = lines.reduce((s, l) => s + l.total, 0);
  const origin = products[0].origin;
  const code = await nextCode("order");
  const dueAt = new Date(Date.now() + 14 * 24 * 3600 * 1000);

  const order = await prisma.order.create({
    data: {
      code,
      exporterOrgId,
      buyerOrgId,
      status: "PENDING_APPROVAL",
      incoterm: input.incoterm,
      currency,
      portOfLoading: input.portOfLoading ?? defaultLoadingPort(origin),
      portOfDischarge: input.portOfDischarge,
      paymentTerms: input.paymentTerms ?? "30% advance, 70% against copy of B/L",
      notes: input.notes,
      totalAmount,
      items: {
        create: lines.map(({ total: _t, ...l }) => l),
      },
      documents: {
        create: [
          { type: "PROFORMA_INVOICE", status: "PENDING_REVIEW", referenceNo: `PI-${code.replace("PO-", "")}` },
          { type: "PACKING_LIST", status: "PENDING_REVIEW", referenceNo: `PL-${code.replace("PO-", "")}` },
          { type: "PHYTOSANITARY", status: "MISSING", dueAt },
          { type: "CERTIFICATE_OF_ORIGIN", status: "MISSING", dueAt },
          { type: "BILL_OF_LADING", status: "MISSING", dueAt },
        ],
      },
    },
    include: orderInclude,
  });
  return order;
}

/** Exporter approves: confirms the order, books a shipment and starts the milestone tracker. */
export async function approveOrder(ctx: ToolContext, orderRef: string) {
  if (!isExporterCtx(ctx)) throw new ServiceError("Only the exporter can approve orders.", "FORBIDDEN");
  const order = await findVisibleOrder(ctx, orderRef);
  if (!order) throw new ServiceError("Order not found.", "NOT_FOUND");
  if (order.status !== "PENDING_APPROVAL") throw new ServiceError(`Order is already ${order.status.toLowerCase().replace("_", " ")}.`, "CONFLICT");

  const lp = splitPort(order.portOfLoading);
  const dp = splitPort(order.portOfDischarge);
  const code = await nextCode("shipment");
  const etd = new Date(Date.now() + 14 * 24 * 3600 * 1000);
  const eta = new Date(etd.getTime() + 28 * 24 * 3600 * 1000);

  const now = new Date();
  const docsDone = docsReadyState(order.documents) === "READY";
  const bolDone = bolReadyState(order.documents) === "READY";
  const milestones = MILESTONE_STEPS.map((s, idx) => {
    const done =
      idx === 0 ||
      (s.key === "DOCS_READY" && docsDone) ||
      (s.key === "BILL_OF_LADING_ISSUED" && bolDone);
    return {
      step: s.key,
      position: idx,
      completedAt: done ? now : null,
      note: done && idx > 0 ? "Pre-approved by buyer" : null,
    };
  });

  await prisma.$transaction([
    prisma.order.update({ where: { id: order.id }, data: { status: "CONFIRMED" } }),
    prisma.shipment.create({
      data: {
        code,
        orderId: order.id,
        status: deriveShipmentStatus(milestones),
        carrier: "Maersk Line",
        containerType: "20' GP",
        containerNo: bolDone ? `MSCU ${Math.floor(1000000 + Math.random() * 8999999)}` : null,
        vessel: bolDone ? "MAERSK ELBA" : null,
        voyage: bolDone ? "612E" : null,
        originPort: lp.name,
        originCode: lp.code,
        destPort: dp.name,
        destCode: dp.code,
        etd,
        eta,
        milestones: { create: milestones },
      },
    }),
    prisma.tradeDocument.updateMany({
      where: { orderId: order.id, type: { in: ["PROFORMA_INVOICE", "PACKING_LIST"] } },
      data: { status: "ISSUED", issuedAt: now },
    }),
  ]);
  return findVisibleOrder(ctx, order.id);
}

export async function cancelOrder(ctx: ToolContext, orderRef: string) {
  const order = await findVisibleOrder(ctx, orderRef);
  if (!order) throw new ServiceError("Order not found.", "NOT_FOUND");
  if (order.status !== "PENDING_APPROVAL") throw new ServiceError("Only orders awaiting approval can be cancelled.", "CONFLICT");
  await prisma.order.update({ where: { id: order.id }, data: { status: "CANCELLED" } });
}
