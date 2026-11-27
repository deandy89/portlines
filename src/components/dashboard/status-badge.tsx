import { Badge, type BadgeTone } from "@/components/ui/badge";
import { DOCUMENT_LABELS } from "@/lib/constants";
import { titleCase } from "@/lib/utils";

const SHIPMENT: Record<string, { label: string; tone: BadgeTone }> = {
  BOOKED: { label: "Booked", tone: "gray" },
  CUSTOMS: { label: "Customs", tone: "amber" },
  IN_TRANSIT: { label: "In transit", tone: "blue" },
  DELIVERED: { label: "Delivered", tone: "green" },
};
const DOC: Record<string, { label: string; tone: BadgeTone }> = {
  MISSING: { label: "Missing", tone: "red" },
  PENDING_REVIEW: { label: "Pending review", tone: "amber" },
  APPROVED: { label: "Approved", tone: "green" },
  ISSUED: { label: "Issued", tone: "green" },
};
const ORDER: Record<string, { label: string; tone: BadgeTone }> = {
  PENDING_APPROVAL: { label: "Pending approval", tone: "amber" },
  CONFIRMED: { label: "Confirmed", tone: "blue" },
  IN_TRANSIT: { label: "In transit", tone: "blue" },
  COMPLETED: { label: "Completed", tone: "green" },
  CANCELLED: { label: "Cancelled", tone: "gray" },
};
const SAMPLE: Record<string, { label: string; tone: BadgeTone }> = {
  REQUESTED: { label: "Awaiting reply", tone: "amber" },
  APPROVED: { label: "Approved", tone: "blue" },
  SHIPPED: { label: "Shipped", tone: "blue" },
  DELIVERED: { label: "Delivered", tone: "green" },
  REJECTED: { label: "Declined", tone: "red" },
};

const MAPS = { shipment: SHIPMENT, document: DOC, order: ORDER, sample: SAMPLE } as const;

export function StatusBadge({ kind, status, className }: { kind: keyof typeof MAPS; status: string; className?: string }) {
  const m = MAPS[kind][status] ?? { label: titleCase(status), tone: "gray" as const };
  return (
    <Badge tone={m.tone} className={className}>
      {m.label}
    </Badge>
  );
}

export function docLabel(type: string) {
  return DOCUMENT_LABELS[type] ?? titleCase(type);
}
