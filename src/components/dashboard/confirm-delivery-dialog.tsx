"use client";

import * as React from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, PackageCheck, Star } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Select, Textarea } from "@/components/ui/input";
import { confirmOrderDeliveryAction, confirmSampleReceiptAction, type ActionResult } from "@/app/actions";
import { ORDER_DELIVERY_CONDITIONS, SAMPLE_REVIEW_OUTCOMES } from "@/lib/constants";
import { cn, formatDate } from "@/lib/utils";

function StarPicker({ name, value, onChange }: { name: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <input type="hidden" name={name} value={value} />
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          aria-label={`Rate ${n} out of 5`}
          className="rounded-md p-1 transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Star className={cn("size-5", n <= value ? "fill-amber-400 text-amber-500" : "text-ink-faint")} />
        </button>
      ))}
      <span className="ml-1 text-xs text-ink-muted">{value}/5</span>
    </div>
  );
}

/** Buyer modal to confirm bulk cargo has arrived and submit a delivery & quality review. */
export function ConfirmOrderDeliveryDialog({ orderId, orderCode }: { orderId: string; orderCode: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [rating, setRating] = React.useState(5);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(confirmOrderDeliveryAction, null);
  const fe = state && !state.ok ? state.fieldErrors : undefined;

  React.useEffect(() => {
    if (state?.ok) {
      router.refresh();
      const t = setTimeout(() => setOpen(false), 1100);
      return () => clearTimeout(t);
    }
  }, [state, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <PackageCheck /> Goods received &amp; review
        </Button>
      </DialogTrigger>
      <DialogContent
        title={`Confirm delivery for ${orderCode}`}
        description="Confirm that the cargo is in your hands and share your quality & delivery review. Submitting marks this order as Completed."
      >
        <form action={action} className="space-y-4">
          <input type="hidden" name="orderId" value={orderId} />
          <Field label="Cargo condition on arrival" error={fe?.deliveryCondition}>
            <Select name="deliveryCondition" defaultValue="GOOD">
              {ORDER_DELIVERY_CONDITIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Overall rating" error={fe?.reviewRating}>
            <StarPicker name="reviewRating" value={rating} onChange={setRating} />
          </Field>
          <Field label="Review notes" hint="Comment on bag condition, moisture/grade match, or documentation accuracy.">
            <Textarea name="reviewNotes" placeholder="Container seal intact, moisture and grade matched contract specifications…" />
          </Field>
          {state && !state.ok && !fe && <p className="text-sm text-status-danger">{state.error}</p>}
          {state?.ok && <p className="rounded-md bg-status-delivered-bg p-2.5 text-sm text-status-delivered">{state.message}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !!state?.ok}>
              {pending && <Loader2 className="animate-spin" />} Confirm received &amp; complete order
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Buyer modal to confirm sample parcel arrival and submit evaluation results. */
export function ConfirmSampleReceiptDialog({ sampleId, sampleCode, productName }: { sampleId: string; sampleCode: string; productName: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [rating, setRating] = React.useState(5);
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(confirmSampleReceiptAction, null);
  const fe = state && !state.ok ? state.fieldErrors : undefined;

  React.useEffect(() => {
    if (state?.ok) {
      router.refresh();
      const t = setTimeout(() => setOpen(false), 1100);
      return () => clearTimeout(t);
    }
  }, [state, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <PackageCheck /> Sample received &amp; review
        </Button>
      </DialogTrigger>
      <DialogContent
        title={`Confirm & review sample ${sampleCode}`}
        description={`Let the exporter know ${productName} arrived and share your lab or cupping evaluation.`}
      >
        <form action={action} className="space-y-4">
          <input type="hidden" name="sampleId" value={sampleId} />
          <Field label="Evaluation outcome" error={fe?.reviewOutcome}>
            <Select name="reviewOutcome" defaultValue="MATCHES_SPEC">
              {SAMPLE_REVIEW_OUTCOMES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Quality rating" error={fe?.reviewRating}>
            <StarPicker name="reviewRating" value={rating} onChange={setRating} />
          </Field>
          <Field label="Lab / quality notes" hint="Share moisture reading, cupping score, aroma, or defects observed.">
            <Textarea name="reviewNotes" placeholder="Moisture 11.8%, clean cup, ready to proceed with a 20' FCL order…" />
          </Field>
          {state && !state.ok && !fe && <p className="text-sm text-status-danger">{state.error}</p>}
          {state?.ok && <p className="rounded-md bg-status-delivered-bg p-2.5 text-sm text-status-delivered">{state.message}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !!state?.ok}>
              {pending && <Loader2 className="animate-spin" />} Confirm &amp; submit review
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Displays buyer's submitted delivery & quality review for both roles. */
export function ReviewSummary({
  rating,
  badgeLabel,
  badgeTone,
  notes,
  reviewedAt,
}: {
  rating: number;
  badgeLabel: string;
  badgeTone: "green" | "amber" | "red";
  notes?: string | null;
  reviewedAt?: Date | string | null;
}) {
  return (
    <div className="rounded-lg border border-border bg-surface-subtle p-3.5 text-[13px]">
      <div className="flex flex-wrap items-center gap-2">
        <CheckCircle2 className="size-4 text-status-delivered" />
        <span className="font-medium text-ink">Buyer review</span>
        <Badge tone={badgeTone}>{badgeLabel}</Badge>
        <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-ink">
          <Star className="size-3.5 fill-amber-400 text-amber-500" /> {rating}/5
          {reviewedAt ? <span className="ml-1 font-normal text-ink-muted">· {formatDate(reviewedAt)}</span> : null}
        </span>
      </div>
      {notes ? <p className="mt-2 text-xs leading-relaxed text-ink-soft">“{notes}”</p> : null}
    </div>
  );
}
