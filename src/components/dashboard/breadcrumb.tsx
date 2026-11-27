"use client";

import { usePathname } from "next/navigation";
import { NAV_LABELS } from "./sidebar-nav";

export function Breadcrumb() {
  const pathname = usePathname();
  const base = "/" + (pathname.split("/")[1] ?? "");
  const parts = pathname.split("/").filter(Boolean);
  const label = NAV_LABELS[base] ?? "Overview";
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] text-ink-muted">
      <span>Workspace</span>
      <span>/</span>
      <span className={parts.length > 1 ? "" : "text-ink"}>{label}</span>
      {parts.length > 1 && (
        <>
          <span>/</span>
          <span className="text-ink">Details</span>
        </>
      )}
    </nav>
  );
}
