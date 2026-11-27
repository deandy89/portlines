import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader, EmptyState } from "@/components/dashboard/page-kit";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { MilestoneTracker } from "@/components/dashboard/milestone-tracker";
import { ShipmentNextAction } from "@/components/dashboard/shipment-next-action";
import { ReviewSummary } from "@/components/dashboard/confirm-delivery-dialog";
import { getSessionCtx } from "@/lib/services/page-data";
import { currentMilestone, listShipments } from "@/lib/services/shipments";
import { MILESTONE_STEPS, ORDER_DELIVERY_CONDITIONS } from "@/lib/constants";
import { formatDate, formatNumber } from "@/lib/utils";

export const metadata = { title: "Shipments" };
export const dynamic = "force-dynamic";

export default async function ShipmentsPage() {
  const { user, ctx } = await getSessionCtx();
  const isExporter = user.role === "EXPORTER_ADMIN";
  const all = await listShipments(ctx);
  const active = all.filter((s) => s.status !== "DELIVERED");
  const delivered = all.filter((s) => s.status === "DELIVERED").sort((a, b) => (b.deliveredAt?.getTime() ?? 0) - (a.deliveredAt?.getTime() ?? 0));

  const card = (s: (typeof all)[number]) => {
    const next = currentMilestone(s);
    const nextLabel = next ? MILESTONE_STEPS.find((m) => m.key === next.step)?.label : null;
    const kg = s.order.items.reduce((t, i) => t + Number(i.quantityMt), 0);
    return (
      <Card key={s.id} className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-3 text-xs text-ink-muted">
              <strong className="text-[13px] font-semibold text-ink">{s.code}</strong>
              <span>{[s.containerNo, s.containerType].filter(Boolean).join(" · ") || "Container TBA"}</span>
              <StatusBadge kind="shipment" status={s.status} />
            </div>
            <p className="mt-2 text-xl font-medium tracking-tight text-ink">
              {s.originPort} <span className="mx-1.5 text-ink-faint">→</span> {s.destPort}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              {isExporter ? s.order.buyer.name : s.order.exporter.name} · {s.order.items.map((i) => i.product.name).join(", ")} · {formatNumber(kg, 1)} MT · {s.order.code}
            </p>
          </div>
          <div className="text-right text-xs text-ink-muted">
            {s.status === "DELIVERED" ? "Delivered" : "Estimated arrival"}
            <p className="mt-0.5 text-[15px] font-medium text-ink">{formatDate(s.status === "DELIVERED" ? s.deliveredAt : s.eta)}</p>
          </div>
        </div>
        <div className="mt-6">
          <MilestoneTracker milestones={s.milestones} showDates />
        </div>
        {s.order.reviewRating != null && (
          <div className="mt-4">
            <ReviewSummary
              rating={s.order.reviewRating}
              badgeLabel={ORDER_DELIVERY_CONDITIONS.find((c) => c.value === s.order.deliveryCondition)?.label ?? "Delivered"}
              badgeTone={s.order.deliveryCondition === "ISSUES" ? "amber" : "green"}
              notes={s.order.reviewNotes}
              reviewedAt={s.order.reviewedAt}
            />
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-xs text-ink-muted">
            {next ? (
              <>
                Next: <span className="font-medium text-ink-soft">{nextLabel}</span>
              </>
            ) : (
              "Delivered & reviewed by buyer"
            )}
          </p>
          <div className="flex items-center gap-3">
            <ShipmentNextAction
              shipmentId={s.id}
              orderId={s.orderId}
              orderCode={s.order.code}
              isExporter={isExporter}
              nextStep={next?.step ?? null}
              documents={s.order.documents}
              linkToOrder
            />
            <Link href={`/orders/${s.orderId}`} className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">
              Order &amp; documents <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </Card>
    );
  };

  return (
    <>
      <PageHeader title="Shipments" description="Order Confirmed → Phytosanitary & Docs Ready → Customs Clearance → Bill of Lading Issued → Goods Received & Reviewed." />
      {all.length === 0 ? (
        <EmptyState title="No shipments yet" body="Shipments are booked automatically when an order is approved." />
      ) : (
        <div className="space-y-5">
          {active.map(card)}
          {delivered.length > 0 && (
            <>
              <h2 className="pt-4 text-[13px] font-medium uppercase tracking-[0.1em] text-ink-muted">Delivered</h2>
              {delivered.slice(0, 6).map(card)}
            </>
          )}
        </div>
      )}
    </>
  );
}
