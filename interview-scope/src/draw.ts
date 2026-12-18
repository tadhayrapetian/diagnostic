// Canvas drawing helpers shared by the scanner, the observation HUD and the export.
import { FaceLandmarker, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';

export const C = {
  bg: '#05090b', panel: '#0b1418', line: '#1b2c33', line2: '#27404a',
  text: '#e6f0ec', muted: '#8aa1a4', dim: '#5b7175',
  lime: '#c8f56a', teal: '#5fd4d0', amber: '#ffb347', red: '#ff4d4d',
};
export const MONO = '"JetBrains Mono", ui-monospace, monospace';
export const SANS = '"Inter Tight", system-ui, sans-serif';

type Conn = { start: number; end: number }[];
export const FACE = {
  tess: FaceLandmarker.FACE_LANDMARKS_TESSELATION as Conn,
  contours: FaceLandmarker.FACE_LANDMARKS_CONTOURS as Conn,
  oval: FaceLandmarker.FACE_LANDMARKS_FACE_OVAL as Conn,
  lips: FaceLandmarker.FACE_LANDMARKS_LIPS as Conn,
  leftEye: FaceLandmarker.FACE_LANDMARKS_LEFT_EYE as Conn,
  rightEye: FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE as Conn,
  leftBrow: FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW as Conn,
  rightBrow: FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW as Conn,
  leftIris: FaceLandmarker.FACE_LANDMARKS_LEFT_IRIS as Conn,
  rightIris: FaceLandmarker.FACE_LANDMARKS_RIGHT_IRIS as Conn,
};
export const HAND_CONN = HandLandmarker.HAND_CONNECTIONS as Conn;
export const POSE_CONN = (PoseLandmarker.POSE_CONNECTIONS as Conn).filter((c) => c.start <= 24 && c.end <= 24 && c.start >= 9);

export type Mapper = (x: number, y: number) => [number, number];

export function lines(ctx: CanvasRenderingContext2D, pts: ArrayLike<number>, conn: Conn, map: Mapper, stride = 2) {
  ctx.beginPath();
  for (const c of conn) {
    const a = map(pts[c.start * stride], pts[c.start * stride + 1]);
    const b = map(pts[c.end * stride], pts[c.end * stride + 1]);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
  }
  ctx.stroke();
}

export function faceMesh(ctx: CanvasRenderingContext2D, lm: Float32Array, map: Mapper, alpha = 0.35) {
  ctx.save();
  ctx.strokeStyle = `rgba(95, 212, 208, ${alpha})`;
  ctx.lineWidth = 0.6;
  lines(ctx, lm, FACE.tess, map);
  ctx.strokeStyle = `rgba(200, 245, 106, ${Math.min(1, alpha * 2.2)})`;
  ctx.lineWidth = 1.1;
  lines(ctx, lm, FACE.contours, map);
  ctx.restore();
}

export function faceBox(lm: Float32Array) {
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  for (let i = 0; i < 468; i++) {
    const x = lm[i * 2], y = lm[i * 2 + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function brackets(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color = C.lime, len = 0.22, lw = 2) {
  const l = Math.min(w, h) * len;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x, y + l); ctx.lineTo(x, y); ctx.lineTo(x + l, y);
  ctx.moveTo(x + w - l, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + l);
  ctx.moveTo(x + w, y + h - l); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - l, y + h);
  ctx.moveTo(x + l, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - l);
  ctx.stroke();
  ctx.restore();
}

export function hands(ctx: CanvasRenderingContext2D, hs: Float32Array[], map: Mapper, color = C.teal) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;
  for (const h of hs) {
    lines(ctx, h, HAND_CONN, map);
    for (const k of [4, 8, 12, 16, 20]) {
      const [x, y] = map(h[k * 2], h[k * 2 + 1]);
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function pose(ctx: CanvasRenderingContext2D, p: Float32Array, map: Mapper, color = 'rgba(95,212,208,0.7)') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const c of POSE_CONN) {
    if (p[c.start * 3 + 2] < 0.4 || p[c.end * 3 + 2] < 0.4) continue;
    const a = map(p[c.start * 3], p[c.start * 3 + 1]);
    const b = map(p[c.end * 3], p[c.end * 3 + 1]);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
  }
  ctx.stroke();
  ctx.restore();
}

export function tag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, opts: { color?: string; bg?: string; size?: number; align?: 'left' | 'right'; bold?: boolean } = {}) {
  const size = opts.size ?? 12;
  ctx.save();
  ctx.font = `${opts.bold ? '700 ' : ''}${size}px ${MONO}`;
  const w = ctx.measureText(text).width + size * 1.1;
  const hgt = size * 1.9;
  const x0 = opts.align === 'right' ? x - w : x;
  if (opts.bg !== 'none') {
    ctx.fillStyle = opts.bg ?? 'rgba(5,9,11,0.78)';
    ctx.fillRect(x0, y, w, hgt);
  }
  ctx.fillStyle = opts.color ?? C.lime;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x0 + size * 0.55, y + hgt / 2 + 0.5);
  ctx.restore();
  return w;
}

export function easeInOut(x: number) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}
