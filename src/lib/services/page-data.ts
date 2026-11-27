import "server-only";
import { prisma } from "@/lib/prisma";
import { requireSession, sessionToolContext, type SessionUser } from "@/lib/auth";
import { searchProducts } from "@/lib/services/catalog";
import type { OrderFormProduct } from "@/components/dashboard/new-order-dialog";

/** Data the New Order dialog needs, scoped to the signed-in role. */
export async function getNewOrderData(user: SessionUser) {
  const ctx = sessionToolContext(user);
  const [rows, buyers] = await Promise.all([
    searchProducts(ctx, { limit: 100 }),
    user.role === "EXPORTER_ADMIN" ? prisma.organization.findMany({ where: { type: "BUYER" }, orderBy: { name: "asc" }, select: { name: true } }) : Promise.resolve([]),
  ]);
  const products: OrderFormProduct[] = rows.map((p) => ({
    sku: p.sku,
    name: p.name,
    grade: p.grade,
    origin: p.origin,
    currency: p.currency,
    fobPricePerMt: p.fobPricePerMt,
    cifPricePerMt: p.cifPricePerMt,
    moqMt: p.moqMt,
    stockMt: p.stockMt,
  }));
  return { products, buyers: buyers.map((b) => b.name) };
}

export async function getSessionCtx() {
  const user = await requireSession();
  return { user, ctx: sessionToolContext(user) };
}
