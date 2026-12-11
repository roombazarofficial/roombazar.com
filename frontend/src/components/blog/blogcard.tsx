import Link from "next/link";
import type { BlogPostSummary } from "@/lib/api/blog";
import { routes } from "@/lib/constants/routes";
import { cloudinarySrcSet, cloudinaryUrl } from "@/lib/utils/image";

export function formatBlogDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export function BlogCard({ post, headingLevel = 2 }: { post: BlogPostSummary; headingLevel?: 2 | 3 }) {
  const Heading = `h${headingLevel}` as "h2" | "h3";

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-all hover:-translate-y-0.5 hover:shadow-card-hover">
      <Link href={routes.blogPost(post.slug)} className="flex flex-1 flex-col">
        <div className="aspect-[16/9] w-full overflow-hidden bg-surface-sunken">
          {post.coverImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cloudinaryUrl(post.coverImageUrl, 640)}
              srcSet={cloudinarySrcSet(post.coverImageUrl, [400, 640, 960])}
              sizes="(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw"
              alt={post.coverImageAlt ?? ""}
              loading="lazy"
              decoding="async"
              className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex size-full items-center justify-center bg-gradient-to-br from-brand-50 to-surface-muted text-4xl">
              🏠
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col p-4 sm:p-5">
          {post.tags[0] && (
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              {post.tags[0]}
            </span>
          )}
          <Heading className="mt-1.5 text-lg font-bold leading-snug text-ink group-hover:text-brand-700">
            {post.title}
          </Heading>
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-muted">{post.excerpt}</p>
          <p className="mt-auto pt-4 text-xs text-ink-muted">
            <time dateTime={post.publishedAt}>{formatBlogDate(post.publishedAt)}</time> ·{" "}
            {post.readingMinutes} min read
          </p>
        </div>
      </Link>
    </article>
  );
}
