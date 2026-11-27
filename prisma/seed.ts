/**
 * Portline seed — realistic B2B export data matching the Figma prototype
 * (Northstar Trading exporter workspace; SHP-2048 Shanghai → Rotterdam, etc.).
 *
 * Run:  npm run db:seed      (idempotent: wipes and re-creates demo data)
 */
import { createHash } from "node:crypto";
import { PrismaClient, type Currency, type DocumentType, type Incoterm, type MilestoneStep } from "@prisma/client";
import { hashPassword } from "../src/lib/password";
import { deriveShipmentStatus } from "../src/lib/shipment-status";

const prisma = new PrismaClient();
const DEMO_PASSWORD = "portline-demo";
const D = (iso: string) => new Date(`${iso}T09:00:00Z`);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const STEPS: MilestoneStep[] = ["ORDER_CONFIRMED", "DOCS_READY", "CUSTOMS_CLEARANCE", "BILL_OF_LADING_ISSUED", "GOODS_RECEIVED"];

const DEMO_KEYS = [
  { name: "Claude Desktop (demo, read-only)", key: "plk_live_demo_readonly_0000000000000000", scope: "READ_ONLY" as const },
  { name: "Cursor (demo, read-write)", key: "plk_live_demo_readwrite_000000000000000", scope: "READ_WRITE" as const },
];

type Prod = {
  sku: string; name: string; category: string; origin: string; grade: string; moisture: number; moq: number; stock: number;
  currency: Currency; fob: number; cif: number; hs: string; packaging: string; description: string;
};

const PRODUCTS: Prod[] = [
  { sku: "CF-ROB-VN-S18", name: "Robusta Green Coffee", category: "Coffee", origin: "Vietnam", grade: "Screen 18, Grade 1", moisture: 12.5, moq: 19.2, stock: 240, currency: "USD", fob: 3850, cif: 3990, hs: "0901.11", packaging: "60 kg jute bags (320 bags / 20' FCL)", description: "Washed-polished Robusta from Dak Lak. Max 1% black & broken, 5% defects. Clean, earthy body." },
  { sku: "CF-ARA-ID-G1", name: "Arabica Gayo Green Coffee", category: "Coffee", origin: "Indonesia", grade: "Grade 1 (Specialty, 80+ SCA)", moisture: 12.0, moq: 15, stock: 90, currency: "EUR", fob: 5650, cif: 5830, hs: "0901.11", packaging: "60 kg GrainPro-lined jute bags", description: "Wet-hulled Aceh Gayo highlands Arabica, screen 16/17. Notes of dark chocolate and cedar." },
  { sku: "CP-COP-ID-MC", name: "Copra (Milling Grade)", category: "Coconut", origin: "Indonesia", grade: "Milling, FMC max 1%", moisture: 6.0, moq: 25, stock: 600, currency: "USD", fob: 780, cif: 905, hs: "1203.00", packaging: "50 kg PP bags", description: "Sun/kiln-dried copra from North Sulawesi. Oil content min 63%. Suitable for crushing." },
  { sku: "CC-DES-ID-MD", name: "Desiccated Coconut (Medium)", category: "Coconut", origin: "Indonesia", grade: "Medium, Low-fat", moisture: 3.0, moq: 12, stock: 60, currency: "USD", fob: 1650, cif: 1790, hs: "0801.11", packaging: "25 kg multiwall paper bags", description: "Food-grade desiccated coconut, white colour, fat content 60-65%. HACCP certified." },
  { sku: "SP-BPE-IN-MG1", name: "Black Pepper MG1 (Malabar Garbled)", category: "Spices", origin: "India", grade: "MG1, 550 g/l min", moisture: 11.0, moq: 10, stock: 55, currency: "USD", fob: 6900, cif: 7120, hs: "0904.11", packaging: "25 kg PP bags, double-lined", description: "Malabar garbled black pepper, steam-sterilised on request. ASTA cleanliness spec." },
  { sku: "SP-BPE-VN-550", name: "Black Pepper 550 g/l", category: "Spices", origin: "Vietnam", grade: "550 g/l, FAQ", moisture: 12.0, moq: 12, stock: 120, currency: "USD", fob: 6450, cif: 6650, hs: "0904.11", packaging: "50 kg PP bags", description: "Machine-cleaned Vietnamese black pepper, Gia Lai origin. Piperine min 3.5%." },
  { sku: "SP-CLV-ID-HP", name: "Cloves (Hand-picked)", category: "Spices", origin: "Indonesia", grade: "Grade 1, Hand-picked", moisture: 12.0, moq: 5, stock: 28, currency: "USD", fob: 9800, cif: 10050, hs: "0907.10", packaging: "25 kg jute bags", description: "Sun-dried Sulawesi cloves, headless max 2%. Strong aroma, eugenol min 16%." },
  { sku: "SP-NUT-ID-ABCD", name: "Nutmeg ABCD (Whole, in shell)", category: "Spices", origin: "Indonesia", grade: "ABCD, 80/110 pcs/kg", moisture: 10.0, moq: 5, stock: 18, currency: "USD", fob: 9400, cif: 9650, hs: "0908.11", packaging: "25 kg jute bags", description: "Banda-type nutmeg, sun dried, free from aflatoxin per EU limits." },
  { sku: "SP-CIN-VN-CS", name: "Cassia Cinnamon (Split)", category: "Spices", origin: "Vietnam", grade: "Split, ASTA clean", moisture: 12.0, moq: 10, stock: 40, currency: "USD", fob: 3100, cif: 3280, hs: "0906.11", packaging: "20 kg cartons", description: "Yen Bai Cassia, oil content min 2.5%. Bright reddish-brown bark." },
  { sku: "SP-GIN-CN-DS", name: "Dried Ginger (Split)", category: "Spices", origin: "China", grade: "Split, Grade A", moisture: 12.0, moq: 15, stock: 75, currency: "USD", fob: 2350, cif: 2490, hs: "0910.11", packaging: "20 kg cartons", description: "Sun-dried Shandong ginger, fibre max 7%, SO2-free." },
  { sku: "SP-TUR-IN-FP", name: "Turmeric Finger (Polished)", category: "Spices", origin: "India", grade: "Salem Polished, Curcumin 3.5%", moisture: 10.0, moq: 12, stock: 66, currency: "USD", fob: 1480, cif: 1620, hs: "0910.30", packaging: "25 kg PP bags", description: "Polished Salem fingers, bulb ratio max 5%. Non-irradiated." },
  { sku: "CO-CAC-ID-FG1", name: "Cocoa Beans (Fermented)", category: "Cocoa", origin: "Indonesia", grade: "Grade 1, 100 beans/100 g", moisture: 7.5, moq: 15, stock: 110, currency: "USD", fob: 4200, cif: 4380, hs: "1801.00", packaging: "62.5 kg jute bags", description: "Fully fermented Sulawesi cocoa, bean count max 100/100g, slate max 3%." },
  { sku: "NT-CSH-VN-W320", name: "Cashew Kernels W320", category: "Nuts", origin: "Vietnam", grade: "W320, Premium", moisture: 5.0, moq: 10, stock: 36, currency: "USD", fob: 7100, cif: 7290, hs: "0801.32", packaging: "22.68 kg vacuum tins (2 x 11.34 kg)", description: "White whole kernels, 320 per lb, CO2-flushed vacuum packing, FDA-registered facility." },
];

type Line = { sku: string; mt: number };
interface OrderSpec {
  code: string; shipment?: { code: string; container?: string; type?: string; vessel?: string; voyage?: string; etd: string; eta: string; deliveredAt?: string };
  buyer: string; incoterm: Incoterm; lines: Line[]; pol: string; pod: string; created: string; milestonesDone: number;
  status: "PENDING_APPROVAL" | "CONFIRMED" | "IN_TRANSIT" | "COMPLETED";
  review?: { condition: "GOOD" | "ISSUES"; rating: number; notes: string };
  docs?: Partial<Record<DocumentType, { status: "MISSING" | "PENDING_REVIEW" | "APPROVED" | "ISSUED"; dueAt?: string; note?: string; createdAt?: string }>>;
  extraDocs?: { type: DocumentType; status: "MISSING" | "PENDING_REVIEW" | "APPROVED" | "ISSUED"; createdAt?: string }[];
}

const port = (s: string) => {
  const m = /^(.*?)\s*\(([A-Z]{5})\)$/.exec(s)!;
  return { name: m[1].replace(/,\s*[A-Z]{2}$/, "").trim(), code: m[2] };
};

const ORDERS: OrderSpec[] = [
  { code: "PO-24037", buyer: "Antwerp Spice House NV", incoterm: "FOB", lines: [{ sku: "SP-BPE-IN-MG1", mt: 12 }], pol: "Mumbai, IN (INBOM)", pod: "Antwerp, BE (BEANR)", created: "2026-10-02", milestonesDone: 5, status: "COMPLETED",
    review: { condition: "GOOD", rating: 5, notes: "Full container received in Antwerp with intact seals. Moisture and cleanliness matched ASTA MG1 specs." },
    shipment: { code: "SHP-2041", container: "MSKU 4418201", type: "20' GP", vessel: "MSC ALINA", voyage: "FY641W", etd: "2026-10-19", eta: "2026-11-25", deliveredAt: "2026-11-25" } },
  { code: "PO-24040", buyer: "Atlas Imports GmbH", incoterm: "CIF", lines: [{ sku: "CF-ROB-VN-S18", mt: 19.2 }], pol: "Ho Chi Minh City, VN (VNSGN)", pod: "Hamburg, DE (DEHAM)", created: "2026-11-04", milestonesDone: 1, status: "CONFIRMED",
    shipment: { code: "SHP-2046", container: "TCLU 8820411", type: "20' GP", etd: "2026-11-18", eta: "2026-12-02" },
    docs: { CERTIFICATE_OF_ORIGIN: { status: "MISSING", dueAt: "2026-11-26" }, PHYTOSANITARY: { status: "MISSING", dueAt: "2026-11-28" } } },
  { code: "PO-24044", buyer: "Rotterdam Fresh Commodities B.V.", incoterm: "FOB", lines: [{ sku: "SP-GIN-CN-DS", mt: 24 }], pol: "Shanghai, CN (CNSHA)", pod: "Rotterdam, NL (NLRTM)", created: "2026-10-12", milestonesDone: 4, status: "IN_TRANSIT",
    shipment: { code: "SHP-2048", container: "MSCU 7294012", type: "40' HC", vessel: "MAERSK ELBA", voyage: "612E", etd: "2026-10-28", eta: "2026-11-30" } },
  { code: "PO-24045", buyer: "Atlas Imports GmbH", incoterm: "CIF", lines: [{ sku: "SP-CIN-VN-CS", mt: 16 }], pol: "Ho Chi Minh City, VN (VNSGN)", pod: "Hamburg, DE (DEHAM)", created: "2026-10-30", milestonesDone: 4, status: "IN_TRANSIT",
    shipment: { code: "SHP-2047", container: "CMAU 5503918", type: "20' GP", vessel: "CMA CGM TITUS", voyage: "0TH3JW", etd: "2026-11-10", eta: "2026-12-14" } },
  { code: "PO-24046", buyer: "Rotterdam Fresh Commodities B.V.", incoterm: "CIF", lines: [{ sku: "CP-COP-ID-MC", mt: 27 }], pol: "Tanjung Priok, ID (IDJKT)", pod: "Rotterdam, NL (NLRTM)", created: "2026-11-09", milestonesDone: 2, status: "CONFIRMED",
    shipment: { code: "SHP-2049", container: "HLXU 3391107", type: "20' GP", etd: "2026-11-30", eta: "2026-12-28" } },
  { code: "PO-24047", buyer: "Meridian Foods Inc.", incoterm: "CIF", lines: [{ sku: "CO-CAC-ID-FG1", mt: 20 }], pol: "Tanjung Priok, ID (IDJKT)", pod: "New York, US (USNYC)", created: "2026-11-17", milestonesDone: 1, status: "CONFIRMED",
    shipment: { code: "SHP-2050", etd: "2026-12-10", eta: "2027-01-20" } },
  { code: "PO-24049", buyer: "Atlas Imports GmbH", incoterm: "FOB", lines: [{ sku: "SP-BPE-VN-550", mt: 12 }], pol: "Ho Chi Minh City, VN (VNSGN)", pod: "Hamburg, DE (DEHAM)", created: "2026-11-24", milestonesDone: 1, status: "CONFIRMED",
    shipment: { code: "SHP-2051", etd: "2026-12-12", eta: "2027-01-14" },
    docs: { PHYTOSANITARY: { status: "PENDING_REVIEW" }, CERTIFICATE_OF_ORIGIN: { status: "PENDING_REVIEW" } },
    extraDocs: [{ type: "COMMERCIAL_INVOICE", status: "PENDING_REVIEW", createdAt: "2026-11-26T07:00:00Z" }] },
  { code: "PO-24050", buyer: "Atlas Imports GmbH", incoterm: "CIF", lines: [{ sku: "CF-ARA-ID-G1", mt: 18 }], pol: "Tanjung Priok, ID (IDJKT)", pod: "Hamburg, DE (DEHAM)", created: "2026-11-25", milestonesDone: 0, status: "PENDING_APPROVAL" },
  { code: "PO-24051", buyer: "Meridian Foods Inc.", incoterm: "CIF", lines: [{ sku: "NT-CSH-VN-W320", mt: 12 }], pol: "Ho Chi Minh City, VN (VNSGN)", pod: "Los Angeles, US (USLAX)", created: "2026-11-26", milestonesDone: 0, status: "PENDING_APPROVAL" },
];

// 14 historical deliveries (13 on time) so KPI widgets have a real base.
const HIST_BUYERS = ["Atlas Imports GmbH", "Rotterdam Fresh Commodities B.V.", "Antwerp Spice House NV", "Meridian Foods Inc.", "Kobe Foods Trading Co."];
const HIST_LANES: { pol: string; pod: string; sku: string; mt: number; transit: number }[] = [
  { pol: "Ho Chi Minh City, VN (VNSGN)", pod: "Hamburg, DE (DEHAM)", sku: "CF-ROB-VN-S18", mt: 19.2, transit: 34 },
  { pol: "Tanjung Priok, ID (IDJKT)", pod: "Rotterdam, NL (NLRTM)", sku: "CP-COP-ID-MC", mt: 27, transit: 36 },
  { pol: "Mumbai, IN (INBOM)", pod: "Antwerp, BE (BEANR)", sku: "SP-TUR-IN-FP", mt: 15, transit: 28 },
  { pol: "Shanghai, CN (CNSHA)", pod: "Rotterdam, NL (NLRTM)", sku: "SP-GIN-CN-DS", mt: 20, transit: 32 },
  { pol: "Tanjung Priok, ID (IDJKT)", pod: "Yokohama, JP (JPYOK)", sku: "SP-CLV-ID-HP", mt: 6, transit: 14 },
  { pol: "Cochin, IN (INCOK)", pod: "New York, US (USNYC)", sku: "SP-BPE-IN-MG1", mt: 10, transit: 40 },
  { pol: "Ho Chi Minh City, VN (VNSGN)", pod: "Los Angeles, US (USLAX)", sku: "NT-CSH-VN-W320", mt: 10, transit: 24 },
];

async function main() {
  console.log("Resetting demo data…");
  await prisma.aiAuditLog.deleteMany();
  await prisma.apiKey.deleteMany();
  await prisma.shipmentMilestone.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.tradeDocument.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.sampleRequest.deleteMany();
  await prisma.product.deleteMany();
  await prisma.user.deleteMany();
  await prisma.organization.deleteMany();

  const pw = hashPassword(DEMO_PASSWORD);

  /* ---- Organizations & users ---- */
  const northstar = await prisma.organization.create({
    data: { name: "Northstar Trading", type: "EXPORTER", country: "Singapore", city: "Singapore", address: "18 Robinson Road, #12-01 Tower One", taxId: "UEN 201912345K", email: "exports@northstar-trading.com", phone: "+65 6123 4567" },
  });
  const buyerOrgs = await Promise.all(
    [
      { name: "Atlas Imports GmbH", country: "Germany", city: "Hamburg", address: "Am Sandtorkai 30", taxId: "VAT DE298374651", email: "purchasing@atlas-imports.eu", phone: "+49 40 5550 1180" },
      { name: "Rotterdam Fresh Commodities B.V.", country: "Netherlands", city: "Rotterdam", address: "Waalhaven Z.z. 14", taxId: "VAT NL858204391B01", email: "trade@rotterdamfresh.nl", phone: "+31 10 555 0142" },
      { name: "Antwerp Spice House NV", country: "Belgium", city: "Antwerp", address: "Noorderlaan 147", taxId: "VAT BE0764.221.903", email: "orders@antwerpspice.be", phone: "+32 3 555 0177" },
      { name: "Meridian Foods Inc.", country: "United States", city: "New York", address: "245 Park Avenue, Floor 11", taxId: "EIN 84-2914407", email: "sourcing@meridianfoods.com", phone: "+1 212 555 0192" },
      { name: "Kobe Foods Trading Co.", country: "Japan", city: "Kobe", address: "2-1 Minatojima Nakamachi", taxId: "JCT T7010401077743", email: "import@kobefoods.co.jp", phone: "+81 78 555 0123" },
    ].map((o) => prisma.organization.create({ data: { ...o, type: "BUYER" } })),
  );
  const buyerByName = new Map(buyerOrgs.map((o) => [o.name, o]));

  const alex = await prisma.user.create({ data: { email: "alex.morgan@northstar-trading.com", name: "Alex Morgan", title: "Head of Exports", role: "EXPORTER_ADMIN", passwordHash: pw, organizationId: northstar.id } });
  const elena = await prisma.user.create({ data: { email: "elena.fischer@atlas-imports.eu", name: "Elena Fischer", title: "Senior Buyer", role: "BUYER", passwordHash: pw, organizationId: buyerByName.get("Atlas Imports GmbH")!.id } });
  const jan = await prisma.user.create({ data: { email: "jan.devries@rotterdamfresh.nl", name: "Jan de Vries", title: "Procurement Manager", role: "BUYER", passwordHash: pw, organizationId: buyerByName.get("Rotterdam Fresh Commodities B.V.")!.id } });
  const sofie = await prisma.user.create({ data: { email: "sofie.peeters@antwerpspice.be", name: "Sofie Peeters", title: "Purchasing Lead", role: "BUYER", passwordHash: pw, organizationId: buyerByName.get("Antwerp Spice House NV")!.id } });
  const maya = await prisma.user.create({ data: { email: "maya.chen@meridianfoods.com", name: "Maya Chen", title: "Sourcing Director", role: "BUYER", passwordHash: pw, organizationId: buyerByName.get("Meridian Foods Inc.")!.id } });
  await prisma.user.create({ data: { email: "kenji.sato@kobefoods.co.jp", name: "Kenji Sato", title: "Import Manager", role: "BUYER", passwordHash: pw, organizationId: buyerByName.get("Kobe Foods Trading Co.")!.id } });
  const userByOrg = new Map([[elena.organizationId, elena], [jan.organizationId, jan], [sofie.organizationId, sofie], [maya.organizationId, maya]]);

  /* ---- Products ---- */
  const products = new Map<string, Awaited<ReturnType<typeof prisma.product.create>>>();
  for (const p of PRODUCTS) {
    products.set(
      p.sku,
      await prisma.product.create({
        data: { sku: p.sku, name: p.name, category: p.category, origin: p.origin, grade: p.grade, moisturePct: p.moisture, moqMt: p.moq, stockMt: p.stock, currency: p.currency, fobPrice: p.fob, cifPrice: p.cif, hsCode: p.hs, packaging: p.packaging, description: p.description, exporterId: northstar.id },
      }),
    );
  }

  /* ---- Orders ---- */
  async function createOrder(spec: OrderSpec) {
    const buyer = buyerByName.get(spec.buyer)!;
    const created = D(spec.created);
    const prods = spec.lines.map((l) => ({ l, p: products.get(l.sku)! }));
    const currency = prods[0].p.currency;
    const items = prods.map(({ l, p }) => {
      const unit = Number(spec.incoterm === "CIF" ? p.cifPrice : p.fobPrice);
      const kg = /(\d+(?:\.\d+)?)\s*kg/i.exec(p.packaging);
      const bagKg = kg ? Number(kg[1]) : 50;
      const bags = Math.ceil((l.mt * 1000) / bagKg);
      return { productId: p.id, quantityMt: l.mt, unitPrice: unit, bags, netWeightKg: l.mt * 1000, grossWeightKg: Math.round((l.mt * 1000 + bags * 0.8) * 100) / 100 };
    });
    const total = items.reduce((s, i) => s + i.unitPrice * i.quantityMt, 0);
    const numCode = spec.code.replace("PO-", "");
    const confirmed = spec.status !== "PENDING_APPROVAL";
    const docState = (t: DocumentType, def: "MISSING" | "PENDING_REVIEW" | "ISSUED", due?: Date) => {
      const o = spec.docs?.[t];
      return { type: t, status: o?.status ?? def, dueAt: o?.dueAt ? D(o.dueAt) : due, issuedAt: (o?.status ?? def) === "ISSUED" ? addDays(created, 3) : null, referenceNo: (o?.status ?? def) === "MISSING" ? null : `${t.split("_").map((w) => w[0]).join("")}-${numCode}` };
    };
    const docsDone = spec.milestonesDone >= 2;
    const blDone = spec.milestonesDone >= 4;
    const due = addDays(created, 21);
    const docs = [
      docState("PROFORMA_INVOICE", confirmed ? "ISSUED" : "PENDING_REVIEW"),
      docState("PACKING_LIST", confirmed ? "ISSUED" : "PENDING_REVIEW"),
      docState("PHYTOSANITARY", docsDone ? "ISSUED" : "MISSING", due),
      docState("CERTIFICATE_OF_ORIGIN", docsDone ? "ISSUED" : "MISSING", due),
      docState("BILL_OF_LADING", blDone ? "ISSUED" : "MISSING", due),
      ...(spec.extraDocs ?? []).map((e) => ({ type: e.type, status: e.status, dueAt: undefined, issuedAt: null, referenceNo: `CI-${numCode}`, createdAt: e.createdAt ? new Date(e.createdAt) : undefined })),
    ];
    const lp = port(spec.pol);
    const dp = port(spec.pod);
    const order = await prisma.order.create({
      data: {
        code: spec.code, exporterOrgId: northstar.id, buyerOrgId: buyer.id, status: spec.status, incoterm: spec.incoterm, currency,
        portOfLoading: spec.pol, portOfDischarge: spec.pod, totalAmount: total, createdAt: created, paymentTerms: "30% advance, 70% against copy of B/L",
        deliveryCondition: spec.review?.condition ?? null,
        reviewRating: spec.review?.rating ?? null,
        reviewNotes: spec.review?.notes ?? null,
        reviewedAt: spec.review ? D(spec.shipment?.deliveredAt ?? spec.created) : null,
        items: { create: items },
        documents: { create: docs },
      },
    });
    if (spec.shipment) {
      const sh = spec.shipment;
      const milestones = STEPS.map((step, position) => ({ step, position, completedAt: position < spec.milestonesDone ? addDays(created, position * 4 + 1) : null }));
      const deliveredAt = sh.deliveredAt ? D(sh.deliveredAt) : null;
      await prisma.shipment.create({
        data: {
          code: sh.code, orderId: order.id, status: deriveShipmentStatus(milestones, deliveredAt), carrier: sh.vessel ? sh.vessel.split(" ")[0] === "MAERSK" ? "Maersk Line" : sh.vessel.startsWith("MSC") ? "MSC" : "CMA CGM" : "Maersk Line",
          vessel: sh.vessel, voyage: sh.voyage, containerNo: sh.container, containerType: sh.type ?? "20' GP",
          originPort: lp.name, originCode: lp.code, destPort: dp.name, destCode: dp.code, etd: D(sh.etd), eta: D(sh.eta), deliveredAt, createdAt: created,
          milestones: { create: milestones },
        },
      });
    }
    return order;
  }

  for (const spec of ORDERS) await createOrder(spec);

  for (let i = 0; i < 14; i++) {
    const lane = HIST_LANES[i % HIST_LANES.length];
    const created = addDays(D("2026-05-04"), i * 9);
    const etd = addDays(created, 12);
    const eta = addDays(etd, lane.transit);
    const late = i === 6;
    await createOrder({
      code: `PO-239${String(i + 1).padStart(2, "0")}`,
      buyer: HIST_BUYERS[i % HIST_BUYERS.length], incoterm: i % 2 ? "FOB" : "CIF", lines: [{ sku: lane.sku, mt: lane.mt }], pol: lane.pol, pod: lane.pod,
      created: created.toISOString().slice(0, 10), milestonesDone: 5, status: "COMPLETED",
      review: { condition: "GOOD", rating: late ? 4 : 5, notes: late ? "Arrived slightly past ETA; cargo quality in good order." : "Delivered on schedule and matched agreed grade." },
      shipment: { code: `SHP-19${String(i + 1).padStart(2, "0")}`, container: `MSCU ${6100000 + i * 137}`, vessel: "MSC ALINA", voyage: `FY${600 + i}W`, etd: etd.toISOString().slice(0, 10), eta: eta.toISOString().slice(0, 10), deliveredAt: addDays(eta, late ? 4 : -1).toISOString().slice(0, 10) },
    });
  }

  /* ---- Sample requests ---- */
  const sampleSeeds = [
    { code: "SO-0080", sku: "CF-ROB-VN-S18", org: "Atlas Imports GmbH", kg: 2, country: "Germany", status: "DELIVERED" as const, est: 76.16, created: "2026-10-01", review: { rating: 5, outcome: "MATCHES_SPEC", notes: "Moisture 12.1%, clean roast profile — approved for Q4 contract." } },
    { code: "SO-0081", sku: "SP-NUT-ID-ABCD", org: "Antwerp Spice House NV", kg: 0.5, country: "Belgium", status: "DELIVERED" as const, est: 53.76, created: "2026-10-14", review: { rating: 5, outcome: "MATCHES_SPEC", notes: "Aflatoxin lab check clear, size count matches ABCD spec." } },
    { code: "SO-0082", sku: "SP-CIN-VN-CS", org: "Meridian Foods Inc.", kg: 1, country: "United States", status: "SHIPPED" as const, est: 82.88, created: "2026-11-12" },
    { code: "SO-0083", sku: "SP-CLV-ID-HP", org: "Atlas Imports GmbH", kg: 0.5, country: "Germany", status: "SHIPPED" as const, est: 65.2, created: "2026-11-19" },
    { code: "SO-0084", sku: "CF-ARA-ID-G1", org: "Atlas Imports GmbH", kg: 1, country: "Germany", status: "REQUESTED" as const, est: 65.2, created: "2026-11-26", notes: "Could you share cupping score, screen size distribution and crop year? We'd like to evaluate for a Q1 contract." },
    { code: "SO-0085", sku: "CO-CAC-ID-FG1", org: "Kobe Foods Trading Co.", kg: 1, country: "Japan", status: "REQUESTED" as const, est: 42.0, created: "2026-11-25" },
  ];
  for (const s of sampleSeeds) {
    const org = buyerByName.get(s.org)!;
    const requester = userByOrg.get(org.id) ?? (await prisma.user.findFirstOrThrow({ where: { organizationId: org.id } }));
    const rev = (s as { review?: { rating: number; outcome: string; notes: string } }).review;
    await prisma.sampleRequest.create({
      data: {
        code: s.code, productId: products.get(s.sku)!.id, buyerOrgId: org.id, requestedById: requester.id, status: s.status, quantityKg: s.kg,
        destinationCountry: s.country, shippingEstimateUsd: s.est, notes: (s as { notes?: string }).notes, courier: "DHL Express", createdAt: D(s.created),
        deliveredAt: rev ? addDays(D(s.created), 5) : null,
        reviewRating: rev?.rating ?? null,
        reviewOutcome: rev?.outcome ?? null,
        reviewNotes: rev?.notes ?? null,
        reviewedAt: rev ? addDays(D(s.created), 6) : null,
      },
    });
  }

  /* ---- Demo API keys + audit trail ---- */
  if (process.env.NODE_ENV !== "production") {
    const keys = [];
    for (const k of DEMO_KEYS) {
      keys.push(
        await prisma.apiKey.create({
          data: { name: k.name, prefix: k.key.slice(0, 13), keyHash: createHash("sha256").update(k.key).digest("hex"), scope: k.scope, userId: alex.id, organizationId: northstar.id, lastUsedAt: new Date() },
        }),
      );
    }
    const logs = [
      { tool: "search_commodities", input: { query: "robusta", limit: 5 }, out: "Found 1 commodity listing(s).", status: "SUCCESS" as const, key: keys[0], min: 190 },
      { tool: "get_shipment_status", input: { orderId: "SHP-2048" }, out: "SHP-2048 (PO-24044) Shanghai → Rotterdam: IN_TRANSIT. All milestones complete.", status: "SUCCESS" as const, key: keys[0], min: 140 },
      { tool: "list_trade_documents", input: { onlyOutstanding: true }, out: "11 document(s) found; 11 outstanding (missing or pending review).", status: "SUCCESS" as const, key: keys[0], min: 95 },
      { tool: "create_proforma_invoice", input: { items: [{ sku: "CF-ROB-VN-S18", quantityMt: 19.2 }] }, out: 'Permission denied: "create_proforma_invoice" requires a READ_WRITE API key, but this key is READ_ONLY.', status: "DENIED" as const, key: keys[0], min: 60 },
    ];
    for (const l of logs) {
      await prisma.aiAuditLog.create({
        data: { source: "MCP", toolName: l.tool, scopeUsed: l.key.scope, input: l.input, outputSummary: l.out, status: l.status, durationMs: 40 + Math.floor(Math.random() * 120), apiKeyId: l.key.id, userId: alex.id, organizationId: northstar.id, createdAt: new Date(Date.now() - l.min * 60000) },
      });
    }
    console.log("\nDemo MCP keys (dev only):");
    for (const k of DEMO_KEYS) console.log(`  ${k.scope.padEnd(10)} ${k.key}`);
  }

  console.log(`\nSeeded: 1 exporter, ${buyerOrgs.length} buyers, ${PRODUCTS.length} products, ${ORDERS.length + 14} orders.`);
  console.log(`Demo logins (password "${DEMO_PASSWORD}"): ${alex.email} · ${elena.email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
