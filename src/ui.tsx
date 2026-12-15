import type { ReactNode } from 'react';
import { icon } from './icons';

export const Ico = ({ n, className = 'ico' }: { n: string; className?: string }) => <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon(n) }} />;

export function Empty({ icon: n, title, text }: { icon: string; title: string; text: string }) {
  return (
    <section className="empty">
      <Ico n={n} className="empty-icon" />
      <h2>{title}</h2>
      <p>{text}</p>
    </section>
  );
}

export const Fab = ({ label, onClick }: { label: string; onClick: () => void }) => <m-fab aria-label={label} icon={icon('add')} onClick={onClick} />;
export const Section = ({ title, children }: { title: string; children: ReactNode }) => <section className="card"><h2>{title}</h2>{children}</section>;
