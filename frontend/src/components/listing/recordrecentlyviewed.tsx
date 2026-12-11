"use client";

import { useEffect } from "react";
import { api } from "@/lib/api/client";
import { recordRecentlyViewed } from "@/lib/recentlyviewed";
import type { Listing } from "@/types/listing";

/**
 * Invisible. Records this visit into the viewer's local history, and counts
 * one view for the listing.
 *
 * The view is sent from the browser (not the page's server render) so it
 * counts people, not server traffic, crawlers or cache refreshes. It is sent
 * once per listing per browser session, so refreshing doesn't inflate it.
 */
export function RecordRecentlyViewed({ listing }: { listing: Listing }) {
  useEffect(() => {
    recordRecentlyViewed({
      id: listing.id,
      slug: listing.slug,
      title: listing.title,
      coverPhotoUrl: listing.photos[0]?.url ?? null,
      rentPaise: listing.rentPaise,
      cityName: listing.city.name,
      localityName: listing.locality.name,
    });

    const key = `rb:viewed:${listing.id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage blocked (privacy mode): still count, just without the guard.
    }
    void api.post(`/listings/${listing.id}/view`).catch(() => {});
  }, [listing]);

  return null;
}
