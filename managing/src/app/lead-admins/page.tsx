import { LeadAdminsManager } from "@/components/managing/leadadminsmanager";

export const metadata = { title: "Lead admins" };

export default function Page() {
  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Lead admins
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Accounts for the people who run the restaurant sales team. A lead
          admin signs in to the lead app, creates the field agent accounts and
          manages every lead. Account changes are audited.
        </p>
      </header>

      <LeadAdminsManager />
    </div>
  );
}
