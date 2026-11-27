"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { ActionResult } from "@/app/actions";

/** Button wired to a server action; shows pending state and inline error. */
export function ActionButton({
  action,
  children,
  pendingLabel,
  onDone,
  ...props
}: Omit<ButtonProps, "onClick"> & { action: () => Promise<ActionResult>; pendingLabel?: string; onDone?: (r: ActionResult) => void }) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        {...props}
        disabled={pending || props.disabled}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const r = await action();
            if (!r.ok) setError(r.error);
            else router.refresh();
            onDone?.(r);
          });
        }}
      >
        {pending ? <Loader2 className="animate-spin" /> : null}
        {pending && pendingLabel ? pendingLabel : children}
      </Button>
      {error ? <span className="max-w-[260px] text-xs text-status-danger">{error}</span> : null}
    </span>
  );
}
