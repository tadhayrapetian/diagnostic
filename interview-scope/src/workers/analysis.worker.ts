/// <reference lib="webworker" />
import { analyze, type AnalysisInput } from '../analysis/analyze';

self.onmessage = (e: MessageEvent<AnalysisInput>) => {
  try {
    const out = analyze(e.data);
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ type: 'done', out });
  } catch (err) {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ type: 'error', msg: err instanceof Error ? err.stack ?? err.message : String(err) });
  }
};
