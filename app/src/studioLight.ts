// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the Immage authors

export type StudioPreset = "soft" | "rembrandt" | "split" | "butterfly" | "rim" | "stage" | "highKey" | "golden";

export const STUDIO_PRESETS: StudioPreset[] = ["soft", "rembrandt", "split", "butterfly", "rim", "stage", "highKey", "golden"];
const PRESET_VALUES: Record<StudioPreset, { exposure: number; contrast: number; saturation: number; highlights: number; shadows: number }> = {
  soft: { exposure: 0.25, contrast: 0.08, saturation: 0.02, highlights: -0.1, shadows: 0.12 },
  rembrandt: { exposure: 0.35, contrast: 0.18, saturation: 0.04, highlights: -0.2, shadows: -0.05 },
  split: { exposure: 0.2, contrast: 0.28, saturation: 0.06, highlights: -0.28, shadows: -0.12 },
  butterfly: { exposure: 0.3, contrast: 0.12, saturation: 0.02, highlights: -0.14, shadows: 0.08 },
  rim: { exposure: 0.42, contrast: 0.22, saturation: 0.03, highlights: -0.24, shadows: -0.02 },
  stage: { exposure: 0.18, contrast: 0.34, saturation: -0.02, highlights: -0.3, shadows: -0.18 },
  highKey: { exposure: 0.55, contrast: -0.12, saturation: -0.01, highlights: -0.08, shadows: 0.28 },
  golden: { exposure: 0.3, contrast: 0.16, saturation: 0.12, highlights: -0.16, shadows: 0.04 },
};

export function studioLightAdjustments(preset: StudioPreset, strength: number, direction: number,
                                       fill: number, rim: number, backdrop: number, warmth: number): [string, number][] {
  const recipe = PRESET_VALUES[preset];
  const side = direction / 100;
  const sideBias = side * 0.35;
  const fillAmount = fill / 100;
  const rimAmount = rim / 100;
  const backdropAmount = backdrop / 100;
  const warmAmount = warmth / 100;
  const scale = strength / 65;
  return [
    ["l_exposure", recipe.exposure * scale + sideBias],
    ["l_contrast", recipe.contrast * scale],
    ["l_saturation", recipe.saturation + warmAmount * 0.08],
    ["l_highlights", recipe.highlights * scale + fillAmount * 0.18 + rimAmount * 0.25 + backdropAmount * 0.08],
    ["l_shadows", recipe.shadows * scale + fillAmount * 0.24 + backdropAmount * 0.3],
  ];
}
