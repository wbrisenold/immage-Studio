// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the Immage authors
//
// Portraits: Rembrandt's five retouch recipes and their mask parts, ported
// 1:1 from src/portrait.js, src/people.js and src/ai/ai-worker.js at
// https://github.com/wbrisenold/rembrandt/tree/4e6d6a5fc6cf995f87be797fdc09d0be21d8e6c4
// (Copyright 2026 the Rembrandt contributors, GPL-3.0-or-later).
// Skin comes from MediaPipe's multiclass selfie segmenter and a guided
// filter; eye whites, irises and teeth come from Face Landmarker's 478
// points. This file is pure: no DOM, so the checks can run it under Node.
// The masks are traced to darktable paths at the same 1024 px analysis size
// Rembrandt uses (ANALYSIS_LONG).

export type PortraitKey = "skin" | "face" | "eyes" | "iris" | "teeth";

export type PortraitRecipe = {
  label: string;
  parts: string[];
  adj: Record<string, number>;
  feather: number;
};

// key: [label, people parts, adjustments at 100], as Rembrandt's PORTRAIT
export const PORTRAIT: Record<PortraitKey, PortraitRecipe> = {
  skin: { label: "Smooth skin", parts: ["faceSkin", "bodySkin"], adj: { clarity: -85, contrast: -8, highlights: -10 }, feather: 0.004 },
  face: { label: "Light the face", parts: ["faceSkin"], adj: { exposure: 0.45, shadows: 30 }, feather: 0.004 },
  eyes: { label: "Brighten eyes", parts: ["eyes"], adj: { exposure: 0.6, saturation: -35, whites: 15 }, feather: 0.0015 },
  iris: { label: "Define irises", parts: ["iris"], adj: { clarity: 60, saturation: 35, exposure: 0.25 }, feather: 0.0015 },
  teeth: { label: "Whiten teeth", parts: ["teeth"], adj: { saturation: -60, exposure: 0.4 }, feather: 0.0015 },
};
export const PORTRAIT_KEYS: PortraitKey[] = ["skin", "face", "eyes", "iris", "teeth"];

export const portraitMaskName = (key: PortraitKey) => `Portrait · ${PORTRAIT[key].label}`;

// Rembrandt's adjustment names as Immage's local control ids
const ADJ_CONTROL: Record<string, string> = {
  exposure: "l_exposure", contrast: "l_contrast", highlights: "l_highlights", shadows: "l_shadows",
  whites: "l_whites", saturation: "l_saturation", clarity: "l_clarity",
};

// setPortrait's scaling: amount 0-100, exposure rounded to 0.01 EV, as
// Rembrandt's portrait.js does
export function portraitAdjustments(key: PortraitKey, amount: number): [string, number][] {
  const full = PORTRAIT[key].adj;
  return Object.entries(full).map(([k, x]) => {
    const scale = k === "exposure" ? 100 : 1;
    const value = Math.round((x * amount) / 100 * scale) / scale;
    return [ADJ_CONTROL[k], value === 0 ? 0 : value];
  });
}

// ---- landmarks (people.js) -------------------------------------------------
// Face mesh indices (MediaPipe canonical face model).
export const EYES = [
  [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
  [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466],
];
export const LIPS_IN = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
export const IRISES = [[468, 469, 470, 471, 472], [473, 474, 475, 476, 477]]; // centre, then four rim points

export type LandmarkFace = [number, number][]; // 478 points, 0-1 of the photo

export type LandmarkMaps = { eyes: Uint8Array; iris: Uint8Array; teeth: Uint8Array };

// The landmark parts as 8-bit maps of w x h. Faces come from Face Landmarker
// at 0-1 of the photo; rgba is the photo's pixels at w x h (for teeth).
export function landmarkParts(faces: LandmarkFace[], w: number, h: number, rgba: Uint8ClampedArray): LandmarkMaps {
  if (typeof OffscreenCanvas !== "undefined" || typeof document !== "undefined") {
    return landmarkPartsCanvas(faces, w, h, rgba);
  }
  return landmarkPartsSoftware(faces, w, h, rgba);
}

// Rembrandt's people.js landmark logic, on a 2D canvas:
// iris = eyes clipped to the eyelids, whites = eyes minus irises, teeth = the
// light, low-colour pixels inside the mouth.
function landmarkPartsCanvas(faces: LandmarkFace[], w: number, h: number, rgba: Uint8ClampedArray): LandmarkMaps {
  const c = typeof OffscreenCanvas !== "undefined"
    ? new OffscreenCanvas(w, h)
    : Object.assign(document.createElement("canvas"), { width: w, height: h });
  const x = c.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  const poly = (f: LandmarkFace, idx: number[]) => {
    x.beginPath();
    idx.forEach((i, k) => (k ? x.lineTo : x.moveTo).call(x, f[i][0] * w, f[i][1] * h));
    x.closePath();
  };
  const eyes = (f: LandmarkFace) => {
    x.beginPath();
    for (const e of EYES) {
      e.forEach((i, k) => (k ? x.lineTo : x.moveTo).call(x, f[i][0] * w, f[i][1] * h));
      x.closePath();
    }
  };
  const irises = (f: LandmarkFace) => {
    x.beginPath();
    for (const [cI, ...rim] of IRISES) {
      const cx = f[cI][0] * w, cy = f[cI][1] * h;
      const r = rim.reduce((s, i) => s + Math.hypot(f[i][0] * w - cx, f[i][1] * h - cy), 0) / rim.length;
      x.moveTo(cx + r, cy);
      x.arc(cx, cy, r, 0, 2 * Math.PI);
    }
  };
  const draw = (paint: (f: LandmarkFace) => void) => {
    x.globalCompositeOperation = "source-over";
    x.clearRect(0, 0, w, h);
    x.fillStyle = "#fff";
    for (const f of faces) {
      x.save();
      paint(f);
      x.restore();
    }
    const d = x.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
    for (let i = 0; i < out.length; i++) out[i] = d[i * 4 + 3];
    return out;
  };
  // Irises show only where the eyelids are open; the whites are the eyes minus the irises.
  const iris = draw((f) => { eyes(f); x.clip(); irises(f); x.fill(); });
  const eyeWhites = draw((f) => {
    eyes(f);
    x.fill();
    x.globalCompositeOperation = "destination-out";
    irises(f);
    x.fill();
  });
  // Teeth: the light, low-colour pixels inside the mouth (tongue and the dark inside are left out).
  const mouth = draw((f) => { poly(f, LIPS_IN); x.fill(); });
  return { ...teethFromMouth(mouth, rgba, w, h), eyes: eyeWhites, iris };
}

// Pure fallback with the same geometry and rules, used where there is no
// canvas (the Node checks). 4x4 supersampling gives the analytic coverage the
// canvas fill produces: non-zero winding for polygons, circles for irises.
function landmarkPartsSoftware(faces: LandmarkFace[], w: number, h: number, rgba: Uint8ClampedArray): LandmarkMaps {
  const eyeCover = new Float32Array(w * h).fill(0);
  const irisCover = new Float32Array(w * h).fill(0);
  const mouthCover = new Uint8Array(w * h);
  const add = (cover: Float32Array | Uint8Array, value: number, i: number, asByte: boolean) => {
    if (asByte) { (cover as Uint8Array)[i] = Math.max((cover as Uint8Array)[i], Math.round(255 * value)); }
    else { (cover as Float32Array)[i] = Math.min(1, (cover as Float32Array)[i] + value); }
  };
  for (const f of faces) {
    const eyePolys = EYES.map((e) => e.map((i) => [f[i][0] * w, f[i][1] * h] as [number, number]));
    const fillPoly = (polys: [number, number][][], cover: Float32Array | Uint8Array, asByte: boolean) => {
      for (const poly of polys) addPolygonCoverage(poly, w, h, (i, v) => add(cover, v, i, asByte));
    };
    fillPoly(eyePolys, eyeCover, false);
    const circles: [number, number, number][] = [];
    for (const [cI, ...rim] of IRISES) {
      const cx = f[cI][0] * w, cy = f[cI][1] * h;
      const r = rim.reduce((s, i) => s + Math.hypot(f[i][0] * w - cx, f[i][1] * h - cy), 0) / rim.length;
      circles.push([cx, cy, r]);
    }
    addCirclesCoverage(circles, w, h, (i, v) => add(irisCover, v, i, false));
    const mouth = LIPS_IN.map((i) => [f[i][0] * w, f[i][1] * h] as [number, number]);
    addPolygonCoverage(mouth, w, h, (i, v) => add(mouthCover, v, i, true));
  }
  const eyes = new Uint8Array(w * h), iris = new Uint8Array(w * h);
  for (let i = 0; i < eyes.length; i++) {
    iris[i] = Math.round(255 * eyeCover[i] * irisCover[i]);
    eyes[i] = Math.round(255 * eyeCover[i] * (1 - irisCover[i]));
  }
  return { ...teethFromMouth(mouthCover, rgba, w, h), eyes, iris };
}

// The shared teeth step: mouth alpha (0-255) in, teeth alpha out.
function teethFromMouth(mouth: Uint8Array, rgba: Uint8ClampedArray, w: number, h: number): { teeth: Uint8Array } {
  const v = new Float32Array(w * h), inside: number[] = [];
  for (let i = 0; i < mouth.length; i++) {
    if (mouth[i] < 128) continue;
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    v[i] = (0.3 * r + 0.59 * g + 0.11 * b - 1.2 * (Math.max(r, g, b) - Math.min(r, g, b))) / 255;
    inside.push(v[i]);
  }
  const teeth = new Uint8Array(w * h);
  if (inside.length > 12) {
    inside.sort((a, b) => a - b);
    const t = Math.max(0.25, (inside[Math.floor(inside.length * 0.2)] + inside[Math.floor(inside.length * 0.95)]) / 2);
    for (let i = 0; i < mouth.length; i++) {
      if (mouth[i] >= 128) teeth[i] = Math.round(255 * Math.min(1, Math.max(0, (v[i] - t + 0.06) / 0.12)));
    }
  }
  return { teeth };
}

const SUBSAMPLES = 4;

function addPolygonCoverage(poly: [number, number][], w: number, h: number, add: (i: number, v: number) => void) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const x0 = Math.max(0, Math.floor(minX)), x1 = Math.min(w - 1, Math.ceil(maxX));
  const y0 = Math.max(0, Math.floor(minY)), y1 = Math.min(h - 1, Math.ceil(maxY));
  const n = poly.length;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let count = 0;
      for (let sy = 0; sy < SUBSAMPLES; sy++) {
        for (let sx = 0; sx < SUBSAMPLES; sx++) {
          const px = x + (sx + 0.5) / SUBSAMPLES, py = y + (sy + 0.5) / SUBSAMPLES;
          // non-zero winding, the canvas fill rule
          let winding = 0;
          for (let k = 0; k < n; k++) {
            const [ax, ay] = poly[k], [bx, by] = poly[(k + 1) % n];
            if (ay <= py) {
              if (by > py && (bx - ax) * (py - ay) - (px - ax) * (by - ay) > 0) winding++;
            } else if (by <= py && (bx - ax) * (py - ay) - (px - ax) * (by - ay) < 0) winding--;
          }
          if (winding !== 0) count++;
        }
      }
      if (count) add(y * w + x, count / (SUBSAMPLES * SUBSAMPLES));
    }
  }
}

function addCirclesCoverage(circles: [number, number, number][], w: number, h: number, add: (i: number, v: number) => void) {
  for (const [cx, cy, r] of circles) {
    if (!(r > 0)) continue;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        let count = 0;
        for (let sy = 0; sy < SUBSAMPLES; sy++) {
          for (let sx = 0; sx < SUBSAMPLES; sx++) {
            const px = x + (sx + 0.5) / SUBSAMPLES, py = y + (sy + 0.5) / SUBSAMPLES;
            if (Math.hypot(px - cx, py - cy) <= r) count++;
          }
        }
        if (count) add(y * w + x, count / (SUBSAMPLES * SUBSAMPLES));
      }
    }
  }
}

// ---- skin (ai-worker.js) ---------------------------------------------------

export const luminance = (rgba: Uint8ClampedArray, w: number, h: number): Float32Array => {
  const L = new Float32Array(w * h);
  for (let i = 0; i < L.length; i++) L[i] = (0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2]) / 255;
  return L;
};

// O(n) box mean with radius r (clamped edges), separable.
export function boxMean(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let s = 0;
    for (let x = -r; x <= r; x++) s += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = s / (2 * r + 1);
      s += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s / (2 * r + 1);
      s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

// Guided filter (He et al. 2010) with a grey guide I.
export function guided(I: Float32Array, p: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const n = w * h;
  const Ip = new Float32Array(n), II = new Float32Array(n);
  for (let i = 0; i < n; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
  const mI = boxMean(I, w, h, r), mp = boxMean(p, w, h, r), mIp = boxMean(Ip, w, h, r), mII = boxMean(II, w, h, r);
  const a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    a[i] = (mIp[i] - mI[i] * mp[i]) / (mII[i] - mI[i] * mI[i] + eps);
    b[i] = mp[i] - a[i] * mI[i];
  }
  const ma = boxMean(a, w, h, r), mb = boxMean(b, w, h, r);
  const q = new Float32Array(n);
  for (let i = 0; i < n; i++) q[i] = Math.min(1, Math.max(0, ma[i] * I[i] + mb[i]));
  return q;
}

// Bilinear resize of a float map.
export function resizeMap(m: Float32Array, mw: number, mh: number, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(mh - 1, Math.max(0, ((y + 0.5) * mh) / h - 0.5)), y0 = Math.floor(fy), y1 = Math.min(mh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(mw - 1, Math.max(0, ((x + 0.5) * mw) / w - 0.5)), x0 = Math.floor(fx), x1 = Math.min(mw - 1, x0 + 1), tx = fx - x0;
      out[y * w + x] = (m[y0 * mw + x0] * (1 - tx) + m[y0 * mw + x1] * tx) * (1 - ty)
        + (m[y1 * mw + x0] * (1 - tx) + m[y1 * mw + x1] * tx) * ty;
    }
  }
  return out;
}

// The segmenter's face-skin and body-skin planes after Rembrandt's guided
// filter (radius max(2, round(max(w, h) / 160)), eps 4e-4). `planes` are
// confidenceMasks 1..4 (hair, body skin, face skin, clothes), mw x mh.
export function skinMaps(planes: Float32Array[], mw: number, mh: number, rgba: Uint8ClampedArray, w: number, h: number) {
  const L = luminance(rgba, w, h);
  const r = Math.max(2, Math.round(Math.max(w, h) / 160));
  const plane = (k: number) => {
    const m = planes[k];
    return guided(L, m.length === w * h ? m : resizeMap(m, mw, mh, w, h), w, h, r, 4e-4);
  };
  const bodySkin = plane(1), faceSkin = plane(2);
  const skin = new Float32Array(w * h);
  for (let i = 0; i < skin.length; i++) skin[i] = Math.max(bodySkin[i], faceSkin[i]);
  return { skin, bodySkin, faceSkin };
}

// ---- mask maps to darktable paths ------------------------------------------

export type TracedPath = { hole: boolean; points: number[][] };

// Trace the 0.5 level of a 0-1 (float) or 0-255 (uint8) map into closed
// darktable paths in shown-image units, outer outlines and holes marked by
// orientation. Straight segments carry the corner as both control points.
export function traceMask(
  map: Float32Array | Uint8Array, w: number, h: number,
  opts: { epsilon?: number; minArea?: number } = {},
): TracedPath[] {
  const norm = map instanceof Uint8Array ? 1 / 255 : 1;
  const size = w + 2;
  const at = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= w || y >= h) return -0.5;
    const v = map[y * w + x] * norm;
    return (Number.isFinite(v) ? v : 0) - 0.5;
  };
  const points = new Map<number, [number, number]>();
  const adj = new Map<number, number[]>();
  const hKey = (x: number, y: number) => 2 * ((y + 1) * size + (x + 1));
  const vKey = (x: number, y: number) => 2 * ((y + 1) * size + (x + 1)) + 1;
  const edgePoint = (kind: "h" | "v", x: number, y: number, key: number) => {
    if (points.has(key)) return;
    const a = at(x, y);
    if (kind === "h") {
      const b = at(x + 1, y);
      const t = a / (a - b);
      points.set(key, [x + 0.5 + t, y + 0.5]);
    } else {
      const b = at(x, y + 1);
      const t = a / (a - b);
      points.set(key, [x + 0.5, y + 0.5 + t]);
    }
  };
  const link = (k1: number, k2: number) => {
    const a = adj.get(k1);
    if (a) a.push(k2); else adj.set(k1, [k2]);
    const b = adj.get(k2);
    if (b) b.push(k1); else adj.set(k2, [k1]);
  };
  for (let y = -1; y < h; y++) {
    for (let x = -1; x < w; x++) {
      const sa = at(x, y), sb = at(x + 1, y), sc = at(x + 1, y + 1), sd = at(x, y + 1);
      const code = (sa > 0 ? 1 : 0) | (sb > 0 ? 2 : 0) | (sc > 0 ? 4 : 0) | (sd > 0 ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const T = hKey(x, y), R = vKey(x + 1, y), B = hKey(x, y + 1), L = vKey(x, y);
      const tp = () => edgePoint("h", x, y, T);
      const rp = () => edgePoint("v", x + 1, y, R);
      const bp = () => edgePoint("h", x, y + 1, B);
      const lp = () => edgePoint("v", x, y, L);
      const seg = (e1: number, p1: () => void, e2: number, p2: () => void) => { p1(); p2(); link(e1, e2); };
      const centerIn = sa + sb + sc + sd > 0;
      switch (code) {
        case 1: seg(L, lp, T, tp); break;
        case 2: seg(T, tp, R, rp); break;
        case 3: seg(L, lp, R, rp); break;
        case 4: seg(R, rp, B, bp); break;
        case 5:
          if (centerIn) { seg(T, tp, R, rp); seg(B, bp, L, lp); }
          else { seg(T, tp, L, lp); seg(R, rp, B, bp); }
          break;
        case 6: seg(T, tp, B, bp); break;
        case 7: seg(L, lp, B, bp); break;
        case 8: seg(B, bp, L, lp); break;
        case 9: seg(T, tp, B, bp); break;
        case 10:
          if (centerIn) { seg(T, tp, L, lp); seg(R, rp, B, bp); }
          else { seg(T, tp, R, rp); seg(B, bp, L, lp); }
          break;
        case 11: seg(R, rp, B, bp); break;
        case 12: seg(L, lp, R, rp); break;
        case 13: seg(T, tp, R, rp); break;
        case 14: seg(T, tp, L, lp); break;
      }
    }
  }
  const loops: [number, number][][] = [];
  for (const start of [...adj.keys()]) {
    while ((adj.get(start)?.length ?? 0) > 0) {
      const loop: [number, number][] = [];
      let cur = start;
      for (let guard = 0; guard < 1_000_000; guard++) {
        const list = adj.get(cur);
        if (!list || !list.length) break;
        const nxt = list.pop()!;
        const back = adj.get(nxt);
        if (back) {
          const i = back.indexOf(cur);
          if (i >= 0) back.splice(i, 1);
        }
        loop.push(points.get(cur)!);
        cur = nxt;
        if (cur === start) break;
      }
      if (loop.length >= 3) loops.push(loop);
    }
  }
  const area = (loop: [number, number][]) => {
    let s = 0;
    for (let i = 0; i < loop.length; i++) {
      const [x0, y0] = loop[i], [x1, y1] = loop[(i + 1) % loop.length];
      s += x0 * y1 - x1 * y0;
    }
    return s / 2;
  };
  const epsilon = opts.epsilon ?? 0.5;
  const minArea = opts.minArea ?? 4;
  type Contour = { loop: [number, number][]; bbox: [number, number, number, number]; probe: [number, number] };
  const measured: Contour[] = [];
  for (const loop of loops) {
    const a = area(loop);
    if (Math.abs(a) < minArea) continue;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of loop) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    // a point just inside the loop's first edge: nested loops never cross, so
    // it is inside every loop that encloses this one
    const p0 = loop[0], p1 = loop[1 % loop.length];
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], len = Math.hypot(dx, dy) || 1;
    const side = a > 0 ? 1 : -1;
    measured.push({
      loop, bbox: [minX, minY, maxX, maxY],
      probe: [(p0[0] + p1[0]) / 2 - side * (dy / len) * 0.1, (p0[1] + p1[1]) / 2 + side * (dx / len) * 0.1],
    });
  }
  const out: TracedPath[] = [];
  for (let i = 0; i < measured.length; i++) {
    const { loop, bbox, probe } = measured[i];
    let depth = 0;
    for (let j = 0; j < measured.length; j++) {
      if (j === i) continue;
      const [x0, y0, x1, y1] = measured[j].bbox;
      if (probe[0] < x0 || probe[0] > x1 || probe[1] < y0 || probe[1] > y1) continue;
      if (pointInPolygon(probe[0], probe[1], measured[j].loop)) depth++;
    }
    const simple = simplifyClosed(loop, epsilon);
    if (simple.length < 3) continue;
    const pointsOut = simple.map(([px, py]) => {
      const nx = Math.round((px / w) * 1e7) / 1e7;
      const ny = Math.round((py / h) * 1e7) / 1e7;
      return [nx, ny, nx, ny, nx, ny];
    });
    out.push({ hole: depth % 2 === 1, points: pointsOut });
  }
  return out;
}

function pointInPolygon(px: number, py: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function simplifyClosed(loop: [number, number][], eps: number): [number, number][] {
  const n = loop.length;
  if (n <= 4 || eps <= 0) return loop;
  let far = 0, best = -1;
  for (let i = 1; i < n; i++) {
    const d = (loop[i][0] - loop[0][0]) ** 2 + (loop[i][1] - loop[0][1]) ** 2;
    if (d > best) { best = d; far = i; }
  }
  const a = simplifyOpen(loop.slice(0, far + 1), eps);
  const b = simplifyOpen([...loop.slice(far), loop[0]], eps);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

function simplifyOpen(pts: [number, number][], eps: number): [number, number][] {
  const n = pts.length;
  if (n <= 2) return pts;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const [ax, ay] = pts[s], [bx, by] = pts[e];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    let maxD = -1, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const [px, py] = pts[i];
      let d: number;
      if (len2 === 0) d = Math.hypot(px - ax, py - ay);
      else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
        d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      }
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > eps) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}
