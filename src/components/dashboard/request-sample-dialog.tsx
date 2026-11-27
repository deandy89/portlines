"use client";

import * as React from "react";
import { useActionState } from "react";
import { FlaskConical, Loader2, Truck } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { requestSampleAction, type ActionResult } from "@/app/actions";
import { COUNTRIES, estimateSampleShipping } from "@/lib/constants";
import { formatMoney } from "@/lib/utils";

export interface SampleProduct {
  id: string;
  name: string;
  grade: string;
  origin: string;
}

export function RequestSampleDialog({
  products,
  defaultProductId,
  defaultCountry,
  trigger,
}: {
  products: SampleProduct[];
  defaultProductId?: string;
  defaultCountry?: string;
  trigger?: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(requestSampleAction, null);
  const [kg, setKg] = React.useState(1);
  const [country, setCountry] = React.useState(defaultCountry && (COUNTRIES as readonly string[]).includes(defaultCountry) ? defaultCountry : "Germany");
  const est = estimateSampleShipping(kg || 0.5, country);
  const fe = state && !state.ok ? state.fieldErrors : undefined;

  React.useEffect(() => {
    if (state?.ok) {
      const t = setTimeout(() => setOpen(false), 1400);
      return () => clearTimeout(t);
    }
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <FlaskConical /> Request sample
          </Button>
        )}
      </DialogTrigger>
      <DialogContent title="Request a product sample" description="Samples up to 5 kg. Shipping is estimated by destination zone and weight.">
        <form action={action} className="space-y-4">
          <Field label="Commodity" error={fe?.productId}>
            <Select name="productId" defaultValue={defaultProductId ?? products[0]?.id}>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.grade} ({p.origin})
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Weight (kg)" error={fe?.quantityKg}>
              <Input name="quantityKg" type="number" step="0.1" min="0.1" max="5" value={kg} onChange={(e) => setKg(Number(e.target.value))} required />
            </Field>
            <Field label="Destination country" error={fe?.destinationCountry}>
              <Select name="destinationCountry" value={country} onChange={(e) => setCountry(e.target.value)}>
                {COUNTRIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Delivery address" hint="Optional — you can confirm it in the conversation.">
            <Input name="destinationAddress" placeholder="Street, city, postcode" />
          </Field>
          <Field label="Message to exporter">
            <Textarea name="notes" placeholder="Share your spec requirements (grade, cupping score, certifications…)" />
          </Field>

          <div className="flex items-center gap-3 rounded-lg bg-surface-subtle px-4 py-3">
            <span className="grid size-9 place-items-center rounded-lg bg-white text-primary ring-1 ring-border">
              <Truck className="size-4" />
            </span>
            <div className="flex-1 text-[13px]">
              <p className="font-medium text-ink">Estimated shipping: {formatMoney(est.totalUsd, "USD")}</p>
              <p className="text-xs text-ink-muted">
                {est.courier} · {est.zone} · {est.transitDays} business days · incl. 12% fuel surcharge
              </p>
            </div>
          </div>

          {state && !state.ok && !fe && <p className="text-sm text-status-danger">{state.error}</p>}
          {state?.ok && <p className="rounded-md bg-status-delivered-bg p-2.5 text-sm text-status-delivered">{state.message}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button type="submit" disabled={pending || !!state?.ok}>
              {pending && <Loader2 className="animate-spin" />} Send request
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
