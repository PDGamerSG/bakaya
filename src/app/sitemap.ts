import type { MetadataRoute } from "next";

const base = process.env.APP_URL || "https://bakaya.pallabdas.me";

/** Only the public marketing and demo pages. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/simulate`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/lab`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/login`, changeFrequency: "monthly", priority: 0.4 },
  ];
}
