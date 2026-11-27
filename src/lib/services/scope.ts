import type { Prisma } from "@prisma/client";
import type { ToolContext } from "@/lib/mcp/types";

/** Errors safe to show to end-users / LLMs. */
export class ServiceError extends Error {
  constructor(
    message: string,
    public code: "NOT_FOUND" | "FORBIDDEN" | "INVALID" | "CONFLICT" = "INVALID",
  ) {
    super(message);
    this.name = "ServiceError";
  }
}

export const isExporterCtx = (ctx: Pick<ToolContext, "role">) => ctx.role === "EXPORTER_ADMIN";

/** Exporters see their own order book; buyers see only orders placed by their organization. */
export function orderScope(ctx: ToolContext): Prisma.OrderWhereInput {
  return isExporterCtx(ctx) ? { exporterOrgId: ctx.organizationId } : { buyerOrgId: ctx.organizationId };
}

/** Exporters manage their own catalog; buyers browse every active listing. */
export function productScope(ctx: ToolContext): Prisma.ProductWhereInput {
  return isExporterCtx(ctx) ? { exporterId: ctx.organizationId } : { active: true };
}

export function sampleScope(ctx: ToolContext): Prisma.SampleRequestWhereInput {
  return isExporterCtx(ctx) ? { product: { exporterId: ctx.organizationId } } : { buyerOrgId: ctx.organizationId };
}

/** Pull "NLRTM" out of "Rotterdam, NL (NLRTM)"; fall back to a derived code. */
export function splitPort(port: string): { name: string; code: string } {
  const m = /^(.*?)\s*\(([A-Z]{5})\)\s*$/.exec(port.trim());
  if (m) return { name: m[1].replace(/,\s*[A-Z]{2}$/, "").trim(), code: m[2] };
  const name = port.split(",")[0].trim();
  return { name, code: name.replace(/[^A-Za-z]/g, "").slice(0, 5).toUpperCase().padEnd(5, "X") };
}

export function defaultLoadingPort(origin: string): string {
  const map: Record<string, string> = {
    Indonesia: "Tanjung Priok, ID (IDJKT)",
    Vietnam: "Ho Chi Minh City, VN (VNSGN)",
    India: "Cochin, IN (INCOK)",
    China: "Shanghai, CN (CNSHA)",
    Philippines: "Manila, PH (PHMNL)",
    "Sri Lanka": "Colombo, LK (LKCMB)",
    Ethiopia: "Djibouti, DJ (DJJIB)",
  };
  return map[origin] ?? "Tanjung Priok, ID (IDJKT)";
}
