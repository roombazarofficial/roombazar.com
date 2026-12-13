import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser, serverGet } from "@/lib/api/server";
import { PlanEditForm } from "@/components/planeditform";
import { isLeadAdmin, type LeadPlan } from "@/types/lead";

export const metadata = { title: "Edit plan" };

/** Lead admins only; for anyone else the page does not exist, as in the API. */
export default async function Page({ params }: { params: Promise<{ tier: string }> }) {
  const { tier } = await params;
  const user = await currentUser();
  if (!user || !isLeadAdmin(user)) notFound();

  const plans = await serverGet<LeadPlan[]>("/lead-plans");
  const plan = plans.find((row) => row.tier === tier);
  if (!plan) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href={`/plans#${plan.tier}`} className="text-sm text-ink-muted hover:text-ink">
        ← All plans
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Edit {plan.name}</h1>
        <p className="text-sm text-ink-muted">Agents see the changes as soon as you save.</p>
      </div>
      <PlanEditForm plan={plan} />
    </div>
  );
}
