import { tryGet } from "./client";
import type { Paginated } from "@/types/api";

export interface BlogPostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  tags: string[];
  authorName: string;
  publishedAt: string;
  updatedAt: string;
  readingMinutes: number;
}

export interface BlogPost extends BlogPostSummary {
  content: string;
  metaTitle: string | null;
  metaDescription: string | null;
}

/**
 * Blog reads are cached for 10 minutes, so a newly published or scheduled
 * post shows up on the site within that time.
 */
const BLOG_TTL = 600;

const EMPTY: Paginated<BlogPostSummary> = {
  items: [],
  page: 1,
  pageSize: 12,
  totalItems: 0,
  totalPages: 1,
};

export function getBlogPosts(
  options: { page?: number; tag?: string; limit?: number } = {},
): Promise<Paginated<BlogPostSummary>> {
  const query = new URLSearchParams();
  if (options.page && options.page > 1) query.set("page", String(options.page));
  if (options.tag) query.set("tag", options.tag);
  if (options.limit) query.set("limit", String(options.limit));
  const qs = query.toString();

  return tryGet(`/blog/posts${qs ? `?${qs}` : ""}`, EMPTY, { revalidate: BLOG_TTL });
}

export function getBlogPost(slug: string): Promise<BlogPost | null> {
  return tryGet<BlogPost | null>(`/blog/posts/${encodeURIComponent(slug)}`, null, {
    revalidate: BLOG_TTL,
  });
}

/** Every live post, for the sitemap, RSS and llms.txt. Empty if the API is down. */
export async function getBlogFeed(): Promise<BlogPostSummary[]> {
  const response = await tryGet<{ items: BlogPostSummary[] }>(
    "/blog/feed",
    { items: [] },
    { revalidate: BLOG_TTL },
  );
  return Array.isArray(response.items) ? response.items : [];
}
