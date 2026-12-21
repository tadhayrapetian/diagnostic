/// <reference lib="webworker" />
// Face mesh, hands and pose with MediaPipe Tasks. Runs fully inside this worker.
// The face is tracked on an up-scaled crop around the head so that wide shots still get a mesh.
import { FilesetResolver, FaceLandmarker, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';

const MODELS = {
  face: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  hand: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  pose: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
};

let face: FaceLandmarker | null = null;
let hands: HandLandmarker | null = null;
let pose: PoseLandmarker | null = null;
let crop: OffscreenCanvas | null = null;
let cropCtx: OffscreenCanvasRenderingContext2D | null = null;
let lastFaceBox: { x: number; y: number; w: number; h: number } | null = null;
let lastTs = -1;

/** a software WebGL renderer (SwiftShader, llvmpipe) is far slower than the CPU delegate */
function hasHardwareGl(): boolean {
  try {
    const gl = new OffscreenCanvas(1, 1).getContext('webgl2') as WebGL2RenderingContext | null;
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    return !/swiftshader|llvmpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}

let useGpu = true;
async function create<T>(fn: (delegate: 'GPU' | 'CPU') => Promise<T>): Promise<T> {
  if (useGpu) {
    try {
      return await fn('GPU');
    } catch {
      useGpu = false;
    }
  }
  return await fn('CPU');
}

// MediaPipe loads its wasm glue with importScripts, which module workers lack; it then calls self.import().
// An ES module runs only once, so every later task would miss the global ModuleFactory: set it here each time.
(self as unknown as { import: (url: string) => Promise<void> }).import = async (url: string) => {
  const mod = await import(/* @vite-ignore */ url);
  (self as unknown as { ModuleFactory: unknown }).ModuleFactory = mod.default;
};

let fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>> | null = null;

async function init(wasmBase: string) {
  try {
    fileset = await FilesetResolver.forVisionTasks(wasmBase, true);
  } catch {
    fileset = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm', true);
  }
  useGpu = hasHardwareGl();
  await build();
  crop = new OffscreenCanvas(384, 384);
  cropCtx = crop.getContext('2d', { willReadFrequently: false })!;
  post({ type: 'ready', delegate: useGpu ? 'GPU' : 'CPU' });
}

/** (re)create the three trackers; called again with useGpu = false if the GPU path fails mid-scan */
async function build() {
  face?.close(); hands?.close(); pose?.close();
  face = hands = pose = null;
  lastTs = -1;
  const fs = fileset!;
  post({ type: 'log', msg: `LOADING FACIAL MESH MODEL (${useGpu ? 'GPU' : 'CPU'} DELEGATE)` });
  face = await create((delegate) =>
    FaceLandmarker.createFromOptions(fs, {
      baseOptions: { modelAssetPath: MODELS.face, delegate },
      runningMode: 'IMAGE',
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
      minFaceDetectionConfidence: 0.4,
      minFacePresenceConfidence: 0.4,
    }),
  );
  post({ type: 'log', msg: 'LOADING HAND TRACKER' });
  hands = await create((delegate) =>
    HandLandmarker.createFromOptions(fs, {
      baseOptions: { modelAssetPath: MODELS.hand, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.4,
    }),
  );
  post({ type: 'log', msg: 'LOADING POSE SKELETON' });
  pose = await create((delegate) =>
    PoseLandmarker.createFromOptions(fs, {
      baseOptions: { modelAssetPath: MODELS.pose, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
    }),
  );
}

function post(msg: unknown, transfer: Transferable[] = []) {
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg, transfer);
}

function headPose(m: number[]) {
  // column-major 4x4; R(r,c) = m[c*4 + r]
  const R = (r: number, c: number) => m[c * 4 + r];
  const yaw = Math.asin(Math.max(-1, Math.min(1, -R(2, 0))));
  const pitch = Math.atan2(R(2, 1), R(2, 2));
  const roll = Math.atan2(R(1, 0), R(0, 0));
  const d = 180 / Math.PI;
  return { yaw: yaw * d, pitch: pitch * d, roll: roll * d };
}

interface Box { x: number; y: number; w: number; h: number }

function detectFace(bitmap: ImageBitmap, W: number, H: number, region: Box | null) {
  if (!face) return null;
  let src: ImageBitmap | OffscreenCanvas = bitmap;
  let map = (x: number, y: number) => [x, y];
  if (region && crop && cropCtx) {
    // square crop in pixels
    const side = Math.max(region.w * W, region.h * H);
    const cx = (region.x + region.w / 2) * W;
    const cy = (region.y + region.h / 2) * H;
    const sx = cx - side / 2;
    const sy = cy - side / 2;
    const out = Math.min(512, Math.max(256, Math.round(side)));
    crop.width = out;
    crop.height = out;
    cropCtx.fillStyle = '#000';
    cropCtx.fillRect(0, 0, out, out);
    cropCtx.drawImage(bitmap, sx, sy, side, side, 0, 0, out, out);
    src = crop;
    map = (x: number, y: number) => [(sx + x * side) / W, (sy + y * side) / H];
  }
  const res = face.detect(src as unknown as ImageBitmap);
  if (!res.faceLandmarks.length) return null;
  const pts = res.faceLandmarks[0];
  const lm = new Float32Array(pts.length * 2);
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = map(pts[i].x, pts[i].y);
    lm[i * 2] = x;
    lm[i * 2 + 1] = y;
    if (i < 468) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const bs = new Float32Array(52);
  const cats = res.faceBlendshapes?.[0]?.categories ?? [];
  for (let i = 0; i < cats.length && i < 52; i++) bs[i] = cats[i].score;
  const hp = res.facialTransformationMatrixes?.[0]?.data
    ? headPose(Array.from(res.facialTransformationMatrixes[0].data))
    : { yaw: 0, pitch: 0, roll: 0 };
  return { lm, bs, ...hp, box: { x: minX, y: minY, w: maxX - minX, h: maxY - minY } };
}

function expand(b: Box, k: number, aspect: number): Box {
  // make square in pixel space, expanded by k
  const wPx = b.w * aspect;
  const side = Math.max(wPx, b.h) * k;
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  return { x: cx - side / aspect / 2, y: cy - side / 2, w: side / aspect, h: side };
}

function processFrame(t: number, idx: number, bitmap: ImageBitmap) {
  const W = bitmap.width;
  const H = bitmap.height;
  const aspect = W / H;
  let ts = Math.round(t * 1000);
  if (ts <= lastTs) ts = lastTs + 1;
  lastTs = ts;

  // 1. pose
  let poseArr: Float32Array | null = null;
  let headHint: Box | null = null;
  if (pose) {
    const r = pose.detectForVideo(bitmap, ts);
    if (r.landmarks.length) {
      const p = r.landmarks[0];
      poseArr = new Float32Array(33 * 3);
      for (let i = 0; i < 33; i++) {
        poseArr[i * 3] = p[i].x;
        poseArr[i * 3 + 1] = p[i].y;
        poseArr[i * 3 + 2] = p[i].visibility ?? 1;
      }
      const nose = p[0];
      const earL = p[7];
      const earR = p[8];
      const earDist = Math.hypot((earL.x - earR.x) * aspect, earL.y - earR.y);
      const eyeDist = Math.hypot((p[2].x - p[5].x) * aspect, p[2].y - p[5].y);
      const size = Math.max(earDist * 1.6, eyeDist * 4.5, 0.04);
      if ((nose.visibility ?? 1) > 0.3) {
        headHint = { x: nose.x - size / aspect / 2, y: nose.y - size * 0.6, w: size / aspect, h: size * 1.15 };
      }
    }
  }

  // 2. face on a head crop
  let f = null;
  if (lastFaceBox) f = detectFace(bitmap, W, H, expand(lastFaceBox, 1.9, aspect));
  if (!f && headHint) f = detectFace(bitmap, W, H, expand(headHint, 1.7, aspect));
  if (!f) f = detectFace(bitmap, W, H, null);
  lastFaceBox = f ? f.box : null;

  // 3. hands
  const handArr: Float32Array[] = [];
  if (hands) {
    const r = hands.detectForVideo(bitmap, ts);
    for (const h of r.landmarks) {
      const a = new Float32Array(42);
      for (let i = 0; i < 21; i++) {
        a[i * 2] = h[i].x;
        a[i * 2 + 1] = h[i].y;
      }
      handArr.push(a);
    }
  }
  bitmap.close();

  const transfer: Transferable[] = [];
  const faceOut = f ? { t, lm: f.lm, bs: f.bs, yaw: f.yaw, pitch: f.pitch, roll: f.roll } : null;
  if (faceOut) transfer.push(faceOut.lm.buffer, faceOut.bs.buffer);
  if (poseArr) transfer.push(poseArr.buffer);
  for (const h of handArr) transfer.push(h.buffer);
  post({ type: 'frame', idx, t, face: faceOut, body: { t, hands: handArr, pose: poseArr } }, transfer);
}

self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  try {
    if (m.type === 'init') await init(m.wasmBase);
    else if (m.type === 'frame') {
      try {
        processFrame(m.t, m.idx, m.bitmap);
      } catch (err) {
        if (!useGpu) throw err;
        // GPU delegate failed on a real frame: rebuild everything on the CPU and retry this frame once
        useGpu = false;
        post({ type: 'log', msg: `GPU TRACKING FAILED (${err instanceof Error ? err.message : err}) — SWITCHING TO CPU`, cls: 'wr' });
        await build();
        processFrame(m.t, m.idx, m.bitmap);
      }
    }
    else if (m.type === 'reset') {
      lastFaceBox = null;
      lastTs = -1;
    }
  } catch (err) {
    post({ type: 'error', msg: err instanceof Error ? err.message : String(err), idx: m.idx });
  }
};
