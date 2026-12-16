import { useRef, useState } from 'react';
import { applyAppearance, CONTRASTS, loadAppearance, MODES, THEMES } from '../../theme';
import { Section } from '../../ui';
import { useEvent } from '../connect/parts';

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);

// Texts, so an app in another language can pass its own. `words` translates option names (theme names, system, light, dark, standard, medium, high).
export interface AppearanceLabels { title: string; theme: string; mode: string; contrast: string; words: Record<string, string> }
const EN: AppearanceLabels = { title: 'Appearance', theme: 'Theme', mode: 'Light or dark', contrast: 'Contrast', words: {} };

// Theme, light or dark and contrast. Saved on this device (src/theme.ts).
export function Appearance({ labels }: { labels?: Partial<AppearanceLabels> }) {
  const L = { ...EN, ...labels };
  const w = (t: string) => L.words[t] ?? cap(t);
  const [a, setA] = useState(loadAppearance);
  const theme = useRef<any>(null), mode = useRef<any>(null), contrast = useRef<any>(null);
  const set = (next: Partial<typeof a>) => { const n = { ...a, ...next }; setA(n); void applyAppearance(n, true); };
  useEvent(theme, 'change', (e) => set({ theme: e.target.value }));
  useEvent(mode, 'change', (e) => set({ mode: e.target.value }));
  useEvent(contrast, 'change', (e) => set({ contrast: e.target.value }));
  return (
    <Section title={L.title}>
      <m-select ref={theme} label={L.theme} value={a.theme}>
        {Object.keys(THEMES).map((t) => <m-select-option key={t} value={t}>{w(t)}</m-select-option>)}
      </m-select>
      <p className="line sub">{L.mode}</p>
      <m-radios ref={mode} value={a.mode}>{MODES.map((m) => <m-radio key={m} value={m}>{w(m)}</m-radio>)}</m-radios>
      <p className="line sub">{L.contrast}</p>
      <m-radios ref={contrast} value={a.contrast}>{CONTRASTS.map((m) => <m-radio key={m} value={m}>{w(m)}</m-radio>)}</m-radios>
    </Section>
  );
}
