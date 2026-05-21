function getSiteUrl() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return siteUrl.replace(/\/$/, "");
}

export default function robots() {
  const siteUrl = getSiteUrl();

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/portal", "/api", "/login", "/register", "/verify-email"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}