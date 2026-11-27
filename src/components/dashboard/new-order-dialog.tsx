"use client";

import * as React from "react";
import { useActionState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { createOrderAction, type ActionResult } from "@/app/actions";
import { formatMoney, formatNumber } from "@/lib/utils";

export interface OrderFormProduct {
  sku: string;
  name: string;
  grade: string;
  origin: string;
  currency: "USD" | "EUR";
  fobPricePerMt: number;
  cifPricePerMt: number;
  moqMt: number;
  stockMt: number;
}

export function NewOrderDialog({
  products,
  buyers,
  role,
  defaultSku,
  trigger,
}: {
  products: OrderFormProduct[];
  buyers: string[];
  role: "EXPORTER_ADMIN" | "BUYER";
  defaultSku?: string;
  trigger?: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const [state, action, pending] = useActionState<ActionResult<{ id: string }> | null, FormData>(createOrderAction, null);
  const [sku, setSku] = React.useState(defaultSku ?? products[0]?.sku ?? "");
  const [qty, setQty] = React.useState<number>(0);
  const [incoterm, setIncoterm] = React.useState<"FOB" | "CIF">("FOB");
  const p = products.find((x) => x.sku === sku);
  const unit = p ? (incoterm === "CIF" ? p.cifPricePerMt : p.fobPricePerMt) : 0;
  const fe = state && !state.ok ? state.fieldErrors : undefined;

  React.useEffect(() => {
    if (p && qty === 0) setQty(p.moqMt);
  }, [p, qty]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus /> New order
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        title={role === "EXPORTER_ADMIN" ? "New order & proforma invoice" : "Request a proforma invoice"}
        description="Prices are pulled from the catalog at the selected Incoterm. The exporter confirms the order before a shipment is booked."
      >
        <form action={action} className="space-y-4">
          {role === "EXPORTER_ADMIN" && (
            <Field label="Buyer" error={fe?.buyerOrganization}>
              <Select name="buyerOrganization" required defaultValue={buyers[0]}>
                {buyers.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Commodity" error={fe?.items ?? fe?.sku}>
            <Select
              name="sku"
              value={sku}
              onChange={(e) => {
                setSku(e.target.value);
                const next = products.find((x) => x.sku === e.target.value);
                if (next) setQty(next.moqMt);
              }}
            >
              {products.map((x) => (
                <option key={x.sku} value={x.sku}>
                  {x.name} — {x.grade} ({x.origin})
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Quantity (MT)" hint={p ? `MOQ ${formatNumber(p.moqMt, 1)} MT · Stock ${formatNumber(p.stockMt, 1)} MT` : undefined}>
              <Input name="quantityMt" type="number" step="0.1" min="0.1" value={qty || ""} onChange={(e) => setQty(Number(e.target.value))} required />
            </Field>
            <Field label="Incoterm">
              <Select name="incoterm" value={incoterm} onChange={(e) => setIncoterm(e.target.value as "FOB" | "CIF")}>
                <option value="FOB">FOB — Free On Board</option>
                <option value="CIF">CIF — Cost, Insurance & Freight</option>
              </Select>
            </Field>
          </div>
          <Field label="Port of discharge" error={fe?.portOfDischarge}>
            <Input name="portOfDischarge" placeholder="e.g. Rotterdam, NL (NLRTM)" required />
          </Field>
          <Field label="Payment terms" hint="Optional — defaults to 30% advance, 70% against copy of B/L.">
            <Input name="paymentTerms" placeholder="30% advance, 70% against copy of B/L" />
          </Field>
          <Field label="Notes">
            <Textarea name="notes" placeholder="Anything the exporter should know" />
          </Field>

          {p && qty > 0 && (
            <div className="flex items-center justify-between rounded-lg bg-surface-subtle px-4 py-3 text-sm">
              <span className="text-ink-muted">
                {formatNumber(qty, 2)} MT × {formatMoney(unit, p.currency)} <span className="text-ink-faint">({incoterm})</span>
              </span>
              <span className="font-semibold text-ink">{formatMoney(unit * qty, p.currency)}</span>
            </div>
          )}
          {state && !state.ok && <p className="text-sm text-status-danger">{state.error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} Create order
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
