export const THEME_IDS = ['emerald', 'burgundy', 'ivory', 'earth', 'midnight', 'amethyst', 'rose-pink'] as const;
export type ThemeId = (typeof THEME_IDS)[number];
export type ThemePreference = ThemeId | 'dark' | 'light';

const THEME_DETAILS: Record<ThemeId, { label: string; color: string }> = {
  emerald: { label: 'Emerald', color: '#073B2D' },
  burgundy: { label: 'Burgundy', color: '#641E35' },
  ivory: { label: 'Ivory', color: '#F4EEDF' },
  earth: { label: 'Earth', color: '#49372B' },
  midnight: { label: 'Midnight Blue', color: '#172B46' },
  amethyst: { label: 'Amethyst', color: '#493653' },
  'rose-pink': { label: 'Rose Pink', color: '#E8A1B5' },
};

export const THEME_OPTIONS = THEME_IDS.map((id) => ({ id, ...THEME_DETAILS[id] }));

export function resolveTheme(theme: ThemePreference | string | null | undefined): ThemeId {
  if (theme === 'dark') return 'emerald';
  if (theme === 'light') return 'ivory';
  return THEME_IDS.find((id) => id === theme) ?? 'emerald';
}
