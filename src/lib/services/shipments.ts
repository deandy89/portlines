import "server-only";
import type { Prisma } from "@prisma/client";
import type { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { ToolContext } from "@/lib/mcp/types";
import { MILESTONE_STEPS } from "@/lib/constants";
import type { orderDeliveryReviewInput } from "@/lib/schemas";
import { ServiceError, isExporterCtx, orderScope } from "./scope";
import { deriveShipmentStatus } from "@/lib/shipment-status";

/** Recompute and persist the derived shipment + order status after any milestone change. */
export async function syncShipmentStatus(shipmentId: string) {
  const s = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: { milestones: true, order: { select: { id: true, status: true } } },
  });
  if (!s) return;
  const status = deriveShipmentStatus(s.milestones, s.deliveredAt);
  const ops: Prisma.PrismaPromise<unknown>[] = [];
  if (status !== s.status) {
    ops.push(prisma.shipment.update({ where: { id: s.id }, data: { status } }));
  }
  if (status === "IN_TRANSIT" && s.order.status === "CONFIRMED") {
    ops.push(prisma.order.update({ where: { id: s.orderId }, data: { status: "IN_TRANSIT" } }));
  }
  if (ops.length) await prisma.$transaction(ops);
}

export const shipmentInclude = {
  order: { include: { exporter: true, buyer: true, items: { include: { product: true } }, documents: true } },
  milestones: { orderBy: { position: "asc" } },
} satisfies Prisma.ShipmentInclude;

/** Checks whether the pre-customs compliance documents are missing, awaiting buyer approval, or cleared. */
export function docsReadyState(docs: { type: string; status: string }[]): "MISSING" | "AWAITING_BUYER" | "READY" {
  const required = docs.filter((d) => d.type === "PHYTOSANITARY" || d.type === "CERTIFICATE_OF_ORIGIN");
  if (required.length < 2 || required.some((d) => d.status === "MISSING")) return "MISSING";
  if (required.some((d) => d.status === "PENDING_REVIEW")) return "AWAITING_BUYER";
  return "READY";
}

/** Checks whether the Bill of Lading is missing, awaiting buyer approval, or cleared. */
export function bolReadyState(docs: { type: string; status: string }[]): "MISSING" | "AWAITING_BUYER" | "READY" {
  const bol = docs.find((d) => d.type === "BILL_OF_LADING");
  if (!bol || bol.status === "MISSING") return "MISSING";
  if (bol.status === "PENDING_REVIEW") return "AWAITING_BUYER";
  return "READY";
}

export type ShipmentFull = Prisma.ShipmentGetPayload<{ include: typeof shipmentInclude }>;

export function currentMilestone(s: Pick<ShipmentFull, "milestones">) {
  return s.milestones.find((m) => !m.completedAt) ?? null;
}

export function milestoneProgress(s: Pick<ShipmentFull, "milestones">) {
  const done = s.milestones.filter((m) => m.completedAt).length;
  return { done, total: s.milestones.length };
}

/** Look up by order code/id or shipment code. Visibility-scoped. */
export async function findVisibleShipment(ctx: ToolContext, ref: string) {
  const r = ref.trim();
  return prisma.shipment.findFirst({
    where: {
      order: orderScope(ctx),
      OR: [
        { id: r },
        { code: { equals: r, mode: "insensitive" } },
        { order: { OR: [{ id: r }, { code: { equals: r, mode: "insensitive" } }] } },
      ],
    },
    include: shipmentInclude,
  });
}

export async function listShipments(ctx: ToolContext) {
  return prisma.shipment.findMany({
    where: { order: orderScope(ctx) },
    include: shipmentInclude,
    orderBy: [{ eta: "asc" }],
  });
}

/** Exporter advances manual operational steps (e.g. Customs Clearance). Document & receipt steps are automatic. */
export async function advanceMilestone(ctx: ToolContext, shipmentRef: string, opts?: { note?: string; completedAt?: Date }) {
  if (!isExporterCtx(ctx)) throw new ServiceError("Only the exporter can update operational shipment milestones.", "FORBIDDEN");
  const shipment = await findVisibleShipment(ctx, shipmentRef);
  if (!shipment) throw new ServiceError("Shipment not found.", "NOT_FOUND");
  const next = currentMilestone(shipment);
  if (!next) throw new ServiceError("All milestones are already complete.", "CONFLICT");

  if (next.step === "DOCS_READY") {
    const state = docsReadyState(shipment.order.documents);
    throw new ServiceError(
      state === "MISSING"
        ? "Upload the Phytosanitary Certificate and Certificate of Origin first so the buyer can review and approve them."
        : "Compliance documents are awaiting buyer approval. Once approved by the buyer, this milestone completes automatically.",
      "CONFLICT",
    );
  }
  if (next.step === "BILL_OF_LADING_ISSUED") {
    const state = bolReadyState(shipment.order.documents);
    throw new ServiceError(
      state === "MISSING"
        ? "Upload the Bill of Lading first so the buyer can review and approve it."
        : "The Bill of Lading is awaiting buyer approval. Once approved by the buyer, the shipment moves to In Transit automatically.",
      "CONFLICT",
    );
  }
  if (next.step === "GOODS_RECEIVED") {
    throw new ServiceError("Only the buyer can confirm goods received and submit the delivery review.", "FORBIDDEN");
  }

  await prisma.shipmentMilestone.update({
    where: { id: next.id },
    data: { completedAt: opts?.completedAt ?? new Date(), ...(opts?.note ? { note: opts.note } : {}) },
  });
  await syncShipmentStatus(shipment.id);
  return findVisibleShipment(ctx, shipment.id);
}

/** Buyer confirms goods arrived in hand and submits a quality/delivery review, completing the transaction. */
export async function confirmOrderDelivery(ctx: ToolContext, input: z.infer<typeof orderDeliveryReviewInput>) {
  if (isExporterCtx(ctx)) throw new ServiceError("Only the buyer can confirm receipt and review delivered goods.", "FORBIDDEN");
  const shipment = await findVisibleShipment(ctx, input.orderId);
  if (!shipment) throw new ServiceError("Shipment not found.", "NOT_FOUND");
  if (shipment.status === "DELIVERED") throw new ServiceError("Delivery has already been confirmed for this order.", "CONFLICT");
  const next = currentMilestone(shipment);
  if (!next || next.step !== "GOODS_RECEIVED") {
    throw new ServiceError("Goods can only be confirmed as received once the shipment is in transit (after Bill of Lading approval).", "CONFLICT");
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.shipmentMilestone.update({
      where: { id: next.id },
      data: { completedAt: now, note: `Confirmed & reviewed by buyer (${input.reviewRating}/5)` },
    }),
    prisma.shipment.update({
      where: { id: shipment.id },
      data: { status: "DELIVERED", deliveredAt: now },
    }),
    prisma.order.update({
      where: { id: shipment.orderId },
      data: {
        status: "COMPLETED",
        deliveryCondition: input.deliveryCondition,
        reviewRating: input.reviewRating,
        reviewNotes: input.reviewNotes,
        reviewedAt: now,
      },
    }),
  ]);
}

export function milestoneLabel(step: string) {
  return MILESTONE_STEPS.find((s) => s.key === step)?.label ?? step;
}
