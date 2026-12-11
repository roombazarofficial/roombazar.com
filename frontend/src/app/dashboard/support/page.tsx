import type { Metadata } from "next";
import { getConversations } from "@/lib/api/conversations";
import { getMyListings } from "@/lib/api/listings";
import { SupportCenter } from "@/components/support/supportcenter";

export const metadata: Metadata = {
  title: "Help & support",
  robots: { index: false, follow: false },
};

type Search = Promise<{ listing?: string; new?: string }>;

export default async function Page({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const [conversations, mine] = await Promise.all([getConversations(), getMyListings()]);

  // Listings a ticket can be about: ones they enquired about, and their own.
  const options = new Map<string, string>();
  for (const conversation of conversations) {
    options.set(conversation.listingId, conversation.listingTitle);
  }
  for (const listing of mine) {
    if (!options.has(listing.id)) options.set(listing.id, `${listing.title} (yours)`);
  }

  return (
    <SupportCenter
      listingOptions={[...options].map(([value, label]) => ({ value, label }))}
      presetListingId={params.listing ?? null}
      startOpen={params.new === "1" || Boolean(params.listing)}
    />
  );
}
