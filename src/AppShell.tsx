import type { ReactNode } from 'react';

export interface ShellView { id: string; label: string; icon: string; badge?: number }

interface Props {
  views: ShellView[];
  active: string;
  onChange: (id: string) => void;
  title: string;
  actions?: ReactNode;
  variant?: 'bar' | 'pill';
  children: ReactNode;
}

// The layout every app shares: top bar with actions, a labelled bottom bar on phones (or a floating pill),
// a navigation rail from 600px, and the page's floating action button.
export function AppShell({ views, active, onChange, title, actions, variant = 'bar', children }: Props) {
  return (
    <>
      <m-top-app-bar type="small" headline={title}>
        <div slot="trailing" className="actions">{actions}</div>
      </m-top-app-bar>
      <div className="content"><main>{children}</main></div>
      {variant === 'pill' ? (
        <m-toolbar variant="floating" placement="bottom">
          {views.map((v) => <m-icon-button key={v.id} aria-label={v.label} icon={v.icon} variant={active === v.id ? 'tonal' : 'standard'} onClick={() => onChange(v.id)} />)}
        </m-toolbar>
      ) : (
        <>
          <nav className="bar" aria-label="Primary">
            {views.map((v) => (
              <button key={v.id} className="bar-link" aria-current={active === v.id ? 'page' : undefined} onClick={() => onChange(v.id)}>
                <span className="bar-icon" dangerouslySetInnerHTML={{ __html: v.icon }} />
                {!!v.badge && <span className="bar-badge">{v.badge > 9 ? '9+' : v.badge}</span>}
                <span className="bar-label">{v.label}</span>
              </button>
            ))}
          </nav>
          <m-navigation-rail className="rail" aria-label="Primary" no-toggle value={active} onChange={(e: any) => onChange(e.target.value)}>
            {views.map((v) => <m-navigation-rail-item key={v.id} value={v.id} icon={v.icon} badge={v.badge || undefined}>{v.label}</m-navigation-rail-item>)}
          </m-navigation-rail>
        </>
      )}
    </>
  );
}
