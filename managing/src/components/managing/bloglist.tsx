"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import {
  getMetaStatus,
  listBlogPosts,
  listBlogShares,
  type AdminBlogPostSummary,
  type BlogSocialShare,
  type MetaStatus,
} from "@/lib/api/superadmin";
import { ShareToSocialButton, SocialConnectionBar } from "./socialshare";

const publicSite = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export function blogState(post: { status: string; live: boolean; publishedAt: string | null }) {
  if (post.status === "draft") return { label: "Draft", tone: "neutral" as const };
  if (!post.live)
    return {
      label: `Scheduled · ${post.publishedAt ? new Date(post.publishedAt).toLocaleString("en-IN") : ""}`,
      tone: "info" as const,
    };
  return { label: "Live", tone: "success" as const };
}

export function BlogList() {
  const [posts, setPosts] = useState<AdminBlogPostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<MetaStatus | null>(null);
  const [shares, setShares] = useState<BlogSocialShare[]>([]);
  const [metaNotice, setMetaNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(
    null,
  );

  const loadSocial = useCallback(() => {
    // Sharing is optional: if it fails to load, the list still works.
    getMetaStatus().then(setMeta).catch(() => setMeta(null));
    listBlogShares()
      .then((data) => setShares(data.items))
      .catch(() => setShares([]));
  }, []);

  useEffect(() => {
    listBlogPosts()
      .then((data) => setPosts(data.items))
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : "Could not load articles"),
      );
    loadSocial();

    // Back from the Facebook login: show how it went, then tidy the URL.
    const params = new URLSearchParams(window.location.search);
    const result = params.get("meta");
    if (result) {
      setMetaNotice(
        result === "connected"
          ? { tone: "success", text: "Connected. Press a post button again to publish it." }
          : { tone: "danger", text: params.get("reason") ?? "Facebook login did not finish." },
      );
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [loadSocial]);

  const liveThisWeek =
    posts?.filter(
      (post) =>
        post.live &&
        post.publishedAt &&
        Date.now() - new Date(post.publishedAt).getTime() < 7 * 24 * 3600 * 1000,
    ).length ?? 0;
  const scheduled = posts?.filter((post) => post.status === "published" && !post.live).length ?? 0;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Blog posts</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Articles on {publicSite.replace(/^https?:\/\//, "")}/blog. Published posts appear on the
            site, in the sitemap and the RSS feed within about 10 minutes.
          </p>
        </div>
        <Link href="/blog/new" className={buttonStyles()}>
          Write an article
        </Link>
      </div>

      {posts && (
        <p className="mt-4 text-sm text-ink-muted">
          {liveThisWeek} published in the last 7 days · {scheduled} scheduled
        </p>
      )}

      <SocialConnectionBar status={meta} notice={metaNotice} onChange={loadSocial} />

      {error && <p className="mt-4 text-sm text-danger">{error}</p>}

      {!posts ? (
        !error && <p className="mt-6 text-sm text-ink-muted">Loading…</p>
      ) : posts.length === 0 ? (
        <p className="mt-6 rounded-card border border-line bg-surface p-5 text-sm text-ink-muted">
          No articles yet. Write the first one.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-line rounded-card border border-line bg-surface">
          {posts.map((post) => {
            const state = blogState(post);
            return (
              <li key={post.id} className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <Link href={`/blog/${post.id}`} className="font-medium text-ink hover:text-brand-700">
                    {post.title}
                  </Link>
                  <p className="mt-0.5 truncate text-xs text-ink-muted">
                    /blog/{post.slug} · {post.authorName} · {post.readingMinutes} min read · Edited{" "}
                    {new Date(post.updatedAt).toLocaleString("en-IN")}
                  </p>
                  {post.live && (
                    <ShareToSocialButton
                      postId={post.id}
                      postTitle={post.title}
                      status={meta}
                      shares={shares.filter((share) => share.postId === post.id)}
                      onShared={loadSocial}
                    />
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {post.live && (
                    <a
                      href={`${publicSite}/blog/${post.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-brand-700 underline underline-offset-4"
                    >
                      View
                    </a>
                  )}
                  <Badge tone={state.tone}>{state.label}</Badge>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
