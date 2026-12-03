'use client';

import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { Keyboard } from '@capacitor/keyboard';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { trustedAuthCallbackUrl } from '@/lib/native-links';

export function NativeMobileRuntime() {
  const router = useRouter();
  const [native, setNative] = useState(false);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const isNative = Capacitor.isNativePlatform();
    setNative(isNative);
    if (!isNative) return;

    let active = true;
    const listeners: PluginListenerHandle[] = [];
    const visitCallback = (value: string) => {
      const target = trustedAuthCallbackUrl(value);
      if (target) window.location.assign(target);
    };
    const addListener = async (
      promise: Promise<PluginListenerHandle>,
    ) => {
      const listener = await promise;
      if (active) listeners.push(listener);
      else await listener.remove();
    };

    void (async () => {
      try {
        await Promise.all([
          addListener(App.addListener('appUrlOpen', ({ url }) => visitCallback(url))),
          addListener(App.addListener('backButton', ({ canGoBack }) => {
            if (canGoBack || window.history.length > 1) window.history.back();
            else void App.exitApp().catch((error: unknown) => {
              console.error('MOMIN could not exit from the root screen', error);
            });
          })),
          addListener(App.addListener('appStateChange', ({ isActive }) => {
            if (isActive) {
              router.refresh();
              window.dispatchEvent(new Event('momin:app-resume'));
            }
          })),
          addListener(Keyboard.addListener('keyboardDidShow', () => document.body.classList.add('keyboard-open'))),
          addListener(Keyboard.addListener('keyboardDidHide', () => document.body.classList.remove('keyboard-open'))),
        ]);
        const launchUrl = await App.getLaunchUrl();
        if (active && launchUrl?.url) visitCallback(launchUrl.url);
      } catch (error) {
        console.error('MOMIN native runtime initialization failed', error);
      }
    })();

    const handleExternalLink = (event: MouseEvent) => {
      const element = event.target;
      if (!(element instanceof Element)) return;
      const anchor = element.closest<HTMLAnchorElement>('a[target="_blank"][href]');
      if (!anchor) return;
      let url: URL;
      try {
        url = new URL(anchor.href);
      } catch {
        return;
      }
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
      event.preventDefault();
      if (url.origin === window.location.origin) window.location.assign(url.href);
      else void Browser.open({ url: url.href }).catch((error: unknown) => {
        console.error('MOMIN could not open an external link', error);
      });
    };
    document.addEventListener('click', handleExternalLink);

    const updateOnline = () => setOnline(navigator.onLine);
    updateOnline();
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);

    return () => {
      active = false;
      listeners.forEach((listener) => {
        void listener.remove().catch((error: unknown) => {
          console.error('MOMIN native listener cleanup failed', error);
        });
      });
      document.removeEventListener('click', handleExternalLink);
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      document.body.classList.remove('keyboard-open');
    };
  }, [router]);

  if (!native || online) return null;
  return (
    <div role="status" aria-live="polite" className="safe-t fixed inset-x-0 top-0 z-[100] bg-amber-strong px-4 pb-3 pt-3 text-center text-sm font-medium text-black">
      You are offline. Reconnect, then{' '}
      <button type="button" className="underline underline-offset-2" onClick={() => window.location.reload()}>
        retry MOMIN
      </button>
      .
    </div>
  );
}
