import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/layout/siteshell";
import { Markdown } from "@/components/blog/markdown";
import { BlogCard, formatBlogDate } from "@/components/blog/blogcard";
import {
  BlogPostingStructuredData,
  BreadcrumbStructuredData,
} from "@/components/common/structureddata";
import { AdSenseScript, AdSlot } from "@/components/ads/adsense";
import { adsenseBlogSlot } from "@/lib/ads/adsense";
import { getBlogPost, getBlogPosts } from "@/lib/api/blog";
import { routes } from "@/lib/constants/routes";
import { siteUrl } from "@/lib/seo/site";
import { cloudinarySrcSet, cloudinaryUrl } from "@/lib/utils/image";

type Params = Promise<{ slug: string }>;

export const revalidate = 600;

/** Articles render on first visit and are then served from cache (ISR). */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogPost(slug);
  if (!post) return {};

  const title = post.metaTitle ?? post.title;
  const description = post.metaDescription ?? post.excerpt;
  const url = `${siteUrl}${routes.blogPost(post.slug)}`;
  const image = post.coverImageUrl ? cloudinaryUrl(post.coverImageUrl, 1200) : undefined;

  return {
    // Absolute: the SEO title is written to fit on its own, without "| RoomBazar".
    title: post.metaTitle ? { absolute: post.metaTitle } : post.title,
    description,
    alternates: { canonical: routes.blogPost(post.slug) },
    keywords: post.tags,
    authors: [{ name: post.authorName }],
    openGraph: {
      title,
      description,
      url,
      type: "article",
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      authors: [post.authorName],
      tags: post.tags,
      images: image ? [{ url: image, alt: post.coverImageAlt ?? post.title }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}

export default async function BlogPostPage({ params }: { params: Params }) {
  const { slug } = await params;
  const [post, latest] = await Promise.all([getBlogPost(slug), getBlogPosts({ limit: 4 })]);
  if (!post) notFound();

  const more = latest.items.filter((item) => item.slug !== post.slug).slice(0, 3);
  const updated =
    new Date(post.updatedAt).getTime() - new Date(post.publishedAt).getTime() > 24 * 3600 * 1000;

  return (
    <SiteShell>
      <AdSenseScript />
      <BlogPostingStructuredData post={post} />
      <BreadcrumbStructuredData
        trail={[
          { name: "Home", path: routes.home },
          { name: "Blog", path: routes.blog },
          { name: post.title, path: routes.blogPost(post.slug) },
        ]}
      />

      <article className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <nav aria-label="Breadcrumb" className="text-sm text-ink-muted">
          <Link href={routes.home} className="hover:text-ink">Home</Link>
          <span className="mx-1.5">/</span>
          <Link href={routes.blog} className="hover:text-ink">Blog</Link>
        </nav>

        <header className="mt-4">
          {post.tags.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {post.tags.map((tag) => (
                <li key={tag}>
                  <Link
                    href={`${routes.blog}?tag=${encodeURIComponent(tag)}`}
                    className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100"
                  >
                    {tag}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <h1 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-4xl">
            {post.title}
          </h1>
          <p className="mt-3 text-lg leading-relaxed text-ink-muted">{post.excerpt}</p>
          <p className="mt-4 text-sm text-ink-muted">
            By <span className="font-medium text-ink">{post.authorName}</span> ·{" "}
            <time dateTime={post.publishedAt}>{formatBlogDate(post.publishedAt)}</time>
            {updated && (
              <>
                {" "}· Updated <time dateTime={post.updatedAt}>{formatBlogDate(post.updatedAt)}</time>
              </>
            )}{" "}
            · {post.readingMinutes} min read
          </p>
        </header>

        {post.coverImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cloudinaryUrl(post.coverImageUrl, 1200)}
            srcSet={cloudinarySrcSet(post.coverImageUrl, [640, 960, 1200, 1600])}
            sizes="(min-width: 768px) 736px, 100vw"
            alt={post.coverImageAlt ?? ""}
            fetchPriority="high"
            className="mt-8 aspect-[16/9] w-full rounded-2xl object-cover"
          />
        )}

        <div className="blog-prose mt-8">
          <Markdown source={post.content} imageSrc={(src) => cloudinaryUrl(src, 1200)} />
        </div>

        <AdSlot slot={adsenseBlogSlot} className="mt-10" />

        <aside className="mt-12 rounded-2xl border border-brand-100 bg-brand-50 p-6 sm:p-8">
          <h2 className="text-xl font-bold text-ink">Looking for a room?</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Browse rooms, PGs and flats listed directly by owners. No broker, no commission —
            chat with the owner and visit before you pay anything.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href={routes.rooms}
              className="inline-flex h-11 items-center rounded-control bg-brand-600 px-5 text-sm font-medium text-ink-inverse hover:bg-brand-700"
            >
              Browse rooms
            </Link>
            <Link
              href={routes.post}
              className="inline-flex h-11 items-center rounded-control border border-line-strong bg-surface px-5 text-sm font-medium text-ink hover:bg-surface-muted"
            >
              List your room free
            </Link>
          </div>
        </aside>
      </article>

      {more.length > 0 && (
        <section className="border-t border-line bg-surface-muted px-4 py-12">
          <div className="mx-auto max-w-6xl">
            <h2 className="text-2xl font-bold text-ink">More from the blog</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {more.map((item) => (
                <BlogCard key={item.id} post={item} headingLevel={3} />
              ))}
            </div>
          </div>
        </section>
      )}
    </SiteShell>
  );
}
