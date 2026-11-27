import { Truck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader, EmptyState } from "@/components/dashboard/page-kit";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ActionButton } from "@/components/dashboard/action-button";
import { RequestSampleDialog } from "@/components/dashboard/request-sample-dialog";
import { NewOrderDialog } from "@/components/dashboard/new-order-dialog";
import { ConfirmSampleReceiptDialog, ReviewSummary } from "@/components/dashboard/confirm-delivery-dialog";
import { getNewOrderData, getSessionCtx } from "@/lib/services/page-data";
import { listSamples } from "@/lib/services/documents-samples";
import { searchProducts } from "@/lib/services/catalog";
import { updateSampleAction } from "@/app/actions";
import { SAMPLE_REVIEW_OUTCOMES } from "@/lib/constants";
import { formatDate, formatMoney } from "@/lib/utils";

export const metadata = { title: "Sample orders" };
export const dynamic = "force-dynamic";

const OUTCOME_TONE: Record<string, "green" | "amber" | "red"> = {
  MATCHES_SPEC: "green",
  MINOR_ADJUSTMENTS: "amber",
  NOT_MATCHING: "red",
};

export default async function SamplesPage() {
  const { user, ctx } = await getSessionCtx();
  const isExporter = user.role === "EXPORTER_ADMIN";
  const [samples, products, orderData] = await Promise.all([
    listSamples(ctx),
    searchProducts(ctx, { limit: 100 }),
    getNewOrderData(user),
  ]);

  return (
    <>
      <PageHeader
        title="Sample orders"
        description={
          isExporter
            ? "Review buyer sample requests, dispatch samples via courier, and inspect buyer evaluation feedback."
            : "Request product samples, confirm delivery when received, and share quality evaluation results."
        }
        actions={
          !isExporter ? (
            <RequestSampleDialog
              products={products.map((p) => ({ id: p.id, name: p.name, grade: p.grade, origin: p.origin }))}
              defaultCountry={user.organization.country}
            />
          ) : undefined
        }
      />
      {samples.length === 0 ? (
        <EmptyState
          title="No sample orders yet"
          body={isExporter ? "Buyer requests will appear here." : "Request a sample to evaluate quality before placing an order."}
        />
      ) : (
        <div className="space-y-3">
          {samples.map((s) => (
            <Card key={s.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-3">
                    <span className="text-[13px] font-semibold text-ink">{s.code}</span>
                    <StatusBadge kind="sample" status={s.status} />
                    <span className="text-xs text-ink-muted">{formatDate(s.createdAt)}</span>
                  </div>
                  <p className="mt-2 text-[15px] font-medium text-ink">
                    {s.product.name}{" "}
                    <span className="font-normal text-ink-muted">
                      · {Number(s.quantityKg)} kg · {s.product.grade}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {isExporter ? `${s.buyerOrg.name} · requested by ${s.requestedBy.name} · ` : `${s.product.exporter.name} · `}
                    to {s.destinationCountry}
                  </p>
                  {s.notes && <p className="mt-3 rounded-lg bg-surface-subtle p-3 text-[13px] text-ink-soft">“{s.notes}”</p>}
                  {s.reviewRating != null && (
                    <div className="mt-3">
                      <ReviewSummary
                        rating={s.reviewRating}
                        badgeLabel={SAMPLE_REVIEW_OUTCOMES.find((o) => o.value === s.reviewOutcome)?.label ?? "Evaluated"}
                        badgeTone={OUTCOME_TONE[s.reviewOutcome ?? ""] ?? "green"}
                        notes={s.reviewNotes}
                        reviewedAt={s.reviewedAt}
                      />
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-end gap-3">
                  <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                    <Truck className="size-3.5" /> {s.courier} · est.{" "}
                    <span className="font-medium text-ink">{formatMoney(s.shippingEstimateUsd, "USD")}</span>
                  </p>
                  {isExporter ? (
                    <div className="flex gap-2">
                      {s.status === "REQUESTED" && (
                        <>
                          <ActionButton size="sm" variant="outline" action={updateSampleAction.bind(null, s.id, "REJECTED")}>
                            Decline
                          </ActionButton>
                          <ActionButton size="sm" action={updateSampleAction.bind(null, s.id, "APPROVED")}>
                            Approve sample
                          </ActionButton>
                        </>
                      )}
                      {s.status === "APPROVED" && (
                        <ActionButton size="sm" action={updateSampleAction.bind(null, s.id, "SHIPPED")}>
                          Mark shipped
                        </ActionButton>
                      )}
                      {s.status === "SHIPPED" && (
                        <span className="text-xs text-ink-muted">Shipped — awaiting buyer confirmation</span>
                      )}
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      {s.status === "SHIPPED" && (
                        <ConfirmSampleReceiptDialog sampleId={s.id} sampleCode={s.code} productName={s.product.name} />
                      )}
                      {s.status === "DELIVERED" && s.reviewOutcome === "MATCHES_SPEC" && (
                        <NewOrderDialog
                          {...orderData}
                          role={user.role}
                          defaultSku={s.product.sku}
                          trigger={
                            <Button size="sm" variant="soft">
                              Order bulk
                            </Button>
                          }
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
