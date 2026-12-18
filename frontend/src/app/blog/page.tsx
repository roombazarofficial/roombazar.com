import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/layout/siteshell";
import { BlogCard } from "@/components/blog/blogcard";
import { BreadcrumbStructuredData } from "@/components/common/structureddata";
import { getBlogPosts } from "@/lib/api/blog";
import { routes } from "@/lib/constants/routes";
import { siteUrl } from "@/lib/seo/site";

type SearchParams = Promise<{ page?: string; tag?: string }>;

// Kept under ~60 characters so search results show it whole. Rendered as an
// absolute title: it already names RoomBazar, so no "| RoomBazar" suffix.
const title = "RoomBazar Blog: Renting Guides, PG Tips & Advice";
const description =
  "Practical guides for renting a room, PG or flat in India without a broker: area guides, rent and deposit tips, safety checklists and advice for owners.";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { page: pageParam, tag } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const canonical = page > 1 ? `/blog?page=${page}` : "/blog";

  return {
    title: { absolute: page > 1 ? `${title} — Page ${page}` : title },
    description,
    alternates: {
      canonical,
      types: { "application/rss+xml": `${siteUrl}/blog/rss.xml` },
    },
    // Tag views repeat posts that are already on the main index.
    robots: tag ? { index: false, follow: true } : undefined,
    openGraph: { title, description, url: `${siteUrl}${canonical}`, type: "website" },
  };
}

export default async function BlogIndexPage({ searchParams }: { searchParams: SearchParams }) {
  const { page: pageParam, tag } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const data = await getBlogPosts({ page, tag });

  const pageHref = (n: number) => {
    const query = new URLSearchParams();
    if (tag) query.set("tag", tag);
    if (n > 1) query.set("page", String(n));
    const qs = query.toString();
    return `${routes.blog}${qs ? `?${qs}` : ""}`;
  };

  return (
    <SiteShell>
      <BreadcrumbStructuredData
        trail={[
          { name: "Home", path: routes.home },
          { name: "Blog", path: routes.blog },
        ]}
      />

      <section className="border-b border-line bg-surface-muted px-4 py-12 sm:py-16">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-block rounded-full border border-brand-100 bg-brand-50 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-brand-700">
            RoomBazar Blog
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Renting guides &amp; room-hunting tips
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-ink-muted">
            How to find a good room, PG or flat without a broker, what to check on a visit, and
            what owners should know before listing.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
        {tag && (
          <p className="mb-6 text-sm text-ink-muted">
            Showing articles tagged <strong className="text-ink">{tag}</strong> ·{" "}
            <Link href={routes.blog} className="text-brand-700 underline underline-offset-4">
              See all
            </Link>
          </p>
        )}

        {data.items.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-10 text-center">
            <h2 className="text-lg font-semibold text-ink">New articles are on the way</h2>
            <p className="mt-2 text-sm text-ink-muted">
              Meanwhile, browse rooms listed directly by owners.
            </p>
            <Link
              href={routes.rooms}
              className="mt-5 inline-flex h-11 items-center rounded-control bg-brand-600 px-5 text-sm font-medium text-ink-inverse hover:bg-brand-700"
            >
              Browse rooms
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((post) => (
              <BlogCard key={post.id} post={post} />
            ))}
          </div>
        )}

        {data.totalPages > 1 && (
          <nav aria-label="Blog pages" className="mt-10 flex items-center justify-center gap-3 text-sm">
            {page > 1 && (
              <Link href={pageHref(page - 1)} rel="prev" className="rounded-control border border-line px-4 py-2 hover:bg-surface-muted">
                ← Newer
              </Link>
            )}
            <span className="text-ink-muted">
              Page {page} of {data.totalPages}
            </span>
            {page < data.totalPages && (
              <Link href={pageHref(page + 1)} rel="next" className="rounded-control border border-line px-4 py-2 hover:bg-surface-muted">
                Older →
              </Link>
            )}
          </nav>
        )}
      </div>
    </SiteShell>
  );
}
