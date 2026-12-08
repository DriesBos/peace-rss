import type { MetadataRoute } from 'next';

const SITE = process.env.BETTER_AUTH_URL || 'https://komorebi-reader.com';

/**
 * Search engines may index the public pages. The API and the private Web
 * feed URLs (/feeds/web/<token>) stay out; the reader itself is behind
 * sign-in, so it has nothing to index.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/feeds/', '/miniflux/'] },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
