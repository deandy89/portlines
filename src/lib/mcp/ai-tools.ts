import "server-only";
import { tool, type ToolSet } from "ai";
import { portlineTools, executeTool, ToolExecutionError } from "./tools";
import type { ToolContext } from "./types";

/**
 * Adapts the SAME tool registry that powers the MCP server into Vercel AI SDK tools,
 * so the in-app Trade Agent and external MCP clients behave identically.
 */
export function buildAiTools(ctx: ToolContext): ToolSet {
  const entries = portlineTools.map((t) => [
    t.name,
    tool({
      description: t.description,
      inputSchema: t.inputSchema,
      execute: async (input: unknown) => {
        try {
          const r = await executeTool(t, ctx, input);
          return { ok: true as const, summary: r.summary, data: r.data };
        } catch (e) {
          return { ok: false as const, error: e instanceof ToolExecutionError ? e.message : "Unexpected error." };
        }
      },
    }),
  ]);
  return Object.fromEntries(entries) as ToolSet;
}
