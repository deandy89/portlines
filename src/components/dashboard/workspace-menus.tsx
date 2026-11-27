"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Globe, LogOut, Repeat } from "lucide-react";
import { DEMO_ACCOUNTS } from "@/lib/constants";
import { demoLoginAction, logoutAction } from "@/app/actions";
import { cn } from "@/lib/utils";

const itemCls = "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-ink-soft outline-none data-[highlighted]:bg-secondary";

/** Org card at the top of the sidebar; doubles as the demo role switcher. */
export function WorkspaceSwitcher({ orgName, role }: { orgName: string; role: "EXPORTER_ADMIN" | "BUYER" }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="flex w-full items-center gap-3 rounded-lg bg-surface-tint px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="grid size-7 place-items-center rounded-full border border-border bg-white text-ink-soft">
          <Globe className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-ink">{orgName}</span>
          <span className="block text-[11px] text-ink-muted">{role === "EXPORTER_ADMIN" ? "Exporter workspace" : "Buyer workspace"}</span>
        </span>
        <ChevronDown className="size-4 text-ink-muted" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} className="z-50 w-[232px] rounded-lg border border-border bg-white p-1.5 shadow-pop">
          <DropdownMenu.Label className="label-caps px-2.5 pb-1 pt-1.5">Switch demo role</DropdownMenu.Label>
          {(["exporter", "buyer"] as const).map((r) => {
            const current = (r === "exporter") === (role === "EXPORTER_ADMIN");
            return (
              <form key={r} action={demoLoginAction.bind(null, r)}>
                <DropdownMenu.Item asChild>
                  <button type="submit" className={cn(itemCls, current && "bg-primary-soft text-primary")}>
                    <Repeat className="size-3.5" />
                    <span className="flex-1 text-left">
                      {DEMO_ACCOUNTS[r].label}
                      <span className="block text-[11px] text-ink-muted">{DEMO_ACCOUNTS[r].org}</span>
                    </span>
                    {current && <Check className="size-3.5" />}
                  </button>
                </DropdownMenu.Item>
              </form>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function UserMenu({ name, orgName }: { name: string; orgName: string }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="flex items-center gap-3 rounded-md px-2 py-1 text-left outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring">
        <span className="hidden sm:block">
          <span className="block text-[13px] font-medium leading-tight text-ink">{name}</span>
          <span className="block text-[11px] text-ink-muted">{orgName}</span>
        </span>
        <span className="grid size-8 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary sm:hidden">{name.slice(0, 1)}</span>
        <ChevronDown className="size-4 text-ink-muted" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-48 rounded-lg border border-border bg-white p-1.5 shadow-pop">
          <form action={logoutAction}>
            <DropdownMenu.Item asChild>
              <button type="submit" className={itemCls}>
                <LogOut className="size-3.5" /> Sign out
              </button>
            </DropdownMenu.Item>
          </form>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
