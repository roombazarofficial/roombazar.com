import type { NextConfig } from "next";

/**
 * The field-agent lead app.
 *
 * Agents use it on their phones in and around restaurants, so it is a small,
 * mobile-first app that talks to the same API as the site and the console.
 */
const config: NextConfig = {
  reactStrictMode: true,

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          // Location is asked for when an agent tags a visit; nothing else.
          { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=()" },
        ],
      },
    ];
  },
};

export default config;
