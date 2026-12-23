/**
 * Pages kept out of search results and the sitemap, and shown without ads (`adsAllowed`), though still linked and
 * open to anyone. Decided in December 2026 after AdSense refused the site for "low value content": some 7,800 of
 * the sitemap's 8,600 addresses were election pages made from one data file (a candidate, an office, a race), of
 * 170 to 250 words each, mostly the same notes, and /news is other publishers' headlines. The overviews and the
 * lists of members stay listed. `follow` stays on, so the links in them still count.
 */
export const NOT_LISTED = { index: false, follow: true } as const;

/** Addresses of those pages, for the ad rule. The overviews (/elections/house-2026, /offices …) are not matched. */
export const NOT_LISTED_PATHS = [
  /^\/candidates\/[^/]+$/,
  /^\/offices\/[^/]+$/,
  /^\/elections\/(house-2026|local-2022|provincial-2022)\/(?!members$|mayors-and-chairs$)[^/]+$/,
  /^\/news$/,
];
