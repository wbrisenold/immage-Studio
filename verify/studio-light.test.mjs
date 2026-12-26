import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(new URL("../app/package.json", import.meta.url));
const { transformSync } = await import(require.resolve("rolldown/experimental"));
const source = new URL("../app/src/studioLight.ts", import.meta.url);
const code = transformSync(source.pathname, readFileSync(source, "utf8")).code;
const { STUDIO_PRESETS, studioLightAdjustments } =
  await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);

test("Studio Light exposes all requested presets", () => {
  assert.deepEqual(STUDIO_PRESETS, ["soft", "rembrandt", "split", "butterfly", "rim", "stage", "highKey", "golden"]);
});

test("Studio Light maps controls to local adjustment fields", () => {
  const values = Object.fromEntries(studioLightAdjustments("rembrandt", 65, 0, 25, 15, 20, 20));
  assertClose(values.l_exposure, 0.35);
  assertClose(values.l_contrast, 0.18);
  assertClose(values.l_saturation, 0.056);
  assertClose(values.l_highlights, -0.1015);
  assertClose(values.l_shadows, 0.07);
});

test("Studio Light direction changes exposure without changing recipe contrast", () => {
  const left = Object.fromEntries(studioLightAdjustments("soft", 65, -100, 0, 0, 0, 0));
  const right = Object.fromEntries(studioLightAdjustments("soft", 65, 100, 0, 0, 0, 0));
  assertClose(left.l_exposure, -0.1);
  assertClose(right.l_exposure, 0.6);
  assert.equal(left.l_contrast, right.l_contrast);
});

function assertClose(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not close to ${expected}`);
}
