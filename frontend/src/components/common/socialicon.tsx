import type { SocialPlatform } from "@/lib/seo/site";

/** Outline icons for the official social profiles, drawn in the current text colour. */
export function SocialIcon({ platform, className }: { platform: SocialPlatform; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {platform === "Instagram" && (
        <>
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </>
      )}
      {platform === "Facebook" && (
        <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
      )}
      {platform === "LinkedIn" && (
        <>
          <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
          <rect width="4" height="12" x="2" y="9" />
          <circle cx="4" cy="4" r="2" />
        </>
      )}
      {platform === "Reddit" && (
        <>
          <ellipse cx="12" cy="14.5" rx="8" ry="5.5" />
          <circle cx="4.5" cy="10.5" r="1.6" />
          <circle cx="19.5" cy="10.5" r="1.6" />
          <circle cx="9" cy="13.5" r="0.6" fill="currentColor" />
          <circle cx="15" cy="13.5" r="0.6" fill="currentColor" />
          <path d="M9.5 16.8c1.5 1 3.5 1 5 0" />
          <path d="M12 9l1.2-5 4 1" />
          <circle cx="18.5" cy="5" r="1.4" />
        </>
      )}
    </svg>
  );
}
