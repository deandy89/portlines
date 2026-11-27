import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, FileText, Upload } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/page-kit";
import { StatusBadge, docLabel } from "@/components/dashboard/status-badge";
import { MilestoneTracker } from "@/components/dashboard/milestone-tracker";
import { ActionButton } from "@/components/dashboard/action-button";
import { ShipmentNextAction } from "@/components/dashboard/shipment-next-action";
import { ReviewSummary } from "@/components/dashboard/confirm-delivery-dialog";
import { getSessionCtx } from "@/lib/services/page-data";
import { findVisibleOrder } from "@/lib/services/orders";
import { currentMilestone } from "@/lib/services/shipments";
import { approveOrderAction, cancelOrderAction, documentAction } from "@/app/actions";
import { MILESTONE_STEPS, ORDER_DELIVERY_CONDITIONS, documentPdfKind, type PdfKind } from "@/lib/constants";
import { formatDate, formatMoney, formatNumber, num } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return { title: `Order ${(await params).id.slice(0, 8)}` };
}

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, ctx } = await getSessionCtx();
  const order = await findVisibleOrder(ctx, id);
  if (!order) notFound();
  const isExporter = user.role === "EXPORTER_ADMIN";
  const s = order.shipment;
  const next = s ? currentMilestone(s) : null;
  const nextLabel = next ? MILESTONE_STEPS.find((m) => m.key === next.step)?.label : null;
  const total = order.items.reduce((sum, i) => sum + num(i.unitPrice) * num(i.quantityMt), 0);
  const pdf = (kind: PdfKind, dl = false) => `/api/pdf/${order.id}?type=${kind}${dl ? "&download=1" : ""}`;
  const uploadedDocs = [...order.documents]
    .filter((d) => d.type !== "PROFORMA_INVOICE" && d.type !== "PACKING_LIST" && d.status !== "MISSING" && documentPdfKind(d.type))
    .sort((a, b) => a.type.localeCompare(b.type));

  return (
    <>
      <Link href="/orders" className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-ink-muted hover:text-ink">
        <ArrowLeft className="size-3.5" /> All orders
      </Link>
      <PageHeader
        title={order.code}
        description={`${isExporter ? order.buyer.name : order.exporter.name} · created ${formatDate(order.createdAt)}`}
        actions={
          <>
            <StatusBadge kind="order" status={order.status} className="mr-2 !text-xs" />
            {order.status === "PENDING_APPROVAL" && (
              <>
                <ActionButton variant="outline" action={cancelOrderAction.bind(null, order.id)}>
                  Cancel order
                </ActionButton>
                {isExporter && (
                  <ActionButton action={approveOrderAction.bind(null, order.id)} pendingLabel="Approving…">
                    Approve &amp; book shipment
                  </ActionButton>
                )}
              </>
            )}
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {/* Shipment / tracker */}
          <Card>
            <CardHeader>
              <CardTitle>Milestone tracker</CardTitle>
              {s && <StatusBadge kind="shipment" status={s.status} />}
            </CardHeader>
            <div className="px-5 pb-6">
              {s ? (
                <>
                  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="text-xl font-medium tracking-tight text-ink">
                        {s.originPort} <span className="mx-1.5 text-ink-faint">→</span> {s.destPort}
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">
                        {s.code} · {s.containerNo ?? "Container TBA"} {s.containerType ? `· ${s.containerType}` : ""} {s.vessel ? `· ${s.vessel} ${s.voyage ?? ""}` : ""}
                      </p>
                    </div>
                    <div className="text-right text-xs text-ink-muted">
                      ETD {formatDate(s.etd, { month: "short", day: "2-digit" })} · ETA <span className="font-medium text-ink">{formatDate(s.eta)}</span>
                    </div>
                  </div>
                  <MilestoneTracker milestones={s.milestones} showDates />
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-subtle px-4 py-3">
                    <p className="text-[13px] text-ink-soft">
                      {next ? (
                        <>
                          Next step: <span className="font-medium text-ink">{nextLabel}</span>
                        </>
                      ) : (
                        <>Delivered &amp; completed {formatDate(s.deliveredAt)}</>
                      )}
                    </p>
                    <ShipmentNextAction
                      shipmentId={s.id}
                      orderId={order.id}
                      orderCode={order.code}
                      isExporter={isExporter}
                      nextStep={next?.step ?? null}
                      documents={order.documents}
                    />
                  </div>
                  {order.reviewRating != null && (
                    <div className="mt-4">
                      <ReviewSummary
                        rating={order.reviewRating}
                        badgeLabel={ORDER_DELIVERY_CONDITIONS.find((c) => c.value === order.deliveryCondition)?.label ?? "Delivered"}
                        badgeTone={order.deliveryCondition === "ISSUES" ? "amber" : "green"}
                        notes={order.reviewNotes}
                        reviewedAt={order.reviewedAt}
                      />
                    </div>
                  )}
                </>
              ) : (
                <p className="rounded-lg bg-surface-subtle p-6 text-center text-sm text-ink-muted">
                  {order.status === "CANCELLED" ? "This order was cancelled." : "A shipment is booked automatically once the exporter approves this order."}
                </p>
              )}
            </div>
          </Card>

          {/* Items */}
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Line items</CardTitle>
              <span className="text-xs text-ink-muted">
                {order.incoterm} · {order.currency}
              </span>
            </CardHeader>
            <div className="overflow-x-auto border-t border-border">
              <table className="w-full min-w-[640px] text-[13px]">
                <thead className="bg-surface-subtle text-[11px] uppercase tracking-[0.08em] text-ink-muted">
                  <tr>
                    <th className="px-5 py-2.5 text-left font-medium">Commodity</th>
                    <th className="px-3 py-2.5 text-left font-medium">HS code</th>
                    <th className="px-3 py-2.5 text-right font-medium">Qty</th>
                    <th className="px-3 py-2.5 text-right font-medium">Unit / MT</th>
                    <th className="px-5 py-2.5 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {order.items.map((i) => (
                    <tr key={i.id}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-ink">{i.product.name}</p>
                        <p className="text-xs text-ink-muted">
                          {i.product.grade} · {formatNumber(i.bags)} bags
                        </p>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-ink-soft">{i.product.hsCode}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatNumber(i.quantityMt, 2)} MT</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatMoney(i.unitPrice, order.currency)}</td>
                      <td className="px-5 py-3 text-right font-medium tabular-nums">{formatMoney(num(i.unitPrice) * num(i.quantityMt), order.currency)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border bg-surface-subtle">
                    <td colSpan={4} className="px-5 py-3 text-right text-ink-muted">
                      Total ({order.incoterm})
                    </td>
                    <td className="px-5 py-3 text-right text-[15px] font-semibold tabular-nums text-ink">{formatMoney(total, order.currency)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          {/* Generated docs */}
          <Card>
            <CardHeader>
              <CardTitle>Generated documents</CardTitle>
              <span className="text-xs text-ink-muted">{2 + uploadedDocs.length} PDFs</span>
            </CardHeader>
            <div className="space-y-2.5 px-5 pb-5">
              {([
                ["proforma", "Proforma Invoice"],
                ["packing-list", "Packing List"],
              ] as const).map(([kind, label]) => (
                <div key={kind} className="flex items-center gap-3 rounded-lg border border-border p-3">
                  <span className="grid size-9 place-items-center rounded-lg bg-primary-soft text-primary">
                    <FileText className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-ink">{label}</p>
                    <p className="text-[11px] text-ink-muted">PDF · HS codes &amp; {order.incoterm}</p>
                  </div>
                  <Button asChild variant="outline" size="icon" aria-label={`Preview ${label}`}>
                    <a href={pdf(kind)} target="_blank" rel="noreferrer">
                      <ExternalLink />
                    </a>
                  </Button>
                  <Button asChild size="icon" aria-label={`Download ${label}`}>
                    <a href={pdf(kind, true)}>
                      <Download />
                    </a>
                  </Button>
                </div>
              ))}
              {uploadedDocs.map((d) => {
                const kind = documentPdfKind(d.type)!;
                const label = docLabel(d.type);
                return (
                  <div key={d.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
                    <span className="grid size-9 place-items-center rounded-lg bg-primary-soft text-primary">
                      <FileText className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink">{label}</p>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span className="font-mono text-[11px] text-ink-muted">{d.referenceNo ?? "Sample PDF"}</span>
                        <StatusBadge kind="document" status={d.status} />
                      </div>
                    </div>
                    <Button asChild variant="outline" size="icon" aria-label={`Preview ${label}`}>
                      <a href={pdf(kind)} target="_blank" rel="noreferrer">
                        <ExternalLink />
                      </a>
                    </Button>
                    <Button asChild size="icon" aria-label={`Download ${label}`}>
                      <a href={pdf(kind, true)}>
                        <Download />
                      </a>
                    </Button>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Compliance docs */}
          <Card>
            <CardHeader>
              <CardTitle>Document status</CardTitle>
            </CardHeader>
            <div className="divide-y divide-border border-t border-border">
              {[...order.documents]
                .sort((a, b) => a.type.localeCompare(b.type))
                .map((d) => (
                  <div key={d.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-ink">{docLabel(d.type)}</p>
                      <p className="text-[11px] text-ink-muted">{d.referenceNo ?? (d.dueAt ? `Due ${formatDate(d.dueAt, { month: "short", day: "2-digit" })}` : "Not yet submitted")}</p>
                    </div>
                    <StatusBadge kind="document" status={d.status} />
                    {d.status === "MISSING" && isExporter && order.status !== "PENDING_APPROVAL" && order.status !== "CANCELLED" && (
                      <ActionButton size="icon" variant="outline" aria-label="Upload" action={documentAction.bind(null, d.id, "upload")}>
                        <Upload />
                      </ActionButton>
                    )}
                    {d.status === "PENDING_REVIEW" && !isExporter && (
                      <ActionButton size="sm" variant="soft" action={documentAction.bind(null, d.id, "approve")}>
                        Approve
                      </ActionButton>
                    )}
                    {d.status === "PENDING_REVIEW" && isExporter && (
                      <span className="text-[11px] text-ink-muted">Awaiting buyer</span>
                    )}
                  </div>
                ))}
            </div>
          </Card>

          {/* Parties & terms */}
          <Card>
            <CardHeader>
              <CardTitle>Trade terms</CardTitle>
            </CardHeader>
            <dl className="space-y-3 px-5 pb-5 text-[13px]">
              {[
                ["Exporter", order.exporter.name],
                ["Buyer", order.buyer.name],
                ["Incoterm", order.incoterm],
                ["Port of loading", order.portOfLoading],
                ["Port of discharge", order.portOfDischarge],
                ["Payment", order.paymentTerms],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-ink-muted">{k}</dt>
                  <dd className="text-right text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
    </>
  );
}
