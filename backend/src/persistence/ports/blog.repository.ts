import type { BlogPost, BlogPostStatus } from "src/domain/blog.entity";

export const BLOG_REPOSITORY = Symbol("BLOG_REPOSITORY");

export interface BlogPostInput {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  tags: string[];
  metaTitle: string | null;
  metaDescription: string | null;
  status: BlogPostStatus;
  publishedAt: string | null;
}

export interface BlogRepository {
  create(input: BlogPostInput & { authorId: string; authorName: string }): Promise<BlogPost>;
  update(id: string, input: BlogPostInput): Promise<BlogPost>;
  delete(id: string): Promise<void>;

  findById(id: string): Promise<BlogPost | null>;
  findBySlug(slug: string): Promise<BlogPost | null>;

  /** Every post, newest first, for the admin console. */
  listAll(): Promise<BlogPost[]>;

  /** Live posts (published, publishedAt <= now), newest first. */
  listLive(options: { skip: number; take: number; tag?: string }): Promise<{
    items: BlogPost[];
    total: number;
  }>;
}
