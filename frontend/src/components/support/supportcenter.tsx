"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/emptystate";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiRequestError } from "@/lib/api/client";
import {
  listMyTickets,
  openTicket,
  ticketCategoryLabels,
  ticketStatusLabels,
  type TicketCategory,
  type TicketStatus,
  type TicketSummary,
} from "@/lib/api/support";

export const statusTone: Record<TicketStatus, "warning" | "info" | "neutral"> = {
  open: "warning",
  inprogress: "info",
  closed: "neutral",
};

const categoryOptions = (Object.keys(ticketCategoryLabels) as TicketCategory[]).map(
  (value) => ({ value, label: ticketCategoryLabels[value] }),
);

export function SupportCenter({
  listingOptions,
  presetListingId,
  startOpen,
}: {
  listingOptions: { value: string; label: string }[];
  presetListingId: string | null;
  startOpen: boolean;
}) {
  const router = useRouter();
  const [tickets, setTickets] = useState<TicketSummary[] | null>(null);
  const [formOpen, setFormOpen] = useState(startOpen);

  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<TicketCategory>(
    presetListingId ? "listing" : "other",
  );
  const [listingId, setListingId] = useState(presetListingId ?? "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listMyTickets()
      .then(setTickets)
      .catch(() => setTickets([]));
  }, []);

  // A listing passed in the link (from a room page) may not be in the list yet.
  const options =
    presetListingId && !listingOptions.some((o) => o.value === presetListingId)
      ? [{ value: presetListingId, label: "The listing you came from" }, ...listingOptions]
      : listingOptions;

  async function submit() {
    if (subject.trim().length < 3) return setError("Add a short subject.");
    if (!message.trim()) return setError("Tell us what happened.");

    setBusy(true);
    setError(null);
    try {
      const { id } = await openTicket({
        subject: subject.trim(),
        category,
        listingId: listingId || null,
        message: message.trim(),
      });
      router.push(`/dashboard/support/${id}`);
    } catch (caught) {
      setError(
        caught instanceof ApiRequestError
          ? (Object.values(caught.body.fields ?? {})[0] ?? caught.body.message)
          : "Could not send your ticket. Try again.",
      );
      setBusy(false);
    }
  }

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Help & support</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Raise a ticket and the RoomBazar team will get back to you here and by email.
          </p>
        </div>
        {!formOpen && <Button onClick={() => setFormOpen(true)}>Raise a ticket</Button>}
      </header>

      {formOpen && (
        <section className="mt-6 space-y-4 rounded-card border border-line bg-surface p-5">
          <h2 className="text-base font-semibold text-ink">New ticket</h2>

          <Input
            label="Subject *"
            placeholder="e.g. Owner asked for advance payment"
            maxLength={140}
            value={subject}
            disabled={busy}
            onChange={(event) => setSubject(event.target.value)}
          />

          <Select
            label="What is it about? *"
            options={categoryOptions}
            value={category}
            disabled={busy}
            onChange={(event) => setCategory(event.target.value as TicketCategory)}
          />

          {options.length > 0 && (
            <Select
              label="Which listing? (optional)"
              placeholder="Not about a specific listing"
              options={options}
              value={listingId}
              disabled={busy}
              onChange={(event) => setListingId(event.target.value)}
            />
          )}

          <Textarea
            label="Describe the problem *"
            rows={5}
            maxLength={4000}
            showCount
            value={message}
            disabled={busy}
            onChange={(event) => setMessage(event.target.value)}
          />

          {error && <p className="text-sm text-danger">{error}</p>}

          <div className="flex gap-2">
            <Button loading={busy} onClick={() => void submit()}>
              Send ticket
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold text-ink">Your tickets</h2>

        {tickets === null ? (
          <div className="space-y-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : tickets.length === 0 ? (
          <EmptyState
            title="No tickets yet"
            description="If something goes wrong with a listing, an owner or your account, raise a ticket and we will help."
          />
        ) : (
          <ul className="space-y-2">
            {tickets.map((ticket) => (
              <li key={ticket.id}>
                <Link
                  href={`/dashboard/support/${ticket.id}`}
                  className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface p-4 transition-colors hover:border-line-strong"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{ticket.subject}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {ticket.reference} · {ticketCategoryLabels[ticket.category]}
                      {ticket.myRole === "lister" && " · About your listing"} · Updated{" "}
                      {new Date(ticket.lastMessageAt).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                  <Badge tone={statusTone[ticket.status]}>{ticketStatusLabels[ticket.status]}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
