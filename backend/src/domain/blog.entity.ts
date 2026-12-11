export type BlogPostStatus = "draft" | "published";

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  /** Markdown. */
  content: string;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  tags: string[];
  metaTitle: string | null;
  metaDescription: string | null;
  authorName: string;
  authorId: string;
  status: BlogPostStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A post is live once it is published and its publish time has passed. */
export function isLive(post: BlogPost, now = new Date()): boolean {
  return (
    post.status === "published" &&
    post.publishedAt !== null &&
    new Date(post.publishedAt).getTime() <= now.getTime()
  );
}
