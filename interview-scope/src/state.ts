import type { Analysis, CaseInfo, EventTexts, KeyEvent } from './types';
import { cueText, CUES } from './cues';
import { lang, unit } from './i18n';

export type ScreenId = 'briefing' | 'scan' | 'observe' | 'poly' | 'dossier';

type Listener = () => void;

export const app = {
  screen: 'briefing' as ScreenId,
  caseInfo: null as CaseInfo | null,
  videoUrl: '',
  analysis: null as Analysis | null,
  scanning: false,
  claude: false,
  /** event index to open when entering the observation screen */
  focusEvent: -1,
  /** playback position remembered between screen switches */
  resumeTime: 0,
  mesh: false,
  hud: true,
  listeners: new Set<Listener>(),
  textListeners: new Set<Listener>(),
};

export function emit() {
  app.listeners.forEach((f) => f());
}
export function onChange(f: Listener) {
  app.listeners.add(f);
  return () => app.listeners.delete(f);
}
export function emitTexts() {
  app.textListeners.forEach((f) => f());
}
export function onTexts(f: Listener) {
  app.textListeners.add(f);
  return () => app.textListeners.delete(f);
}

let navigate: (s: ScreenId) => void = () => {};
export function setNavigator(f: (s: ScreenId) => void) {
  navigate = f;
}
export function go(s: ScreenId) {
  navigate(s);
}
export function openEvent(idx: number) {
  app.focusEvent = idx;
  navigate('observe');
}

export function eventTexts(ev: KeyEvent): EventTexts {
  const l = lang();
  if (ev.claude?.[l]) return ev.claude[l]!;
  // the n-th moment with the same cue takes the n-th wording, so repeats never read word for word the same
  const events = app.analysis?.events ?? [];
  const occ = events.filter((e) => e.cue === ev.cue && e.t < ev.t).length;
  return cueText(ev.cue, l, occ + (ev.cue.length % 3));
}

export function formatValue(ev: KeyEvent): { n: string; u: string; cap: string } {
  const d = CUES[ev.cue];
  let n = ev.value;
  if (!Number.isFinite(n)) n = 0;
  const s = d.unit === 'σ' ? `+${n.toFixed(d.digits)}` : n.toFixed(d.digits);
  return { n: s, u: unit(d.unit), cap: d.metricLabel[lang()] };
}
