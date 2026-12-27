// SPDX-License-Identifier: GPL-3.0-or-later
// Engine-free checks for the Rembrandt portrait port: slider recipes, landmark
// masks, skin filtering and tracing maps to darktable paths.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("MediaPipe loads with Tauri prototype freezing enabled", () => {
  const file = new URL("../app/public/portrait/src/vendor/mediapipe/vision_bundle.js", import.meta.url);
  const vision = runInNewContext(`Object.freeze(Object.prototype);\n${readFileSync(file, "utf8")}\nVision`,
    { TextEncoder, TextDecoder });
  assert.equal(typeof vision.FaceLandmarker.createFromOptions, "function");
  assert.equal(typeof vision.ImageSegmenter.createFromOptions, "function");
});

const require = createRequire(new URL("../app/package.json", import.meta.url));
const { transformSync } = await import(require.resolve("rolldown/experimental"));
const source = new URL("../app/src/portrait.ts", import.meta.url);
const code = transformSync(source.pathname, readFileSync(source, "utf8")).code;
const P = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);

test("portrait recipes match Rembrandt's five sliders at 100", () => {
  assert.deepEqual(P.PORTRAIT_KEYS, ["skin", "face", "eyes", "iris", "teeth"]);
  const at100 = Object.fromEntries(P.PORTRAIT_KEYS.map((k) => [k, Object.fromEntries(P.portraitAdjustments(k, 100))]));
  assert.deepEqual(at100.skin, { l_clarity: -85, l_contrast: -8, l_highlights: -10 });
  assert.deepEqual(at100.face, { l_exposure: 0.45, l_shadows: 30 });
  assert.deepEqual(at100.eyes, { l_exposure: 0.6, l_saturation: -35, l_whites: 15 });
  assert.deepEqual(at100.iris, { l_clarity: 60, l_saturation: 35, l_exposure: 0.25 });
  assert.deepEqual(at100.teeth, { l_saturation: -60, l_exposure: 0.4 });
  assert.deepEqual(P.PORTRAIT.skin.parts, ["faceSkin", "bodySkin"]);
  assert.deepEqual(P.PORTRAIT.face.parts, ["faceSkin"]);
  assert.deepEqual(P.PORTRAIT.eyes.parts, ["eyes"]);
  assert.deepEqual(P.PORTRAIT.iris.parts, ["iris"]);
  assert.deepEqual(P.PORTRAIT.teeth.parts, ["teeth"]);
  assert.equal(P.portraitMaskName("skin"), "Portrait · Smooth skin");
  assert.equal(P.portraitMaskName("teeth"), "Portrait · Whiten teeth");
});

test("portrait adjustments scale by amount with Rembrandt's rounding", () => {
  assert.deepEqual(Object.fromEntries(P.portraitAdjustments("face", 50)), { l_exposure: 0.23, l_shadows: 15 });
  const eyes = Object.fromEntries(P.portraitAdjustments("eyes", 37));
  assert.deepEqual(eyes, { l_exposure: 0.22, l_saturation: -13, l_whites: 6 });
  assert.deepEqual(Object.fromEntries(P.portraitAdjustments("teeth", 0)), { l_saturation: 0, l_exposure: 0 });
});

// a synthetic 478-point face: eyes and mouth rings on known rectangles, irises
// as circles inside the eyes
function ring(x0, x1, y0, y1, n) {
  return Array.from({ length: n }, (_, k) => {
    const t = (k / n) * 4;
    return t < 1 ? [x0 + (x1 - x0) * t, y0]
      : t < 2 ? [x1, y0 + (y1 - y0) * (t - 1)]
      : t < 3 ? [x1 - (x1 - x0) * (t - 2), y1]
      : [x0, y1 - (y1 - y0) * (t - 3)];
  });
}

function syntheticFace(w, h, rgba) {
  const face = Array.from({ length: 478 }, () => [0.5, 0.5]);
  const left = ring(0.2, 0.4, 0.38, 0.56, 16), right = ring(0.6, 0.8, 0.38, 0.56, 16);
  P.EYES[0].forEach((idx, k) => { face[idx] = left[k]; });
  P.EYES[1].forEach((idx, k) => { face[idx] = right[k]; });
  const iris = (ids, cx, cy) => {
    face[ids[0]] = [cx, cy];
    for (let k = 1; k < ids.length; k++) face[ids[k]] = [cx + 0.03, cy];
  };
  iris(P.IRISES[0], 0.3, 0.47);
  iris(P.IRISES[1], 0.7, 0.47);
  const mouth = ring(0.44, 0.60, 0.70, 0.75, 20);
  P.LIPS_IN.forEach((idx, k) => { face[idx] = mouth[k]; });
  return [face];
}

test("landmark masks: irises sit inside the eye whites, which sit inside the eyes", () => {
  const w = 200, h = 200;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) { rgba[i] = rgba[i + 1] = rgba[i + 2] = 90; rgba[i + 3] = 255; }
  const [face] = syntheticFace(w, h, rgba);
  const parts = P.landmarkParts([face], w, h, rgba);
  assert.equal(parts.eyes.length, w * h);
  assert.equal(parts.iris.length, w * h);
  let eyeSum = 0, irisSum = 0, whites = 0;
  for (let i = 0; i < parts.eyes.length; i++) {
    assert.ok(parts.eyes[i] + parts.iris[i] <= 256, "iris and white do not overlap");
    assert.ok(!(parts.eyes[i] > 128 && parts.iris[i] > 128), "a pixel is not both white and iris");
    irisSum += parts.iris[i];
    whites += parts.eyes[i];
    eyeSum += parts.eyes[i] + parts.iris[i];
  }
  assert.ok(eyeSum > 0 && irisSum > 0 && whites > irisSum, "both parts are painted");
  // eye polygons: two rectangles of 40 x 36 px at 200 px
  assert.ok(Math.abs(eyeSum / 255 - 2 * 40 * 36) / (2 * 40 * 36) < 0.05, `eye area ${eyeSum / 255}`);
  // iris discs: two circles of radius 6 px
  assert.ok(Math.abs(irisSum / 255 - 2 * Math.PI * 36) / (2 * Math.PI * 36) < 0.08, `iris area ${irisSum / 255}`);
  // centre of the left iris is iris, not white; a point between iris and lid edge is white
  const at = (u, v) => Math.round(u * w) + Math.round(v * h) * w;
  assert.ok(parts.iris[at(0.3, 0.47)] > 200 && parts.eyes[at(0.3, 0.47)] < 20);
  assert.ok(parts.eyes[at(0.22, 0.47)] > 200 && parts.iris[at(0.22, 0.47)] < 20);
  assert.ok(parts.eyes[at(0.5, 0.47)] === 0 && parts.iris[at(0.5, 0.47)] === 0, "between the eyes is empty");
});

test("teeth mask keeps the bright, low-colour pixels inside the mouth only", () => {
  const w = 200, h = 200;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const teeth = x >= 98 && x < 106 && y >= 142 && y < 148;
    const tongue = x >= 110 && x < 114 && y >= 142 && y < 148;
    rgba[i] = teeth ? 215 : tongue ? 190 : 70;
    rgba[i + 1] = teeth ? 215 : tongue ? 70 : 70;
    rgba[i + 2] = teeth ? 215 : tongue ? 70 : 70;
    rgba[i + 3] = 255;
  }
  const [face] = syntheticFace(w, h, rgba);
  const parts = P.landmarkParts([face], w, h, rgba);
  let sum = 0;
  for (const v of parts.teeth) sum += v;
  assert.ok(sum > 0, "teeth are selected");
  assert.ok(parts.teeth[145 * w + 100] > 200, "a white tooth is in");
  assert.ok(parts.teeth[145 * w + 112] === 0, "the red tongue is out");
  assert.ok(parts.teeth[20 * w + 20] === 0, "outside the mouth is out");
  const empty = P.landmarkParts([], w, h, rgba);
  assert.ok(empty.teeth.every((v) => v === 0) && empty.eyes.every((v) => v === 0) && empty.iris.every((v) => v === 0));
});

test("traceMask turns a map with a hole into outer and hole paths in image units", () => {
  const w = 100, h = 100, map = new Float32Array(w * h);
  for (let y = 20; y < 80; y++) for (let x = 20; x < 80; x++) map[y * w + x] = 1;
  for (let y = 40; y < 60; y++) for (let x = 40; x < 60; x++) map[y * w + x] = 0;
  const paths = P.traceMask(map, w, h);
  const outers = paths.filter((p) => !p.hole), holes = paths.filter((p) => p.hole);
  assert.equal(outers.length, 1);
  assert.equal(holes.length, 1);
  const xs = outers[0].points.map((p) => p[0]), ys = outers[0].points.map((p) => p[1]);
  assert.ok(Math.min(...xs) >= 0.19 && Math.min(...xs) <= 0.21 && Math.max(...xs) >= 0.79 && Math.max(...xs) <= 0.81, `${Math.min(...xs)}..${Math.max(...xs)}`);
  assert.ok(Math.min(...ys) >= 0.19 && Math.min(...ys) <= 0.21 && Math.max(...ys) >= 0.79 && Math.max(...ys) <= 0.81);
  for (const p of paths) for (const pt of p.points) {
    assert.equal(pt.length, 6);
    assert.deepEqual(pt.slice(2, 4), pt.slice(0, 2), "straight segments carry the corner as both controls");
    assert.deepEqual(pt.slice(4, 6), pt.slice(0, 2), "straight segments carry the corner as both controls");
    assert.ok(pt[0] >= 0 && pt[0] <= 1 && pt[1] >= 0 && pt[1] <= 1);
  }
  // an empty map makes no shape
  assert.deepEqual(P.traceMask(new Float32Array(w * h), w, h), []);
});

test("skin filter keeps a constant map constant and follows the segmenter planes", () => {
  const w = 64, h = 48, n = w * h;
  const L = new Float32Array(n).fill(0.5), p = new Float32Array(n).fill(0.7);
  const q = P.guided(L, p, w, h, 4, 4e-4);
  for (let i = 0; i < n; i++) assert.ok(Math.abs(q[i] - 0.7) < 1e-4);
  // planes in Rembrandt's order: hair, body skin, face skin, clothes
  const plane = (v) => new Float32Array(8 * 6).fill(v);
  const rgba = new Uint8ClampedArray(64 * 48 * 4);
  for (let i = 0; i < rgba.length; i += 4) { rgba[i] = rgba[i + 1] = rgba[i + 2] = 128; rgba[i + 3] = 255; }
  const skin = P.skinMaps([plane(0), plane(0.1), plane(0.8), plane(0.25)], 8, 6, rgba, w, h);
  assert.ok(Math.abs(skin.faceSkin[100] - 0.8) < 1e-3, `face ${skin.faceSkin[100]}`);
  assert.ok(Math.abs(skin.skin[100] - 0.8) < 1e-3, "skin is the larger of face and body");
  const body = P.skinMaps([plane(0), plane(0.4), plane(0.2), plane(0.1)], 8, 6, rgba, w, h);
  assert.ok(Math.abs(body.skin[100] - 0.4) < 1e-3);
});
