import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium leading-5", {
  variants: {
    tone: {
      blue: "bg-status-transit-bg text-status-transit",
      amber: "bg-status-customs-bg text-status-customs",
      green: "bg-status-delivered-bg text-status-delivered",
      red: "bg-status-danger-bg text-status-danger",
      gray: "bg-status-neutral-bg text-status-neutral",
    },
  },
  defaultVariants: { tone: "gray" },
});

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export function Badge({ className, tone, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
