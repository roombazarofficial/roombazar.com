import { currentUser, serverGet } from "@/lib/api/server";
import { LeadForm } from "@/components/leadform";
import { isLeadAdmin, type LeadPlan, type TeamMember } from "@/types/lead";

export const metadata = { title: "Add lead" };

export default async function Page() {
  const user = await currentUser();
  if (!user) return null;
  const [agents, plans] = await Promise.all([
    isLeadAdmin(user) ? serverGet<TeamMember[]>("/lead-agents") : Promise.resolve(undefined),
    serverGet<LeadPlan[]>("/lead-plans"),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Add restaurant lead</h1>
        <p className="text-sm text-ink-muted">Record the restaurant now; you can fill in the rest later.</p>
      </div>
      <LeadForm agents={agents} plans={plans} me={{ id: user.id, name: user.name }} />
    </div>
  );
}
