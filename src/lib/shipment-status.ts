import type { ShipmentStatus } from "@prisma/client";

/**
 * Shipment status is always derived from milestone progress so the tracker and status chip never disagree.
 *  0: ORDER_CONFIRMED       (done at approval)
 *  1: DOCS_READY            (pending → BOOKED)
 *  2: CUSTOMS_CLEARANCE     (pending → CUSTOMS)
 *  3: BILL_OF_LADING_ISSUED (pending → CUSTOMS)
 *  4: GOODS_RECEIVED        (pending → IN_TRANSIT; done or deliveredAt → DELIVERED)
 */
export function deriveShipmentStatus(
  milestones: { position: number; completedAt: Date | null }[],
  deliveredAt?: Date | null,
): ShipmentStatus {
  if (deliveredAt) return "DELIVERED";
  const current = [...milestones].sort((a, b) => a.position - b.position).find((m) => !m.completedAt);
  if (!current) return "DELIVERED";
  if (current.position <= 1) return "BOOKED";
  if (current.position <= 3) return "CUSTOMS";
  return "IN_TRANSIT";
}
