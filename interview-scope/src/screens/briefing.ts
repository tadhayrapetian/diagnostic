import { h, type Screen } from '../dom';
import { t } from '../i18n';
import { app, go, emit } from '../state';
import { sfx } from '../sound';
import type { SpeechLang } from '../types';
import { resetScan } from './scanning';

const BIRDS = ['KESTREL', 'HERON', 'MERLIN', 'OSPREY', 'PLOVER', 'SHRIKE', 'CORMORANT', 'BITTERN', 'GOSHAWK', 'LAPWING', 'NIGHTJAR', 'PETREL', 'WAXWING', 'SISKIN', 'HOBBY', 'CURLEW'];
export function randomCodename() {
  const b = BIRDS[Math.floor(Math.random() * BIRDS.length)];
  return `SUBJECT ${b}-${String(Math.floor(Math.random() * 98) + 1).padStart(2, '0')}`;
}

const BOOT = [
  'INTERVIEW SCOPE v1.0 · LOCAL ANALYSIS NODE',
  'CHECKING BROWSER CAPABILITIES... OK',
  'INITIALIZING FACIAL MESH... OK',
  'INITIALIZING HAND & POSE TRACKER... OK',
  'LOADING VOICE MODULE... OK',
  'LOADING SPEECH LEXICON (EN / RU / HY)... OK',
  'CALIBRATION ENGINE: PERSONAL BASELINE, z > 2.5, > 150 ms... OK',
  'IDENTITY RECOGNITION... DISABLED BY DESIGN',
  'NETWORK UPLOAD OF FOOTAGE... NONE',
  'READY.',
];

let bootDone = false;
const form = {
  file: null as File | null,
  topic: '',
  codename: randomCodename(),
  speechLang: 'auto' as SpeechLang,
  moments: 5,
};

export class BriefingScreen implements Screen {
  private timers: number[] = [];

  mount(root: HTMLElement) {
    const T = t();
    const boot = h('div', { class: 'boot panel corners' },
      h('h1', {}, 'Interview Scope'),
      h('div', { class: 'sub' }, T.tagline),
    );
    const lines = h('div');
    boot.append(lines);
    const formEl = this.buildForm();
    root.append(h('div', { class: 'briefing' }, boot, formEl));

    const cursor = h('span', { class: 'cursor' });
    if (bootDone) {
      for (const l of BOOT) lines.append(this.bootLine(l));
      lines.append(cursor);
      formEl.classList.add('show');
      return;
    }
    let i = 0;
    const next = () => {
      if (i >= BOOT.length) {
        lines.append(cursor);
        formEl.classList.add('show');
        bootDone = true;
        sfx.ok();
        return;
      }
      const line = BOOT[i++];
      const el = h('div');
      lines.append(el);
      let k = 0;
      const typeStep = () => {
        k = Math.min(line.length, k + 3);
        el.replaceChildren(...this.bootLine(line.slice(0, k)).childNodes);
        if (k < line.length) this.timers.push(window.setTimeout(typeStep, 12));
        else {
          sfx.tick();
          this.timers.push(window.setTimeout(next, 90));
        }
      };
      typeStep();
    };
    next();
  }

  private bootLine(text: string) {
    const el = h('div');
    const m = text.match(/^(.*?)(\.\.\. )(OK|DISABLED BY DESIGN|NONE)?$/);
    if (m) {
      el.append(m[1] + m[2]);
      if (m[3]) el.append(h('span', { class: m[3] === 'OK' ? 'ok' : 'warn' }, m[3]));
    } else el.append(text);
    return el;
  }

  private buildForm() {
    const T = t();
    const fileInput = h('input', { type: 'file', accept: 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov', style: 'display:none' }) as HTMLInputElement;
    const drop = h('div', { class: 'drop' + (form.file ? ' has' : '') }, form.file ? `▣ ${form.file.name} · ${(form.file.size / 1e6).toFixed(1)} MB` : T.dropHint);
    const setFile = (f: File | undefined) => {
      if (!f) return;
      form.file = f;
      drop.className = 'drop has';
      drop.textContent = `▣ ${f.name} · ${(f.size / 1e6).toFixed(1)} MB`;
      startBtn.disabled = false;
      sfx.ok();
    };
    drop.addEventListener('click', () => fileInput.click());
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); setFile(e.dataTransfer?.files[0]); });
    fileInput.addEventListener('change', () => setFile(fileInput.files?.[0]));

    const topic = h('input', { type: 'text', placeholder: T.topicPh, value: form.topic }) as HTMLInputElement;
    topic.addEventListener('input', () => (form.topic = topic.value));
    const code = h('input', { type: 'text', value: form.codename }) as HTMLInputElement;
    code.addEventListener('input', () => (form.codename = code.value));
    const regen = h('button', { class: 'btn ghost small', style: 'flex:none', onclick: () => { form.codename = randomCodename(); code.value = form.codename; sfx.tick(); } }, T.regen);

    const langs: [SpeechLang, string][] = [['en', T.langEn], ['ru', T.langRu], ['hy', T.langHy], ['auto', T.langAuto]];
    const radio = h('div', { class: 'radio' });
    const drawRadio = () => {
      radio.replaceChildren(...langs.map(([id, label]) => h('button', { class: form.speechLang === id ? 'on' : '', onclick: () => { form.speechLang = id; sfx.tick(); drawRadio(); } }, label)));
    };
    drawRadio();

    const val = h('span', { class: 'v' }, String(form.moments));
    const range = h('input', { type: 'range', min: '3', max: '12', step: '1', value: String(form.moments) }) as HTMLInputElement;
    range.addEventListener('input', () => { form.moments = Number(range.value); val.textContent = range.value; sfx.tick(); });

    const startBtn = h('button', { class: 'btn', disabled: !form.file, onclick: () => this.start() }, `▶ ${T.start}`) as HTMLButtonElement;

    return h('div', { class: 'form panel corners' },
      h('h2', {}, `// ${T.newCase}`),
      h('div', { class: 'field' }, h('span', { class: 'label' }, T.video), drop, fileInput),
      h('div', { class: 'field' }, h('span', { class: 'label' }, T.topic), topic),
      h('div', { class: 'field' }, h('span', { class: 'label' }, T.codename), h('div', { class: 'row' }, code, regen)),
      h('div', { class: 'field' }, h('span', { class: 'label' }, T.speechLang), radio),
      h('div', { class: 'field' }, h('span', { class: 'label' }, T.moments), h('div', { class: 'range' }, range, val)),
      h('div', { class: 'note' }, `${T.textSource}: `, h('span', { class: app.claude ? 'lime' : 'teal' }, app.claude ? T.srcClaude : T.srcTemplates)),
      startBtn,
      h('div', { class: 'note' }, T.localOnly),
    );
  }

  private start() {
    if (!form.file) return;
    sfx.ok();
    resetScan();
    if (app.videoUrl) URL.revokeObjectURL(app.videoUrl);
    app.videoUrl = URL.createObjectURL(form.file);
    app.caseInfo = {
      file: form.file,
      topic: form.topic.trim(),
      codename: form.codename.trim() || randomCodename(),
      speechLang: form.speechLang,
      keyMoments: form.moments,
    };
    app.analysis = null;
    app.scanning = true;
    emit();
    go('scan');
  }

  unmount() {
    this.timers.forEach(clearTimeout);
  }
}
