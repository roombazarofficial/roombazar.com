/**
 * Single source of truth for site-level identity used across metadata,
 * structured data, the sitemap and the manifest. Changing the name or the
 * canonical origin should be one edit, not fifteen.
 */

export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.roombazar.com"
).replace(/\/$/, "");

export const siteName = "RoomBazar";

export const siteDescription =
  "Find rooms, PGs and flats for rent directly from owners. No broker fees, no commission — message the person who actually has the room.";

export const siteEmail = "roombazar.official@gmail.com";

/**
 * Official social profile URLs — used in the footer, About page and
 * Organization structured data (sameAs). Add new profiles here; every
 * consumer picks them up automatically.
 */
export const socialProfiles = [
  { platform: "Instagram", url: "https://www.instagram.com/roombzr/" },
  {
    platform: "Facebook",
    url: "https://www.facebook.com/profile.php?id=61593239100172",
  },
  { platform: "LinkedIn", url: "https://www.linkedin.com/company/roombazar/" },
  { platform: "Reddit", url: "https://www.reddit.com/r/RoomBazar/" },
] as const;

export type SocialPlatform = (typeof socialProfiles)[number]["platform"];

/**
 * Founders — rendered on the About page and emitted as Person entities in
 * JSON-LD so that search engines connect the people to the organisation.
 */
export const founders: readonly {
  name: string;
  role: "Founder" | "Co-Founder";
  initials: string;
  /** Personal LinkedIn profile; ties the person in search results and JSON-LD sameAs. */
  linkedin: string | null;
}[] = [
  {
    name: "Kushal Pandey",
    role: "Founder",
    initials: "KP",
    linkedin: "https://www.linkedin.com/in/pandeykushal1/",
  },
  {
    name: "Satyam Pandey",
    role: "Co-Founder",
    initials: "SP",
    linkedin: "https://www.linkedin.com/in/devxpanda/",
  },
  { name: "Sachin Maurya", role: "Co-Founder", initials: "SM", linkedin: null },
];

export const foundingYear = "2026";
export const foundingCity = "Noida";

/**
 * One plain sentence naming the founders, for the About page and llms.txt.
 * Search engines and AI assistants pick up a stated fact more reliably than
 * names spread across cards.
 */
export function foundersSentence(): string {
  const lead = founders.filter((f) => f.role === "Founder").map((f) => f.name);
  const co = founders.filter((f) => f.role === "Co-Founder").map((f) => f.name);
  const list = (names: string[]) =>
    names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return (
    `RoomBazar was founded in ${foundingYear} in ${foundingCity} by ${list(lead)}` +
    (co.length ? `, with co-founder${co.length > 1 ? "s" : ""} ${list(co)}.` : ".")
  );
}

/** Absolute URL helper. Metadata and JSON-LD both require absolute URLs. */
export function absoluteUrl(path: string): string {
  return new URL(path, siteUrl).toString();
}
