// SPDX-License-Identifier: GPL-3.0-or-later
#include <assert.h>
#include "../engine/referent.h"
#include "../engine/film_grade.h"
#include <stddef.h>
#define RB_KERNEL_TEST
#define DT_OMP_FOR()
#define gboolean int
#define MAX(a,b) ((a) > (b) ? (a) : (b))
#define MIN(a,b) ((a) < (b) ? (a) : (b))
#define CLAMP(a,lo,hi) MIN(MAX(a,lo),hi)
#include "../engine/rembrandt.h"

static void check_detail(void)
{
  // CR3: small PRVW, full camera image, then a truncated larger candidate.
  const unsigned char raw[] = {
    255,216,255,192,0,8,8,4,56,6,84,1,255,217,
    255,216,255,192,0,8,8,21,88,32,0,1,255,218,0,2,255,0,255,217,
    255,216,255,192,0,8,8,24,0,36,0,1,255,218,0,2
  };
  size_t offset=0, area=0;
  assert(rb_largest_jpeg(raw,sizeof(raw),&offset,&area)==20);
  assert(offset==14 && area==8192*5464);
  assert(rb_largest_jpeg(raw,13,&offset,&area)==0);
  float y[4096], tmp[4096];
  double bands[3];
  for(int i=0; i<4096; i++) y[i] = (i*37)%251;
  rb_bands(y, tmp, 64, 64, bands);
  // Same grayscale fixture evaluated with Rembrandt's JS detailBands.
  const double expected[] = {65.760474289, 10.385329315, 3.487460955};
  for(int i=0; i<3; i++) assert(fabs(bands[i]-expected[i]) < 1e-6);
  float pixels[36] = {0}, out[36], reduced[12];
  const float weights[] = {.2627f, .678f, .0593f};
  pixels[16]=.5f; pixels[17]=.25f; pixels[18]=.125f; pixels[19]=.8f;
  const rb_level src = {pixels,3,3};
  rb_sharpen((rb_sampler){.a=src},out,3,3,3,3,.5f,.3f,weights);
  assert(out[16] > pixels[16] && out[16] == 2*out[17] && out[19] == .8f);
  for(int i=0; i<36; i++) pixels[i]=.25f;
  rb_reduce(src,reduced,1,3,0);
  for(int i=0; i<12; i++) assert(fabsf(reduced[i]-.25f)<1e-6f);
  reduced[0]=.75f;
  const rb_sampler mip={src,{reduced,1,3},.5f};
  assert(rb_sample(mip,.5f,0,0)==.5f);
}

int main(void)
{
  float black[] = {0.f, 0.f, 0.f};
  immage_expand(black, -.1f, .9f, 0);
  assert(fabsf(black[0] - .01002283f) < 1e-6f && black[0] == black[2]);
  float red[] = {1.f, 0.f, 0.f};
  immage_expand(red, .3f, .3f, 0);
  assert(red[0] == 0.f && red[1] == 0.f);
  red[0] = 1.f;
  immage_expand(red, .3f, .3f, 1);
  assert(red[0] == 1.f && red[1] == 0.f);
  float edge[] = {1.f, .5f, -.4f};
  assert(!immage_u4(edge, 0.f) && edge[2] == -.4f);
  assert(immage_u4(edge, .5f) && fabsf(edge[2] + .2f) < 1e-6f);
  edge[2] = -.4f;
  assert(immage_u4(edge, 1.f) && fabsf(edge[2]) < 1e-6f);
  assert(edge[0] == 1.f && edge[1] == .5f);
  float neutral[] = {.5f, .5f, .5f};
  assert(!immage_u4(neutral, 1.f));
  check_detail();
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
