import { Check } from "lucide-react";
import { MILESTONE_STEPS } from "@/lib/constants";
import { cn, formatShortDate } from "@/lib/utils";

interface M {
  step: string;
  position: number;
  completedAt: Date | string | null;
}

/**
 * Horizontal 5-step milestone tracker (Figma "Shipment tracking" style):
 * filled dot = done, ringed dot = current, hollow = pending. Optional completion dates.
 */
export function MilestoneTracker({ milestones, compact = false, showDates = false }: { milestones: M[]; compact?: boolean; showDates?: boolean }) {
  const sorted = [...milestones].sort((a, b) => a.position - b.position);
  const currentIdx = sorted.findIndex((m) => !m.completedAt);
  const n = sorted.length;
  const doneCount = sorted.filter((m) => !!m.completedAt).length;
  // line fill spans from first dot centre to the current dot centre
  const fillPct = n > 1 ? (Math.min(currentIdx === -1 ? n - 1 : currentIdx, n - 1) / (n - 1)) * 100 : 0;

  return (
    <div className="w-full" role="list" aria-label="Shipment milestones">
      <div className="relative">
        <div className="absolute left-[10%] right-[10%] top-[7px] h-[2px] rounded bg-[#D5DDE8]" />
        <div className="absolute left-[10%] top-[7px] h-[2px] rounded bg-primary transition-all" style={{ width: `${fillPct * 0.8}%` }} />
        <div className="relative grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {sorted.map((m, i) => {
            const done = !!m.completedAt;
            const current = i === currentIdx;
            const meta = MILESTONE_STEPS.find((s) => s.key === m.step);
            return (
              <div key={m.step} role="listitem" className="flex flex-col items-center text-center">
                <span
                  className={cn(
                    "z-10 grid size-4 place-items-center rounded-full border-2 bg-white",
                    done ? "border-primary bg-primary text-white" : current ? "border-primary" : "border-[#C3CDDA]",
                  )}
                  aria-current={current ? "step" : undefined}
                >
                  {done ? <Check className="size-2.5 stroke-[3]" /> : current ? <span className="size-1.5 rounded-full bg-primary" /> : null}
                </span>
                <span
                  className={cn(
                    "mt-2 px-1 leading-tight",
                    compact ? "text-[10px]" : "text-[11px]",
                    current ? "font-semibold text-ink" : done ? "text-ink-soft" : "text-ink-muted",
                  )}
                >
                  {compact ? meta?.short : meta?.label}
                </span>
                {showDates && (
                  <span className="mt-0.5 text-[10px] text-ink-faint">{m.completedAt ? formatShortDate(m.completedAt) : current ? "In progress" : "—"}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <span className="sr-only">{doneCount} of {n} milestones complete</span>
    </div>
  );
}
