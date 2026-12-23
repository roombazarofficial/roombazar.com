import { siteUrl, siteEmail, founders, foundersSentence } from "@/lib/seo/site";
import { getSitemapEntries, type SitemapEntry } from "@/lib/api/listings";
import { getBlogFeed } from "@/lib/api/blog";

/**
 * /llms.txt for AI assistants, in the llmstxt.org shape: H1, a blockquote
 * summary, then H2 sections made of `- [name](url): note` link lists.
 *
 * Cities and localities come from the same live feed as the sitemap, so the
 * file only ever names places where real listings exist. It used to be a
 * hand-written list of metros with no inventory behind them.
 */
export const revalidate = 3600;

function cityLines(entries: SitemapEntry[]): string[] {
  const cities = new Map<string, { name: string; localities: Map<string, string>; count: number }>();

  for (const e of entries) {
    if (!e.citySlug || !e.localitySlug) continue;
    const city = cities.get(e.citySlug) ?? { name: e.cityName, localities: new Map(), count: 0 };
    city.count += 1;
    city.localities.set(e.localitySlug, e.localityName);
    cities.set(e.citySlug, city);
  }

  const lines: string[] = [];
  for (const [citySlug, city] of [...cities].sort((a, b) => b[1].count - a[1].count)) {
    const rooms = `${city.count} active listing${city.count === 1 ? "" : "s"}`;
    lines.push(`- [Rooms for rent in ${city.name}](${siteUrl}/rooms/${citySlug}): ${rooms}`);
    for (const [localitySlug, localityName] of city.localities) {
      lines.push(
        `- [Rooms in ${localityName}, ${city.name}](${siteUrl}/rooms/${citySlug}/${localitySlug})`,
      );
    }
  }
  return lines;
}

export async function GET() {
  let entries: SitemapEntry[] = [];
  try {
    entries = await getSitemapEntries();
  } catch (error) {
    console.error("[llms.txt] could not load listing entries:", error);
  }

  const locations = cityLines(entries);
  const posts = (await getBlogFeed()).slice(0, 20);
  const blogLines = posts.map(
    (post) => `- [${post.title}](${siteUrl}/blog/${post.slug}): ${post.excerpt}`,
  );

  const body = `# RoomBazar

> RoomBazar is an Indian marketplace for renting rooms, PG beds, flats and rentable spaces directly from owners, with zero brokerage. Seekers browse listings with rent, deposit, amenities and map location, then chat with the owner in-app.

RoomBazar is a young marketplace. The locations below are the only places with live listings today; it does not yet have inventory in other cities.

Key facts:
- 0% brokerage: seekers deal with the owner directly.
- Phone numbers stay private until both sides choose to share them in chat.
- Every listing is reviewed by the RoomBazar team before it goes live.
- Seekers are advised never to pay a token or advance before visiting.
- Listing types: single room, shared room, PG/hostel bed, 1 BHK, 2 BHK, 3+ BHK, commercial space.

## Locations with live listings

${locations.length > 0 ? locations.join("\n") : `- [All rooms](${siteUrl}/rooms): browse every active listing`}

## Browse

- [All rooms](${siteUrl}/rooms): every active listing, filterable by city, rent, room type and furnishing
- [Sitemap](${siteUrl}/sitemap.xml): every indexable URL, including each listing page (${siteUrl}/room/{slug})

## Guides from the RoomBazar blog

- [RoomBazar blog](${siteUrl}/blog): renting guides, PG tips and advice for owners
${blogLines.join("\n")}

## Founders

${foundersSentence()}

${founders
  .map((f) => `- ${f.linkedin ? `[${f.name}](${f.linkedin})` : f.name}: ${f.role}, RoomBazar`)
  .join("\n")}

## About and trust

- [About RoomBazar](${siteUrl}/about): who founded and runs RoomBazar, and why
- [Trust & safety](${siteUrl}/safety): how to rent safely and avoid scams
- [Help center](${siteUrl}/help): answers for seekers and owners
- [Contact](${siteUrl}/contact): support channels; email ${siteEmail}

## Optional

- [Terms of service](${siteUrl}/terms)
- [Privacy policy](${siteUrl}/privacy)
`;

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
