/**
 * Drawing-tool SVGs on a 28px grid. Strokes use currentColor so they follow the button
 * color; filled accents use currentColor with a low opacity.
 */

const svg = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`

/** Line through two anchor points. */
export const TRENDLINE_ICON = svg(
  '<circle cx="6.5" cy="21.5" r="2"/><circle cx="21.5" cy="6.5" r="2"/><path d="M7.9 20.1 20.1 7.9"/>'
)

/** Full-width line through one anchor. */
export const HLINE_ICON = svg('<path d="M3.5 14h8.5M16 14h8.5"/><circle cx="14" cy="14" r="2"/>')

/** Full-height line through one anchor. */
export const VLINE_ICON = svg('<path d="M14 3.5V12M14 16v8.5"/><circle cx="14" cy="14" r="2"/>')

/** Stacked retracement levels between a low and a high anchor, with the dashed swing. */
export const FIBONACCI_ICON = svg(
  '<path d="M4 6.5h15.5M4 11h20M4 15.5h20M8.5 21.5H24"/>' +
    '<circle cx="21.5" cy="6.5" r="2"/><circle cx="6.5" cy="21.5" r="2"/>' +
    '<path d="M8 20 20 8" stroke-dasharray="1.5 2.2" stroke-opacity=".7"/>'
)

/** Three parallel sloped levels: the base P1–P2 and the width through P3. */
export const FIB_CHANNEL_ICON = svg(
  '<path d="M8 11.2 20 6.4M4 17.4 24 9.4M8 22.6 24 16.2"/>' +
    '<circle cx="6.2" cy="12" r="2"/><circle cx="21.8" cy="5.7" r="2"/><circle cx="6.2" cy="23.3" r="2"/>'
)

/** Box with four corner handles. */
export const RECTANGLE_ICON = svg(
  '<path d="M8.5 7h11M21 8.5v11M8.5 21h11M7 8.5v11"/>' +
    '<circle cx="7" cy="7" r="1.5"/><circle cx="21" cy="7" r="1.5"/><circle cx="21" cy="21" r="1.5"/><circle cx="7" cy="21" r="1.5"/>'
)

/** Position box: profit zone above the entry line, shaded stop zone below, arrow up. */
export const LONG_ICON = svg(
  '<rect x="5" y="4.5" width="18" height="19" rx="1"/>' +
    '<rect x="5" y="17" width="18" height="6.5" fill="currentColor" fill-opacity=".22" stroke="none"/>' +
    '<path d="M5 17h18" stroke-width="1.6"/><path d="M14 14V8M11.5 10.5 14 8l2.5 2.5"/>'
)

/** Position box: shaded stop zone above the entry line, profit zone below, arrow down. */
export const SHORT_ICON = svg(
  '<rect x="5" y="4.5" width="18" height="19" rx="1"/>' +
    '<rect x="5" y="4.5" width="18" height="6.5" fill="currentColor" fill-opacity=".22" stroke="none"/>' +
    '<path d="M5 11h18" stroke-width="1.6"/><path d="M14 14v6M11.5 17.5 14 20l2.5-2.5"/>'
)

/** Histogram between two time boundaries. */
export const FIXED_VOLUME_PROFILE_ICON = svg(
  '<path d="M4.5 4v20M23.5 4v20"/>' +
    '<path d="M4.5 8h6M4.5 11.5h10.5M4.5 15h15M4.5 18.5h8.5M4.5 22h4" stroke-width="2.2" stroke-linecap="butt" stroke-opacity=".75"/>'
)

/** Histogram growing from one anchor bar. */
export const ANCHORED_VOLUME_PROFILE_ICON = svg(
  '<path d="M5 4v7.8M5 16.2V24"/><circle cx="5" cy="14" r="2"/>' +
    '<path d="M9 7h6M9 10.5h10M9 14h14.5M9 17.5h9M9 21h4.5" stroke-width="2.2" stroke-linecap="butt" stroke-opacity=".75"/>'
)
