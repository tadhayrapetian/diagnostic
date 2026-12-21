import { h, toast, type Screen } from '../dom';
import { t, fmtTime, lang, unit } from '../i18n';
import { app, eventTexts, formatValue, go, openEvent, onTexts } from '../state';
import { CUES } from '../cues';
import { exportJson, exportPdf, exportPng, recordReplay, channelValue, frequentCues, type RecordJob } from '../export';
import { sfx } from '../sound';
import { computeVerdict } from '../verdict';

export class DossierScreen implements Screen {
  private root!: HTMLElement;
  private off: (() => void) | null = null;
  private job: RecordJob | null = null;

  mount(root: HTMLElement) {
    if (!app.analysis) {
      go('briefing');
      return;
    }
    this.root = root;
    this.render();
    this.off = onTexts(() => this.render());
  }

  unmount() {
    this.off?.();
    this.job?.cancel();
  }

  private render() {
    const a = app.analysis!;
    const T = t();
    const busy = (btn: HTMLButtonElement, fn: () => Promise<void> | void) => async () => {
      btn.disabled = true;
      sfx.click();
      try {
        await fn();
      } catch (err) {
        console.error(err);
        toast(`${T.exportFailed}: ${err instanceof Error ? err.message : String(err)}`, 'err');
      } finally { btn.disabled = false; }
    };
    const mk = (label: string, fn: () => Promise<void> | void) => {
      const b = h('button', { class: 'btn ghost small' }, `⬇ ${label}`) as HTMLButtonElement;
      b.addEventListener('click', busy(b, fn));
      return b;
    };
    const exports = h('div', { class: 'exports' },
      mk(T.exportPng, () => exportPng(a)),
      mk(T.exportPdf, () => exportPdf(a)),
      mk(T.exportJson, () => exportJson(a)),
      mk(T.exportWebm, () => this.record()),
    );

    const meta: [string, string][] = [
      [T.subject, a.info.codename], [T.topicLbl, a.info.topic || '—'], [T.duration, fmtTime(a.duration)], [T.analysed, new Date(a.createdAt).toLocaleString(lang() === 'ru' ? 'ru-RU' : 'en-GB')],
    ];
    const freq = frequentCues(a);
    const maxC = Math.max(1, ...freq.map((f) => f[1]));
    const vd = computeVerdict(a);
    const verdictBox = h('div', { class: `verdict v-${vd.kind}` },
      h('div', { class: 'label' }, T.verdictTitle),
      h('div', { class: 'vword' }, T.verdict[vd.kind]),
      h('div', { class: 'vidx' }, h('span', {}, `${T.verdictIndex}: ${vd.index}/100`), h('div', { class: 'bar' }, h('i', { style: `width:${vd.index}%` }))),
      vd.trust < 1 ? h('div', { class: 'vnote amber' }, T.shortNote.replace('{p}', String(Math.round(vd.trust * 100)))) : null,
      h('div', { class: 'vnote' }, T.finalLine),
    );
    const doc = h('div', { class: 'dossier corners' },
      h('div', { class: 'd-head' },
        h('div', {}, h('span', { class: 'stamp' }, T.classified), h('h1', {}, `${T.dossier} · ${a.info.codename}`), h('div', { class: 'label teal' }, T.tagline)),
      ),
      verdictBox,
      h('div', { class: 'd-meta' }, ...meta.map(([k, v]) => h('div', {}, h('div', { class: 'label' }, k), h('div', { class: 'v' }, v)))),
      h('div', { class: 'mono amber', style: 'font-size:13px' }, `${T.baselineWin}: ${fmtTime(a.baseline.start)}–${fmtTime(a.baseline.end)} · z > 2.5 · > 150 ms`),
      h('div', { class: 'd-sec' }, h('h3', {}, T.channels),
        h('table', { class: 'ch' },
          h('tr', {}, h('th', {}, T.channel.toUpperCase()), h('th', {}, T.norm.toUpperCase()), h('th', {}, T.peak.toUpperCase()), h('th', {}, T.at.toUpperCase())),
          ...a.channels.map((c) => h('tr', {},
            h('td', {}, T.chan[c.id] ?? c.id),
            h('td', { class: 'n' }, `${channelValue(c.id, c.baseline)} ${unit(c.unit)}`),
            h('td', { class: 'p' }, `${channelValue(c.id, c.peak)} ${unit(c.unit)}`),
            h('td', {}, fmtTime(c.peakT, true)),
          )),
        ),
      ),
      h('div', { class: 'd-sec' }, h('h3', {}, T.eventsTitle),
        ...a.events.map((ev, i) => {
          const txt = eventTexts(ev);
          const v = formatValue(ev);
          const row = h('div', { class: 'd-ev' },
            ev.thumb ? h('img', { src: ev.thumb, alt: CUES[ev.cue].callout }) : h('div'),
            h('div', {},
              h('div', { class: 'tc' }, `#${String(i + 1).padStart(2, '0')} · ${fmtTime(ev.t, true)} · ${CUES[ev.cue].callout} · ${v.n} ${v.u}`),
              h('h4', {}, txt.title),
              ev.quote ? h('div', { class: 'q' }, `“${ev.quote}”`) : null,
              h('p', {}, txt.description),
              h('p', {}, h('span', { class: 'amber' }, `${T.possibleMeaning}: `), txt.meaning),
            ),
          );
          row.addEventListener('click', () => openEvent(i));
          return row;
        }),
      ),
      h('div', { class: 'd-sec' }, h('h3', {}, T.frequent),
        h('div', { class: 'freq' }, ...freq.map(([cue, n]) => h('div', {},
          h('span', {}, CUES[cue].title[lang()][0]),
          h('div', { class: 'bar' }, h('i', { style: `width:${(n / maxC) * 100}%` })),
          h('span', { class: 'teal' }, String(n)),
        ))),
      ),
    );
    this.root.replaceChildren(h('div', { class: 'dossier-wrap' }, exports, doc));
  }

  private async record() {
    const a = app.analysis!;
    const T = t();
    const pct = h('div', { class: 'bar' }, h('i'));
    const txt = h('div', { class: 'mono', style: 'font-size:13px' }, '0%');
    const cancel = h('button', { class: 'btn ghost small' }, T.cancel);
    const modal = h('div', { class: 'modal' }, h('div', { class: 'box panel corners' }, h('div', { class: 'label lime' }, `● ${T.recording}`), pct, txt, h('div', { class: 'note' }, T.recNote), cancel));
    document.body.append(modal);
    this.job = recordReplay(a, app.videoUrl, (p) => {
      (pct.firstChild as HTMLElement).style.width = `${p * 100}%`;
      txt.textContent = `${Math.round(p * 100)}%`;
    });
    cancel.addEventListener('click', () => this.job?.cancel());
    try {
      await this.job.done;
    } finally {
      modal.remove();
      this.job = null;
    }
  }
}
