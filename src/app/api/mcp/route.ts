import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { verifyMcpBearer } from "@/lib/mcp/auth";
import { createPortlineMcpServer } from "@/lib/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

function withCors(res: Response) {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

function authError(status: 401 | 403, message: string) {
  return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: status === 401 ? -32001 : -32003, message }, id: null }), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...(status === 401 ? { "WWW-Authenticate": 'Bearer realm="portline-mcp"' } : {}),
      ...CORS,
    },
  });
}

/**
 * Remote MCP server (Streamable HTTP, stateless).
 * Auth: `Authorization: Bearer plk_live_...` — keys are created in Dashboard → AI & MCP.
 * Returns 401 for missing/invalid keys, 403 for revoked/expired keys.
 */
async function handle(req: Request): Promise<Response> {
  const auth = await verifyMcpBearer(req.headers.get("authorization"));
  if (!auth.ok) return authError(auth.status, auth.message);

  const server = createPortlineMcpServer(auth.ctx);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return withCors(await transport.handleRequest(req));
  } catch (e) {
    console.error("[mcp] request failed", e);
    return withCors(
      new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }),
    );
  }
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
export { handle as GET, handle as POST, handle as DELETE };
