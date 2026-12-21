// Overall verdict for the dossier: an index of how strongly and how often
// the subject deviated from their own baseline, mapped to three labels. Facial and vocal cues
// cannot establish whether someone is lying, so the UI always shows the verdict with that note.
import type { Analysis } from './types';

export type VerdictKind = 'lying' | 'unclear' | 'truthful';
export interface Verdict { kind: VerdictKind; index: number; perMin: number; strongPerMin: number; trust: number }

const sig = (x: number) => 1 / (1 + Math.exp(-x));

export function computeVerdict(a: Analysis): Verdict {
  const outside = a.hits.filter((h) => h.end < a.baseline.start || h.start > a.baseline.end);
  const minutes = Math.max(0.25, (a.duration - (a.baseline.end - a.baseline.start)) / 60);
  const perMin = outside.length / minutes;
  const strongPerMin = outside.filter((h) => h.z >= 5).length / minutes;
  const top = a.events.map((e) => e.strength).sort((x, y) => y - x).slice(0, 3);
  const meanTop = top.length ? top.reduce((s, v) => s + v, 0) / top.length : 0;
  // calibrated so a calm, ordinary interview lands in the middle band
  const raw = (
    100 * (0.45 * sig((perMin - 80) / 20) + 0.3 * sig((strongPerMin - 25) / 6) + 0.25 * sig((meanTop - 4.3) / 0.6))
  );
  // little footage outside the baseline means noisy rates: pull the score toward the middle,
  // fully trusted from about 1.5 minutes of footage after calibration
  const trust = Math.min(1, minutes / 1.5);
  const index = Math.round(50 + (raw - 50) * trust);
  const kind: VerdictKind = index >= 62 ? 'lying' : index <= 35 ? 'truthful' : 'unclear';
  return { kind, index, perMin, strongPerMin, trust };
}
