import { api, ApiRequestError, tryGet } from "./client";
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
 * The blog index and homepage list are cached for 1 minute so a newly
 * published post appears almost at once. A 10-minute cache kept serving the
 * pre-publish empty list well past its expiry. Single articles and the feed
 * (sitemap, RSS, llms.txt) change less often and keep 10 minutes.
 */
const LIST_TTL = 60;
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

  return tryGet(`/blog/posts${qs ? `?${qs}` : ""}`, EMPTY, { revalidate: LIST_TTL });
}

/**
 * The article, or null only when the API says it does not exist (404). Any
 * other failure (a timeout while the API wakes up, a 5xx) is thrown, so the
 * page errors and is retried instead of rendering, and caching, a noindex
 * 404 for a live article.
 */
export async function getBlogPost(slug: string): Promise<BlogPost | null> {
  try {
    return await api.get<BlogPost>(`/blog/posts/${encodeURIComponent(slug)}`, {
      revalidate: BLOG_TTL,
    });
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) return null;
    throw error;
  }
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
