"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, FileText, FlaskConical, LayoutGrid, Package, Ship, ClipboardList } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/overview", label: "Overview", icon: LayoutGrid },
  { href: "/catalog", label: "Catalog", icon: Package },
  { href: "/orders", label: "Orders", icon: ClipboardList },
  { href: "/shipments", label: "Shipments", icon: Ship },
  { href: "/documents", label: "Documents", icon: FileText, badgeKey: "documents" },
  { href: "/samples", label: "Sample orders", icon: FlaskConical, badgeKey: "samples" },
  { href: "/integrations", label: "AI & MCP", icon: Bot },
] as const;

export const NAV_LABELS: Record<string, string> = Object.fromEntries(ITEMS.map((i) => [i.href, i.label]));

export function SidebarNav({ badges }: { badges: { documents: number; samples: number } }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Workspace" className="mt-6">
      <p className="label-caps px-3">Workspace</p>
      <ul className="mt-2 space-y-0.5">
        {ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const badge = "badgeKey" in item ? badges[item.badgeKey] : 0;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-[13.5px] transition-colors",
                  active ? "bg-primary-soft font-medium text-primary" : "text-ink-soft hover:bg-secondary",
                )}
              >
                <item.icon className="size-4" />
                <span className="flex-1">{item.label}</span>
                {badge > 0 && (
                  <span className={cn("rounded-md px-1.5 text-[11px] font-medium", active ? "bg-white text-primary" : "bg-secondary text-ink-muted")}>{badge}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
