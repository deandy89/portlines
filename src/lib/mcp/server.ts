import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { portlineTools, executeTool, ToolExecutionError, type ToolResult } from "./tools";
import type { ToolContext } from "./types";

export const MCP_SERVER_INFO = { name: "portline", version: "1.0.0" } as const;

const INSTRUCTIONS = [
  "Portline is a B2B export management platform for agricultural commodities (green coffee, copra, spices).",
  "Start with search_commodities to discover SKUs and prices, then create_proforma_invoice (needs a READ_WRITE key) to draft an order.",
  "Use get_shipment_status for container/milestone tracking, list_trade_documents for compliance paperwork, and update_shipment_milestone (needs READ_WRITE) to advance operational steps like Customs Clearance.",
  "All prices are per metric ton (MT). Every call is recorded in the account's AI Action Audit Log.",
].join(" ");

function formatResult(result: ToolResult): CallToolResult {
  return {
    content: [{ type: "text", text: `${result.summary}\n\n${JSON.stringify(result.data, null, 2)}` }],
  };
}

/** Build a fresh MCP server bound to the authenticated caller. Tools come from the shared registry. */
export function createPortlineMcpServer(ctx: ToolContext) {
  const server = new McpServer(MCP_SERVER_INFO, { instructions: INSTRUCTIONS });

  for (const tool of portlineTools) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema.shape,
        annotations: {
          readOnlyHint: tool.readOnly,
          destructiveHint: false,
          idempotentHint: tool.readOnly,
          openWorldHint: false,
        },
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (async (args: unknown): Promise<CallToolResult> => {
        try {
          return formatResult(await executeTool(tool, ctx, args));
        } catch (e) {
          const message = e instanceof ToolExecutionError ? e.message : "Unexpected error.";
          return { isError: true, content: [{ type: "text", text: message }] };
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      }) as any,
    );
  }
  return server;
}
