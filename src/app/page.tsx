import Link from "next/link";
import { ArrowDown, ArrowRight, Bot, ChevronRight, FileText, Globe2, Package, Ship, ShieldCheck, Ship as ShipIcon } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-surface-hero">
      {/* Nav */}
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between px-6">
          <Link href="/" aria-label="Portline home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-12 text-[13px] text-ink-muted md:flex">
            <a href="#product" className="hover:text-ink">Product</a>
            <a href="#how" className="hover:text-ink">How it works</a>
            <a href="#faq" className="hover:text-ink">FAQs</a>
          </nav>
          <div className="flex items-center gap-5">
            <Link href="/login" className="text-[13px] font-medium text-ink hover:text-primary">Log in</Link>
            <Button asChild size="sm" className="h-9 px-4">
              <Link href="/login#demo">
                Book a demo <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto grid max-w-[1120px] items-center gap-12 px-6 pb-20 pt-14 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <p className="eyebrow">One workspace. Every border.</p>
          <h1 className="mt-6 text-[44px] font-medium leading-[1.08] tracking-[-0.025em] text-ink sm:text-[54px]">
            Less paperwork.
            <br />
            More progress.
            <br />
            Across borders.
          </h1>
          <p className="mt-6 max-w-[430px] text-[15px] leading-relaxed text-ink-muted">
            Bring trade documents, container tracking, and sample conversations together. Keep your team and your buyers on the same page, from first sample to final delivery.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="h-12 px-6">
              <Link href="/login#demo">
                Book a demo <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-12 px-6">
              <a href="#product">
                Explore the product <ArrowDown />
              </a>
            </Button>
          </div>
          <p className="mt-6 text-xs text-ink-muted">Built for mid-sized exporters and international buyers.</p>
        </div>

        {/* Mock dashboard card */}
        <div className="rounded-xl border border-border bg-white p-5 shadow-pop">
          <div className="flex items-center justify-between">
            <Logo size="sm" />
            <span className="text-[10px] uppercase tracking-[0.12em] text-ink-muted">Your trade, in sync</span>
          </div>
          <div className="mt-4 rounded-lg border border-border">
            <div className="flex items-center justify-between border-b border-border px-4 py-3 text-[12px]">
              <span className="font-semibold text-ink">
                Shipment tracking <span className="ml-2 font-normal text-status-delivered">● Live</span>
              </span>
              <span className="text-ink-soft">All shipments →</span>
            </div>
            <div className="m-3 rounded-md bg-surface-subtle p-3">
              <div className="flex items-center justify-between text-[10px] text-ink-muted">
                <span><strong className="text-ink">SHP-2048</strong> &nbsp; MSCU 7294012 · 40&apos; HC</span>
                <Badge tone="blue">In transit</Badge>
              </div>
              <div className="mt-2 flex items-end justify-between">
                <div>
                  <p className="text-lg font-medium tracking-tight text-ink">Shanghai <span className="mx-1 text-ink-faint">→</span> Rotterdam</p>
                  <p className="text-[10px] text-ink-muted">CN SHA → NL RTM</p>
                </div>
                <div className="text-right text-[10px] text-ink-muted">
                  Estimated arrival
                  <p className="text-xs font-medium text-ink">Nov 30, 2026</p>
                </div>
              </div>
              <div className="relative mt-4">
                <div className="absolute left-[12%] right-[12%] top-[5px] h-px bg-[#D5DDE8]" />
                <div className="absolute left-[12%] top-[5px] h-px w-[50%] bg-primary" />
                <div className="relative grid grid-cols-4 text-center text-[9px] text-ink-muted">
                  {["Booked", "Departed", "In transit", "Arrival"].map((l, i) => (
                    <div key={l} className="flex flex-col items-center gap-1.5">
                      <span className={`size-[11px] rounded-full border-2 ${i < 3 ? "border-primary bg-primary" : "border-[#C3CDDA] bg-white"} ${i === 2 ? "bg-white ring-2 ring-primary/20" : ""}`} />
                      <span className={i === 2 ? "font-semibold text-ink" : ""}>{l}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            {[
              ["SHP-2046", "Ho Chi Minh City → Hamburg", "Customs", "amber", "Dec 02"],
              ["SHP-2041", "Mumbai → Antwerp", "Delivered", "green", "Nov 25"],
            ].map(([c, r, s, t, d]) => (
              <div key={c} className="flex items-center justify-between border-t border-border px-4 py-2.5 text-[11px]">
                <span className="w-16 font-medium text-ink">{c}</span>
                <span className="flex-1 text-ink-muted">{r}</span>
                <Badge tone={t as "amber" | "green"} className="mr-6">{s}</Badge>
                <span className="w-10 text-ink-muted">{d}</span>
                <ChevronRight className="size-3 text-ink-faint" />
              </div>
            ))}
            <p className="border-t border-border px-4 py-2 text-[9px] text-ink-faint">Carrier data synced 2 minutes ago</p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-surface-subtle p-4">
              <p className="label-caps !text-[9px]">Documents</p>
              <p className="mt-1 text-[13px] font-medium text-ink">Ready for the next port.</p>
              <p className="mt-1 text-[11px] text-status-delivered">3 documents approved</p>
            </div>
            <div className="rounded-lg bg-surface-subtle p-4">
              <p className="label-caps !text-[9px]">Sample orders</p>
              <p className="mt-1 text-[13px] font-medium text-ink">A reply, not another email chain.</p>
              <p className="mt-1 text-[11px] text-primary">1 new buyer message →</p>
            </div>
          </div>
        </div>
      </section>
      <p className="-mt-10 pb-10 text-center text-[10px] uppercase tracking-[0.18em] text-ink-muted">Documents / Shipments / Sample orders</p>

      {/* Product */}
      <section id="product" className="border-t border-border bg-white py-20">
        <div className="mx-auto max-w-[1120px] px-6">
          <p className="eyebrow">The product</p>
          <h2 className="mt-3 max-w-xl text-3xl font-medium tracking-tight text-ink">Everything an export desk chases by email, in one place.</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Package, t: "Commodity catalog", d: "Grades, moisture, MOQ and FOB/CIF pricing in USD or EUR, always current." },
              { icon: ShipIcon, t: "Milestone tracker", d: "Order confirmed to Bill of Lading — every buyer sees the same live status." },
              { icon: FileText, t: "Auto-generated documents", d: "Proforma invoices and packing lists as PDFs with HS codes and Incoterms." },
              { icon: Bot, t: "AI + MCP built in", d: "Connect Claude, Gemini or Cursor with scoped API keys and a full audit trail." },
            ].map(({ icon: Icon, t, d }) => (
              <div key={t} className="rounded-xl border border-border bg-surface-subtle p-5">
                <span className="grid size-9 place-items-center rounded-lg bg-primary-soft text-primary"><Icon className="size-[18px]" /></span>
                <h3 className="mt-4 text-[15px] font-semibold text-ink">{t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="py-20">
        <div className="mx-auto max-w-[1120px] px-6">
          <p className="eyebrow">How it works</p>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {[
              { n: "01", t: "Share your catalog", d: "List commodities with specs and pricing. Buyers browse and request samples with instant courier estimates." },
              { n: "02", t: "Confirm & document", d: "Approve an order and Portline books the shipment, drafts the proforma invoice and tracks compliance paperwork." },
              { n: "03", t: "Track to delivery", d: "Five clear milestones keep exporters, buyers and AI assistants aligned until the Bill of Lading is issued." },
            ].map((s) => (
              <div key={s.n}>
                <span className="text-sm font-semibold text-primary">{s.n}</span>
                <h3 className="mt-2 text-lg font-medium text-ink">{s.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-border bg-white py-20">
        <div className="mx-auto max-w-[760px] px-6">
          <p className="eyebrow">FAQs</p>
          <div className="mt-6 divide-y divide-border">
            {[
              ["Can my AI assistant use Portline?", "Yes. Portline exposes a remote MCP server at /api/mcp. Create a READ_ONLY or READ_WRITE API key, paste the config into Claude Desktop, Cursor or any MCP client, and every action is logged."],
              ["Which documents can Portline generate?", "Proforma Invoices and Packing Lists as downloadable PDFs, populated from order data with HS codes, Incoterms (FOB/CIF) and exporter details."],
              ["Can I try both sides?", "Use the one-click demo on the login screen to switch between the Exporter Admin and International Buyer workspaces."],
            ].map(([q, a]) => (
              <details key={q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between text-[15px] font-medium text-ink">
                  {q}
                  <ChevronRight className="size-4 text-ink-muted transition-transform group-open:rotate-90" />
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{a}</p>
              </details>
            ))}
          </div>
          <div className="mt-10 flex items-center gap-6 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-4 text-status-delivered" /> Scoped API keys</span>
            <span className="inline-flex items-center gap-1.5"><Globe2 className="size-4 text-primary" /> FOB / CIF · USD / EUR</span>
            <span className="inline-flex items-center gap-1.5"><Ship className="size-4 text-primary" /> 5-step tracker</span>
          </div>
        </div>
      </section>
    </div>
  );
}
