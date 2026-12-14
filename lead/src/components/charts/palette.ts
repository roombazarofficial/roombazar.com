/*
  Chart colors, from the data-viz reference palette: categorical slots 1 to 3,
  validated together on the white card surface (colorblind and normal-vision
  separation all pass). Orange (2.88:1) and aqua (2.54:1) are under the 3:1
  mark guideline against white, so every chart prints its values and offers a
  table view.

  Color follows the thing being counted, on every chart: blue is always leads
  (plans sold are leads too), orange is always visits & calls, aqua is always
  agent commission. Text never wears these colors.
*/
export const SERIES = {
  leads: "#257de0",
  conversations: "#f47230",
  commission: "#00b894",
} as const;

/**
 * One color per lead status, for the status donut and the conversion rings
 * (interested, open, closed use their status color there too). Reference
 * palette slots 4 to 8, validated in donut order including the wrap-around
 * pair: CVD worst 8.3 (closed / not interested), normal-vision worst 21.8.
 * Yellow (2.05:1) and magenta (2.54:1) are under 3:1 on white, so every
 * segment's count is printed beside the donut and there is a table view.
 */
export const STATUS_COLOR = {
  pending: "#f2a600",
  interested: "#6a4ce2",
  open: "#ee7fac",
  closed: "#008a17",
  notinterested: "#ec4647",
} as const;

/**
 * The same hue, light, as the unfilled track of a ring: the ring still reads
 * as one meter, and the percent is printed in its middle.
 */
export const STATUS_TRACK = {
  interested: "#e7e1fb",
  open: "#fce3ed",
  closed: "#d5eed9",
} as const;

/**
 * Plan tiers in the plans-sold donut. Validated all-pairs (three slots):
 * every check passes; gold (2.05:1) is printed beside the donut too.
 */
export const PLAN_COLOR = {
  silver: "#257de0",
  gold: "#f2a600",
  platinum: "#ee7fac",
} as const;

/** Chart furniture: hairline grid, baseline, the surface a marker's ring cuts. */
export const CHROME = {
  grid: "#e7e7e7",
  baseline: "#c2c2c2",
  surface: "#ffffff",
  ink: "#171717",
  inkMuted: "#666666",
} as const;

/**
 * Work progress meters: the sequential blue ramp, step 450 filling a step 100
 * track, so the unfilled part still reads as the same bar. The percent is
 * always printed beside it.
 */
export const METER = {
  fill: "#257de0",
  track: "#cce3fd",
} as const;
