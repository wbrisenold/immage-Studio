# Scopes

Photo diagnostic scopes and overlays for the Develop panel.

This page records the scope taxonomy from DarkNegs so this project keeps one
shared vocabulary for scopes, overlays and raster analysis. The app already
has histogram, scope, and clipping work; see the release notes.

## Overlays

One overlay at a time over the developed, cropped preview.

- **Clipping.** Clipped highlights in red, crushed shadows in blue.
- **False colour.** Brightness mapped to fixed colour bands, so exposure
  ranges read off the frame.
- **Saturation.** Saturation overlay.
- **Skin.** Skin-tone hue guide. It is a hue guide, not skin detection.
- **Neutral.** Highlight neutral guide.

Source: DarkNegs README, "Photo diagnostic scopes" row.

## Raster scopes

Pure analysis rasters, not overlays.

- **Histogram.** RGB histogram from four channel arrays, 256 bins.
- **RGB waveform.** 256 columns × 256 rows.
- **Luma waveform.** Luma waveform.
- **RGB parade.** Three panels with shared scale.
- **Vectorscope.** Rec.601 Cb/Cr, graticule with rings and the skin line.

Source: `crates/negs-scopes/README.md` in DarkNegs.

## BHS U2 views

Ten BHS U2 views with these colour interpretations:

- Rec.709
- DaVinci WG
- ACEScct

Source: DarkNegs README, "Photo diagnostic scopes" row.

## How scopes read the preview

Scopes read the developed, cropped preview and sample at most
1,048,576 pixels.

Source: DarkNegs README, "Custom scopes and analysis".

## Relation to this project

This project already has histogram, scope, and clipping overlays. The release
notes record histogram/scope/clipping calculations in background workers,
clipping overlays, and an H key that steps the scope over the photo's
histogram through histogram, waveform, RGB parade, vectorscope, and waveform
with vectorscope.

Source: `immage-Studio-main/RELEASE_NOTES.md`.

## External references

- DarkNegs: <https://github.com/wbrisenold/DarkNegs>
- DarkNegs scopes crate: `crates/negs-scopes/README.md`
- DarkNegs app codebase: `docs/codebase/negs-app.md`, "Scopes and overlays"
