import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Manrope } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/ui';
import { PwaRegister } from '@/components/pwa-register';
import { NativeMobileRuntime } from '@/components/native-mobile-runtime';
import { OG_IMAGE, SITE_ORIGIN } from '@/lib/site';

const serif = Cormorant_Garamond({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-serif', display: 'swap' });
const sans = Manrope({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: { default: 'MOMIN — Become better. Live with purpose.', template: '%s · MOMIN' },
  description: 'Faith with sincerity. Build meaningful habits, explore authentic Islamic knowledge and grow with purpose.',
  alternates: { canonical: SITE_ORIGIN },
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icon.png', type: 'image/png', sizes: '512x512' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
  },
  openGraph: {
    title: 'MOMIN — Become better. Live with purpose.',
    description: 'Faith with sincerity. Build meaningful habits, explore authentic Islamic knowledge and grow with purpose.',
    url: SITE_ORIGIN,
    siteName: 'MOMIN',
    type: 'website',
    images: [{
      url: OG_IMAGE,
      width: 1200,
      height: 630,
      alt: 'MOMIN — Become better. Live with purpose.',
    }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MOMIN — Become better. Live with purpose.',
    description: 'Faith with sincerity. Build meaningful habits, explore authentic Islamic knowledge and grow with purpose.',
    images: [OG_IMAGE],
  },
};
export const viewport: Viewport = { themeColor: '#073B2D', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

const themeScript = `try{var t=localStorage.getItem('momin-theme');var a=['emerald','burgundy','ivory','earth','midnight','amethyst','rose-pink'];document.documentElement.dataset.theme=t==='dark'?'emerald':t==='light'?'ivory':a.indexOf(t)>=0?t:'emerald'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="emerald" suppressHydrationWarning className={`${serif.variable} ${sans.variable}`}>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body><PwaRegister /><NativeMobileRuntime /><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
