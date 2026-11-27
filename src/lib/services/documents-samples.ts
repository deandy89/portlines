import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ToolContext } from "@/lib/mcp/types";
import { DOCUMENT_LABELS } from "@/lib/constants";
import { ServiceError, isExporterCtx, orderScope, sampleScope } from "./scope";
import { estimateSampleShipping } from "@/lib/constants";
import { num } from "@/lib/utils";
import { syncShipmentStatus } from "./shipments";
import type { z } from "zod";
import type { sampleRequestInput, sampleReviewInput } from "@/lib/schemas";
import type { DocumentStatus, DocumentType, SampleStatus } from "@prisma/client";

/* ------------------------------ Documents ------------------------------ */

export const documentInclude = {
  order: { include: { buyer: true, exporter: true, shipment: true } },
} satisfies Prisma.TradeDocumentInclude;

export async function listDocuments(
  ctx: ToolContext,
  f: { orderRef?: string; type?: DocumentType; status?: DocumentStatus; onlyOutstanding?: boolean } = {},
) {
  const where: Prisma.TradeDocumentWhereInput = { order: orderScope(ctx) };
  if (f.orderRef) {
    const r = f.orderRef.trim();
    where.order = { AND: [orderScope(ctx), { OR: [{ id: r }, { code: { equals: r, mode: "insensitive" } }] }] };
  }
  if (f.type) where.type = f.type;
  if (f.status) where.status = f.status;
  if (f.onlyOutstanding) where.status = { in: ["MISSING", "PENDING_REVIEW"] };
  return prisma.tradeDocument.findMany({
    where,
    include: documentInclude,
    orderBy: [{ order: { createdAt: "desc" } }, { type: "asc" }],
  });
}

export type DocumentFull = Awaited<ReturnType<typeof listDocuments>>[number];

export async function updateDocument(ctx: ToolContext, documentId: string, action: "upload" | "approve") {
  const doc = await prisma.tradeDocument.findFirst({
    where: { id: documentId, order: orderScope(ctx) },
    include: { order: { include: { shipment: true } } },
  });
  if (!doc) throw new ServiceError("Document not found.", "NOT_FOUND");

  if (action === "upload") {
    if (!isExporterCtx(ctx)) throw new ServiceError("Only the exporter can upload documents.", "FORBIDDEN");
    if (doc.order.status === "PENDING_APPROVAL" || doc.order.status === "CANCELLED") {
      throw new ServiceError("Approve the order first before uploading shipment documents.", "CONFLICT");
    }
    if (doc.status !== "MISSING") throw new ServiceError("Document has already been submitted.", "CONFLICT");
    const prefix = DOCUMENT_LABELS[doc.type].split(" ").map((w) => w[0]).join("").toUpperCase();
    const ops: Prisma.PrismaPromise<unknown>[] = [
      prisma.tradeDocument.update({
        where: { id: doc.id },
        data: { status: "PENDING_REVIEW", referenceNo: `${prefix}-${Date.now().toString().slice(-6)}` },
      }),
    ];
    // Assign container & vessel details when the exporter uploads the Bill of Lading for buyer review.
    if (doc.type === "BILL_OF_LADING" && doc.order.shipment) {
      const sh = doc.order.shipment;
      ops.push(
        prisma.shipment.update({
          where: { id: sh.id },
          data: {
            containerNo: sh.containerNo ?? `MSCU ${Math.floor(1000000 + Math.random() * 8999999)}`,
            vessel: sh.vessel ?? "MAERSK ELBA",
            voyage: sh.voyage ?? "612E",
          },
        }),
      );
    }
    await prisma.$transaction(ops);
    return;
  }

  if (isExporterCtx(ctx)) {
    throw new ServiceError("Document approval is the buyer's responsibility.", "FORBIDDEN");
  }
  if (doc.status !== "PENDING_REVIEW") throw new ServiceError("Only documents pending review can be approved.", "CONFLICT");

  const now = new Date();
  await prisma.tradeDocument.update({
    where: { id: doc.id },
    data: { status: "APPROVED", issuedAt: now },
  });

  // Step 2: once buyer approves both Phytosanitary & COO, auto-complete DOCS_READY.
  if (doc.type === "PHYTOSANITARY" || doc.type === "CERTIFICATE_OF_ORIGIN") {
    const complianceDocs = await prisma.tradeDocument.findMany({
      where: { orderId: doc.orderId, type: { in: ["PHYTOSANITARY", "CERTIFICATE_OF_ORIGIN"] } },
      select: { type: true, status: true },
    });
    const allCleared =
      complianceDocs.length >= 2 &&
      complianceDocs.every((d) => d.status === "APPROVED" || d.status === "ISSUED");
    if (allCleared) {
      const milestone = await prisma.shipmentMilestone.findFirst({
        where: { step: "DOCS_READY", completedAt: null, shipment: { orderId: doc.orderId } },
        select: { id: true, shipmentId: true },
      });
      if (milestone) {
        await prisma.shipmentMilestone.update({
          where: { id: milestone.id },
          data: { completedAt: now, note: "Compliance documents approved by buyer" },
        });
        await syncShipmentStatus(milestone.shipmentId);
      }
    }
  }

  // Step 4: once buyer approves the Bill of Lading, auto-complete BILL_OF_LADING_ISSUED and move to IN_TRANSIT.
  if (doc.type === "BILL_OF_LADING") {
    const milestone = await prisma.shipmentMilestone.findFirst({
      where: { step: "BILL_OF_LADING_ISSUED", completedAt: null, shipment: { orderId: doc.orderId } },
      include: { shipment: true },
    });
    if (milestone) {
      const sh = milestone.shipment;
      await prisma.$transaction([
        prisma.shipmentMilestone.update({
          where: { id: milestone.id },
          data: { completedAt: now, note: "Bill of Lading approved by buyer" },
        }),
        prisma.shipment.update({
          where: { id: sh.id },
          data: {
            containerNo: sh.containerNo ?? `MSCU ${Math.floor(1000000 + Math.random() * 8999999)}`,
            vessel: sh.vessel ?? "MAERSK ELBA",
            voyage: sh.voyage ?? "612E",
          },
        }),
      ]);
      await syncShipmentStatus(sh.id);
    }
  }
}

/* ------------------------------- Samples ------------------------------- */

export const sampleInclude = {
  product: { include: { exporter: true } },
  buyerOrg: true,
  requestedBy: true,
} satisfies Prisma.SampleRequestInclude;

export type SampleFull = Prisma.SampleRequestGetPayload<{ include: typeof sampleInclude }>;

export async function listSamples(ctx: ToolContext) {
  return prisma.sampleRequest.findMany({
    where: sampleScope(ctx),
    include: sampleInclude,
    orderBy: { createdAt: "desc" },
  });
}

export async function requestSample(ctx: ToolContext, input: z.infer<typeof sampleRequestInput>) {
  if (isExporterCtx(ctx)) throw new ServiceError("Only buyers can request samples.", "FORBIDDEN");
  const product = await prisma.product.findFirst({ where: { id: input.productId, active: true } });
  if (!product) throw new ServiceError("Product not found.", "NOT_FOUND");
  const estimate = estimateSampleShipping(input.quantityKg, input.destinationCountry);
  const last = await prisma.sampleRequest.findFirst({ orderBy: { code: "desc" }, select: { code: true } });
  const n = last ? Number(last.code.replace(/\D/g, "")) : 80;
  return prisma.sampleRequest.create({
    data: {
      code: `SO-${String(n + 1).padStart(4, "0")}`,
      productId: product.id,
      buyerOrgId: ctx.organizationId,
      requestedById: ctx.userId,
      quantityKg: input.quantityKg,
      destinationCountry: input.destinationCountry,
      destinationAddress: input.destinationAddress,
      notes: input.notes,
      courier: estimate.courier,
      shippingEstimateUsd: estimate.totalUsd,
    },
  });
}

export async function updateSampleStatus(ctx: ToolContext, sampleId: string, status: Extract<SampleStatus, "APPROVED" | "REJECTED" | "SHIPPED">) {
  if (!isExporterCtx(ctx)) throw new ServiceError("Only the exporter can update sample dispatch status.", "FORBIDDEN");
  const sample = await prisma.sampleRequest.findFirst({ where: { id: sampleId, ...sampleScope(ctx) } });
  if (!sample) throw new ServiceError("Sample request not found.", "NOT_FOUND");
  await prisma.sampleRequest.update({ where: { id: sample.id }, data: { status } });
}

/** Buyer confirms sample arrival and submits evaluation feedback. */
export async function confirmSampleReceipt(ctx: ToolContext, input: z.infer<typeof sampleReviewInput>) {
  if (isExporterCtx(ctx)) throw new ServiceError("Only the buyer can confirm sample delivery and submit a review.", "FORBIDDEN");
  const sample = await prisma.sampleRequest.findFirst({ where: { id: input.sampleId, ...sampleScope(ctx) } });
  if (!sample) throw new ServiceError("Sample request not found.", "NOT_FOUND");
  if (sample.status !== "SHIPPED") throw new ServiceError("Samples can only be confirmed received once shipped.", "CONFLICT");

  const now = new Date();
  await prisma.sampleRequest.update({
    where: { id: sample.id },
    data: {
      status: "DELIVERED",
      deliveredAt: now,
      reviewRating: input.reviewRating,
      reviewOutcome: input.reviewOutcome,
      reviewNotes: input.reviewNotes,
      reviewedAt: now,
    },
  });
}

export function sampleSummary(s: SampleFull) {
  return `${s.code} — ${num(s.quantityKg)} kg ${s.product.name}`;
}
