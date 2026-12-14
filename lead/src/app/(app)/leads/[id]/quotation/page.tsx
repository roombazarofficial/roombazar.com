import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, serverGet } from "@/lib/api/server";
import { Quotation } from "@/components/quotation";
import { isLeadAdmin, PLAN_TIERS, type Activity, type Lead, type LeadPlan, type PlanTier } from "@/types/lead";

export const metadata = { title: "Quotation" };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ plan?: string }>;
}) {
  const [{ id }, { plan: asked }, user] = await Promise.all([params, searchParams, currentUser()]);
  if (!user) redirect("/login");

  const [{ lead }, plans] = await Promise.all([
    serverGet<{ lead: Lead; activities: Activity[] }>(`/restaurant-leads/${id}`),
    serverGet<LeadPlan[]>("/lead-plans"),
  ]);

  const tier: PlanTier = PLAN_TIERS.includes(asked as PlanTier) ? (asked as PlanTier) : (lead.plan?.tier ?? "gold");
  const address = [lead.address, lead.area, lead.city, lead.pincode].filter(Boolean).join(", ");

  return (
    <div className="space-y-4">
      <div className="print:hidden">
        <Link href={`/leads/${lead.id}`} className="text-sm text-ink-muted hover:text-ink">
          ← {lead.restaurantName}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">Quotation</h1>
        <p className="text-sm text-ink-muted">
          Choose the plan, then save it as a PDF or print it for the owner.
        </p>
      </div>
      <Quotation
        lead={{
          id: lead.id,
          restaurantName: lead.restaurantName,
          ownerName: lead.ownerName,
          contactPhone: lead.contactPhone,
          email: lead.email,
          address,
          plan: lead.plan,
        }}
        plans={plans}
        initialTier={tier}
        preparedBy={{ name: user.name, email: user.email }}
        canDiscount={isLeadAdmin(user)}
      />
    </div>
  );
}
