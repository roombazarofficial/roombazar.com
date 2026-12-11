import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { z } from "zod";
import { CurrentUser } from "src/common/decorators/currentuser.decorator";
import { Public } from "src/common/decorators/public.decorator";
import { SuperAdminOnly } from "src/common/decorators/superadmin.decorator";
import { NotFound, ValidationFailed } from "src/common/errors/domain.errors";
import { ZodValidationPipe } from "src/common/pipes/zodvalidation.pipe";
import { isLive, type BlogPost } from "src/domain/blog.entity";
import type { User } from "src/domain/user.entity";
import {
  BLOG_REPOSITORY,
  type BlogPostInput,
  type BlogRepository,
} from "src/persistence/ports/blog.repository";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value ? value : null));

const httpsUrl = z
  .string()
  .trim()
  .url("Enter a full image URL.")
  .refine((value) => value.startsWith("https://"), "The image URL must start with https://")
  .nullable()
  .default(null)
  .or(z.literal("").transform(() => null));

export const blogPostSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, "The URL slug needs at least 3 characters.")
      .max(100)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens only."),
    title: z.string().trim().min(5, "Add a title.").max(140),
    excerpt: z.string().trim().min(20, "Write a 1-2 sentence summary.").max(300),
    content: z.string().trim().min(100, "The article is too short.").max(60_000),
    coverImageUrl: httpsUrl,
    coverImageAlt: optionalText(160),
    tags: z
      .array(z.string().trim().toLowerCase().min(1).max(40))
      .max(10)
      .default([])
      .transform((tags) => [...new Set(tags)]),
    metaTitle: optionalText(70),
    metaDescription: optionalText(170),
    status: z.enum(["draft", "published"]),
    publishedAt: z.string().datetime({ offset: true }).nullable().default(null),
  })
  .transform((post): BlogPostInput => ({
    ...post,
    // Publishing without a date means "now". A draft keeps whatever date it had.
    publishedAt:
      post.status === "published"
        ? (post.publishedAt ?? new Date().toISOString())
        : post.publishedAt,
  }));

type BlogPostDto = z.infer<typeof blogPostSchema>;

/** Rough reading time at 200 words a minute, at least 1. */
function readingMinutes(markdown: string): number {
  const words = markdown.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

function summary(post: BlogPost) {
  return {
    id: post.id,
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    coverImageUrl: post.coverImageUrl,
    coverImageAlt: post.coverImageAlt,
    tags: post.tags,
    authorName: post.authorName,
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt,
    readingMinutes: readingMinutes(post.content),
  };
}

/** The public blog on www.roombazar.com. Only live posts are ever returned. */
@Controller("blog")
export class BlogController {
  constructor(@Inject(BLOG_REPOSITORY) private readonly blog: BlogRepository) {}

  @Public()
  @Get("posts")
  async list(
    @Query("page") pageParam?: string,
    @Query("limit") limitParam?: string,
    @Query("tag") tag?: string,
  ) {
    const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
    const pageSize = Math.min(50, Math.max(1, Number.parseInt(limitParam ?? "12", 10) || 12));
    const cleanTag = tag?.trim().toLowerCase().slice(0, 40) || undefined;

    const { items, total } = await this.blog.listLive({
      skip: (page - 1) * pageSize,
      take: pageSize,
      tag: cleanTag,
    });

    return {
      items: items.map(summary),
      page,
      pageSize,
      totalItems: total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  /** Every live post, for the sitemap, RSS feed and llms.txt. */
  @Public()
  @SkipThrottle()
  @Get("feed")
  async feed() {
    const { items } = await this.blog.listLive({ skip: 0, take: 1000 });
    return { items: items.map(summary) };
  }

  @Public()
  @Get("posts/:slug")
  async get(@Param("slug") slug: string) {
    const post = await this.blog.findBySlug(slug.toLowerCase());
    if (!post || !isLive(post)) throw new NotFound("Article");

    return {
      ...summary(post),
      content: post.content,
      metaTitle: post.metaTitle,
      metaDescription: post.metaDescription,
    };
  }
}

/** Writing and editing posts from the admin console. */
@Controller("superadmin/blog/posts")
@SuperAdminOnly()
export class AdminBlogController {
  constructor(@Inject(BLOG_REPOSITORY) private readonly blog: BlogRepository) {}

  @Get()
  async list() {
    const posts = await this.blog.listAll();
    return {
      items: posts.map((post) => ({
        ...summary(post),
        status: post.status,
        live: isLive(post),
      })),
    };
  }

  @Get(":id")
  async get(@Param("id") id: string) {
    const post = await this.blog.findById(id);
    if (!post) throw new NotFound("Article");
    return { ...post, live: isLive(post) };
  }

  @Post()
  @HttpCode(201)
  async create(
    @CurrentUser() admin: User,
    @Body(new ZodValidationPipe(blogPostSchema)) dto: BlogPostDto,
  ) {
    await this.assertSlugFree(dto.slug);
    const post = await this.blog.create({ ...dto, authorId: admin.id, authorName: admin.name });
    return { ...post, live: isLive(post) };
  }

  @Put(":id")
  async update(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(blogPostSchema)) dto: BlogPostDto,
  ) {
    const existing = await this.blog.findById(id);
    if (!existing) throw new NotFound("Article");
    if (dto.slug !== existing.slug) await this.assertSlugFree(dto.slug);

    const post = await this.blog.update(id, dto);
    return { ...post, live: isLive(post) };
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@Param("id") id: string) {
    const existing = await this.blog.findById(id);
    if (!existing) throw new NotFound("Article");
    await this.blog.delete(id);
  }

  private async assertSlugFree(slug: string) {
    if (await this.blog.findBySlug(slug)) {
      throw new ValidationFailed("Another article already uses this URL.", {
        slug: "Another article already uses this URL.",
      });
    }
  }
}
