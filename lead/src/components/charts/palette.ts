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
