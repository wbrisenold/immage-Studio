// SPDX-License-Identifier: GPL-3.0-or-later
#include <assert.h>
#include "../engine/referent.h"
#include "../engine/film_grade.h"

int main(void)
{
  const float weights[] = { .2126f, .7152f, .0722f };
  const float input[] = { .24f, .31f, .26f };
  float stock[] = { .45f, .24f, .16f };
  const float stock_y = referent_y(stock);
  immage_film_grade(input, stock, weights, 1.f, 0.f, 1.f);
  assert(fabsf(referent_y(stock) - referent_y(input)) < 1e-6f);
  assert(fabsf(stock[0]/stock[1] - .45f/.24f) < 1e-6f);
  float mixed[] = { .45f, .24f, .16f };
  immage_film_grade(input, mixed, weights, .5f, .25f, 1.f);
  assert(fabsf(referent_y(mixed) - (.75f*referent_y(input) + .25f*stock_y)) < 1e-6f);
  immage_film_grade(input, mixed, weights, 0.f, 0.f, 1.f);
  for(int c = 0; c < 3; ++c) assert(mixed[c] == input[c]);
  // Independent samples from the original cube. Catch axis order, input
  // matrix, LogC curve, interpolation and display decoding regressions.
  const float scene[] = { .7f, .22f, .07f };
  const float expected[] = { .36146898f, .11242074f, .02909298f };
  float view[3], hue[3], before[3], after[3];
  referent_sample(scene, view);
  for(int c = 0; c < 3; ++c) assert(fabsf(view[c] - expected[c]) < 2e-6f);
  referent_lab(view, hue);
  float agx[] = { .28f, .31f, .34f };
  const float y = referent_y(agx);
  referent_lab(agx, before);
  assert(referent_apply(scene, agx, 1.f, 0));
  referent_lab(agx, after);
  assert(fabsf(referent_y(agx) - y) < 1e-6f);
  assert(fabsf(hypotf(before[1], before[2]) - hypotf(after[1], after[2])) < 2e-6f);
  assert(fabsf(atan2f(after[2], after[1]) - atan2f(hue[2], hue[1])) < 1e-4f);
  float grey[] = { .18f, .18f, .18f };
  assert(!referent_apply(scene, grey, 1.f, 0));
  for(int c = 0; c < 3; ++c) assert(grey[c] == .18f);
  assert(referent_apply(scene, grey, 1.f, 1));
  assert(fabsf(referent_y(grey) - .18f) < 1e-6f);
  for(int c = 0; c < 3; ++c)
    assert(fabsf(grey[c] - .18f * expected[c] / referent_y(expected)) < 2e-6f);
  for(int peak = 1; peak <= 4; peak *= 2)
  {
    float intense[] = { 0.f, peak, 0.f };
    const float target = referent_y(intense);
    assert(referent_apply(scene, intense, peak, 0));
    assert(fabsf(referent_y(intense) - target) < 1e-6f);
    for(int c = 0; c < 3; ++c) assert(intense[c] >= 0.f && intense[c] <= peak);
  }
}
