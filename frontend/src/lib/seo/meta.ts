import { siteName } from "./site";

/*
  Search engines cut titles at roughly 60 characters and descriptions at about
  160 (Bing reports anything longer as an error). Titles built from city,
  locality and listing names can run long, so pages pass a few wordings, most
  descriptive first, and the first one that fits wins.
*/

export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 160;

/** What the root layout's title template appends: " | RoomBazar". */
const SUFFIX_LENGTH = ` | ${siteName}`.length;

/**
 * The first candidate that fits, together with the " | RoomBazar" suffix,
 * within TITLE_MAX. If none does, the last one is cut at a word boundary.
 */
export function fitTitle(candidates: string[], max = TITLE_MAX): string {
  const room = max - SUFFIX_LENGTH;
  const fitting = candidates.find((candidate) => candidate.length <= room);
  if (fitting) return fitting;
  return cutAtWord(candidates[candidates.length - 1] ?? "", room);
}

/** Cuts a description at a word boundary so it fits within DESCRIPTION_MAX. */
export function clampDescription(text: string, max = DESCRIPTION_MAX): string {
  return text.length <= max ? text : cutAtWord(text, max);
}

/**
 * A short place name for titles: "Gautam Buddha Nagar (Noida)" → "Noida",
 * "Gurugram (Gurgaon)" → "Gurugram", "Pune" → "Pune". A long district name
 * gives way to the well-known city in its brackets; a short one is kept.
 */
export function shortPlaceName(name: string): string {
  const bracketed = /\(([^)]+)\)\s*$/.exec(name);
  if (!bracketed) return name;
  const outer = name.slice(0, bracketed.index).trim();
  return outer.length > 12 ? (bracketed[1] ?? outer).trim() : outer;
}

function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > max * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[\s,.;:—-]+$/, "")}…`;
}
