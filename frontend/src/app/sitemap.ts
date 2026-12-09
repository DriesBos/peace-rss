import type { MetadataRoute } from 'next';

const SITE = process.env.BETTER_AUTH_URL || 'https://komorebi-reader.com';

/** The public pages, for search engines. */
const PAGES = ['/', '/about', '/tips', '/support', '/terms', '/privacy', '/tools/tsunagi'];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((path) => ({ url: `${SITE}${path === '/' ? '' : path}` }));
}
