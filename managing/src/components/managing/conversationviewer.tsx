"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { getUserConversation, type AdminConversation } from "@/lib/api/superadmin";
import { cn } from "@/lib/utils/classnames";

const publicSite = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** A full chat between a seeker and a lister, as typed (before masking). */
export function ConversationViewer({
  userId,
  conversationId,
}: {
  userId: string;
  conversationId: string;
}) {
  const [data, setData] = useState<AdminConversation | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getUserConversation(userId, conversationId)
      .then(setData)
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : "Could not load chat"),
      );
  }, [userId, conversationId]);

  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (!data) return <p className="text-sm text-ink-muted">Loading…</p>;

  return (
    <div>
      <Link href={`/users/${userId}`} className="text-sm text-ink-muted hover:text-ink">
        ← Back to user
      </Link>
      <h1 className="mt-3 text-2xl font-semibold text-ink">
        {data.seeker.name} ↔ {data.lister.name}
      </h1>
      <p className="mt-1 text-sm text-ink-muted">
        <Link href={`/users/${data.seeker.id}`} className="underline">{data.seeker.name}</Link> (seeker)
        asked{" "}
        <Link href={`/users/${data.lister.id}`} className="underline">{data.lister.name}</Link> (lister)
        about{" "}
        {data.listing ? (
          <a href={`${publicSite}/room/${data.listing.slug}`} target="_blank" rel="noreferrer" className="underline">
            {data.listing.title}
          </a>
        ) : (
          "a removed listing"
        )}
        .
      </p>
      <p className="mt-2 text-xs text-ink-subtle">
        Shown exactly as typed. “Masked” means the other person saw phone numbers or links hidden.
      </p>

      {data.messages.length === 0 ? (
        <p className="mt-6 text-sm text-ink-muted">No messages.</p>
      ) : (
        <ol className="mt-6 space-y-3">
          {data.messages.map((message) => {
            const fromSeeker = message.senderId === data.seeker.id;
            return (
              <li
                key={message.id}
                className={cn(
                  "max-w-[80%] rounded-card border p-3",
                  fromSeeker ? "border-line bg-surface" : "ml-auto border-brand-100 bg-brand-50",
                )}
              >
                <p className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                  <span className="font-medium">{message.senderName}</span>
                  <span>{new Date(message.createdAt).toLocaleString("en-IN")}</span>
                  {message.masked && <Badge tone="warning">Masked</Badge>}
                  {message.hidden && <Badge tone="danger">Hidden by moderation</Badge>}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{message.text}</p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
