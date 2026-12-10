import type { MetadataRoute } from 'next';
import { SITE_ORIGIN } from '@/lib/site';

const publicPaths = [
  '/',
  '/account-deletion',
  '/child-safety',
  '/community-guidelines',
  '/cookies',
  '/copyright',
  '/grievance',
  '/privacy',
  '/report-content',
  '/security',
  '/terms',
];

export default function sitemap(): MetadataRoute.Sitemap {
  return publicPaths.map((path) => ({
    url: `${SITE_ORIGIN}${path}`,
  }));
}
