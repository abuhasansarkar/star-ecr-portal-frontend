import type { MetadataRoute } from "next";

/** The portal is a signed-in workspace: only the public entry pages may be crawled. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/login", "/signup"],
      disallow: ["/dashboard", "/admin", "/onboarding", "/accept-invite", "/platform-invite", "/forgot-password"],
    },
  };
}
