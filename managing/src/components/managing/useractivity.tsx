"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import {
  getUserActivity,
  supportCategoryLabels,
  supportStatusLabels,
  type UserActivity,
} from "@/lib/api/superadmin";
import { formatRupees } from "@/lib/format/rupees";

const publicSite = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

function date(value: string) {
  return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function stars(rating: number) {
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}

/** Listings, chats, reviews and support tickets of one user. */
export function UserActivityPanel({ userId }: { userId: string }) {
  const [data, setData] = useState<UserActivity | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getUserActivity(userId)
      .then(setData)
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : "Could not load activity"),
      );
  }, [userId]);

  if (error) return <p className="mt-8 text-sm text-danger">{error}</p>;
  if (!data) return <p className="mt-8 text-sm text-ink-muted">Loading activity…</p>;

  return (
    <div className="mt-8 space-y-8">
      <Section title="Listings" count={data.listings.length} empty="No listings posted.">
        {data.listings.map((listing) => (
          <Row key={listing.id}>
            <div className="min-w-0">
              <Link href={`/listings/${listing.id}`} className="font-medium text-ink hover:underline">
                {listing.title}
              </Link>
              <p className="text-xs text-ink-muted">
                {formatRupees(listing.rentPaise)}/month · Posted {date(listing.createdAt)}
              </p>
            </div>
            <Badge tone={listing.status === "active" ? "success" : "warning"}>{listing.status}</Badge>
          </Row>
        ))}
      </Section>

      <Section title="Chats" count={data.conversations.length} empty="No chats yet.">
        {data.conversations.map((chat) => (
          <Row key={chat.id}>
            <div className="min-w-0">
              <Link
                href={`/users/${userId}/conversations/${chat.id}`}
                className="font-medium text-ink hover:underline"
              >
                {chat.role === "seeker" ? "Asked" : "Answered"} {chat.with.name}
              </Link>
              <span className="text-xs text-ink-muted">
                {" "}
                · {chat.role === "seeker" ? "as seeker" : "as lister"}
                {chat.with.email ? ` · ${chat.with.email}` : ""}
              </span>
              <p className="text-xs text-ink-muted">
                About:{" "}
                {chat.listing ? (
                  <a
                    href={`${publicSite}/room/${chat.listing.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    {chat.listing.title}
                  </a>
                ) : (
                  "a removed listing"
                )}{" "}
                · {chat.messageCount} messages · Last {date(chat.lastMessageAt)}
              </p>
              {chat.lastMessage && (
                <p className="mt-1 truncate text-sm text-ink-muted">“{chat.lastMessage}”</p>
              )}
            </div>
            {chat.contactShared && <Badge tone="info">Numbers shared</Badge>}
          </Row>
        ))}
      </Section>

      <Section title="Reviews written" count={data.reviews.length} empty="No reviews written.">
        {data.reviews.map((review) => (
          <Row key={review.id}>
            <div className="min-w-0">
              <p className="text-sm">
                <span className="text-amber-500">{stars(review.overallRating)}</span>{" "}
                <span className="text-ink-muted">on</span>{" "}
                {review.listing ? (
                  <a
                    href={`${publicSite}/room/${review.listing.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-ink underline"
                  >
                    {review.listing.title}
                  </a>
                ) : (
                  "a removed listing"
                )}
              </p>
              <p className="mt-1 text-sm text-ink-muted">{review.comment}</p>
              <p className="mt-1 text-xs text-ink-subtle">{date(review.createdAt)}</p>
            </div>
          </Row>
        ))}
      </Section>

      <Section title="Support tickets" count={data.tickets.length} empty="No support tickets.">
        {data.tickets.map((ticket) => (
          <Row key={ticket.id}>
            <div className="min-w-0">
              <Link href={`/support/${ticket.id}`} className="font-medium text-ink hover:underline">
                {ticket.subject}
              </Link>
              <p className="text-xs text-ink-muted">
                {ticket.reference} · {supportCategoryLabels[ticket.category] ?? ticket.category} ·{" "}
                {ticket.role === "customer" ? "Raised by this user" : "Asked as lister"} ·{" "}
                {date(ticket.createdAt)}
              </p>
            </div>
            <Badge tone={ticket.status === "closed" ? "neutral" : "warning"}>
              {supportStatusLabels[ticket.status]}
            </Badge>
          </Row>
        ))}
      </Section>
    </div>
  );
}

function Section({
  title,
  count,
  empty,
  children,
}: {
  title: string;
  count: number;
  empty: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-3 text-base font-semibold text-ink">
        {title} <span className="text-sm font-normal text-ink-muted">({count})</span>
      </h2>
      {count === 0 ? (
        <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">{children}</ul>
      )}
    </section>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <li className="flex items-start justify-between gap-3 p-4">{children}</li>;
}
