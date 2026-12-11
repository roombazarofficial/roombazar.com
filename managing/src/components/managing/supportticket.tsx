"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  closeSupportTicket,
  getSupportTicket,
  involveSupportLister,
  reopenSupportTicket,
  replySupportTicket,
  supportCategoryLabels,
  supportStatusLabels,
  type SupportTicketDetail,
} from "@/lib/api/superadmin";
import { cn } from "@/lib/utils/classnames";
import { supportTone } from "./supportqueue";

const publicSite = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export function SupportTicketView({ id }: { id: string }) {
  const [data, setData] = useState<SupportTicketDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSupportTicket(id)
      .then(setData)
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : "Could not load ticket"),
      );
  }, [id]);

  async function run(action: () => Promise<SupportTicketDetail>) {
    setBusy(true);
    setError(null);
    try {
      setData(await action());
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong");
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return error ? (
      <p className="text-sm text-danger">{error}</p>
    ) : (
      <p className="text-sm text-ink-muted">Loading…</p>
    );
  }

  const { ticket, customer, lister, listing } = data;
  const closed = ticket.status === "closed";
  const customerThread = data.messages.filter((m) => m.channel === "customer");
  const listerThread = data.messages.filter((m) => m.channel === "lister");

  return (
    <div>
      <Link href="/support" className="text-sm text-ink-muted hover:text-ink">
        ← All tickets
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">{ticket.subject}</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {ticket.reference} · {supportCategoryLabels[ticket.category] ?? ticket.category} · Opened{" "}
            {new Date(ticket.createdAt).toLocaleString("en-IN")}
            {closed && data.closedBy && ` · Closed by ${data.closedBy.name}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={supportTone[ticket.status]}>{supportStatusLabels[ticket.status]}</Badge>
          {closed ? (
            <Button
              size="sm"
              variant="secondary"
              loading={busy}
              onClick={() => void run(() => reopenSupportTicket(id))}
            >
              Reopen
            </Button>
          ) : (
            <Button
              size="sm"
              variant="danger"
              loading={busy}
              onClick={() => {
                if (window.confirm("Close this ticket? The customer will be told by email.")) {
                  void run(() => closeSupportTicket(id));
                }
              }}
            >
              Close ticket
            </Button>
          )}
        </div>
      </div>

      {error && <p className="mt-3 text-sm text-danger">{error}</p>}

      <dl className="mt-6 grid gap-4 rounded-card border border-line bg-surface p-5 sm:grid-cols-3">
        <Person title="Customer" person={customer} />
        <div>
          <dt className="text-xs text-ink-muted">Listing</dt>
          <dd className="mt-1 text-sm">
            {listing ? (
              <>
                <a
                  href={`${publicSite}/room/${listing.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-ink underline"
                >
                  {listing.title}
                </a>
                <span className="text-ink-muted"> · {listing.status}</span>
              </>
            ) : (
              <span className="text-ink-muted">Not about a listing</span>
            )}
          </dd>
        </div>
        <Person title="Lister (owner)" person={lister ?? listing?.owner ?? null} />
      </dl>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Thread
          title={`Conversation with customer${customer ? ` (${customer.name})` : ""}`}
          note="Only the customer sees this thread."
          messages={customerThread}
          composer={
            closed ? null : (
              <Composer
                placeholder="Reply to the customer…"
                button="Send to customer"
                busy={busy}
                onSend={(text) => run(() => replySupportTicket(id, "customer", text))}
              />
            )
          }
        />

        <Thread
          title={`Conversation with lister${(lister ?? listing?.owner) ? ` (${(lister ?? listing?.owner)!.name})` : ""}`}
          note="Only the lister sees this thread. The customer never sees it."
          messages={listerThread}
          composer={
            closed ? null : !listing ? (
              <p className="text-sm text-ink-muted">This ticket is not about a listing.</p>
            ) : (
              <Composer
                placeholder={
                  lister
                    ? "Message the lister…"
                    : "Ask the lister about this listing. They will get an email and see it in their dashboard."
                }
                button={lister ? "Send to lister" : "Ask the lister"}
                busy={busy}
                onSend={(text) =>
                  run(() =>
                    lister
                      ? replySupportTicket(id, "lister", text)
                      : involveSupportLister(id, text),
                  )
                }
              />
            )
          }
        />
      </div>
    </div>
  );
}

function Person({
  title,
  person,
}: {
  title: string;
  person: { id: string; name: string; email: string; phone: string | null } | null;
}) {
  return (
    <div>
      <dt className="text-xs text-ink-muted">{title}</dt>
      <dd className="mt-1 text-sm">
        {person ? (
          <>
            <Link href={`/users/${person.id}`} className="font-medium text-ink underline">
              {person.name}
            </Link>
            <p className="text-ink-muted">{person.email}</p>
            <p className="text-ink-muted">{person.phone ?? "No phone"}</p>
          </>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </dd>
    </div>
  );
}

function Thread({
  title,
  note,
  messages,
  composer,
}: {
  title: string;
  note: string;
  messages: SupportTicketDetail["messages"];
  composer: React.ReactNode;
}) {
  return (
    <section className="flex flex-col rounded-card border border-line bg-surface p-4">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <p className="text-xs text-ink-subtle">{note}</p>
      <ol className="mt-4 flex-1 space-y-3">
        {messages.length === 0 && <li className="text-sm text-ink-muted">No messages yet.</li>}
        {messages.map((message) => (
          <li
            key={message.id}
            className={cn(
              "max-w-[90%] rounded-card border p-3",
              message.senderRole === "admin"
                ? "ml-auto border-brand-100 bg-brand-50"
                : "border-line bg-surface-muted",
            )}
          >
            <p className="text-xs text-ink-muted">
              <span className="font-medium">
                {message.senderRole === "admin"
                  ? `Support${message.sender ? ` (${message.sender.name})` : ""}`
                  : (message.sender?.name ?? message.senderRole)}
              </span>{" "}
              · {new Date(message.createdAt).toLocaleString("en-IN")}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{message.text}</p>
          </li>
        ))}
      </ol>
      {composer && <div className="mt-4">{composer}</div>}
    </section>
  );
}

function Composer({
  placeholder,
  button,
  busy,
  onSend,
}: {
  placeholder: string;
  button: string;
  busy: boolean;
  onSend: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState("");

  return (
    <div className="space-y-2">
      <Textarea
        rows={3}
        maxLength={4000}
        placeholder={placeholder}
        value={text}
        disabled={busy}
        onChange={(event) => setText(event.target.value)}
      />
      <Button
        size="sm"
        loading={busy}
        disabled={!text.trim()}
        onClick={async () => {
          if (await onSend(text.trim())) setText("");
        }}
      >
        {button}
      </Button>
    </div>
  );
}
