import Link from "next/link";
import { StatusBadge } from "@/components/statusbadge";
import { LeadPhoto } from "@/components/leadphoto";
import { FOLLOW_UP_STATUSES, formatDate, isOverdue, TYPE_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils/classnames";
import type { Lead } from "@/types/lead";

export function LeadCard({ lead, showAgent }: { lead: Lead; showAgent?: boolean }) {
  const followsUp = FOLLOW_UP_STATUSES.includes(lead.status);
  const overdue = followsUp && isOverdue(lead.nextFollowUpAt);
  const place = [lead.area, lead.city].filter(Boolean).join(", ");
  const cover = lead.photoUrls[0];

  return (
    // min-w-0: in a grid, let the card shrink so long names truncate instead of overflowing.
    <li className="min-w-0">
      <Link
        href={`/leads/${lead.id}`}
        className="flex gap-3 rounded-card border border-line bg-surface p-3 shadow-card transition-colors hover:border-brand-200"
      >
        <span className="relative size-14 shrink-0 overflow-hidden rounded-control bg-surface-sunken">
          {cover ? (
            <LeadPhoto src={cover} alt="" sizes="56px" />
          ) : (
            <span aria-hidden className="flex size-full items-center justify-center text-lg font-semibold text-ink-subtle">
              {lead.restaurantName.charAt(0).toUpperCase()}
            </span>
          )}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            {/* The name is what an agent scans for: wrap to two lines before cutting it. */}
            <span className="line-clamp-2 min-w-0 font-semibold break-words text-ink">{lead.restaurantName}</span>
            <StatusBadge status={lead.status} />
          </span>
          <span className="block truncate text-sm text-ink-muted">
            {[lead.ownerName, place].filter(Boolean).join(" · ") || "No owner or location yet"}
          </span>
          <span className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-ink-subtle">
            {lead.restaurantType && <span>{TYPE_LABEL[lead.restaurantType]}</span>}
            {lead.plan && <span className="font-medium text-ink-muted">{lead.plan.name} plan</span>}
            {lead.status === "open" && <span className="font-medium text-ink-muted">Work {lead.workProgress}% done</span>}
            {followsUp && lead.nextFollowUpAt && (
              <span className={cn(overdue && "font-semibold text-danger")}>
                Follow up {formatDate(lead.nextFollowUpAt)}
                {overdue && " (due)"}
              </span>
            )}
            {showAgent && <span>Agent: {lead.agentName}</span>}
          </span>
        </span>
      </Link>
    </li>
  );
}
