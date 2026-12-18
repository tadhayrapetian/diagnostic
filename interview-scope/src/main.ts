import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/inter-tight/400.css';
import '@fontsource/inter-tight/700.css';
import './styles.css';
import { h, type Screen } from './dom';
import { t, lang, setLang, onLang } from './i18n';
import { app, onChange, setNavigator, type ScreenId } from './state';
import { soundOn, setSound, sfx } from './sound';
import { checkClaude, fillClaudeTexts } from './claude';
import { BriefingScreen } from './screens/briefing';
import { ScanScreen } from './screens/scanning';
import { ObserveScreen } from './screens/observe';
import { PolyScreen } from './screens/polygraph';
import { DossierScreen } from './screens/dossier';

const root = document.getElementById('app')!;
const screens: Record<ScreenId, () => Screen> = {
  briefing: () => new BriefingScreen(),
  scan: () => new ScanScreen(),
  observe: () => new ObserveScreen(),
  poly: () => new PolyScreen(),
  dossier: () => new DossierScreen(),
};
const ORDER: ScreenId[] = ['briefing', 'scan', 'observe', 'poly', 'dossier'];
const NAV: Record<ScreenId, () => string> = {
  briefing: () => t().navBriefing, scan: () => t().navScan, observe: () => t().navObserve, poly: () => t().navPoly, dossier: () => t().navDossier,
};

let current: Screen | null = null;
const topbar = h('div', { class: 'topbar' });
const stage = h('div', { class: 'screen' });
root.append(topbar, stage);

function renderTopbar() {
  topbar.innerHTML = '';
  const nav = h('div', { class: 'nav' });
  ORDER.forEach((id, i) => {
    const enabled = id === 'briefing' || (id === 'scan' ? app.scanning || !!app.analysis : !!app.analysis);
    const b = h('button', { class: app.screen === id ? 'active' : '', disabled: !enabled, onclick: () => { sfx.click(); show(id); } },
      h('span', { class: 'n' }, String(i + 1).padStart(2, '0')), NAV[id]());
    nav.append(b);
  });
  const seg = (items: [string, boolean, () => void][]) => h('div', { class: 'seg' }, ...items.map(([label, on, fn]) => h('button', { class: on ? 'on' : '', onclick: fn }, label)));
  topbar.append(
    h('div', { class: 'brand' }, h('span', { class: 'dot' }), t().appName),
    nav,
    h('div', { class: 'spacer' }),
    h('div', { class: 'toggles' },
      h('span', { class: 'label', style: 'align-self:center' }, t().sound),
      seg([[t().on, soundOn(), () => { setSound(true); sfx.ok(); renderTopbar(); }], [t().off, !soundOn(), () => { setSound(false); renderTopbar(); }]]),
      seg([['EN', lang() === 'en', () => setLang('en')], ['RU', lang() === 'ru', () => setLang('ru')]]),
    ),
  );
}

function show(id: ScreenId) {
  current?.unmount();
  stage.innerHTML = '';
  app.screen = id;
  current = screens[id]();
  current.mount(stage);
  renderTopbar();
}

setNavigator(show);
onChange(renderTopbar);
onLang(() => {
  document.documentElement.lang = lang();
  show(app.screen);
  if (app.claude) void fillClaudeTexts(lang());
});
document.documentElement.lang = lang();
void checkClaude().then((ok) => {
  app.claude = ok;
  renderTopbar();
});
show('briefing');
