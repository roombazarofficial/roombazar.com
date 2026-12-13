import { currentUser, serverGet } from "@/lib/api/server";
import { LeadForm } from "@/components/leadform";
import { isLeadAdmin, type Activity, type Lead, type LeadPlan, type TeamMember } from "@/types/lead";

export const metadata = { title: "Edit lead" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return null;

  const [{ lead }, agents, plans] = await Promise.all([
    serverGet<{ lead: Lead; activities: Activity[] }>(`/restaurant-leads/${id}`),
    isLeadAdmin(user) ? serverGet<TeamMember[]>("/lead-agents") : Promise.resolve(undefined),
    serverGet<LeadPlan[]>("/lead-plans"),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Edit {lead.restaurantName}</h1>
      <LeadForm lead={lead} agents={agents} plans={plans} me={{ id: user.id, name: user.name }} />
    </div>
  );
}
