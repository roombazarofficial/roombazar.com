import Link from "next/link";
import { serverGet } from "@/lib/api/server";
import { ProcessForm } from "@/components/processform";
import { StatusBadge } from "@/components/statusbadge";
import { buttonStyles } from "@/components/ui/button";
import type { Activity, Lead } from "@/types/lead";

export const metadata = { title: "Process" };

/** Work updates for an open lead: percent done, deposits and receipts. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { lead } = await serverGet<{ lead: Lead; activities: Activity[] }>(`/restaurant-leads/${id}`);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href={`/leads/${lead.id}`} className="text-sm text-ink-muted hover:text-ink">
        ← {lead.restaurantName}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Process</h1>
        <p className="text-sm text-ink-muted">Work done and deposits for {lead.restaurantName}</p>
      </div>

      {lead.status === "open" ? (
        <ProcessForm lead={lead} />
      ) : (
        <div className="rounded-card border border-line bg-surface p-5 shadow-card">
          <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
            This lead is <StatusBadge status={lead.status} />
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            {lead.status === "closed"
              ? "The work is finished, so there is nothing left to process."
              : "Work updates are for open leads. Set the status to Open when the work starts."}
          </p>
          <Link href={`/leads/${lead.id}`} className={buttonStyles({ size: "sm", variant: "secondary", className: "mt-4" })}>
            Back to the lead
          </Link>
        </div>
      )}
    </div>
  );
}
