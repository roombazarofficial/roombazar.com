/**
 * Google AdSense settings, read once from the public env.
 *
 * Everything AdSense-related renders nothing until NEXT_PUBLIC_ADSENSE_CLIENT
 * holds a well-formed publisher id, so the code can ship before the account
 * is approved. A malformed value is treated as unset rather than published
 * into ads.txt, where a typo would silently block every ad.
 *
 * Ads are meant for blog pages only. Listing and search pages stay ad-free:
 * a seeker comparing rents should not be pulled away by a rival portal's ad.
 */

const rawClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim() ?? "";
const rawBlogSlot = process.env.NEXT_PUBLIC_ADSENSE_SLOT_BLOG?.trim() ?? "";

/** The `ca-pub-…` id used by the ad script and ad units, or null when unset. */
export const adsenseClient: string | null = /^ca-pub-\d{10,20}$/.test(rawClient)
  ? rawClient
  : null;

/** The `pub-…` form of the same id, as ads.txt expects it. */
export const adsensePublisherId: string | null = adsenseClient
  ? adsenseClient.slice("ca-".length)
  : null;

/** Ad unit id for the in-article slot on blog posts, or null to rely on Auto ads. */
export const adsenseBlogSlot: string | null = /^\d{6,20}$/.test(rawBlogSlot)
  ? rawBlogSlot
  : null;
