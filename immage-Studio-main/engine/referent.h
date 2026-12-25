// SPDX-License-Identifier: GPL-3.0-or-later
// Immage: sample Cullen Kelly Color's Referent on the scene input, never
// on AgX's already tone-mapped output. RGB arguments are linear Rec.709.
#pragma once
#include <math.h>

static const float referent_cube[33 * 33 * 33][3] = {
#include "referent_cube.inc"
};

static inline float referent_logc3(const float x)
{
  // ARRI LogC3, EI 800.
  return x > 0.010591f ? 0.247190f * log10f(5.555556f*x + 0.052272f) + 0.385537f
                       : 5.367655f*x + 0.092809f;
}

static inline void referent_sample(const float *scene, float *rgb)
{
  const float r = scene[0], g = scene[1], b = scene[2];
  const float awg3[3] = {
    0.63136210f*r + 0.27081236f*g + 0.09791589f*b,
    0.03675358f*r + 0.79307175f*g + 0.17013522f*b,
    0.01733919f*r + 0.14879557f*g + 0.83381240f*b
  };
  int lo[3];
  float f[3];
  for(int c = 0; c < 3; c++)
  {
    const float x = 32.f * fminf(1.f, fmaxf(0.f, referent_logc3(awg3[c])));
    lo[c] = x < 32.f ? (int)x : 31;
    f[c] = x - lo[c];
  }
  // Trilinear interpolation in encoded space, red changes fastest.
  const int start = lo[0] + 33 * (lo[1] + 33 * lo[2]);
  for(int c = 0; c < 3; c++)
  {
    float code = 0.f;
    for(int z = 0; z < 2; z++)
      for(int y = 0; y < 2; y++)
      {
        const int i = start + 33 * (y + 33 * z);
        const float weight = (z ? f[2] : 1.f-f[2]) * (y ? f[1] : 1.f-f[1]);
        code += weight * ((1.f-f[0])*referent_cube[i][c] + f[0]*referent_cube[i+1][c]);
      }
    rgb[c] = powf(fmaxf(0.f, code), 2.4f); // BT.1886
  }
}

static inline void referent_lab(const float *rgb, float *lab)
{
  const float r = rgb[0], g = rgb[1], b = rgb[2];
  const float l = cbrtf(0.41222147f*r + 0.53633254f*g + 0.05144599f*b);
  const float m = cbrtf(0.21190350f*r + 0.68069955f*g + 0.10739696f*b);
  const float s = cbrtf(0.08830246f*r + 0.28171884f*g + 0.62997870f*b);
  lab[0] = 0.21045426f*l + 0.79361779f*m - 0.00407205f*s;
  lab[1] = 1.97799850f*l - 2.42859221f*m + 0.45059371f*s;
  lab[2] = 0.02590404f*l + 0.78277177f*m - 0.80867577f*s;
}

static inline void referent_rgb(float L, float a, float b, float *rgb)
{
  float l = L + 0.39633778f*a + 0.21580376f*b;
  float m = L - 0.10556135f*a - 0.06385417f*b;
  float s = L - 0.08948418f*a - 1.29148555f*b;
  l = l*l*l;
  m = m*m*m;
  s = s*s*s;
  rgb[0] =  4.07674166f*l - 3.30771159f*m + 0.23096993f*s;
  rgb[1] = -1.26843800f*l + 2.60975740f*m - 0.34131940f*s;
  rgb[2] = -0.00419609f*l - 0.70341861f*m + 1.70761470f*s;
}

static inline float referent_y(const float *rgb)
{
  return 0.2126f*rgb[0] + 0.7152f*rgb[1] + 0.0722f*rgb[2];
}

static inline int referent_apply(const float *scene, float *agx, float peak, int normalized)
{
  const float y = referent_y(agx);
  if(!(y > 1e-7f && y < peak)) return 0;
  float view[3];
  referent_sample(scene, view);
  const float view_y = referent_y(view);
  if(view_y < 1e-6f) return 0;
  if(normalized)
  {
    // Preserve Referent's RGB ratios, including its neutral tint. Only
    // compress towards grey when the brightest channel exceeds the peak.
    const float scale = y / view_y;
    const float high = scale * fmaxf(view[0], fmaxf(view[1], view[2]));
    const float fit = high > peak ? (peak - y) / (high - y) : 1.f;
    for(int c = 0; c < 3; c++) agx[c] = y + fit * (scale*view[c] - y);
    return 1;
  }
  float base[3], hue[3];
  referent_lab(agx, base);
  const float chroma = hypotf(base[1], base[2]);
  if(!(chroma > 0.0001f)) return 0;
  referent_lab(view, hue);
  const float radius = hypotf(hue[1], hue[2]);
  if(!(radius > 0.0001f)) return 0;
  // Keep AgX's chroma, rotate to the LUT's hue. Only reduce chroma if
  // necessary to fit the output headroom at the original luminance.
  const float a = hue[1] * chroma / radius, b = hue[2] * chroma / radius;
  float low = 0.f, high = 1.f;
  for(int step = 0; step <= 14; step++)
  {
    const float k = step == 0 ? 1.f : (low + high) * 0.5f;
    float candidate[3];
    // Changing hue at fixed OKLab L can change Y. Adjust L at fixed
    // chroma first: scaling RGB alone would also scale the chroma.
    float lightness = base[0], candidate_y = 0.f;
    for(int iteration = 0; iteration < 5; iteration++)
    {
      referent_rgb(lightness, k*a, k*b, candidate);
      candidate_y = referent_y(candidate);
      if(!(candidate_y > 0.f) || fabsf(candidate_y - y) < 1e-6f*y) break;
      lightness *= cbrtf(y / candidate_y);
    }
    if(!(candidate_y > 0.f)) { high = k; continue; }
    const float scale = y / candidate_y;
    int inside = 1;
    for(int c = 0; c < 3; c++)
    {
      candidate[c] *= scale;
      if(!(candidate[c] >= 0.f && candidate[c] <= peak)) inside = 0;
    }
    if(!inside) { high = k; continue; }
    for(int c = 0; c < 3; c++) agx[c] = candidate[c];
    if(step == 0) return 1;
    low = k;
  }
  return low > 0.f;
}
