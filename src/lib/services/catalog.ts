import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ToolContext } from "@/lib/mcp/types";
import { num } from "@/lib/utils";
import { productInput } from "@/lib/schemas";
import { ServiceError, productScope, isExporterCtx } from "./scope";
import type { z } from "zod";

export async function searchProducts(
  ctx: ToolContext,
  f: {
    query?: string;
    category?: string;
    grade?: string;
    maxFobPricePerMt?: number;
    minStockMt?: number;
    status?: "ACTIVE" | "INACTIVE" | "ALL";
    limit?: number;
    includeInactive?: boolean;
  },
) {
  const where: Prisma.ProductWhereInput = { AND: [productScope(ctx)] };
  const and = where.AND as Prisma.ProductWhereInput[];
  if (isExporterCtx(ctx)) {
    if (f.status === "ACTIVE") and[0] = { exporterId: ctx.organizationId, active: true };
    else if (f.status === "INACTIVE") and[0] = { exporterId: ctx.organizationId, active: false };
    else if (f.includeInactive || f.status === "ALL") and[0] = { exporterId: ctx.organizationId };
  }
  if (f.query) {
    const q = f.query.trim();
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { category: { contains: q, mode: "insensitive" } },
        { origin: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
        { grade: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  if (f.category) and.push({ category: { contains: f.category, mode: "insensitive" } });
  if (f.grade) and.push({ grade: { contains: f.grade, mode: "insensitive" } });
  if (f.maxFobPricePerMt) and.push({ fobPrice: { lte: f.maxFobPricePerMt } });
  if (f.minStockMt) and.push({ stockMt: { gte: f.minStockMt } });

  const rows = await prisma.product.findMany({
    where,
    orderBy: [{ category: "asc" }, { name: "asc" }],
    take: f.limit ?? 50,
    include: { exporter: { select: { name: true, country: true } } },
  });

  return rows.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    category: p.category,
    origin: p.origin,
    grade: p.grade,
    moisturePct: num(p.moisturePct),
    moqMt: num(p.moqMt),
    stockMt: num(p.stockMt),
    currency: p.currency,
    fobPricePerMt: num(p.fobPrice),
    cifPricePerMt: num(p.cifPrice),
    hsCode: p.hsCode,
    packaging: p.packaging,
    description: p.description,
    active: p.active,
    exporter: p.exporter.name,
    exporterCountry: p.exporter.country,
  }));
}

export type CatalogProduct = Awaited<ReturnType<typeof searchProducts>>[number];

export async function createProduct(ctx: ToolContext, input: z.infer<typeof productInput>) {
  if (!isExporterCtx(ctx)) throw new ServiceError("Only exporters can list products.", "FORBIDDEN");
  const prefix = input.category.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "PR";
  const suffix = input.name
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Za-z0-9]/g, "").slice(0, 3).toUpperCase())
    .filter(Boolean)
    .slice(0, 2)
    .join("-");
  const country = input.origin.slice(0, 2).toUpperCase();
  let sku = `${prefix}-${suffix}-${country}`;
  if (await prisma.product.findUnique({ where: { sku } })) sku = `${sku}-${Date.now().toString(36).slice(-3).toUpperCase()}`;
  return prisma.product.create({
    data: { ...input, sku, exporterId: ctx.organizationId },
  });
}
