"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import {
  listSupportTickets,
  supportCategoryLabels,
  supportStatusLabels,
  type SupportTicketList,
  type SupportTicketStatus,
} from "@/lib/api/superadmin";
import { cn } from "@/lib/utils/classnames";

export const supportTone: Record<SupportTicketStatus, "warning" | "info" | "neutral"> = {
  open: "warning",
  inprogress: "info",
  closed: "neutral",
};

const filters: { value: SupportTicketStatus | null; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "inprogress", label: "In progress" },
  { value: "closed", label: "Closed" },
  { value: null, label: "All" },
];

export function SupportQueue() {
  const [status, setStatus] = useState<SupportTicketStatus | null>("open");
  const [data, setData] = useState<SupportTicketList | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    listSupportTickets(status)
      .then(setData)
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : "Could not load tickets"),
      );
  }, [status]);

  return (
    <div>
      <h1 className="text-2xl font-semibold text-ink">Support tickets</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Customer requests. Reply, ask the lister, then close the ticket.
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        {filters.map((filter) => {
          const count =
            filter.value && data ? data.counts[filter.value] : null;
          return (
            <button
              key={filter.label}
              type="button"
              onClick={() => setStatus(filter.value)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm",
                status === filter.value
                  ? "border-brand-600 bg-brand-50 text-brand-700"
                  : "border-line bg-surface text-ink-muted hover:text-ink",
              )}
            >
              {filter.label}
              {count !== null && ` (${count})`}
            </button>
          );
        })}
      </div>

      {error && <p className="mt-4 text-sm text-danger">{error}</p>}

      {!data ? (
        <p className="mt-6 text-sm text-ink-muted">Loading…</p>
      ) : data.items.length === 0 ? (
        <p className="mt-6 rounded-card border border-line bg-surface p-5 text-sm text-ink-muted">
          No tickets here.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-line rounded-card border border-line bg-surface">
          {data.items.map((ticket) => (
            <li key={ticket.id}>
              <Link
                href={`/support/${ticket.id}`}
                className="flex items-start justify-between gap-3 p-4 hover:bg-surface-muted"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{ticket.subject}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {ticket.reference} · {supportCategoryLabels[ticket.category] ?? ticket.category} ·{" "}
                    {ticket.customer?.name ?? "Deleted user"}
                    {ticket.lister && ` · Lister: ${ticket.lister.name}`} · Updated{" "}
                    {new Date(ticket.lastMessageAt).toLocaleString("en-IN")}
                  </p>
                </div>
                <Badge tone={supportTone[ticket.status]}>{supportStatusLabels[ticket.status]}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
