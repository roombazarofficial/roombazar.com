"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/emptystate";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiRequestError } from "@/lib/api/client";
import { routes } from "@/lib/constants/routes";
import { cn } from "@/lib/utils/classnames";
import {
  getMyTicket,
  replyToTicket,
  ticketCategoryLabels,
  ticketStatusLabels,
  type TicketDetail,
} from "@/lib/api/support";
import { statusTone } from "./supportcenter";

export function TicketThread({ ticketId }: { ticketId: string }) {
  const [data, setData] = useState<TicketDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMyTicket(ticketId)
      .then(setData)
      .catch(() => setMissing(true));
  }, [ticketId]);

  async function send() {
    if (!text.trim() || !data) return;
    setBusy(true);
    setError(null);
    try {
      const message = await replyToTicket(ticketId, text.trim());
      setData({ ...data, messages: [...data.messages, message] });
      setText("");
    } catch (caught) {
      setError(
        caught instanceof ApiRequestError ? caught.body.message : "Could not send. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (missing) {
    return (
      <EmptyState
        title="Ticket not found"
        description="It may belong to another account."
        action={<Link href="/dashboard/support" className="text-brand-700 underline">Back to support</Link>}
      />
    );
  }

  if (!data) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  const { ticket, listing, messages } = data;
  const closed = ticket.status === "closed";

  return (
    <div>
      <Link href="/dashboard/support" className="text-sm text-ink-muted hover:text-ink">
        ← All tickets
      </Link>

      <header className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">{ticket.subject}</h1>
          <p className="mt-1 text-xs text-ink-muted">
            {ticket.reference} · {ticketCategoryLabels[ticket.category]} · Opened{" "}
            {new Date(ticket.createdAt).toLocaleString("en-IN")}
          </p>
          {listing && (
            <p className="mt-1 text-sm">
              Listing:{" "}
              <Link href={routes.listing(listing.slug)} className="text-brand-700 underline">
                {listing.title}
              </Link>
            </p>
          )}
          {ticket.myRole === "lister" && (
            <p className="mt-2 text-sm text-ink-muted">
              RoomBazar support has a question about your listing. The customer cannot see this
              conversation.
            </p>
          )}
        </div>
        <Badge tone={statusTone[ticket.status]}>{ticketStatusLabels[ticket.status]}</Badge>
      </header>

      <ol className="mt-6 space-y-3">
        {messages.map((message) => (
          <li
            key={message.id}
            className={cn(
              "max-w-[85%] rounded-card border p-3",
              message.fromMe
                ? "ml-auto border-brand-100 bg-brand-50"
                : "border-line bg-surface",
            )}
          >
            <p className="text-xs font-medium text-ink-muted">
              {message.fromMe ? "You" : message.fromSupport ? "RoomBazar support" : "Customer"} ·{" "}
              {new Date(message.createdAt).toLocaleString("en-IN")}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{message.text}</p>
          </li>
        ))}
      </ol>

      {closed ? (
        <p className="mt-6 rounded-card border border-line bg-surface-muted p-4 text-sm text-ink-muted">
          This ticket is closed.{" "}
          <Link href="/dashboard/support?new=1" className="text-brand-700 underline">
            Raise a new ticket
          </Link>{" "}
          if you still need help.
        </p>
      ) : (
        <div className="mt-6 space-y-2">
          <Textarea
            label="Reply"
            rows={3}
            maxLength={4000}
            value={text}
            disabled={busy}
            onChange={(event) => setText(event.target.value)}
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button loading={busy} disabled={!text.trim()} onClick={() => void send()}>
            Send reply
          </Button>
        </div>
      )}
    </div>
  );
}
