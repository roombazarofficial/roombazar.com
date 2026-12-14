import { currentUser, serverGet } from "@/lib/api/server";
import { LeadForm } from "@/components/leadform";
import { isLeadAdmin, type TeamMember } from "@/types/lead";

export const metadata = { title: "Add lead" };

export default async function Page() {
  const user = await currentUser();
  if (!user) return null;
  const agents = isLeadAdmin(user) ? await serverGet<TeamMember[]>("/lead-agents") : undefined;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Add restaurant lead</h1>
        <p className="text-sm text-ink-muted">Only the restaurant name is required. Choose the plan later, on the lead page.</p>
      </div>
      <LeadForm agents={agents} me={{ id: user.id, name: user.name }} />
    </div>
  );
}
