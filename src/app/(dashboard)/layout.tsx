import Link from "next/link";
import { Bell, Search } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Logo } from "@/components/logo";
import { SidebarNav } from "@/components/dashboard/sidebar-nav";
import { Breadcrumb } from "@/components/dashboard/breadcrumb";
import { UserMenu, WorkspaceSwitcher } from "@/components/dashboard/workspace-menus";
import { AgentDrawer } from "@/components/agent/agent-drawer";
import { orderScope, sampleScope } from "@/lib/services/scope";
import { sessionToolContext } from "@/lib/auth";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSession();
  const ctx = sessionToolContext(user);
  const isExporter = user.role === "EXPORTER_ADMIN";

  const [documents, samples] = await Promise.all([
    prisma.tradeDocument.count({
      where: {
        order: { ...orderScope(ctx), status: { notIn: ["PENDING_APPROVAL", "CANCELLED"] } },
        status: isExporter ? "MISSING" : "PENDING_REVIEW",
      },
    }),
    prisma.sampleRequest.count({ where: { ...sampleScope(ctx), status: isExporter ? "REQUESTED" : { in: ["REQUESTED", "APPROVED", "SHIPPED"] } } }),
  ]);

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col border-r border-border bg-white px-3 py-5 lg:flex">
        <Link href="/overview" className="px-3" aria-label="Portline overview">
          <Logo />
        </Link>
        <div className="mt-6">
          <WorkspaceSwitcher orgName={user.organization.name} role={user.role} />
        </div>
        <SidebarNav badges={{ documents, samples }} />
        <div className="mt-auto rounded-lg bg-surface-subtle p-3 text-[11px] leading-relaxed text-ink-muted">
          <span className="font-medium text-ink">Demo workspace.</span> Data is seeded; switch roles from the org card above.
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-white/95 px-5 backdrop-blur lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/overview" className="lg:hidden" aria-label="Portline overview">
              <Logo size="sm" />
            </Link>
            <div className="hidden lg:block">
              <Breadcrumb />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <AgentDrawer role={user.role} />
            <Link href="/catalog" aria-label="Search catalog" className="grid size-9 place-items-center rounded-md text-ink-soft hover:bg-secondary">
              <Search className="size-4" />
            </Link>
            <Link href="/overview#attention" aria-label="Notifications" className="relative grid size-9 place-items-center rounded-md text-ink-soft hover:bg-secondary">
              <Bell className="size-4" />
              <span className="absolute right-2 top-2 size-1.5 rounded-full bg-primary" />
            </Link>
            <UserMenu name={user.name} orgName={user.organization.name} />
          </div>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b border-border bg-white px-4 py-2 lg:hidden" aria-label="Mobile">
          {["overview", "catalog", "orders", "shipments", "documents", "samples", "integrations"].map((p) => (
            <Link key={p} href={`/${p}`} className="whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] capitalize text-ink-soft hover:bg-secondary">
              {p === "integrations" ? "AI & MCP" : p}
            </Link>
          ))}
        </nav>
        <main className="flex-1 px-5 py-8 lg:px-8">
          <div className="mx-auto max-w-[1180px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
