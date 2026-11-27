import Link from "next/link";
import { FlaskConical, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { PageHeader, EmptyState } from "@/components/dashboard/page-kit";
import { ActionButton } from "@/components/dashboard/action-button";
import { AddProductDialog } from "@/components/dashboard/add-product-dialog";
import { NewOrderDialog } from "@/components/dashboard/new-order-dialog";
import { RequestSampleDialog } from "@/components/dashboard/request-sample-dialog";
import { getNewOrderData, getSessionCtx } from "@/lib/services/page-data";
import { searchProducts } from "@/lib/services/catalog";
import { toggleProductAction } from "@/app/actions";
import { formatMoney, formatNumber } from "@/lib/utils";

export const metadata = { title: "Catalog" };
export const dynamic = "force-dynamic";

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const { q, category } = await searchParams;
  const { user, ctx } = await getSessionCtx();
  const isExporter = user.role === "EXPORTER_ADMIN";
  const [all, products, orderData] = await Promise.all([
    searchProducts(ctx, { includeInactive: true }),
    searchProducts(ctx, { query: q, category, includeInactive: true }),
    getNewOrderData(user),
  ]);
  const categories = [...new Set(all.map((p) => p.category))].sort();

  return (
    <>
      <PageHeader
        title="Commodity catalog"
        description={isExporter ? "Manage the commodities you export — specs, MOQ and FOB/CIF pricing." : "Browse available export commodities and request samples or proforma invoices."}
        actions={isExporter ? <AddProductDialog /> : undefined}
      />

      <form className="mb-5 flex flex-wrap gap-3" role="search">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-ink-faint" />
          <Input name="q" defaultValue={q} placeholder="Search by name, origin, grade or SKU…" className="pl-9" aria-label="Search catalog" />
        </div>
        <Select name="category" defaultValue={category ?? ""} className="w-48" aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
        {(q || category) && (
          <Button asChild variant="ghost">
            <Link href="/catalog">Clear</Link>
          </Button>
        )}
      </form>

      {products.length === 0 ? (
        <EmptyState title="No commodities match" body="Try a different search term or clear the filters." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-[13px]">
              <thead className="border-b border-border bg-surface-subtle text-[11px] uppercase tracking-[0.08em] text-ink-muted">
                <tr>
                  {["Commodity", "Grade", "Moisture", "MOQ", "Stock", "FOB / MT", "CIF / MT", "HS code", ""].map((h, i) => (
                    <th key={h + i} className={`px-4 py-3 font-medium ${i >= 2 && i <= 6 ? "text-right" : ""}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {products.map((p) => (
                  <tr key={p.id} className={`align-top hover:bg-surface-subtle/60 ${p.active ? "" : "opacity-55"}`}>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-ink">{p.name}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        <span className="font-mono">{p.sku}</span> · {p.origin}
                      </p>
                      <div className="mt-1.5 flex gap-1.5">
                        <Badge tone="gray">{p.category}</Badge>
                        {!p.active && <Badge tone="red">Hidden</Badge>}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-ink-soft">{p.grade}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">{p.moisturePct}% max</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">{formatNumber(p.moqMt, 1)} MT</td>
                    <td className={`px-4 py-3.5 text-right tabular-nums ${p.stockMt < p.moqMt * 2 ? "text-status-customs" : ""}`}>{formatNumber(p.stockMt, 1)} MT</td>
                    <td className="px-4 py-3.5 text-right font-medium tabular-nums text-ink">{formatMoney(p.fobPricePerMt, p.currency, true)}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-ink-soft">{formatMoney(p.cifPricePerMt, p.currency, true)}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-ink-soft">{p.hsCode}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex justify-end gap-2">
                        {isExporter ? (
                          <ActionButton variant="outline" size="sm" action={toggleProductAction.bind(null, p.id)}>
                            {p.active ? "Hide" : "Publish"}
                          </ActionButton>
                        ) : (
                          <>
                            <RequestSampleDialog
                              products={all.map((x) => ({ id: x.id, name: x.name, grade: x.grade, origin: x.origin }))}
                              defaultProductId={p.id}
                              defaultCountry={user.organization.country}
                              trigger={
                                <Button variant="outline" size="sm">
                                  <FlaskConical /> Sample
                                </Button>
                              }
                            />
                            <NewOrderDialog
                              {...orderData}
                              role={user.role}
                              defaultSku={p.sku}
                              trigger={<Button size="sm">Order</Button>}
                            />
                          </>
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
      <p className="mt-3 text-xs text-ink-muted">Prices are per metric ton (MT), ex-works quality as per specification. FOB = loading port; CIF = reference main EU port.</p>
    </>
  );
}
