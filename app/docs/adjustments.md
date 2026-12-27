# Adjustments

The **Adjustments** panel holds develop controls in standard order. Sliders drive darktable modules; hover over a row to see which ("darktable: …").

<a href="images/adjustments-basic.png"><img src="images/adjustments-basic.png" width="280" alt="The Adjustments panel with the histogram and expanded Basic controls for Profile, Treatment, White Balance, Tone and Presence"></a>

## Working with sliders

- **Drag** a slider or click its track to set a value. Hold **Shift** (or right-click) for fine adjustment.
- **Ctrl+click** (Windows/Linux) or **Command+click** (macOS) on an active slider row switches to Advanced mode and highlights that module.
- **Double-click** a slider or its name to reset it. Double-click the number to type an exact value (`Enter` to set, `Esc` to cancel).
- **Scroll** over a slider to nudge it (enable **Scroll adjusts sliders** in **Preferences › General**).
- **Hold ⌥ while dragging** sharpening or noise sliders to view the mask in grayscale.
- Photos render at half-resolution while dragging for speed, sharpening on release. **Preview** in Preferences sets quality vs. performance.

**Panels:** Click a title to open. **Focus mode** (default) closes others; ⌥-click opens multiple. Use the title buttons to collapse, expand, or **Reset all** (restores default adjustments; `⌘Z` undoes). See [Reset all](history-and-sync.md#reset-all).

**Preset rows:** Hover over a swatch (such as B&W filters or grain amounts) to preview at full resolution; click to apply.

## Adjust mode

Adjust mode lets you change main sliders via keyboard and mouse wheel while viewing the photo in Simple editing.

- Press `` ` `` (backquote) or click the sliders button in the right toolbar to toggle.
- **Pick a slider** with a single letter: **E** Exposure, **C** Contrast, **H** Highlights, **S** Shadows, **W** Whites, **B** Blacks, **T** Temp, **N** Tint, **V** Vibrance, **A** Saturation, **L** Clarity, **X** Texture, **D** Dehaze.
- **Change value** with the mouse wheel or Up/Down arrows (0.1 EV for Exposure, 5 for others, 0.01 for Temp). Hold **Shift** for tenths; `Page Up` / `Page Down` move 10 steps. Type digits to set exact values (`Backspace` resets, `Esc` cancels).
- Unavailable sliders show "not available for this photo".
- Turns off when opening crop, heal, masks, zones, compare, full-screen preview, white balance picker, grid, or Advanced mode.

## Basic

### Make a first tonal adjustment

1. Open **Adjustments** and expand **Basic**.
2. Select **Auto** in **Tone** for a baseline exposure.
3. Refine **Exposure**, **Highlights**, **Shadows**, **Whites**, or **Blacks**.
4. Set **Treatment** to **B&W** for monochrome or adjust **Presets** / **Presence** for color.

**Profile**: Sets the raw starting look. AgX looks (**AgX Default**, **Unmodified Primaries**, **Blender**, **AgX · Referent Hue**, **Blender Punchy**, **Sigmoid-like**, **Sigmoid-like Smooth**, **Smooth**) manage tone curves and bright color rendering. Color Balance RGB looks (**Standard**, **Natural Skin**, **Vibrant Colors**, **Legacy**) add colorfulness. Non-raw files (JPEGs, TIFFs) show Color Balance RGB looks only.
- **AgX · Referent Hue**: Open a RAW photo and choose this look under **Profile**. Compare it with **Blender** to see how skin, skies and foliage change hue while highlights keep the same roll-off. The look uses Cullen Kelly Color’s Referent viewing LUT. It works offline and carries through to export. Use Immage for the same result when reopening the edit; standard darktable lacks this look.
- **My Presets**: Your own AgX presets. A preset you save from the **AgX** module's preset menu in Advanced mode appears here automatically after you open a photo. If you change or delete that preset in Advanced mode, **My Presets** follows.
- **Load AgX Preset**: Import custom `.dtpreset` or `.dtstyle` AgX presets from darktable or file. They also appear in the **AgX** module's preset menu in Advanced mode.
- **Delete AgX Preset**: Remove presets you loaded with **Load AgX Preset**. Delete a preset saved in Advanced mode from the **AgX** module's preset menu.

If you delete the preset that new raw photos use, new raw photos go back to **AgX Default**. Photos already edited with a deleted preset keep their look.

**Treatment**: **Color** or **B&W** (swaps HSL for **B&W Mix**).

**White Balance**:
- **Temp** (2000–25000 K) and **Tint** (-150 to +150). Starts **As Shot**.
- Pipette (W) eyedropper picks neutral gray points.
- Presets: **As Shot**, **Auto**, **Daylight**, **Cloudy**, **Shade**, **Tungsten**, **Fluorescent**, **Flash**.
- **Auto on Paste**: Batch apply auto white balance via [Copy Settings](history-and-sync.md#copying-settings-to-other-photos).

**Tone**:
- **Auto**: Balances exposure, contrast, and tonal range intelligently without clipping.
- **Exposure** (-5 to +5 EV), **Contrast**, **Highlights**, **Shadows**, **Whites**, **Blacks** (-100 to +100).
- **Highlight Brilliance** (AgX only, 0–200%): Controls white clipping limits.

**Presence**:
- **Texture**, **Clarity**, **Dehaze**, **Vibrance**, **Saturation**.
- Click **More controls** (sliders icon) in panel titles to reveal advanced settings (Coarse/Fine details, Base detail level, Halo control, Noise bias, Shadows/Highlights).
- Hold the title eye icon to preview default values without changing edits.

## Contrast equalizer

Adjusts detail by spatial scale rather than tonal range (select in **Preferences › Modules**).
- Channels: **Luminance**, **Chroma**, **Edges**, **Luminance noise**, **Chroma noise**.
- Drag six points from **Coarse** to **Fine** vertically to boost or reduce.

## Saturation curve

Changes colors by existing saturation (select in **Preferences › Modules**).
- Graph ranges from **Muted** (left) to **Saturated** (right).
- Switch between **Saturation** and **Brilliance**. Click to add points (up to 20), drag to shape, double-click to remove.

## Tone Curve

- **Point**: Click to add points (up to 20), drag to adjust. Channels: **RGB**, **R**, **G**, **B**.
- **Parametric**: Sliders for **Whites**, **Highlights**, **Midtones**, **Shadows**, **Blacks** with adjustable split points. Histogram shown in background.

![The point curve with a gentle S and the probe marker](images/tone-curve.png)
<!-- screenshot: Tone Curve in Point mode, RGB, an S curve, pointer over the photo showing the probe chip -->

## HSL / Color

- **Hue**, **Saturation**, **Luminance** tabs across eight color bands (**Red**, **Orange**, **Yellow**, **Green**, **Aqua**, **Blue**, **Purple**, **Magenta**).
- **Custom** tab: Click **+** to sample custom colors from the photo with independent Hue, Saturation, Lightness, and Uniformity controls plus range overlay (`Shift+O`).

## B&W Mix

Appears when **Treatment** is **B&W**. Sets grayscale brightness per color band. Includes **Auto** mix and color filter swatches (**None**, **Red**, **Orange**, **Yellow**, **Green**, **Blue**). See [Zone System](zone-system.md).

## Color Grading

Adjust **Hue** (0–359°), **Saturation** (0–100), and **Luminance** for **Shadows**, **Midtones**, **Highlights**, and **Global**. Switch between **3-Way**, **Global**, and **Sliders** views. Double-click wheels to reset saturation.

![Color Grading, 3-Way view, with the shadows toward teal and the highlights toward orange](images/color-grading.png)
<!-- screenshot: Color Grading, 3-Way view, warm highlights and cool shadows set -->

## Detail

Enable **Detail loupe** in **Preferences › General › Workspace** for 100% preview during adjustments.
- **Sharpening**: **Amount**, **Radius**, **Threshold** (or **Amount**, **Radius**, **Sensitivity** for diffuse or sharpen). **Masking** isolates edges (`⌥-drag` to preview).
- **Profiled Denoise**: **Luminance**, **Color**, **Detail** controls (raws only).

### AI Denoise

Reduce noise in a RAW photo and save the result beside the original.

1. Open the RAW and choose **Denoise…** in **Detail**.
2. Move the preview to a noisy area. Adjust **Amount**, then hold the
   preview to compare it with the original.
3. Click **Denoise**. Find the DNG beside the RAW or on top of its
   [stack](library.md#rawjpeg-pairs). Denoising may wait for exports to finish.

For Bayer RAWs, AI Denoise and [generative removal](heal.md#generative-removal)
use the same `<name>-enhanced.dng`. The first enhancement copies the RAW’s
edits to the DNG. Later enhancements keep the DNG’s own edits, masks and
rating. Other supported RAWs keep their separate denoised DNGs.

### Change or undo AI Denoise

1. Open the enhanced DNG and choose **Denoise…** in **Detail**. The dialog
   shows the saved **Amount**.
2. Set a new **Amount** and click **Denoise**, or click **Undo Denoise**.
   Immage updates the DNG and reapplies any existing removals. Keep the
   original beside the DNG for this step.
3. If denoise is the last enhancement, Immage offers to move the DNG and
   its edits to the Trash. Cancel to keep the DNG as it is.

## Creative tools

Open **Creative tools** directly below **Basic** in **Adjustments**.
It groups Portraits, Studio Light, [Rec.709 gamut compression](film-simulation.md#soften-extreme-colors)
and [Expand](film-simulation.md#set-black-and-white-points-after-the-film-look).
Select **Set up film** to choose a stock before using gamut compression or Expand.

### Light a subject with Studio Light

Create a depth-aware lighting adjustment without changing the original photo.

1. Open a photo and choose **Adjustments**.
2. In **Creative tools**, choose a **Studio Light** preset.
3. Adjust **Strength**, **Direction**, **Fill**, **Rim light**, **Backdrop**, or
   **Warmth**.
4. Select **Apply Studio Light**. Immage runs the depth model on the device,
   creates a local depth mask, and applies the light to that mask.

The depth model is downloaded or repaired through the normal AI model flow.
The mask remains editable in **Masks**, and the adjustment is saved with the
photo edit.

### Retouch a portrait

Adjust skin, face lighting, eyes and teeth separately with the included models.

1. Open **Creative tools** and select **Portraits**.
2. Raise **Brighten eyes** and wait for Immage to find the eyes in your photo.
3. Adjust **Define irises**, **Smooth skin**, **Light the face** or **Whiten
   teeth** as needed. Each slider creates a separate mask.
4. Return a slider to zero to remove its mask and effect.

![Portraits with Brighten eyes, Define irises and Whiten teeth applied](images/portrait-retouch.png)

Photo: NASA, astronaut Eileen Collins.

### Open the other model-backed tools

- **HDR** opens HDR Merge for the selected RAW brackets. HDR export remains
  available in the Export dialog.
- **Remove** opens the Heal panel, including generative removal.
- **Pick the best** opens Auto Cull, which can score sharpness, duplicates,
  faces, and closed eyes when the relevant models are installed.
- **On-device AI** opens the AI model cards. Models run locally and are
  downloaded only after the related feature is enabled.

## Lens Corrections

- **Demosaic**: Sensor-specific algorithms (e.g., Markesteijn for Fujifilm, RCD/AMaZE for Bayer).
- **Defringe**: **Amount** and **Radius** to remove color fringes.
- **Enable Profile Corrections**: Automatic lens distortion and vignetting correction via lensfun database.
- **Correction method**: **Lensfun database** or **Embedded metadata**.
- **Lens**: **Auto** detection or manual selection.
- **Remove Chromatic Aberration**: Enabled by default.
- **Hot Pixels**: **Strength** and **Threshold** to clean long-exposure/high-ISO stuck pixels.

### Use a profile made for another mount

1. Open **Lens Corrections** and enable **Enable Profile Corrections**.
2. Open the **Lens** dropdown and search.
3. Select a lens under **Other mounts** (uses generic crop factor).
4. Choose **Auto** to revert.

## Transform

Moved to the [Crop & Geometry panel](crop.md).
- **Upright**: **Auto**, **Level**, **Vertical**, **Full**, **Guided** perspective correction.
- **Manual**: **Vertical**, **Horizontal**, **Shear**, **Rotate**, **Aspect**, **Constrain crop**.
- **Straighten**: Draw a horizon line to rotate.

## Effects

- **Post-Crop Vignetting**: **Amount**, **Midpoint**, **Roundness**, **Feather** (visual guides shown while open).
- **Grain**: **Amount**, **Size** with preview swatches.

## Tone mapper

Managed automatically via **AgX** or **Sigmoid** profiles. See [Preferences](preferences.md).
