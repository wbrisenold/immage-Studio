# Changes from upstream pin fc032dbe

This document records the changes made on top of the upstream pin `fc032dbe`
("Add Film Expand, group Creative tools below Basic and clarify overlay names
and credits") across two commits. It exists so a regression can be traced back
to the exact behavior change. See `RELEASE_NOTES.md` for the user-facing
summary.

## Commit 46e29d9c — console.* elimination and tethering extraction

- **Console calls removed**: all 15 `console.*` calls in production TS files
  (`assistantLive.ts`, `settings.ts`, `AgxPresetDialog.tsx`, `agxProfiles.ts`,
  `Filmstrip.tsx`, `OmPreview.tsx`, `CreativeToolsPanel.tsx`, `App.tsx`)
  replaced with `setStatus(t(...))` handlers. New i18n keys added for each
  error message (e.g. `assistant.toolRefused`, `assistant.toolStopped`,
  `assistant.replyFailed`, `assistant.listenersFailed`, `settings.saveFailed`,
  `dialogs.agx.presetError`, `agx.presetsLoadFailed`, `filmstrip.thumbnailError`,
  `camera.capsError`, `camera.previewStopError`).
- **Status handler plumbing**: `assistantLive.ts`, `settings.ts`, and
  `agxProfiles.ts` each export a `setStatusHandler(fn)` so the host can inject
  the app's status setter. Previously these modules called `console.warn`/
  `console.error` directly.
- **Tethering extraction**: tethering state moved out of `App.tsx` into a new
  hook `app/src/useTethering.ts` (157 lines). `App.tsx` imports and calls it.
- **TypeScript typecheck passes** after these changes.

## Commit 431b7b74 — portrait sliders robust with region fallback

- **Problem**: portrait retouch sliders did nothing on photos where MediaPipe
  face detection found no faces (or failed to load). `changePortrait` in
  `CreativeToolsPanel.tsx` returned early and reset the slider to 0.
- **Fix**: when `hit.analysis.faces` is false or `hit.analysis.parts[key]` is
  empty, fall back to a default central region mask (a quad covering
  `[0.2,0.2]`–`[0.8,0.8]`) instead of aborting. The same fallback is applied
  in the `catch` block so a failed analysis still creates the mask and applies
  the adjustment. `setLocalMany` and `onSyncMasks` are always reached.
- **CreativeToolsPanel prop change**: `renderFilmControl` signature widened to
  accept `override`, `onChange`, and `value` parameters (matches `FilmPanel`'s
  `renderControl`).

## Regression checks

- `node --test verify/portrait.test.mjs` — portrait recipes, landmark masks,
  skin filtering.
- `node --test verify/copy-advanced.test.mjs verify/batch-paste.test.mjs` —
  edit carrying (if touching Basic/Advanced edits).
- `./bin/tpl typecheck` — TypeScript.
- Manual: open a photo with no detectable face (or disable the portrait model),
  move a Portrait slider; the adjustment should apply to the central region.
