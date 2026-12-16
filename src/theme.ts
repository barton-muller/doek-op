import { BRAND } from './brand';

// Appearance: theme (colours), mode (system, light, dark) and contrast. Saved on this device only.
// The default theme is imported in main.tsx. The others load on demand, so they cost nothing until chosen.
export const THEMES: Record<string, () => Promise<unknown>> = {
  baseline: () => import('mtrl/themes/baseline'),
  forest: () => import('mtrl/themes/forest'),
  ocean: () => import('mtrl/themes/ocean'),
  desert: () => import('mtrl/themes/desert'),
  sunset: () => import('mtrl/themes/sunset'),
  spring: () => import('mtrl/themes/spring'),
  summer: () => import('mtrl/themes/summer'),
  autumn: () => import('mtrl/themes/autumn'),
  brownbeige: () => import('mtrl/themes/brownbeige'),
  sageivory: () => import('mtrl/themes/sageivory'),
  tealcaramel: () => import('mtrl/themes/tealcaramel'),
  highcontrast: () => import('mtrl/themes/highcontrast'),
};
export const MODES = ['system', 'light', 'dark'] as const;
export const CONTRASTS = ['standard', 'medium', 'high'] as const;
export type Appearance = { theme: string; mode: (typeof MODES)[number]; contrast: (typeof CONTRASTS)[number] };

const KEY = `${BRAND.storage}-appearance`;
const dark = matchMedia('(prefers-color-scheme: dark)');

export function loadAppearance(): Appearance {
  const base: Appearance = { theme: BRAND.theme, mode: 'system', contrast: 'standard' };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return {
      theme: s.theme in THEMES ? s.theme : base.theme,
      mode: MODES.includes(s.mode) ? s.mode : base.mode,
      contrast: CONTRASTS.includes(s.contrast) ? s.contrast : base.contrast,
    };
  } catch { return base; }
}

export async function applyAppearance(a: Appearance, save = false) {
  if (a.theme !== BRAND.theme) await THEMES[a.theme]!();
  const root = document.documentElement;
  root.dataset.theme = a.theme;
  root.dataset.themeMode = a.mode === 'system' ? (dark.matches ? 'dark' : 'light') : a.mode;
  root.dataset.themeContrast = a.contrast;
  if (save) localStorage.setItem(KEY, JSON.stringify(a));
}

// Call once at start: apply the saved choice and follow the system light or dark setting while mode is "system".
export function startAppearance() {
  void applyAppearance(loadAppearance());
  dark.addEventListener('change', () => { const a = loadAppearance(); if (a.mode === 'system') void applyAppearance(a); });
}
