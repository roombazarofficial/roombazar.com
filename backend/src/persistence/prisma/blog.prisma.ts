import { Injectable } from "@nestjs/common";
import type { BlogPost as BlogRow, Prisma } from "@prisma/client";
import type { BlogPost } from "src/domain/blog.entity";
import type { BlogPostInput, BlogRepository } from "src/persistence/ports/blog.repository";
import { PrismaService } from "./prisma.service";
import { isValidObjectId } from "./mappers";

@Injectable()
export class PrismaBlogRepository implements BlogRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    input: BlogPostInput & { authorId: string; authorName: string },
  ): Promise<BlogPost> {
    const row = await this.prisma.blogPost.create({ data: toData(input) });
    return toPost(row);
  }

  async update(id: string, input: BlogPostInput): Promise<BlogPost> {
    const row = await this.prisma.blogPost.update({ where: { id }, data: toData(input) });
    return toPost(row);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.blogPost.delete({ where: { id } });
  }

  async findById(id: string): Promise<BlogPost | null> {
    if (!isValidObjectId(id)) return null;
    const row = await this.prisma.blogPost.findUnique({ where: { id } });
    return row ? toPost(row) : null;
  }

  async findBySlug(slug: string): Promise<BlogPost | null> {
    const row = await this.prisma.blogPost.findUnique({ where: { slug } });
    return row ? toPost(row) : null;
  }

  async listAll(): Promise<BlogPost[]> {
    const rows = await this.prisma.blogPost.findMany({ orderBy: { updatedAt: "desc" } });
    return rows.map(toPost);
  }

  async listLive(options: { skip: number; take: number; tag?: string }) {
    const where: Prisma.BlogPostWhereInput = {
      status: "published",
      publishedAt: { lte: new Date() },
      ...(options.tag ? { tags: { has: options.tag } } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.blogPost.findMany({
        where,
        orderBy: { publishedAt: "desc" },
        skip: options.skip,
        take: options.take,
      }),
      this.prisma.blogPost.count({ where }),
    ]);

    return { items: rows.map(toPost), total };
  }
}

function toData<T extends BlogPostInput>(input: T) {
  return {
    ...input,
    publishedAt: input.publishedAt ? new Date(input.publishedAt) : null,
  };
}

function toPost(row: BlogRow): BlogPost {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    content: row.content,
    coverImageUrl: row.coverImageUrl,
    coverImageAlt: row.coverImageAlt,
    tags: row.tags,
    metaTitle: row.metaTitle,
    metaDescription: row.metaDescription,
    authorName: row.authorName,
    authorId: row.authorId,
    status: row.status,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
