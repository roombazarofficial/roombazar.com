import { adsensePublisherId } from "@/lib/ads/adsense";

/**
 * /ads.txt: tells ad buyers which sellers may sell ads on this site.
 * AdSense warns about lost earnings without it.
 *
 * Served only once a publisher id is configured; before that it is a 404,
 * which is what a site without ads should return.
 * f08c47fec0942fa0 is Google's fixed certification authority id.
 */
export const dynamic = "force-static";

export function GET() {
  if (!adsensePublisherId) {
    return new Response("Not found\n", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new Response(`google.com, ${adsensePublisherId}, DIRECT, f08c47fec0942fa0\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
