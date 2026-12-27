// SPDX-License-Identifier: GPL-3.0-or-later
// Both inputs are linear in the pipe working space. Use its XYZ Y row,
// not fixed Rec.709 coefficients, to separate film colour from print tone.
#pragma once
#include <math.h>

// DarkNegs Film Expand, in display-encoded sRGB after the film look.
static inline void immage_expand(float *rgb, float black, float white, int per_channel)
{
  const float span = fmaxf(1e-6f, white - black);
  float display[3];
  for(int i = 0; i < 3; i++)
  {
    const float v = fminf(1.f, fmaxf(0.f, rgb[i]));
    display[i] = v <= .0031308f ? 12.92f*v : 1.055f*powf(v, 1.f/2.4f) - .055f;
  }
  const float y = .2126f*display[0] + .7152f*display[1] + .0722f*display[2];
  const float target = fminf(1.f, fmaxf(0.f, (y - black) / span));
  for(int i = 0; i < 3; i++)
  {
    const float mapped = per_channel ? (display[i] - black) / span
                                    : (y <= 1e-8f ? target : display[i] * target / y);
    const float v = fminf(1.f, fmaxf(0.f, mapped));
    rgb[i] = v <= .04045f ? v / 12.92f : powf((v + .055f) / 1.055f, 2.4f);
  }
}

// Gamut compression in linear Rec.709. Distance 0.80 starts the shoulder, 1.40 maps to 1.
// Return false for an exact bypass, including the working-space round trip.
static inline int immage_u4(float *rgb, float amount)
{
  const float peak = fmaxf(rgb[0], fmaxf(rgb[1], rgb[2]));
  if(amount <= 0.f || peak <= 1e-6f) return 0;
  const float scale = .6f / powf(powf(3.f, 1.2f) - 1.f, 1.f / 1.2f);
  int changed = 0;
  for(int i = 0; i < 3; ++i)
  {
    const float distance = (peak - rgb[i]) / peak;
    if(distance <= .8f) continue;
    const float excess = distance - .8f;
    const float compressed = .8f + excess / powf(1.f + powf(excess / scale, 1.2f), 1.f / 1.2f);
    rgb[i] += amount * (peak * (1.f - compressed) - rgb[i]);
    changed = 1;
  }
  return changed;
}

static inline void immage_film_grade(const float *base, float *film, const float *weights,
                                     float color, float tone, float peak)
{
  if(color == 0.f && tone == 0.f)
  {
    for(int c = 0; c < 3; c++) film[c] = base[c];
    return;
  }
  if(color == 1.f && tone == 1.f) return;
  const float y0 = base[0]*weights[0] + base[1]*weights[1] + base[2]*weights[2];
  const float y1 = film[0]*weights[0] + film[1]*weights[1] + film[2]*weights[2];
  const float target = fmaxf(0.f, y0 + tone * (y1 - y0));
  // A black pixel has no reliable hue. Borrow the other input's ratios.
  float high = 0.f, low = 0.f;
  for(int c = 0; c < 3; c++)
  {
    const float a = y0 > 1e-7f ? base[c]/y0 : (y1 > 1e-7f ? film[c]/y1 : 1.f);
    const float b = y1 > 1e-7f ? film[c]/y1 : a;
    film[c] = target * (a + color * (b - a));
    high = fmaxf(high, film[c]);
    low = fminf(low, film[c]);
  }
  // Contract toward neutral at constant luminance instead of clipping channels.
  float fit = high > peak && high > target ? fmaxf(0.f, (peak-target)/(high-target)) : 1.f;
  if(low < 0.f) fit = fminf(fit, target/(target-low));
  if(fit < 1.f)
    for(int c = 0; c < 3; c++) film[c] = target + fit * (film[c] - target);
}
