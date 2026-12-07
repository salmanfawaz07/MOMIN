import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Manrope } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/ui';
import { PwaRegister } from '@/components/pwa-register';
import { NativeMobileRuntime } from '@/components/native-mobile-runtime';

const serif = Cormorant_Garamond({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-serif', display: 'swap' });
const sans = Manrope({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'MOMIN — Become better. Live with purpose.', template: '%s · MOMIN' },
  description: 'Faith with sincerity. Build meaningful habits, explore authentic Islamic knowledge and grow with purpose.',
  manifest: '/manifest.json',
  icons: { icon: '/icon.svg' },
  openGraph: {
    title: 'MOMIN — Become better. Live with purpose.',
    description: 'Faith with sincerity. Growth through action. A life of purpose.',
    type: 'website',
  },
};
export const viewport: Viewport = { themeColor: '#0B090A', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

const themeScript = `try{var t=localStorage.getItem('momin-theme');document.documentElement.dataset.theme=t==='light'?'light':'dark'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${serif.variable} ${sans.variable}`}>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body><PwaRegister /><NativeMobileRuntime /><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
