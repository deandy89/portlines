"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { loginAction, type ActionResult } from "@/app/actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(loginAction, null);
  const fe = state && !state.ok ? state.fieldErrors : undefined;
  return (
    <form action={action} className="mt-7 space-y-4" noValidate>
      <Field label="Work email" error={fe?.email}>
        <Input name="email" type="email" autoComplete="email" placeholder="you@company.com" required />
      </Field>
      <Field label="Password" error={fe?.password}>
        <Input name="password" type="password" autoComplete="current-password" placeholder="••••••••" required />
      </Field>
      {state && !state.ok && !fe ? <p className="text-sm text-status-danger">{state.error}</p> : null}
      {state && !state.ok && fe && !fe.email && !fe.password ? <p className="text-sm text-status-danger">{state.error}</p> : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Log in
      </Button>
    </form>
  );
}
