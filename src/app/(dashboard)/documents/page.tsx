import Link from "next/link";
import { ExternalLink, Upload } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { documentPdfKind } from "@/lib/constants";
import { cn, formatDate } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/dashboard/page-kit";
import { StatusBadge, docLabel } from "@/components/dashboard/status-badge";
import { ActionButton } from "@/components/dashboard/action-button";
import { getSessionCtx } from "@/lib/services/page-data";
import { listDocuments } from "@/lib/services/documents-samples";
import { documentAction } from "@/app/actions";

export const metadata = { title: "Documents" };
export const dynamic = "force-dynamic";

const FILTERS = [
  ["", "All"],
  ["outstanding", "Outstanding"],
  ["MISSING", "Missing"],
  ["PENDING_REVIEW", "Pending review"],
  ["ISSUED", "Issued"],
] as const;

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f = "" } = await searchParams;
  const { user, ctx } = await getSessionCtx();
  const isExporter = user.role === "EXPORTER_ADMIN";
  const docs = await listDocuments(ctx, {
    onlyOutstanding: f === "outstanding",
    status: ["MISSING", "PENDING_REVIEW", "APPROVED", "ISSUED"].includes(f) ? (f as "MISSING") : undefined,
  });
  const outstanding = (await listDocuments(ctx, { onlyOutstanding: true })).length;

  return (
    <>
      <PageHeader title="Documents" description={`${outstanding} document${outstanding === 1 ? "" : "s"} outstanding across your orders.`} />
      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Filter documents">
        {FILTERS.map(([v, label]) => (
          <Link
            key={v}
            href={v ? `/documents?f=${v}` : "/documents"}
            role="tab"
            aria-selected={f === v}
            className={cn("rounded-full border px-3.5 py-1.5 text-[13px] transition", f === v ? "border-primary bg-primary-soft font-medium text-primary" : "border-input bg-white text-ink-soft hover:bg-secondary")}
          >
            {label}
          </Link>
        ))}
      </div>
      {docs.length === 0 ? (
        <EmptyState title="Nothing here" body="No documents match this filter." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead className="border-b border-border bg-surface-subtle text-[11px] uppercase tracking-[0.08em] text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Document</th>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">{isExporter ? "Buyer" : "Exporter"}</th>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Due / issued</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {docs.map((d) => (
                  <tr key={d.id} className="hover:bg-surface-subtle/60">
                    <td className="px-4 py-3 font-medium text-ink">{docLabel(d.type)}</td>
                    <td className="px-4 py-3">
                      <Link href={`/orders/${d.orderId}`} className="text-ink-soft hover:text-primary">
                        {d.order.code}
                      </Link>
                      {d.order.shipment && <span className="ml-2 text-xs text-ink-faint">{d.order.shipment.code}</span>}
                    </td>
                    <td className="px-4 py-3 text-ink-soft">{isExporter ? d.order.buyer.name : d.order.exporter.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted">{d.referenceNo ?? "—"}</td>
                    <td className="px-4 py-3 text-ink-muted">
                      {d.issuedAt ? formatDate(d.issuedAt) : d.dueAt ? <span className={d.dueAt.getTime() < Date.now() + 86400000 && d.status === "MISSING" ? "text-status-customs" : ""}>Due {formatDate(d.dueAt, { month: "short", day: "2-digit" })}</span> : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge kind="document" status={d.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        {d.status !== "MISSING" && documentPdfKind(d.type) && (
                          <Button asChild size="sm" variant="ghost" aria-label={`Preview ${docLabel(d.type)}`}>
                            <a href={`/api/pdf/${d.orderId}?type=${documentPdfKind(d.type)}`} target="_blank" rel="noreferrer">
                              <ExternalLink /> PDF
                            </a>
                          </Button>
                        )}
                        {d.status === "MISSING" && isExporter && (
                          d.order.status === "PENDING_APPROVAL" || d.order.status === "CANCELLED" ? (
                            <span className="text-xs text-ink-muted">Approve order first</span>
                          ) : (
                            <ActionButton size="sm" variant="outline" action={documentAction.bind(null, d.id, "upload")}>
                              <Upload /> Upload
                            </ActionButton>
                          )
                        )}
                        {d.status === "PENDING_REVIEW" && !isExporter && (
                          <ActionButton size="sm" variant="soft" action={documentAction.bind(null, d.id, "approve")}>
                            Approve
                          </ActionButton>
                        )}
                        {d.status === "PENDING_REVIEW" && isExporter && (
                          <span className="text-xs text-ink-muted">Awaiting buyer</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
