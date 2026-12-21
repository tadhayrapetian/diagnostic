export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, unknown> = {}, ...children: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'style') el.setAttribute('style', String(v));
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'html') el.innerHTML = String(v);
    else el.setAttribute(k, String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(c));
  return el;
}

export function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

export interface Screen {
  mount(root: HTMLElement): void;
  unmount(): void;
}

/** typewriter effect; returns a cancel function */
export function typeInto(el: HTMLElement, text: string, cps = 60, onDone?: () => void) {
  el.textContent = '';
  el.classList.add('typed');
  let i = 0;
  let cancelled = false;
  const step = () => {
    if (cancelled) return;
    i = Math.min(text.length, i + Math.max(1, Math.round(cps / 30)));
    el.textContent = text.slice(0, i);
    if (i < text.length) setTimeout(step, 1000 / 30);
    else {
      el.classList.remove('typed');
      onDone?.();
    }
  };
  step();
  return () => {
    cancelled = true;
    el.classList.remove('typed');
    el.textContent = text;
  };
}

/** short message in the corner; kind 'err' is red */
export function toast(msg: string, kind: 'ok' | 'err' = 'ok') {
  const el = h('div', { class: `toast ${kind}` }, msg);
  document.body.append(el);
  setTimeout(() => el.classList.add('out'), kind === 'err' ? 7000 : 3000);
  setTimeout(() => el.remove(), kind === 'err' ? 7600 : 3600);
}
