import Link from "next/link";
import { ArrowRight, ChevronRight, FileText, Globe, MessageSquare, Package, Ship, Bot } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader, StatCard } from "@/components/dashboard/page-kit";
import { StatusBadge, docLabel } from "@/components/dashboard/status-badge";
import { MilestoneTracker } from "@/components/dashboard/milestone-tracker";
import { NewOrderDialog } from "@/components/dashboard/new-order-dialog";
import { getNewOrderData, getSessionCtx } from "@/lib/services/page-data";
import { listShipments } from "@/lib/services/shipments";
import { listDocuments, listSamples } from "@/lib/services/documents-samples";
import { formatDate, formatShortDate, timeAgo } from "@/lib/utils";

export const metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

function dueLabel(due: Date | null) {
  if (!due) return null;
  const days = Math.ceil((due.getTime() - Date.now()) / 86400000);
  if (days <= 0) return { text: "Due today", cls: "text-status-customs" };
  return { text: `Due in ${days}d`, cls: "text-ink-muted" };
}

export default async function OverviewPage() {
  const { user, ctx } = await getSessionCtx();
  const isExporter = user.role === "EXPORTER_ADMIN";
  const [shipments, documents, samples, orderData, audit] = await Promise.all([
    listShipments(ctx),
    listDocuments(ctx),
    listSamples(ctx),
    getNewOrderData(user),
    isExporter
      ? prisma.aiAuditLog.findMany({ where: { organizationId: ctx.organizationId }, orderBy: { createdAt: "desc" }, take: 4 })
      : prisma.aiAuditLog.findMany({ where: { organizationId: ctx.organizationId, userId: user.id }, orderBy: { createdAt: "desc" }, take: 4 }),
  ]);

  const now = Date.now();
  const active = shipments.filter((s) => s.status !== "DELIVERED");
  const onSchedule = active.filter((s) => !s.eta || s.eta.getTime() >= now).length;
  const arrivingWeek = active.filter((s) => s.eta && s.eta.getTime() - now < 7 * 86400000 && s.eta.getTime() >= now).length;
  const pendingDocs = documents.filter((d) => d.status === "MISSING" || d.status === "PENDING_REVIEW");
  const needReview = pendingDocs.filter((d) => d.status === "PENDING_REVIEW").length;
  const pendingShipments = new Set(pendingDocs.map((d) => d.orderId)).size;
  const openSamples = samples.filter((s) => ["REQUESTED", "APPROVED", "SHIPPED"].includes(s.status));
  const awaiting = openSamples.filter((s) => s.status === "REQUESTED").length;
  const delivered = shipments.filter((s) => s.status === "DELIVERED" && s.deliveredAt && s.eta);
  const onTime = delivered.filter((s) => s.deliveredAt!.getTime() <= s.eta!.getTime()).length;
  const onTimePct = delivered.length ? (onTime / delivered.length) * 100 : null;

  // Featured: in-transit shipment with the soonest ETA, else the soonest active.
  const sortedActive = [...active].sort((a, b) => (a.eta?.getTime() ?? 0) - (b.eta?.getTime() ?? 0));
  const featured = sortedActive.find((s) => s.status === "IN_TRANSIT") ?? sortedActive[0];
  const others = [...active.filter((s) => s.id !== featured?.id), ...shipments.filter((s) => s.status === "DELIVERED").sort((a, b) => (b.deliveredAt?.getTime() ?? 0) - (a.deliveredAt?.getTime() ?? 0)).slice(0, 2)]
    .sort((a, b) => (a.status === "DELIVERED" ? 1 : 0) - (b.status === "DELIVERED" ? 1 : 0) || (a.eta?.getTime() ?? 0) - (b.eta?.getTime() ?? 0))
    .slice(0, 4);
  const syncedAt = shipments.reduce<Date | null>((m, s) => (!m || s.updatedAt > m ? s.updatedAt : m), null);

  // Needs attention
  type Item = { key: string; icon: "doc" | "chat" | "order"; title: string; sub: string; action: string; href: string; meta?: { text: string; cls: string } | null; rank: number };
  const items: Item[] = [];
  for (const d of documents) {
    const code = d.order.shipment?.code ?? d.order.code;
    const route = d.order.shipment ? `${d.order.shipment.originPort} → ${d.order.shipment.destPort}` : d.order.buyer.name;
    if (d.status === "MISSING" && isExporter && d.dueAt && d.order.status !== "PENDING_APPROVAL" && d.order.status !== "CANCELLED") {
      items.push({ key: d.id, icon: "doc", title: `${docLabel(d.type)} missing`, sub: `${code} · ${route}`, action: "Upload document", href: "/documents", meta: dueLabel(d.dueAt), rank: d.dueAt.getTime() - now });
    } else if (d.status === "PENDING_REVIEW" && !isExporter) {
      items.push({ key: d.id, icon: "doc", title: `${docLabel(d.type)} to approve`, sub: `${code} · Submitted by ${d.order.exporter.name}`, action: "Review document", href: `/orders/${d.orderId}`, meta: { text: timeAgo(d.createdAt), cls: "text-ink-muted" }, rank: 1e12 + (now - d.createdAt.getTime()) });
    }
  }
  if (isExporter) {
    for (const s of samples.filter((x) => x.status === "REQUESTED")) {
      items.push({ key: s.id, icon: "chat", title: "Sample specifications requested", sub: `${s.code} · A message from ${s.requestedBy.name}`, action: "Reply to buyer", href: "/samples", meta: { text: "Unread", cls: "text-primary" }, rank: 2e12 });
    }
    for (const o of await prisma.order.findMany({ where: { exporterOrgId: ctx.organizationId, status: "PENDING_APPROVAL" }, include: { buyer: true }, orderBy: { createdAt: "desc" } })) {
      items.push({ key: o.id, icon: "order", title: "Order awaiting approval", sub: `${o.code} · ${o.buyer.name}`, action: "Review order", href: `/orders/${o.id}`, meta: { text: timeAgo(o.createdAt), cls: "text-ink-muted" }, rank: 3e12 });
    }
    for (const sh of delivered.filter((x) => x.order.deliveryCondition === "ISSUES" || (x.order.reviewRating != null && x.order.reviewRating <= 3))) {
      items.push({ key: `rev-${sh.orderId}`, icon: "order", title: "Buyer reported delivery issue", sub: `${sh.order.code} · ${sh.order.buyer.name} (${sh.order.reviewRating}/5)`, action: "Inspect review", href: `/orders/${sh.orderId}`, meta: { text: "Review", cls: "text-status-customs" }, rank: 1.5e12 });
    }
  } else {
    for (const sh of active.filter((x) => x.status === "IN_TRANSIT")) {
      items.push({ key: `rcv-${sh.id}`, icon: "order", title: "Confirm cargo received & review", sub: `${sh.code} · ${sh.originPort} → ${sh.destPort}`, action: "Confirm receipt", href: `/orders/${sh.orderId}`, meta: { text: "In transit", cls: "text-primary" }, rank: 1.5e12 });
    }
    for (const s of samples.filter((x) => x.status === "SHIPPED")) {
      items.push({ key: `srcv-${s.id}`, icon: "chat", title: "Confirm sample received & review", sub: `${s.code} · ${s.product.name}`, action: "Confirm & review", href: "/samples", meta: { text: "Shipped", cls: "text-primary" }, rank: 2e12 });
    }
  }
  items.sort((a, b) => a.rank - b.rank);

  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const monthEnd = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0);

  return (
    <>
      <PageHeader
        title="Trade overview"
        description="Your documents, shipments, and partners. In sync."
        actions={
          <>
            <span className="hidden items-center gap-2 rounded-md border border-input bg-white px-3 py-2 text-[13px] text-ink-soft sm:inline-flex">
              {formatShortDate(monthStart)} – {formatDate(monthEnd, { day: "numeric", year: "numeric" })}
            </span>
            <NewOrderDialog {...orderData} role={user.role} />
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active shipments" icon={Ship} value={String(active.length)} side={`${onSchedule} on schedule`} sideTone="muted" foot={`${arrivingWeek} arriving this week`} />
        <StatCard label="Documents pending" icon={FileText} value={String(pendingDocs.length).padStart(2, "0")} side={needReview ? (isExporter ? `${needReview} awaiting buyer` : `${needReview} need your review`) : undefined} sideTone="amber" foot={`Across ${pendingShipments} order${pendingShipments === 1 ? "" : "s"}`} />
        <StatCard label="Open sample orders" icon={Package} value={String(openSamples.length)} side={`${awaiting} awaiting a reply`} sideTone="muted" foot="Keep conversations moving" />
        <StatCard label="On-time delivery" icon={Globe} value={onTimePct === null ? "—" : `${onTimePct.toFixed(1)}%`} foot={`Based on ${delivered.length} deliveries`} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_340px]">
        {/* Shipment tracking */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              Shipment tracking
              <span className="inline-flex items-center gap-1 text-[11px] font-normal text-status-delivered">
                <span className="size-1.5 rounded-full bg-status-delivered" /> Live
              </span>
            </CardTitle>
            <Link href="/shipments" className="inline-flex items-center gap-1 text-[13px] text-ink-soft hover:text-primary">
              All shipments <ArrowRight className="size-3.5" />
            </Link>
          </CardHeader>
          <div className="px-5 pb-4">
            {featured ? (
              <Link href={`/orders/${featured.orderId}`} className="block rounded-lg bg-surface-subtle p-5 ring-1 ring-primary/5 transition hover:ring-primary/20">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                  <span className="flex items-center gap-3">
                    <Ship className="size-4 text-primary" />
                    <strong className="font-semibold text-ink">{featured.code}</strong>
                    <span>{[featured.containerNo, featured.containerType?.replace("20' GP", "20' GP")].filter(Boolean).join(" · ") || "Container TBA"}</span>
                  </span>
                  <StatusBadge kind="shipment" status={featured.status} />
                </div>
                <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[26px] font-medium tracking-tight text-ink">
                      {featured.originPort} <span className="mx-2 text-ink-faint">→</span> {featured.destPort}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {featured.originCode.slice(0, 2)} {featured.originCode.slice(2)} → {featured.destCode.slice(0, 2)} {featured.destCode.slice(2)}
                    </p>
                  </div>
                  <div className="text-right text-xs text-ink-muted">
                    Estimated arrival
                    <p className="mt-0.5 text-[15px] font-medium text-ink">{formatDate(featured.eta, { month: "short", day: "2-digit", year: "numeric" })}</p>
                  </div>
                </div>
                <div className="mt-7 px-2">
                  <MilestoneTracker milestones={featured.milestones} compact />
                </div>
              </Link>
            ) : (
              <p className="rounded-lg bg-surface-subtle p-8 text-center text-sm text-ink-muted">No active shipments yet.</p>
            )}
          </div>
          <div className="divide-y divide-border border-t border-border">
            {others.map((s) => (
              <Link key={s.id} href={`/orders/${s.orderId}`} className="flex items-center gap-4 px-5 py-3.5 text-[13px] hover:bg-surface-subtle">
                <span className="w-20 font-medium text-ink">{s.code}</span>
                <span className="min-w-0 flex-1 truncate text-ink-muted">
                  {s.originPort} → {s.destPort}
                </span>
                <StatusBadge kind="shipment" status={s.status} />
                <span className="w-14 text-right text-ink-muted">{formatShortDate(s.status === "DELIVERED" ? s.deliveredAt : s.eta)}</span>
                <ChevronRight className="size-4 text-ink-faint" />
              </Link>
            ))}
          </div>
          <p className="border-t border-border px-5 py-3 text-[11px] text-ink-muted">{syncedAt ? `Tracking data updated ${timeAgo(syncedAt)}` : "No tracking data yet"}</p>
        </Card>

        {/* Needs attention */}
        <Card id="attention" className="self-start">
          <CardHeader>
            <CardTitle>Needs attention</CardTitle>
            <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-ink-muted">{String(items.length).padStart(2, "0")}</span>
          </CardHeader>
          <div className="divide-y divide-border">
            {items.slice(0, 5).map((it) => (
              <div key={it.key} className="flex gap-3 px-5 py-4">
                <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${it.icon === "chat" ? "bg-primary-soft text-primary" : it.icon === "order" ? "bg-status-delivered-bg text-status-delivered" : "bg-status-customs-bg text-status-customs"}`}>
                  {it.icon === "chat" ? <MessageSquare className="size-4" /> : <FileText className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-ink">{it.title}</p>
                  <p className="mt-0.5 truncate text-[11px] text-ink-muted">{it.sub}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <Link href={it.href} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                      {it.action} <ArrowRight className="size-3" />
                    </Link>
                    {it.meta && <span className={`text-[11px] ${it.meta.cls}`}>{it.meta.text}</span>}
                  </div>
                </div>
              </div>
            ))}
            {items.length === 0 && <p className="px-5 py-8 text-center text-sm text-ink-muted">You&apos;re all caught up.</p>}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Sample orders</CardTitle>
            <Link href="/samples" className="inline-flex items-center gap-1 text-[13px] text-ink-soft hover:text-primary">
              View all <ArrowRight className="size-3.5" />
            </Link>
          </CardHeader>
          <div className="divide-y divide-border border-t border-border">
            {samples.slice(0, 4).map((s) => (
              <div key={s.id} className="flex items-center gap-4 px-5 py-3 text-[13px]">
                <span className="w-16 font-medium text-ink">{s.code}</span>
                <span className="min-w-0 flex-1 truncate text-ink-muted">
                  {s.product.name} · {Number(s.quantityKg)} kg {isExporter ? `· ${s.buyerOrg.name}` : ""}
                </span>
                <StatusBadge kind="sample" status={s.status} />
              </div>
            ))}
            {samples.length === 0 && <p className="px-5 py-8 text-center text-sm text-ink-muted">No sample orders yet.</p>}
          </div>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot className="size-4 text-primary" /> AI activity
            </CardTitle>
            <Link href="/integrations" className="inline-flex items-center gap-1 text-[13px] text-ink-soft hover:text-primary">
              AI &amp; MCP <ArrowRight className="size-3.5" />
            </Link>
          </CardHeader>
          <div className="divide-y divide-border border-t border-border">
            {audit.map((a) => (
              <div key={a.id} className="flex items-center gap-3 px-5 py-3 text-[13px]">
                <code className="rounded bg-secondary px-1.5 py-0.5 text-[11px] text-ink-soft">{a.toolName}</code>
                <span className="min-w-0 flex-1 truncate text-ink-muted">{a.outputSummary}</span>
                <span className="text-[11px] text-ink-faint">{timeAgo(a.createdAt)}</span>
              </div>
            ))}
            {audit.length === 0 && (
              <div className="px-5 py-8 text-center text-sm text-ink-muted">
                No AI actions yet. <Button asChild variant="link" size="sm"><Link href="/integrations">Connect an AI client</Link></Button>
              </div>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
