import { cn } from "@/lib/utils";

export function Logo({ className, size = "md" }: { className?: string; size?: "sm" | "md" | "lg" }) {
  const s = size === "lg" ? "text-[26px]" : size === "sm" ? "text-lg" : "text-[22px]";
  return (
    <span className={cn("font-semibold tracking-tight text-ink", s, className)}>
      portline<span className="text-primary">.</span>
    </span>
  );
}
