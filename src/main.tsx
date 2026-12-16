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
import './shell.css';
import './styles.css';
import { App } from './App';
import { StoreProvider } from './store';
import { startAppearance } from './theme';

// Register only the components the app uses. Each one also needs its stylesheet import above.
[defineBadge, defineButton, defineCheckbox, defineDialog, defineFab, defineIconButton, defineList, defineMenu, defineNavigationRail, defineRadios, defineSelect, defineSplitButton, defineTextField, defineToolbar, defineTopAppBar].forEach((d) => d());

// Theme, light or dark and contrast: see src/theme.ts. The default theme (BRAND.theme) is imported above; the rest load when chosen.
startAppearance();

createRoot(document.getElementById('root')!).render(<StoreProvider><App /></StoreProvider>);
