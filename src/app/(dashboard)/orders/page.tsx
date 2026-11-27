import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { Card } from "@/components/ui/card";
import { PageHeader, EmptyState } from "@/components/dashboard/page-kit";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { NewOrderDialog } from "@/components/dashboard/new-order-dialog";
import { getNewOrderData, getSessionCtx } from "@/lib/services/page-data";
import { orderScope } from "@/lib/services/scope";
import { orderInclude } from "@/lib/services/orders";
import { formatDate, formatMoney, formatNumber, num } from "@/lib/utils";

export const metadata = { title: "Orders" };
export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const { user, ctx } = await getSessionCtx();
  const isExporter = user.role === "EXPORTER_ADMIN";
  const [orders, orderData] = await Promise.all([
    prisma.order.findMany({ where: orderScope(ctx), include: orderInclude, orderBy: { createdAt: "desc" } }),
    getNewOrderData(user),
  ]);
  const pending = orders.filter((o) => o.status === "PENDING_APPROVAL").length;

  return (
    <>
      <PageHeader
        title="Orders"
        description={pending ? `${pending} order${pending > 1 ? "s" : ""} awaiting ${isExporter ? "your approval" : "exporter approval"}.` : "Proforma invoices, confirmed orders and their shipments."}
        actions={<NewOrderDialog {...orderData} role={user.role} />}
      />
      {orders.length === 0 ? (
        <EmptyState title="No orders yet" body="Create your first order to generate a proforma invoice." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-[13px]">
              <thead className="border-b border-border bg-surface-subtle text-[11px] uppercase tracking-[0.08em] text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">{isExporter ? "Buyer" : "Exporter"}</th>
                  <th className="px-4 py-3 font-medium">Goods</th>
                  <th className="px-4 py-3 font-medium">Terms</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Shipment</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {orders.map((o) => (
                  <tr key={o.id} className="group hover:bg-surface-subtle/60">
                    <td className="px-4 py-3.5">
                      <Link href={`/orders/${o.id}`} className="font-medium text-ink hover:text-primary">
                        {o.code}
                      </Link>
                      <p className="text-xs text-ink-muted">{formatDate(o.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3.5 text-ink-soft">{isExporter ? o.buyer.name : o.exporter.name}</td>
                    <td className="px-4 py-3.5">
                      {o.items.map((i) => (
                        <p key={i.id} className="text-ink-soft">
                          {i.product.name} <span className="text-ink-muted">· {formatNumber(i.quantityMt, 1)} MT</span>
                        </p>
                      ))}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-ink-muted">
                      <p className="font-medium text-ink-soft">{o.incoterm}</p>
                      <p className="max-w-[170px] truncate">{o.portOfDischarge}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-medium tabular-nums text-ink">{formatMoney(num(o.totalAmount), o.currency, true)}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge kind="order" status={o.status} />
                    </td>
                    <td className="px-4 py-3.5">{o.shipment ? <span className="text-ink-soft">{o.shipment.code}</span> : <span className="text-ink-faint">—</span>}</td>
                    <td className="pr-3">
                      <Link href={`/orders/${o.id}`} aria-label={`Open ${o.code}`}>
                        <ChevronRight className="size-4 text-ink-faint group-hover:text-primary" />
                      </Link>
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
