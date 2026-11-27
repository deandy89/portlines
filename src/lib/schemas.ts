import { z } from "zod";

/**
 * Zod schemas shared by the MCP server, the in-app Trade Agent and the UI forms.
 * `.describe()` strings are surfaced to LLMs as tool-parameter documentation.
 */

export const incotermSchema = z.enum(["FOB", "CIF"]);
export const currencySchema = z.enum(["USD", "EUR"]);

export const searchCommoditiesInput = z.object({
  query: z
    .string()
    .max(100)
    .optional()
    .describe("Free-text search across product name, category, origin and SKU (e.g. 'robusta', 'copra', 'Vietnam')."),
  category: z
    .string()
    .max(60)
    .optional()
    .describe("Filter by category, e.g. 'Coffee', 'Spices', 'Coconut', 'Cocoa', 'Grains & Pulses'."),
  grade: z.string().max(60).optional().describe("Filter by grade text, e.g. 'Grade 1', 'Screen 18', 'ASTA 80'."),
  maxFobPricePerMt: z.number().positive().optional().describe("Only return products with FOB price per metric ton at or below this value."),
  minStockMt: z.number().nonnegative().optional().describe("Only return products with at least this many metric tons in stock."),
  status: z.enum(["ACTIVE", "INACTIVE", "ALL"]).optional().describe("Filter by listing status (exporters only; buyers always see active listings)."),
  limit: z.number().int().min(1).max(50).default(10).describe("Maximum number of results (1-50)."),
});

export const getShipmentStatusInput = z.object({
  orderId: z
    .string()
    .min(3)
    .describe(
      "The Order ID / order number (e.g. 'PO-24031'), the internal order id, or a shipment code (e.g. 'SHP-2048').",
    ),
});

export const updateShipmentMilestoneInput = z.object({
  orderId: z
    .string()
    .min(3)
    .describe("The Order ID / order number (e.g. 'PO-24046') or shipment code (e.g. 'SHP-2049')."),
  note: z.string().max(300).optional().describe("Optional operational note recorded on the completed milestone."),
  completedAt: z.string().datetime().optional().describe("Optional ISO 8601 completion timestamp; defaults to now."),
});

export const createProformaInvoiceInput = z.object({
  buyerOrganization: z
    .string()
    .min(2)
    .optional()
    .describe(
      "Name or ID of the buyer organization. REQUIRED when the caller is an exporter; ignored when the caller is a buyer (the buyer is the caller's own organization).",
    ),
  items: z
    .array(
      z.object({
        sku: z.string().min(2).describe("Product SKU from search_commodities, e.g. 'CF-ROB-VN-G1'."),
        quantityMt: z.number().positive().describe("Quantity in metric tons. Must meet the product MOQ and not exceed stock."),
      }),
    )
    .min(1)
    .max(20)
    .describe("Line items for the proforma invoice. All items must come from the same exporter and share a currency."),
  incoterm: incotermSchema.default("FOB").describe("Incoterm 2020 pricing basis: FOB (Free On Board) or CIF (Cost, Insurance & Freight)."),
  portOfDischarge: z.string().min(2).max(120).describe("Destination port, e.g. 'Rotterdam, NL (NLRTM)'."),
  portOfLoading: z
    .string()
    .max(120)
    .optional()
    .describe("Loading port. Defaults to the main port for the product's origin when omitted."),
  paymentTerms: z.string().max(200).optional().describe("Payment terms, e.g. '30% advance, 70% against copy of B/L'."),
  notes: z.string().max(500).optional().describe("Optional notes shown on the invoice."),
});

export const listTradeDocumentsInput = z.object({
  orderId: z
    .string()
    .optional()
    .describe("Order ID / number (e.g. 'PO-24031') to list documents for a single order. Omit to list across all orders."),
  type: z
    .enum(["PHYTOSANITARY", "CERTIFICATE_OF_ORIGIN", "BILL_OF_LADING", "PROFORMA_INVOICE", "PACKING_LIST", "COMMERCIAL_INVOICE"])
    .optional()
    .describe("Filter by document type. Compliance documents are PHYTOSANITARY, CERTIFICATE_OF_ORIGIN and BILL_OF_LADING."),
  status: z
    .enum(["MISSING", "PENDING_REVIEW", "APPROVED", "ISSUED"])
    .optional()
    .describe("Filter by document status."),
  onlyOutstanding: z.boolean().default(false).describe("If true, only return documents that are MISSING or PENDING_REVIEW."),
});

/* ---- UI form schemas ---- */

export const sampleRequestInput = z.object({
  productId: z.string().min(1),
  quantityKg: z.coerce.number().min(0.1, "Minimum 0.1 kg").max(5, "Samples are limited to 5 kg"),
  destinationCountry: z.string().min(2, "Select a destination country"),
  destinationAddress: z.string().max(300).optional(),
  notes: z.string().max(500).optional(),
});

export const productInput = z.object({
  name: z.string().min(2, "Name is required").max(120),
  category: z.string().min(2, "Category is required"),
  origin: z.string().min(2, "Origin is required"),
  grade: z.string().min(1, "Grade is required"),
  moisturePct: z.coerce.number().min(0).max(100),
  moqMt: z.coerce.number().positive("MOQ must be positive"),
  stockMt: z.coerce.number().min(0),
  currency: currencySchema,
  fobPrice: z.coerce.number().positive("FOB price must be positive"),
  cifPrice: z.coerce.number().positive("CIF price must be positive"),
  hsCode: z.string().regex(/^\d{4}(\.\d{2}){0,2}$/, "Use HS format e.g. 0901.11 or 0904.11.20"),
  packaging: z.string().min(2, "Packaging is required"),
  description: z.string().max(500).optional(),
});

export const apiKeyInput = z.object({
  name: z.string().min(2, "Give the key a name").max(60),
  scope: z.enum(["READ_ONLY", "READ_WRITE"]),
});

export const loginInput = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

export const sampleReviewInput = z.object({
  sampleId: z.string().min(1),
  reviewRating: z.coerce.number().int().min(1, "Select a rating (1-5)").max(5),
  reviewOutcome: z.enum(["MATCHES_SPEC", "MINOR_ADJUSTMENTS", "NOT_MATCHING"]),
  reviewNotes: z.string().max(600).optional(),
});

export const orderDeliveryReviewInput = z.object({
  orderId: z.string().min(1),
  deliveryCondition: z.enum(["GOOD", "ISSUES"]),
  reviewRating: z.coerce.number().int().min(1, "Select a rating (1-5)").max(5),
  reviewNotes: z.string().max(600).optional(),
});
