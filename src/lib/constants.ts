/** Pure helpers shared by server + client. Keep free of server-only imports. */

export const DEMO_PASSWORD = "portline-demo";

export const DEMO_ACCOUNTS = {
  exporter: {
    email: "alex.morgan@northstar-trading.com",
    label: "Exporter Admin",
    org: "Northstar Trading",
    blurb: "Manage catalog, approve orders, issue documents and track shipments.",
  },
  buyer: {
    email: "elena.fischer@atlas-imports.eu",
    label: "International Buyer",
    org: "Atlas Imports GmbH",
    blurb: "Browse commodities, request samples and place orders from Europe.",
  },
} as const;

export const MILESTONE_STEPS = [
  { key: "ORDER_CONFIRMED", label: "Order Confirmed", short: "Confirmed" },
  { key: "DOCS_READY", label: "Phytosanitary & Docs Ready", short: "Docs" },
  { key: "CUSTOMS_CLEARANCE", label: "Customs Clearance", short: "Customs" },
  { key: "BILL_OF_LADING_ISSUED", label: "Bill of Lading Issued", short: "B/L" },
  { key: "GOODS_RECEIVED", label: "Goods Received & Reviewed", short: "Received" },
] as const;

export const SAMPLE_REVIEW_OUTCOMES = [
  { value: "MATCHES_SPEC", label: "Matches specification — ready for bulk order" },
  { value: "MINOR_ADJUSTMENTS", label: "Acceptable — minor adjustments needed" },
  { value: "NOT_MATCHING", label: "Does not match specification" },
] as const;

export const ORDER_DELIVERY_CONDITIONS = [
  { value: "GOOD", label: "Received in full & good condition" },
  { value: "ISSUES", label: "Received with issues or discrepancy" },
] as const;

export type MilestoneKey = (typeof MILESTONE_STEPS)[number]["key"];

export const DOCUMENT_LABELS: Record<string, string> = {
  PROFORMA_INVOICE: "Proforma Invoice",
  PACKING_LIST: "Packing List",
  COMMERCIAL_INVOICE: "Commercial Invoice",
  PHYTOSANITARY: "Phytosanitary Certificate",
  CERTIFICATE_OF_ORIGIN: "Certificate of Origin",
  BILL_OF_LADING: "Bill of Lading",
};

export const COMPLIANCE_DOC_TYPES = ["PHYTOSANITARY", "CERTIFICATE_OF_ORIGIN", "BILL_OF_LADING"] as const;

export type PdfKind = "proforma" | "packing-list" | "commercial-invoice" | "phytosanitary" | "coo" | "bill-of-lading";

export const DOC_TYPE_TO_PDF_KIND: Record<string, PdfKind> = {
  PROFORMA_INVOICE: "proforma",
  PACKING_LIST: "packing-list",
  COMMERCIAL_INVOICE: "commercial-invoice",
  PHYTOSANITARY: "phytosanitary",
  CERTIFICATE_OF_ORIGIN: "coo",
  BILL_OF_LADING: "bill-of-lading",
};

export function documentPdfKind(type: string): PdfKind | null {
  return DOC_TYPE_TO_PDF_KIND[type] ?? null;
}

export const COUNTRIES = [
  "Germany",
  "Netherlands",
  "Belgium",
  "France",
  "Italy",
  "Spain",
  "United Kingdom",
  "United States",
  "Canada",
  "Japan",
  "South Korea",
  "China",
  "India",
  "United Arab Emirates",
  "Saudi Arabia",
  "Australia",
] as const;

/** Rough courier zone pricing (USD). First 0.5 kg + per additional 0.5 kg. */
const ZONES: Record<string, { zone: string; base: number; perHalfKg: number; days: string }> = {
  Singapore: { zone: "Asia 1", base: 28, perHalfKg: 6, days: "2-4" },
  Japan: { zone: "Asia 2", base: 34, perHalfKg: 8, days: "3-5" },
  "South Korea": { zone: "Asia 2", base: 34, perHalfKg: 8, days: "3-5" },
  China: { zone: "Asia 2", base: 33, perHalfKg: 8, days: "3-5" },
  India: { zone: "Asia 2", base: 36, perHalfKg: 9, days: "3-6" },
  "United Arab Emirates": { zone: "Middle East", base: 42, perHalfKg: 11, days: "3-5" },
  "Saudi Arabia": { zone: "Middle East", base: 44, perHalfKg: 11, days: "3-6" },
  Australia: { zone: "Oceania", base: 40, perHalfKg: 10, days: "3-5" },
  Germany: { zone: "Europe 1", base: 48, perHalfKg: 12, days: "3-5" },
  Netherlands: { zone: "Europe 1", base: 48, perHalfKg: 12, days: "3-5" },
  Belgium: { zone: "Europe 1", base: 48, perHalfKg: 12, days: "3-5" },
  France: { zone: "Europe 1", base: 49, perHalfKg: 12, days: "3-5" },
  Italy: { zone: "Europe 1", base: 49, perHalfKg: 12, days: "3-5" },
  Spain: { zone: "Europe 2", base: 52, perHalfKg: 13, days: "4-6" },
  "United Kingdom": { zone: "Europe 2", base: 52, perHalfKg: 13, days: "3-5" },
  "United States": { zone: "Americas", base: 58, perHalfKg: 15, days: "4-6" },
  Canada: { zone: "Americas", base: 60, perHalfKg: 15, days: "4-7" },
};

export function estimateSampleShipping(weightKg: number, country: string) {
  const z = ZONES[country] ?? { zone: "Rest of World", base: 65, perHalfKg: 17, days: "5-8" };
  const w = Math.max(0.5, weightKg);
  const extraHalfKgs = Math.max(0, Math.ceil((w - 0.5) / 0.5));
  const fuelSurcharge = 0.12;
  const subtotal = z.base + extraHalfKgs * z.perHalfKg;
  const total = Math.round(subtotal * (1 + fuelSurcharge) * 100) / 100;
  return { zone: z.zone, transitDays: z.days, courier: "DHL Express", totalUsd: total, weightKg: w };
}
