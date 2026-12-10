import type { MetadataRoute } from 'next';
import { SITE_ORIGIN } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin',
        '/api',
        '/auth',
        '/calendar',
        '/community',
        '/deen',
        '/forgot-password',
        '/habits',
        '/home',
        '/insights',
        '/login',
        '/messages',
        '/onboarding',
        '/parental-consent',
        '/profile',
        '/qibla',
        '/register',
        '/reset-password',
        '/settings',
        '/sunnah',
        '/tasbih',
      ],
    },
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  };
}
