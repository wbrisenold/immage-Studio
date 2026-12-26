// SPDX-License-Identifier: GPL-3.0-or-later
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { AGX_FIELDS, TM_AGX, commands, fixture, makeClip, open, profileSelection, rawPhoto,
  request, requestTagged, restorePaste, runPaste } from "./paste-fixture.mjs";

test("Referent Hue reaches preview, export, history, paste and undo", { timeout: 300000 }, async () =>
  fixture(async ({ dir }) => {
    const source = await rawPhoto(dir, "source.dng");
    const target = await rawPhoto(dir, "target.dng");
    const params = async () => (await commands.getParams({ agx: AGX_FIELDS })).modules.agx.params;
    const render = async (profile) => {
      const session = await open(source);
      session.endBaseline();
      const selection = profileSelection(profile);
      if (profile === 17) assert.equal(selection.tm_mode, TM_AGX);
      session.setMany(Object.entries({ tm_mode: TM_AGX, ...selection }));
      await session.settled();
      assert.equal((await commands.getParams({ agx: AGX_FIELDS })).modules.agx.enabled, true);
      assert.equal((await params()).base_primaries, profile === 17 ? 6 : 2);
      const rgba = join(dir, `${profile}.rgba`);
      await request({ cmd: "render", width: 192, height: 128, rgba });
      await session.close();
      const out = join(dir, `${profile}.tif`);
      await request({ cmd: "export_hold", job: profile, imgids: [source.imgid] });
      try {
        await requestTagged({ cmd: "export", job: profile, imgid: source.imgid,
          out, format: "tiff", bpp: 16, history: false });
      } finally {
        await requestTagged({ cmd: "export_release", job: profile });
      }
      return { preview: readFileSync(rgba),
        pixels: execFileSync("magick", ["-quiet", out, "-depth", "8", "rgb:-"], { maxBuffer: 8 << 20 }) };
    };
    const blender = await render(12);
    const referent = await render(17);
    assert.ok(!referent.preview.equals(blender.preview), "preview should change");
    assert.ok(!referent.pixels.equals(blender.pixels), "TIFF colors should change");

    let session = await open(source);
    assert.equal(session.values.profile, 17);
    const expected = await params();
    const clip = makeClip(new Set(["basic:Profile"]), session.values, undefined, [],
      undefined, undefined, await session.copyAgx());
    await session.close();
    session = await open(target);
    session.endBaseline();
    session.setFields("agx", 0, { green_inset: 0.37, curve_gamma: 2.7 });
    await session.settled();
    const before = await params();
    await session.close();
    const result = await runPaste([target], clip, () => {}, () => {});
    assert.equal(result.error, null);
    session = await open(target);
    assert.deepEqual(await params(), expected);
    await session.close();
    await restorePaste(result.token, "undo");
    session = await open(target);
    assert.deepEqual(await params(), before);
    await session.close();
  }));
