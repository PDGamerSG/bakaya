import type { MetadataRoute } from "next";

const base = process.env.APP_URL || "https://bakaya.pallabdas.me";

/** Public pages are crawlable; the signed-in app, API and per-buyer token links are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/lab", "/simulate", "/login"], disallow: ["/app", "/api/", "/pay/", "/portal/", "/statement/", "/ca/", "/cluster/"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
