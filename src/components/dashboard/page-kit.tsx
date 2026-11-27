import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-ink">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, icon: Icon, value, side, sideTone, foot }: { label: string; icon: React.ComponentType<{ className?: string }>; value: string; side?: string; sideTone?: "amber" | "green" | "muted"; foot?: string }) {
  return (
    <div className="rounded-xl border border-border bg-white p-5 shadow-card">
      <div className="flex items-start justify-between">
        <p className="text-[13px] text-ink-soft">{label}</p>
        <Icon className="size-4 text-ink-faint" />
      </div>
      <div className="mt-3 flex items-baseline gap-3">
        <span className="text-[32px] font-medium leading-none tracking-tight text-ink tabular-nums">{value}</span>
        {side && (
          <span className={cn("text-xs", sideTone === "amber" ? "text-status-customs" : sideTone === "green" ? "text-status-delivered" : "text-ink-muted")}>{side}</span>
        )}
      </div>
      {foot && <p className="mt-3 text-xs text-ink-muted">{foot}</p>}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-input bg-white px-6 py-14 text-center">
      <p className="text-[15px] font-medium text-ink">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-ink-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
