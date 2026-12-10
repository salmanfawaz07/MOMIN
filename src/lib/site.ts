import type { Metadata } from 'next';

export const SITE_ORIGIN = 'https://mominofficial.in';
export const OG_IMAGE = '/og-image.png';

export function publicPageMetadata(title: string, description: string, path: string): Metadata {
  const url = new URL(path, SITE_ORIGIN).toString();
  const socialTitle = `${title} · MOMIN`;
  const image = {
    url: OG_IMAGE,
    width: 1200,
    height: 630,
    alt: 'MOMIN — Become better. Live with purpose.',
  };

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: socialTitle,
      description,
      url,
      siteName: 'MOMIN',
      type: 'website',
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title: socialTitle,
      description,
      images: [OG_IMAGE],
    },
  };
}
