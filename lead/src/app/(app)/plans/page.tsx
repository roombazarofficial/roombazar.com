import Link from "next/link";
import { currentUser, serverGet } from "@/lib/api/server";
import { PlanCard } from "@/components/plancard";
import { cn } from "@/lib/utils/classnames";
import { isLeadAdmin, type LeadPlan } from "@/types/lead";

export const metadata = { title: "Plans" };

type Search = Record<string, string | undefined>;

/**
 * The three website plans in full. The customer view drops the commission and
 * the edit buttons, so an agent can hand the phone to the owner.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const user = await currentUser();
  if (!user) return null;

  const plans = await serverGet<LeadPlan[]>("/lead-plans");
  const admin = isLeadAdmin(user);
  const customer = params.view === "customer";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            {customer ? "Restaurant website plans" : "Website plans"}
          </h1>
          <p className="text-sm text-ink-muted">
            {customer
              ? "Every plan starts with an advance; the rest is paid on handover."
              : admin
                ? "What agents sell, what each plan includes, and the commission on it. Edit any plan below."
                : "What you sell, what each plan includes, and what you earn when the lead closes."}
          </p>
        </div>

        <div className="inline-flex rounded-control border border-line-strong bg-surface p-1" role="group" aria-label="View">
          <ViewLink href="/plans" active={!customer}>
            Team view
          </ViewLink>
          <ViewLink href="/plans?view=customer" active={customer}>
            Customer view
          </ViewLink>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((plan) => (
          <PlanCard
            key={plan.tier}
            plan={plan}
            showCommission={!customer}
            editHref={admin && !customer ? `/plans/${plan.tier}/edit` : undefined}
          />
        ))}
      </div>

      {!customer && (
        <p className="text-xs text-ink-muted">
          The commission goes to the agent the lead is assigned to, once its status is Closed. A lead keeps the price and
          commission of the plan as it was when the plan was chosen.
        </p>
      )}
    </div>
  );
}

function ViewLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-[calc(var(--radius-control)-0.25rem)] px-3 py-1.5 text-sm font-medium transition-colors",
        active ? "bg-brand-50 text-brand-700" : "text-ink-muted hover:text-ink",
      )}
    >
      {children}
    </Link>
  );
}
