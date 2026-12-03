const APP_ORIGIN = 'https://mominnoor.vercel.app';

export function trustedAuthCallbackUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.origin !== APP_ORIGIN || url.pathname !== '/auth/callback') return null;
    return url.href;
  } catch {
    return null;
  }
}
