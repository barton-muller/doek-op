import { createRoot } from 'react-dom/client';
import 'mtrl/styles/base';
import 'mtrl/themes/forest';
import { defineBadge, defineButton, defineCheckbox, defineDialog, defineFab, defineIconButton, defineList, defineMenu, defineNavigationRail, defineRadios, defineSelect, defineSplitButton, defineTextField, defineToolbar, defineTopAppBar } from 'mtrl/elements';
import 'mtrl/elements/css/badge';
import 'mtrl/elements/css/button';
import 'mtrl/elements/css/checkbox';
import 'mtrl/elements/css/dialog';
import 'mtrl/elements/css/fab';
import 'mtrl/elements/css/icon-button';
import 'mtrl/elements/css/list';
import 'mtrl/elements/css/menu';
import 'mtrl/elements/css/navigation-rail';
import 'mtrl/elements/css/radios';
import 'mtrl/elements/css/select';
import 'mtrl/elements/css/split-button';
import 'mtrl/elements/css/text-field';
import 'mtrl/elements/css/toolbar';
import 'mtrl/elements/css/top-app-bar';
import './styles.css';
import { App } from './App';
import { BRAND } from './brand';
import { StoreProvider } from './store';

// Register only the components the app uses. Each one also needs its stylesheet import above.
[defineBadge, defineButton, defineCheckbox, defineDialog, defineFab, defineIconButton, defineList, defineMenu, defineNavigationRail, defineRadios, defineSelect, defineSplitButton, defineTextField, defineToolbar, defineTopAppBar].forEach((d) => d());

// The theme is chosen on the root element: data-theme picks the colours, data-theme-mode follows the system light or dark setting.
// To offer another theme, import its stylesheet above (mtrl/themes/<name>) and set data-theme to its name.
const root = document.documentElement;
const dark = matchMedia('(prefers-color-scheme: dark)');
const applyMode = () => { root.dataset.themeMode = dark.matches ? 'dark' : 'light'; };
root.dataset.theme = BRAND.theme;
applyMode();
dark.addEventListener('change', applyMode);

createRoot(document.getElementById('root')!).render(<StoreProvider><App /></StoreProvider>);
