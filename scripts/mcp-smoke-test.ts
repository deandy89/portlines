/**
 * Smoke test for Portline's Remote MCP Server (`/api/mcp`) and PDF generator (`/api/pdf/[id]`).
 *
 * Requires the dev/prod server to be running on PORTLINE_URL (default http://localhost:3000)
 * and the database to be seeded with `npm run db:seed`.
 *
 *   npm run test:mcp
 */
import assert from "node:assert/strict";

const BASE = (process.env.PORTLINE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const READ_ONLY_KEY = process.env.PORTLINE_READ_ONLY_KEY ?? "plk_live_demo_readonly_0000000000000000";
const READ_WRITE_KEY = process.env.PORTLINE_READ_WRITE_KEY ?? "plk_live_demo_readwrite_000000000000000";

let rpcId = 1;

async function mcpCall(apiKey: string | null, method: string, params?: Record<string, unknown>) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetch(`${BASE}/api/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: rpcId++, method, params }),
  });

  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    // handle SSE-wrapped JSON if returned
    const dataLine = text
      .split("\n")
      .find((l) => l.startsWith("data:"))
      ?.slice(5)
      .trim();
    if (dataLine) json = JSON.parse(dataLine);
  }
  return { status: res.status, json, raw: text };
}

function parseToolPayload(res: { json: unknown; raw: string }) {
  const obj = res.json as {
    result?: { isError?: boolean; content?: { type: string; text: string }[] };
    error?: { code: number; message: string };
  };
  assert.ok(obj?.result, `Expected JSON-RPC result, got: ${res.raw}`);
  const text = obj.result.content?.[0]?.text ?? "";
  const idx = text.indexOf("\n\n");
  const jsonPart = idx >= 0 ? text.slice(idx + 2) : null;
  return {
    isError: !!obj.result.isError,
    text,
    data: jsonPart ? JSON.parse(jsonPart) : null,
  };
}

async function main() {
  console.log(`Testing Portline MCP server at ${BASE}/api/mcp …`);

  // 0. CORS preflight (OPTIONS)
  const preflight = await fetch(`${BASE}/api/mcp`, { method: "OPTIONS" });
  assert.equal(preflight.status, 204, "Expected 204 on OPTIONS preflight");
  assert.ok(preflight.headers.get("access-control-allow-headers")?.includes("Mcp-Session-Id"));
  console.log("✔ CORS preflight (OPTIONS) returned 204 with Mcp-Session-Id");

  // 1. Unauthenticated request must return 401
  const unauth = await mcpCall(null, "tools/list");
  assert.equal(unauth.status, 401, "Expected 401 when Authorization header is missing");
  console.log("✔ Unauthenticated request rejected (401)");

  // 2. initialize + tools/list
  const init = await mcpCall(READ_ONLY_KEY, "initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "portline-smoke-test", version: "1.0.0" },
  });
  assert.equal(init.status, 200, `initialize failed: ${init.raw}`);

  const list = await mcpCall(READ_ONLY_KEY, "tools/list");
  assert.equal(list.status, 200);
  const tools = ((list.json as { result?: { tools?: { name: string }[] } })?.result?.tools ?? []).map((t) => t.name);
  for (const expected of ["search_commodities", "get_shipment_status", "create_proforma_invoice", "list_trade_documents", "update_shipment_milestone"]) {
    assert.ok(tools.includes(expected), `Missing MCP tool: ${expected}`);
  }
  console.log(`✔ tools/list returned ${tools.length} tools: ${tools.join(", ")}`);

  // 3. search_commodities
  const search = parseToolPayload(
    await mcpCall(READ_ONLY_KEY, "tools/call", {
      name: "search_commodities",
      arguments: { query: "robusta", limit: 5 },
    }),
  );
  assert.equal(search.isError, false, search.text);
  assert.ok(search.data.count >= 1, "Expected at least 1 robusta product");
  console.log(`✔ search_commodities returned ${search.data.count} product(s)`);

  // 4. get_shipment_status
  const ship = parseToolPayload(
    await mcpCall(READ_ONLY_KEY, "tools/call", {
      name: "get_shipment_status",
      arguments: { orderId: "SHP-2048" },
    }),
  );
  assert.equal(ship.isError, false, ship.text);
  assert.equal(ship.data.shipmentCode, "SHP-2048");
  assert.equal(ship.data.milestones.length, 5);
  console.log(`✔ get_shipment_status returned ${ship.data.shipmentCode} (${ship.data.milestones.length} milestones)`);

  // 5. list_trade_documents
  const docs = parseToolPayload(
    await mcpCall(READ_ONLY_KEY, "tools/call", {
      name: "list_trade_documents",
      arguments: { onlyOutstanding: true },
    }),
  );
  assert.equal(docs.isError, false, docs.text);
  assert.ok(docs.data.count >= 1, "Expected at least 1 outstanding document");
  console.log(`✔ list_trade_documents returned ${docs.data.count} outstanding document(s)`);

  // 6. READ_ONLY key must be DENIED on create_proforma_invoice
  const denied = parseToolPayload(
    await mcpCall(READ_ONLY_KEY, "tools/call", {
      name: "create_proforma_invoice",
      arguments: {
        buyerOrganization: "Atlas Imports",
        items: [{ sku: "CF-ROB-VN-S18", quantityMt: 19.2 }],
        incoterm: "CIF",
        portOfDischarge: "Hamburg, DE (DEHAM)",
      },
    }),
  );
  assert.equal(denied.isError, true, "READ_ONLY key must not be allowed to draft invoices");
  assert.match(denied.text, /READ_WRITE/i);
  console.log("✔ READ_ONLY scope enforcement blocked create_proforma_invoice");

  // 7. READ_WRITE key creates proforma invoice + returns working PDF URLs
  const created = parseToolPayload(
    await mcpCall(READ_WRITE_KEY, "tools/call", {
      name: "create_proforma_invoice",
      arguments: {
        buyerOrganization: "Atlas Imports",
        items: [{ sku: "CF-ROB-VN-S18", quantityMt: 19.2 }],
        incoterm: "CIF",
        portOfDischarge: "Hamburg, DE (DEHAM)",
      },
    }),
  );
  assert.equal(created.isError, false, created.text);
  assert.ok(created.data.orderCode?.startsWith("PO-"), "Expected orderCode PO-xxxxx");
  assert.ok(created.data.proformaPdfUrl, "Expected signed proformaPdfUrl");
  assert.ok(created.data.packingListPdfUrl, "Expected signed packingListPdfUrl");
  console.log(`✔ create_proforma_invoice created ${created.data.orderCode}`);

  // 8. Verify signed PDF downloads work and start with %PDF
  for (const [label, url] of [
    ["Proforma Invoice PDF", created.data.proformaPdfUrl as string],
    ["Packing List PDF", created.data.packingListPdfUrl as string],
  ]) {
    const pdfRes = await fetch(url);
    assert.equal(pdfRes.status, 200, `${label} returned ${pdfRes.status}`);
    assert.equal(pdfRes.headers.get("content-type"), "application/pdf");
    const buf = Buffer.from(await pdfRes.arrayBuffer());
    assert.ok(buf.subarray(0, 4).toString("utf8") === "%PDF", `${label} is not valid PDF bytes`);
    console.log(`✔ ${label} streamed (${buf.length} bytes)`);
  }

  // 9. READ_ONLY key must be DENIED on update_shipment_milestone
  const deniedMilestone = parseToolPayload(
    await mcpCall(READ_ONLY_KEY, "tools/call", {
      name: "update_shipment_milestone",
      arguments: { orderId: "PO-24046", note: "PEB customs cleared" },
    }),
  );
  assert.equal(deniedMilestone.isError, true, "READ_ONLY key must not be allowed to update milestones");
  assert.match(deniedMilestone.text, /READ_WRITE/i);
  console.log("✔ READ_ONLY scope enforcement blocked update_shipment_milestone");

  // 10. READ_WRITE key advances CUSTOMS_CLEARANCE on PO-24046 (SHP-2049)
  const updatedMilestone = parseToolPayload(
    await mcpCall(READ_WRITE_KEY, "tools/call", {
      name: "update_shipment_milestone",
      arguments: { orderId: "PO-24046", note: "PEB customs cleared via MCP" },
    }),
  );
  assert.equal(updatedMilestone.isError, false, updatedMilestone.text);
  assert.equal(updatedMilestone.data.completedStep, "CUSTOMS_CLEARANCE");
  assert.equal(updatedMilestone.data.nextStep, "BILL_OF_LADING_ISSUED");
  console.log(`✔ update_shipment_milestone completed ${updatedMilestone.data.completedStep} -> ${updatedMilestone.data.nextStep}`);

  console.log("\nAll MCP & PDF smoke tests passed.");
}

main().catch((err) => {
  console.error("\nSmoke test failed:", err);
  process.exit(1);
});
