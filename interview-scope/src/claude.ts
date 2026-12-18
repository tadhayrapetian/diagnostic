// Optional: observation texts from the Claude API through the local dev-server endpoint.
// The browser never sees the API key; it only talks to /api/observe on the same origin.
import type { Analysis, KeyEvent, Lang } from './types';
import { CUES, isSafeText } from './cues';
import { app, emitTexts, formatValue } from './state';

export async function checkClaude(): Promise<boolean> {
  try {
    const r = await fetch('/api/status');
    if (!r.ok) return false;
    const j = await r.json();
    return Boolean(j.claude);
  } catch {
    return false;
  }
}

const inflight = new Set<string>();

async function requestOne(a: Analysis, ev: KeyEvent, lang: Lang) {
  const key = `${ev.id}:${lang}`;
  if (inflight.has(key) || ev.claude?.[lang]) return;
  inflight.add(key);
  try {
    const v = formatValue(ev);
    const extra = ev.cues.filter((c) => c !== ev.cue).map((c) => CUES[c]?.callout ?? c);
    const body = {
      cue: `${CUES[ev.cue].callout} (${ev.cue})${extra.length ? `; co-occurring: ${extra.join(', ')}` : ''}`,
      topic: a.info.topic,
      quote: ev.quote,
      metrics: `${v.n} ${v.u} — ${CUES[ev.cue].metricLabel.en}; event strength ${ev.strength.toFixed(2)}; at ${ev.t.toFixed(1)} s`,
      lang,
      frame: ev.thumb?.split(',')[1],
    };
    const r = await fetch('/api/observe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) return;
    const j = await r.json();
    const texts = { title: String(j.title ?? ''), description: String(j.description ?? ''), meaning: String(j.possible_meaning ?? '') };
    const all = `${texts.title} ${texts.description} ${texts.meaning}`;
    if (!texts.title || !isSafeText(all)) return; // fall back to templates
    ev.claude = { ...ev.claude, [lang]: texts };
    emitTexts();
  } catch {
    /* keep template text */
  } finally {
    inflight.delete(key);
  }
}

export async function fillClaudeTexts(lang: Lang) {
  const a = app.analysis;
  if (!a || !app.claude) return;
  const queue = [...a.events];
  const workers = Array.from({ length: 2 }, async () => {
    while (queue.length) await requestOne(a, queue.shift()!, lang);
  });
  await Promise.all(workers);
}
