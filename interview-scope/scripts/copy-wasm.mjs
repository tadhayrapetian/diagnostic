// Копирует WASM-файлы MediaPipe в public/, чтобы приложение работало без CDN.
import { cpSync, mkdirSync, existsSync } from 'node:fs';
const src = 'node_modules/@mediapipe/tasks-vision/wasm';
const dst = 'public/mediapipe';
if (existsSync(src)) {
  mkdirSync(dst, { recursive: true });
  cpSync(src, dst, { recursive: true });
  console.log('[interview-scope] MediaPipe wasm copied to public/mediapipe');
}
