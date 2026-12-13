import { notFound } from "next/navigation";
import { currentUser, serverGet } from "@/lib/api/server";
import { AgentsManager } from "@/components/agentsmanager";
import { isLeadAdmin, type TeamMember } from "@/types/lead";

export const metadata = { title: "Agents" };

export default async function Page() {
  const user = await currentUser();
  if (!user || !isLeadAdmin(user)) notFound();

  const agents = await serverGet<TeamMember[]>("/lead-agents");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Field agents</h1>
        <p className="text-sm text-ink-muted">
          Make a login for each field agent and give them the email and password. They sign in on the
          same page as you and see only their own leads.
        </p>
      </div>
      <AgentsManager agents={agents} />
    </div>
  );
}
