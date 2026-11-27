import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { NextRequest } from "next/server";
import { getSession, sessionToolContext, verifyPdfParams, type PdfKind } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { findVisibleOrder, orderInclude, type OrderFull } from "@/lib/services/orders";
import {
  BillOfLadingDoc,
  CertificateOfOriginDoc,
  CommercialInvoiceDoc,
  PackingListDoc,
  PhytosanitaryDoc,
  ProformaInvoiceDoc,
} from "@/lib/pdf/documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PDF_RENDERERS: Record<PdfKind, { prefix: string; render: (order: OrderFull) => React.ReactElement }> = {
  proforma: { prefix: "Proforma-Invoice", render: (o) => <ProformaInvoiceDoc order={o} /> },
  "packing-list": { prefix: "Packing-List", render: (o) => <PackingListDoc order={o} /> },
  "commercial-invoice": { prefix: "Commercial-Invoice", render: (o) => <CommercialInvoiceDoc order={o} /> },
  phytosanitary: { prefix: "Phytosanitary-Certificate", render: (o) => <PhytosanitaryDoc order={o} /> },
  coo: { prefix: "Certificate-of-Origin", render: (o) => <CertificateOfOriginDoc order={o} /> },
  "bill-of-lading": { prefix: "Bill-of-Lading", render: (o) => <BillOfLadingDoc order={o} /> },
};

/**
 * GET /api/pdf/:orderId?type=proforma|packing-list|phytosanitary|coo|bill-of-lading|commercial-invoice[&download=1]
 * Auth: browser session (must be a party to the order) OR a signed link (?exp=&sig=) minted by the MCP tools.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sp = req.nextUrl.searchParams;
  const rawType = sp.get("type") ?? "proforma";
  const kind: PdfKind = rawType in PDF_RENDERERS ? (rawType as PdfKind) : "proforma";

  let order = null;
  const sig = sp.get("sig");
  const exp = Number(sp.get("exp"));
  if (sig && verifyPdfParams(id, kind, exp, sig)) {
    order = await prisma.order.findUnique({ where: { id }, include: orderInclude });
  } else {
    const user = await getSession();
    if (!user) return new Response("Unauthorized — sign in or use a valid signed link.", { status: 401 });
    order = await findVisibleOrder(sessionToolContext(user), id);
  }
  if (!order) return new Response("Order not found.", { status: 404 });

  const spec = PDF_RENDERERS[kind];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buffer = await renderToBuffer(spec.render(order) as any);
  const filename = `${spec.prefix}-${order.code}.pdf`;

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${sp.get("download") ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
