import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo/site";
import { getSitemapEntries, type SitemapEntry } from "@/lib/api/listings";
import { getBlogFeed } from "@/lib/api/blog";

/**
 * Last real edit to the static content pages (/about, /help, /terms, ...).
 * Bump this when their copy changes. Using "now" made every fetch claim the
 * pages had changed, which teaches Google to ignore our lastmod values.
 */
const CONTENT_PAGES_UPDATED = new Date("2026-09-10T00:00:00Z");

/**
 * The sitemap is built entirely from real, active listings. City and locality
 * URLs are derived from those listings, so a location page only appears once it
 * has genuine inventory behind it — never as a thin, empty page.
 *
 * Excluded by construction: auth pages, dashboard, admin, the post wizard, and
 * any listing that is not `active` (expired / taken / suspended / draft).
 *
 * If the backend feed cannot be reached the render is allowed to throw: a 5xx
 * sitemap makes Google retry, whereas silently emitting only the static pages
 * would tell Google the whole site is ~8 URLs.
 *
 * `force-dynamic` keeps this off the build's static-generation path, so a
 * backend blip during a deploy cannot fail the whole frontend build. The
 * backend call itself is still cached for 15 min (revalidate on the fetch in
 * `getSitemapEntries`), so normal crawler traffic does not hit the API every
 * time.
 */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // The blog feed never throws: an unreachable API just leaves posts out.
  const blogPostsPromise = getBlogFeed();

  let entries: SitemapEntry[];
  try {
    entries = await getSitemapEntries();
  } catch (error) {
    console.error(
      "[sitemap] could not load listing entries from the backend feed:",
      error,
    );
    // Re-throw: fail the sitemap render rather than publish a listing-less one.
    throw error;
  }

  // Newest listing timestamp per city / locality, so `lastmod` on those pages is
  // a real signal rather than "now" on every crawl.
  const cityLastMod = new Map<string, number>();
  const localityLastMod = new Map<string, number>();

  const listingRoutes: MetadataRoute.Sitemap = [];

  for (const entry of entries) {
    if (!entry.slug || !entry.citySlug || !entry.localitySlug) continue;

    const stamp = new Date(entry.publishedAt ?? entry.updatedAt).getTime();
    const locKey = `${entry.citySlug}/${entry.localitySlug}`;

    cityLastMod.set(entry.citySlug, Math.max(cityLastMod.get(entry.citySlug) ?? 0, stamp));
    localityLastMod.set(locKey, Math.max(localityLastMod.get(locKey) ?? 0, stamp));

    listingRoutes.push({
      url: `${siteUrl}/room/${entry.slug}`,
      lastModified: new Date(stamp),
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }

  const cityRoutes: MetadataRoute.Sitemap = Array.from(cityLastMod.entries()).map(
    ([citySlug, stamp]) => ({
      url: `${siteUrl}/rooms/${citySlug}`,
      lastModified: new Date(stamp),
      changeFrequency: "daily",
      priority: 0.8,
    }),
  );

  const localityRoutes: MetadataRoute.Sitemap = Array.from(localityLastMod.entries()).map(
    ([locKey, stamp]) => ({
      url: `${siteUrl}/rooms/${locKey}`,
      lastModified: new Date(stamp),
      changeFrequency: "daily",
      priority: 0.75,
    }),
  );

  // `/` and `/rooms` list the latest rooms, so they change when a listing does.
  const newestListing = new Date(
    Math.max(CONTENT_PAGES_UPDATED.getTime(), ...cityLastMod.values()),
  );

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, changeFrequency: "daily", priority: 1.0, lastModified: newestListing },
    { url: `${siteUrl}/rooms`, changeFrequency: "daily", priority: 0.9, lastModified: newestListing },
    { url: `${siteUrl}/about`, changeFrequency: "monthly", priority: 0.6, lastModified: CONTENT_PAGES_UPDATED },
    { url: `${siteUrl}/safety`, changeFrequency: "monthly", priority: 0.6, lastModified: CONTENT_PAGES_UPDATED },
    { url: `${siteUrl}/help`, changeFrequency: "monthly", priority: 0.5, lastModified: CONTENT_PAGES_UPDATED },
    { url: `${siteUrl}/contact`, changeFrequency: "yearly", priority: 0.3, lastModified: CONTENT_PAGES_UPDATED },
    { url: `${siteUrl}/terms`, changeFrequency: "yearly", priority: 0.2, lastModified: CONTENT_PAGES_UPDATED },
    { url: `${siteUrl}/privacy`, changeFrequency: "yearly", priority: 0.2, lastModified: CONTENT_PAGES_UPDATED },
  ];

  const blogPosts = await blogPostsPromise;
  const blogRoutes: MetadataRoute.Sitemap = blogPosts.map((post) => ({
    url: `${siteUrl}/blog/${post.slug}`,
    lastModified: new Date(
      Math.max(new Date(post.publishedAt).getTime(), new Date(post.updatedAt).getTime()),
    ),
    changeFrequency: "monthly",
    priority: 0.6,
  }));
  const newestPost = blogPosts[0] ? new Date(blogPosts[0].publishedAt) : CONTENT_PAGES_UPDATED;
  staticRoutes.push({
    url: `${siteUrl}/blog`,
    changeFrequency: "daily",
    priority: 0.7,
    lastModified: newestPost,
  });

  return [...staticRoutes, ...cityRoutes, ...localityRoutes, ...listingRoutes, ...blogRoutes];
}
