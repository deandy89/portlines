import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Building2, Globe2 } from "lucide-react";
import { Logo } from "@/components/logo";
import { getSession } from "@/lib/auth";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/constants";
import { demoLoginAction } from "@/app/actions";
import { LoginForm } from "./login-form";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getSession()) redirect("/overview");
  const { error } = await searchParams;

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      {/* Left: sign-in */}
      <div className="flex flex-col bg-white px-6 py-8 sm:px-12">
        <Link href="/" aria-label="Portline home">
          <Logo />
        </Link>
        <div className="mx-auto my-auto w-full max-w-[380px] py-12">
          <p className="eyebrow">Welcome back</p>
          <h1 className="mt-3 text-[28px] font-medium tracking-tight text-ink">Log in to your workspace</h1>
          <p className="mt-2 text-sm text-ink-muted">Your documents, shipments and partners. In sync.</p>
          {error === "seed" && (
            <p className="mt-4 rounded-md bg-status-danger-bg p-3 text-sm text-status-danger">
              Demo users were not found. Run <code>npm run db:seed</code> first.
            </p>
          )}
          {error === "db" && (
            <p className="mt-4 rounded-md bg-status-danger-bg p-3 text-sm text-status-danger">
              Database is unreachable. Start local PostgreSQL with <code>npm run db:local</code> (or check <code>DATABASE_URL</code> in <code>.env</code>).
            </p>
          )}
          <LoginForm />
          <p className="mt-6 text-xs text-ink-muted">
            Demo password for every seeded account: <code className="rounded bg-secondary px-1 py-0.5">{DEMO_PASSWORD}</code>
          </p>
        </div>
        <p className="text-xs text-ink-faint">© 2026 Portline · Less paperwork. More progress.</p>
      </div>

      {/* Right: one-click demo */}
      <div id="demo" className="flex items-center bg-surface-hero px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-[520px]">
          <p className="eyebrow">One-click demo</p>
          <h2 className="mt-3 text-2xl font-medium tracking-tight text-ink">See both sides of the trade.</h2>
          <p className="mt-2 text-sm text-ink-muted">No sign-up. Pick a role and explore with realistic seeded data. You can switch roles any time from the top bar.</p>

          <div className="mt-8 space-y-4">
            {(["exporter", "buyer"] as const).map((role) => {
              const a = DEMO_ACCOUNTS[role];
              const Icon = role === "exporter" ? Building2 : Globe2;
              return (
                <form key={role} action={demoLoginAction.bind(null, role)}>
                  <button
                    type="submit"
                    className="group flex w-full items-center gap-4 rounded-xl border border-border bg-white p-5 text-left shadow-card transition hover:border-primary/50 hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
                      <Icon className="size-5" />
                    </span>
                    <span className="flex-1">
                      <span className="block text-[15px] font-semibold text-ink">Continue as {a.label}</span>
                      <span className="block text-xs text-ink-muted">{a.org}</span>
                      <span className="mt-1 block text-[13px] text-ink-soft">{a.blurb}</span>
                    </span>
                    <ArrowRight className="size-4 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-primary" />
                  </button>
                </form>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
