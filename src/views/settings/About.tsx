import { useEffect, useState } from 'react';
import { shellVersion, webVersion } from '../../about';
import { BRAND } from '../../brand';
import { Section } from '../../ui';

// Name, tagline, source link and the two versions: the web content and the installed app shell.
export interface AboutLabels { title: string; source: string; web: string; shell: string; browser: string }
const EN: AboutLabels = { title: 'About', source: 'Source on GitHub', web: 'Web content', shell: 'App shell', browser: 'none (running in a browser)' };

export function About({ labels }: { labels?: Partial<AboutLabels> }) {
  const L = { ...EN, ...labels };
  const [shell, setShell] = useState('...');
  useEffect(() => { void shellVersion(L.browser).then(setShell); }, [L.browser]);
  return (
    <Section title={L.title}>
      <p className="line">{BRAND.name}: {BRAND.tagline}</p>
      <p className="line"><a href={BRAND.repo} target="_blank" rel="noreferrer">{L.source}</a></p>
      <p className="line">{L.web}: {webVersion}</p>
      <p className="line">{L.shell}: {shell}</p>
    </Section>
  );
}
