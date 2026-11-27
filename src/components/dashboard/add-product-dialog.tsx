"use client";

import * as React from "react";
import { useActionState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { createProductAction, type ActionResult } from "@/app/actions";

const CATEGORIES = ["Coffee", "Spices", "Coconut", "Cocoa", "Nuts", "Grains & Pulses"];

export function AddProductDialog() {
  const [open, setOpen] = React.useState(false);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createProductAction, null);
  const fe = state && !state.ok ? state.fieldErrors : undefined;

  React.useEffect(() => {
    if (state?.ok) {
      const t = setTimeout(() => setOpen(false), 1200);
      return () => clearTimeout(t);
    }
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus /> Add product
        </Button>
      </DialogTrigger>
      <DialogContent title="Add export commodity" description="Specifications and pricing are visible to buyers and AI clients immediately." className="max-w-xl">
        <form action={action} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Product name" error={fe?.name}>
              <Input name="name" placeholder="e.g. Robusta Green Coffee" required />
            </Field>
            <Field label="Category" error={fe?.category}>
              <Select name="category">
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Origin country" error={fe?.origin}>
              <Input name="origin" placeholder="Indonesia" required />
            </Field>
            <Field label="Grade" error={fe?.grade}>
              <Input name="grade" placeholder="Screen 18, Grade 1" required />
            </Field>
            <Field label="Max moisture (%)" error={fe?.moisturePct}>
              <Input name="moisturePct" type="number" step="0.1" min="0" max="100" defaultValue="12" required />
            </Field>
            <Field label="HS code" error={fe?.hsCode} hint="e.g. 0901.11">
              <Input name="hsCode" placeholder="0901.11" required />
            </Field>
            <Field label="MOQ (MT)" error={fe?.moqMt}>
              <Input name="moqMt" type="number" step="0.1" min="0.1" defaultValue="10" required />
            </Field>
            <Field label="Stock (MT)" error={fe?.stockMt}>
              <Input name="stockMt" type="number" step="0.1" min="0" defaultValue="50" required />
            </Field>
            <Field label="Currency">
              <Select name="currency" defaultValue="USD">
                <option>USD</option>
                <option>EUR</option>
              </Select>
            </Field>
            <Field label="Packaging" error={fe?.packaging}>
              <Input name="packaging" placeholder="60 kg jute bags" required />
            </Field>
            <Field label="FOB price / MT" error={fe?.fobPrice}>
              <Input name="fobPrice" type="number" step="0.01" min="0" required />
            </Field>
            <Field label="CIF price / MT" error={fe?.cifPrice}>
              <Input name="cifPrice" type="number" step="0.01" min="0" required />
            </Field>
          </div>
          <Field label="Description">
            <Textarea name="description" placeholder="Tasting notes, certifications, crop year…" />
          </Field>
          {state && !state.ok && !fe && <p className="text-sm text-status-danger">{state.error}</p>}
          {state?.ok && <p className="rounded-md bg-status-delivered-bg p-2.5 text-sm text-status-delivered">{state.message}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} Add to catalog
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
