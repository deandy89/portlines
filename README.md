# Portline — AI & MCP-Enabled B2B Export Platform

**Portline** is an international B2B export management and supply-chain SaaS platform built for agricultural commodity exporters and international buyers. It unifies commodity catalogs, sample evaluation, order approvals, milestone shipment tracking, automated trade document PDFs, a built-in Trade AI Agent, and a standards-compliant **Remote Model Context Protocol (MCP) Server** in one workspace.

---

## Project Overview & Value Proposition

Cross-border commodity trade often fragments across spreadsheets, PDFs, email chains, and freight trackers. Portline keeps both sides of the transaction in sync:

- **Dual-Role B2B Workspace (`Exporter Admin` vs. `International Buyer`):** Role-scoped visibility with a one-click demo switcher on `/login` and in the workspace sidebar.
- **Commodity Catalog (`/catalog`):** Manage and browse agricultural commodities (green coffee, copra, spices, cocoa, nuts) with grade, moisture %, MOQ, live stock (MT), HS codes, and FOB/CIF pricing in `USD` or `EUR`.
- **Sample Requests & Buyer Quality Reviews (`/samples`):** Buyers request samples (`0.1–5 kg`) with instant DHL Express zone shipping estimates, confirm parcel delivery, and submit lab/cupping reviews with a shortcut to convert matching samples into bulk orders.
- **Orders & 5-Stage Shipment Tracker (`/orders`, `/shipments`):**
  1. **Order Confirmed** — Exporter approves the order, generating a shipment (`SHP-xxxx`) and issuing the Proforma Invoice & Packing List.
  2. **Phytosanitary & Docs Ready** — Exporter uploads compliance documents (`Phytosanitary Certificate`, `Certificate of Origin`); buyer reviews the generated PDFs and approves them, automatically advancing the shipment.
  3. **Customs Clearance** — Exporter completes export customs clearance.
  4. **Bill of Lading Issued** — Exporter uploads the `Bill of Lading`; buyer approves it, automatically transitioning the shipment and order to `IN_TRANSIT`.
  5. **Goods Received & Reviewed** — Buyer confirms cargo arrival and submits a delivery & quality review, marking the shipment `DELIVERED` and the order `COMPLETED`.
- **Automated Trade Document PDFs (`/api/pdf/[id]`):** Generates downloadable, international-standard PDFs via `@react-pdf/renderer` for **Proforma Invoices**, **Packing Lists**, **Commercial Invoices**, **Phytosanitary Certificates**, **Certificates of Origin**, and **Bills of Lading**—populated from live order and shipment data with HS codes and Incoterms (`FOB`/`CIF`).
- **Built-in Trade Agent & Remote MCP Server (`/api/chat`, `/api/mcp`):** External AI clients (Claude Desktop, Gemini CLI, Cursor) and the embedded browser Trade Agent share the exact same Zod-validated tools and audit trail.

---

## Architecture & MCP Integration

Portline exposes a stateless Streamable HTTP MCP endpoint at `/api/mcp` backed by the same service layer and database transactions as the web UI:

```text
  External AI Clients (Claude Desktop / Gemini / Cursor)       Built-in Browser Trade Agent
                       │                                                    │
     Authorization: Bearer plk_live_...                          Signed Session Cookie
                       ▼                                                    ▼
        ┌───────────────────────────────────┐                ┌─────────────────────────────┐
        │   MCP Auth & Scope Guard          │                │  /api/chat (Vercel AI SDK)  │
        │   (src/lib/mcp/auth.ts)           │                └──────────────┬──────────────┘
        │   • SHA-256 hashed ApiKey lookup  │                               │
        │   • 401 missing/invalid key       │                               │
        │   • 403 revoked/expired key       │                               │
        │   • READ_ONLY vs READ_WRITE scope │                               │
        └──────────────────┬────────────────┘                               │
                           ▼                                                ▼
               ┌───────────────────────┐                        ┌───────────────────────┐
               │  /api/mcp Route       │───────────────────────▶│  Shared Tool Registry │
               │  Streamable HTTP      │                        │  (src/lib/mcp/tools)  │
               └───────────────────────┘                        └───────────┬───────────┘
                                                                            │
                                         ┌──────────────────────────────────┴──────────────────┐
                                         ▼                                                     ▼
                          ┌──────────────────────────────┐                    ┌────────────────────────────┐
                          │ Shared Domain Services       │                    │ AiAuditLog (PostgreSQL)    │
                          │ Catalog / Orders / Shipments │                    │ toolName, scopeUsed,       │
                          │ Documents / Signed PDF URLs  │                    │ status, summary, apiKeyId  │
                          └──────────────┬───────────────┘                    └────────────────────────────┘
                                         ▼
                          PostgreSQL + Prisma ORM
```

### Exposed MCP Tools

| Tool | Required Scope | Description |
|---|---|---|
| `search_commodities` | `READ_ONLY` | Query available products by keyword, category, grade, max FOB price, min stock, or listing status (`ACTIVE`/`INACTIVE`/`ALL`). Returns SKU, specs, stock, and FOB/CIF pricing. |
| `get_shipment_status` | `READ_ONLY` | Retrieve the 5-stage milestone tracker, completion timestamps, container/vessel info, route, ETD, and ETA by Order ID (`PO-xxxxx`) or Shipment code (`SHP-xxxx`). |
| `list_trade_documents` | `READ_ONLY` | Check status (`MISSING`, `PENDING_REVIEW`, `APPROVED`, `ISSUED`), reference numbers, and due dates across trade & compliance documents. |
| `create_proforma_invoice` | `READ_WRITE` | Draft a new order and Proforma Invoice with MOQ, stock, currency, and Incoterm validation; returns an order summary plus signed 7-day PDF download links. |
| `update_shipment_milestone` | `READ_WRITE` | Advance the next operational shipment milestone (e.g. `CUSTOMS_CLEARANCE`) with an optional note and ISO timestamp. |

Every tool call (including validation errors and `READ_ONLY` scope denials) is recorded in `AiAuditLog` and visible under **Workspace → AI & MCP** (`/integrations`).

---

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript (Strict Mode)
- **Styling & UI:** Tailwind CSS, Radix UI primitives (Shadcn-style components), Lucide React
- **Database & ORM:** PostgreSQL (Supabase / Neon compatible) with Prisma ORM (`v6`)
- **Validation:** Zod (shared across forms, Server Actions, Vercel AI SDK tools, and MCP schemas)
- **AI & MCP:** `@modelcontextprotocol/sdk` (Web Standard Streamable HTTP), Vercel AI SDK (`ai`, `@ai-sdk/react`, `@ai-sdk/google`, `@ai-sdk/anthropic`)
- **PDF Generation:** `@react-pdf/renderer`
- **Auth & Security:** `jose` (HS256 session JWTs), `node:crypto` (`scrypt` passwords, SHA-256 API key hashing, HMAC-signed PDF URLs)

---

## Local Setup & Environment Variables

### 1. Prerequisites
- Node.js 20+ (tested on Node 24)
- PostgreSQL (Supabase, Neon, local Postgres, or the built-in `npm run db:local` helper)

### 2. Install & Configure Environment
```bash
npm install
cp .env.example .env
```

Edit `.env` with your local or hosted values:

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string used by Prisma at runtime. Default matches `npm run db:local` (`localhost:54329`). |
| `DIRECT_URL` | Direct (non-pooled) PostgreSQL URL used by `prisma db push` / migrations. |
| `AUTH_SECRET` | Random string ($\ge$ 32 chars) used to sign session cookies and expiring PDF URLs. |
| `NEXT_PUBLIC_APP_URL` | Base URL of the app (e.g. `http://localhost:3000`), used in generated PDF links and `mcp_config.json` snippets. |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Optional Gemini API key for the built-in Trade Agent (falls back to direct tool mode if unset). |
| `ANTHROPIC_API_KEY` | Optional Anthropic API key for the built-in Trade Agent (Gemini is preferred if both are set). |

### 3. Start Database, Push Schema & Seed Demo Data
If you do not have a PostgreSQL instance running, start the included zero-install local Postgres in a separate terminal:
```bash
npm run db:local
```

Then push the Prisma schema and seed realistic B2B export data:
```bash
npm run db:push
npm run db:seed
```

### 4. Run the Application
```bash
npm run dev
```

Open `http://localhost:3000` and click **Log in** or **Book a demo** for one-click role switching:
- **Exporter Admin:** `alex.morgan@northstar-trading.com` (*Northstar Trading*)
- **International Buyer:** `elena.fischer@atlas-imports.eu` (*Atlas Imports GmbH*)
- **Demo Password:** `portline-demo`

---

## Connecting AI Clients (`mcp_config.json`)

1. Sign in to Portline and open **Workspace → AI & MCP** (`/integrations`).
2. Generate an API key (`READ_ONLY` for queries/tracking, or `READ_WRITE` to draft proforma invoices and advance milestones).
3. Paste the configuration into your AI client:

### Cursor / Gemini CLI (`mcp_config.json`)
```json
{
  "mcpServers": {
    "portline": {
      "url": "http://localhost:3000/api/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_PORTLINE_MCP_KEY>"
      }
    }
  }
}
```

### Claude Desktop (`claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "portline": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "http://localhost:3000/api/mcp",
        "--header",
        "Authorization:${PORTLINE_AUTH}"
      ],
      "env": {
        "PORTLINE_AUTH": "Bearer <YOUR_PORTLINE_MCP_KEY>"
      }
    }
  }
}
```

### Verify with `curl` or Smoke Tests
```bash
# List exposed MCP tools
curl -X POST http://localhost:3000/api/mcp \
  -H "Authorization: Bearer <YOUR_PORTLINE_MCP_KEY>" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

# Run automated MCP & PDF verification against the running server
npm run test:mcp
```

---

## Deploying to Vercel

1. **Provision PostgreSQL (Neon or Supabase):**
   - Create a hosted PostgreSQL database (via Vercel Marketplace Neon/Supabase or directly).
   - Copy both the **pooled** connection string (`DATABASE_URL`) and the **direct** connection string (`DIRECT_URL`).

2. **Push the Schema & Seed Demo Data to Production DB:**
   ```bash
   DATABASE_URL="<DIRECT_URL>" DIRECT_URL="<DIRECT_URL>" npx prisma db push
   DATABASE_URL="<DIRECT_URL>" DIRECT_URL="<DIRECT_URL>" npm run db:seed
   ```

3. **Configure Environment Variables in Vercel Project Settings:**
   - `DATABASE_URL` *(Secret)* — pooled Postgres URL
   - `DIRECT_URL` *(Secret)* — direct Postgres URL
   - `AUTH_SECRET` *(Secret)* — random string ($\ge$ 32 chars, e.g. `openssl rand -base64 32`)
   - `NEXT_PUBLIC_APP_URL` *(Optional Config)* — e.g. `https://your-project.vercel.app` (falls back automatically to Vercel's `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` if unset)
   - `GOOGLE_GENERATIVE_AI_API_KEY` or `ANTHROPIC_API_KEY` *(Optional Secret)* — enables full LLM reasoning in the built-in Trade Agent

4. **Deploy:**
   - Import the GitHub repository (`deandy89/portlines`) in the Vercel Dashboard, or deploy from CLI with `npx vercel --prod`.
   - Verify the deployment via `GET https://<your-domain>/api/health` (`{"ok":true,"db":"connected"}`).
