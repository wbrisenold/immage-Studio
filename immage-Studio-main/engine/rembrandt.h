// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright 2026 Rembrandt contributors. CPU port of camera-match.js:264-311,
// engine.js:22,660-662 and shaders.js:505-514,684-697 at
// https://github.com/wbrisenold/rembrandt/tree/4e6d6a5fc6cf995f87be797fdc09d0be21d8e6c4
#ifndef RB_KERNEL_TEST
#include "common/interpolation.h"
#include "imageio/imageio_common.h"
#include "imageio/imageio_jpeg.h"
#include <glib/gstdio.h>
#endif

typedef struct
{
  const float *p;
  int w, h;
} rb_level;
typedef struct
{
  rb_level a, b;
  float mix;
} rb_sampler;

static inline float rb_at(rb_level l, float u, float v, int c)
{
  const float x = CLAMP(u * l.w - .5f, 0.f, l.w - 1.f), y = CLAMP(v * l.h - .5f, 0.f, l.h - 1.f);
  const int i = x, j = y, dx = i + 1 < l.w ? 4 : 0, dy = j + 1 < l.h ? 4 * l.w : 0;
  const float *p = l.p + 4 * ((size_t)j * l.w + i) + c;
  const float a = p[0] + (p[dx] - p[0]) * (x - i);
  const float b = p[dy] + (p[dy + dx] - p[dy]) * (x - i);
  return a + (b - a) * (y - j);
}

static inline float rb_sample(rb_sampler s, float u, float v, int c)
{
  const float a = rb_at(s.a, u, v, c);
  return s.mix == 0 ? a : a + (rb_at(s.b, u, v, c) - a) * s.mix;
}

static inline float rb_y(rb_sampler s, float u, float v, const float *weights)
{
  return weights[0] * rb_sample(s, u, v, 0) + weights[1] * rb_sample(s, u, v, 1) +
         weights[2] * rb_sample(s, u, v, 2);
}

static inline float rb_stops(rb_sampler s, float u, float v, float r, int w, int h, float center,
                             const float *weights)
{
  const float x = r / w, y = r / h;
  const float sum = 4 * center +
                    2 * (rb_y(s, u + x, v, weights) + rb_y(s, u - x, v, weights) +
                         rb_y(s, u, v + y, weights) + rb_y(s, u, v - y, weights)) +
                    rb_y(s, u + x, v + y, weights) + rb_y(s, u - x, v - y, weights) +
                    rb_y(s, u + x, v - y, weights) + rb_y(s, u - x, v + y, weights);
  return CLAMP(log2f(fmaxf(center, 1e-5f)) - log2f(fmaxf(sum / 16, 1e-5f)), -1.f, 1.f);
}

static void rb_sharpen(rb_sampler s, float *out, int w, int h, int sw, int sh, float fine, float broad,
                       const float *weights)
{
  const gboolean native = !s.mix && w == s.a.w && h == s.a.h;
  DT_OMP_FOR()
  for(int j = 0; j < h; j++)
    for(int i = 0; i < w; i++)
    {
      const float u = (i + .5f) / w, v = (j + .5f) / h;
      const size_t offset = 4 * ((size_t)j * w + i);
      float sampled[4];
      if(!native)
        for(int c = 0; c < 4; c++)
          sampled[c] = rb_sample(s, u, v, c);
      const float *center = native ? s.a.p + offset : sampled;
      const float y = weights[0] * center[0] + weights[1] * center[1] + weights[2] * center[2];
      float gain = 0;
      if(fine > 0)
        gain += fine * rb_stops(s, u, v, fmaxf(.75f, sh * 1.5f / 4000), sw, sh, y, weights);
      if(broad > 0)
        gain += broad * rb_stops(s, u, v, fmaxf(1.5f, sh * 4.f / 4000), sw, sh, y, weights);
      float *p = out + offset;
      const float factor = exp2f(gain);
      for(int c = 0; c < 3; c++)
        p[c] = center[c] * factor;
      p[3] = center[3];
    }
}

static void rb_bands(float *y, float *tmp, int w, int h, double *bands)
{
  const int m = MAX(8, (int)round(.03 * w));
  for(int k = 0; k < 3; k++)
  {
    const int d = 1 << k;
    double sum = 0;
    for(int j = 0; j < h; j++)
      for(int i = 0; i < w; i++)
      {
        const int a = j * w + i;
        tmp[a] = (y[a - MIN(i, d)] + 2 * y[a] + y[a + MIN(w - 1 - i, d)]) * .25f;
      }
    for(int j = 0; j < h; j++)
      for(int i = 0; i < w; i++)
      {
        const int a = j * w + i;
        const float b = (tmp[a - MIN(j, d) * w] + 2 * tmp[a] + tmp[a + MIN(h - 1 - j, d) * w]) * .25f;
        const double diff = y[a] - b;
        if(i >= m && i < w - m && j >= m && j < h - m)
          sum += diff * diff;
        y[a] = b;
      }
    bands[k] = sqrt(sum / ((w - 2 * m) * (h - 2 * m)));
  }
}

static float rb_encode(float x)
{
  x = CLAMP(x, 0.f, 1.f);
  return roundf(255 * (x <= .0031308f ? 12.92f * x : 1.055f * powf(x, 1.f / 2.4f) - .055f));
}

// shaders.js:179-199: separable Catmull-Rom with support widened by the reduction.
static void rb_reduce(rb_level src, float *out, int w, int h, gboolean vertical)
{
  const int count = vertical ? src.h : src.w;
  const float scale = (float)count / (vertical ? h : w);
  DT_OMP_FOR()
  for(int j = 0; j < h; j++)
    for(int i = 0; i < w; i++)
    {
      const float center = ((vertical ? j : i) + .5f) * scale - .5f;
      float sum = 0, acc[4] = {0};
      const int end = floorf(center + 2 * scale);
      for(int t = ceilf(center - 2 * scale); t <= end; t++)
      {
        const float x = fabsf((t - center) / scale);
        const float weight = x < 1   ? (1.5f * x - 2.5f) * x * x + 1
                             : x < 2 ? ((-.5f * x + 2.5f) * x - 4) * x + 2
                                     : 0;
        const int k = CLAMP(t, 0, count - 1);
        const float *p = src.p + 4 * ((size_t)(vertical ? k : j) * src.w + (vertical ? i : k));
        for(int c = 0; c < 4; c++)
          acc[c] += weight * p[c];
        sum += weight;
      }
      for(int c = 0; c < 4; c++)
        out[4 * ((size_t)j * w + i) + c] = fmaxf(0, acc[c] / sum);
    }
}

// Same selection rule as analysis_image::largest_embedded_jpeg. Exiv2 can
// expose only the small PRVW image even when a CR3 also contains a full JPEG.
static size_t rb_jpeg_span(const unsigned char *p, size_t n, size_t *pixels)
{
  size_t area = 0;
  for(size_t i = 2; i + 1 < n && p[i] == 255;)
  {
    const unsigned marker = p[i + 1];
    if(marker == 255)
    {
      i++;
      continue;
    }
    i += 2;
    if(marker == 0xd9)
    {
      *pixels = area;
      return i;
    }
    if(marker == 1 || (marker >= 0xd0 && marker <= 0xd7))
      continue;
    if(i + 2 > n)
      break;
    const size_t len = 256 * p[i] + p[i + 1];
    if(len < 2 || len > n - i)
      break;
    if(marker >= 0xc0 && marker <= 0xc2 && len >= 8 && p[i + 2] == 8)
      area = (size_t)(256 * p[i + 3] + p[i + 4]) * (256 * p[i + 5] + p[i + 6]);
    i += len;
    if(marker == 0xda)
      while(i + 1 < n)
      {
        if(p[i] != 255)
        {
          i++;
          continue;
        }
        if(p[i + 1] != 0 && (p[i + 1] < 0xd0 || p[i + 1] > 0xd7))
          break;
        i += 2;
      }
  }
  return 0;
}

static size_t rb_largest_jpeg(const unsigned char *head, size_t n, size_t *offset, size_t *area_out)
{
  size_t best = 0, length = 0;
  for(size_t i = 0, candidates = 0; i + 3 <= n && candidates < 128;)
  {
    if(head[i] != 255 || head[i + 1] != 0xd8 || head[i + 2] != 255)
    {
      i++;
      continue;
    }
    candidates++;
    size_t area = 0;
    const size_t span = rb_jpeg_span(head + i, n - i, &area);
    if(span && area > best && area <= 100000000)
    {
      best = area;
      *offset = i;
      length = span;
    }
    i += span ? span : 3;
  }
  *area_out = best;
  return length;
}

#ifndef RB_KERNEL_TEST
static void rb_cr3_preview(const char *path, uint8_t **jpeg, int *cw, int *ch)
{
  FILE *f = g_fopen(path, "rb");
  if(!f)
    return;
  const size_t cap = 32u << 20;
  uint8_t *head = malloc(cap);
  const size_t n = head ? fread(head, 1, cap, f) : 0;
  fclose(f);
  size_t best = 0, offset = 0;
  const size_t length = rb_largest_jpeg(head, n, &offset, &best);
  if(!length)
  {
    free(head);
    return;
  }
  dt_imageio_jpeg_t jpg = {0};
  if(dt_imageio_jpeg_decompress_header(head + offset, length, &jpg))
  {
    free(head);
    return;
  }
  uint8_t *full = (size_t)jpg.width * jpg.height == best ? dt_alloc_align_uint8(4 * best) : NULL;
  if(!full)
  {
    jpeg_destroy_decompress(&jpg.dinfo);
    free(head);
    return;
  }
  const int failed = dt_imageio_jpeg_decompress(&jpg, full);
  free(head);
  if(failed)
  {
    dt_free_align(full);
    return;
  }
  *jpeg = full;
  *cw = jpg.width;
  *ch = jpg.height;
}

static void rb_fit(dt_iop_module_t *self, dt_dev_pixelpipe_iop_t *piece, rb_level src, const float *weights,
                   double *boost)
{
  char path[PATH_MAX] = {0};
  gboolean cached = FALSE;
  dt_image_full_path(self->dev->image_storage.id, path, sizeof(path), &cached);
  int cw = 0, ch = 0;
  uint8_t *jpeg = NULL;
  dt_colorspaces_color_profile_type_t space;
  // Match the original camera JPEG. A decoder-scaled thumbnail followed
  // by bilinear resizing discards the fine band we are trying to measure.
  if(MAX(src.w, src.h) < 1000)
    return;
  const char *ext = strrchr(path, '.');
  if(ext && !g_ascii_strcasecmp(ext, ".cr3"))
    rb_cr3_preview(path, &jpeg, &cw, &ch);
  if(!jpeg && dt_imageio_thumbnail(path, &jpeg, &cw, &ch, &space, 0))
    return;
  if(cw <= 0 || ch <= 0 || cw > INT_MAX / 4)
  {
    dt_free_align(jpeg);
    return;
  }
  const double scale = fmin(1., 1280. / MAX(cw, ch));
  const gboolean swap = (cw > ch) != (src.w > src.h);
  const int jw = round((swap ? ch : cw) * scale), jh = round((swap ? cw : ch) * scale);
  dt_print(DT_DEBUG_PIPE, "[Immage detail] reference %dx%d -> %dx%d", cw, ch, jw, jh);
  const double aspect = (double)src.w / src.h;
  const int h = round(fmax(jh, jw / aspect)), w = round(h * aspect);
  if(MAX(cw, ch) < 1000 || MIN(jw, jh) < 80 || MAX(w, h) > 2560 || w > src.w || h > src.h)
  {
    dt_free_align(jpeg);
    return;
  }
  const size_t n = MAX(w * h, jw * jh);
  float *buf = dt_alloc_align_float(10 * n);
  if(!buf)
  {
    dt_free_align(jpeg);
    return;
  }
  float *frame = buf, *mapped = buf + 4 * n, *y = buf + 8 * n, *tmp = y + n;
  // Reuse the aligned RGBX allocation as a single-channel float image.
  float *luma = (float *)jpeg;
  DT_OMP_FOR()
  for(size_t i = 0; i < (size_t)cw * ch; i++)
  {
    const uint8_t *p = jpeg + 4 * i;
    luma[i] = (.2126f * p[0] + .7152f * p[1] + .0722f * p[2]) / 255.f;
  }
  const dt_iop_roi_t original = {.width = cw, .height = ch, .scale = 1};
  const dt_iop_roi_t small = {.width = swap ? jh : jw, .height = swap ? jw : jh, .scale = scale};
  dt_interpolation_resample_mask(dt_interpolation_new(DT_INTERPOLATION_LANCZOS3), frame, &small, luma,
                                 &original);
  dt_free_align(jpeg);
  for(int j = 0; j < jh; j++)
    for(int i = 0; i < jw; i++)
      y[j * jw + i] = roundf(255 * CLAMP(frame[swap ? i * jh + j : j * jw + i], 0.f, 1.f));
  double goal[3];
  rb_bands(y, tmp, jw, jh, goal);

  // engine.js setImage starts matching on the preview working level.
  const double ratio = fmin(1., 2560. / MAX(src.w, src.h));
  const int pw = round(src.w * ratio), ph = round(src.h * ratio);
  const float lod = fmaxf(0, log2f((float)ph / h) - .5f);
  rb_sampler s = {.a = src, .mix = lod - floorf(lod)};
  if(ratio < 1)
  {
    float *row = dt_alloc_align_float((size_t)4 * pw * src.h);
    if(!row)
      goto done;
    float *preview = dt_alloc_align_float((size_t)4 * pw * ph);
    if(!preview)
    {
      dt_free_align(row);
      goto done;
    }
    rb_reduce(src, row, pw, src.h, FALSE);
    rb_reduce((rb_level){row, pw, src.h}, preview, pw, ph, TRUE);
    dt_free_align(row);
    s.a = (rb_level){preview, pw, ph};
  }
  // Linear mip chain, then trilinear sampling half a level sharper at Fit.
  for(int k = 0; k < (int)ceilf(lod); k++)
  {
    const int mw = MAX(1, s.a.w / 2), mh = MAX(1, s.a.h / 2);
    float *next = dt_alloc_align_float((size_t)4 * mw * mh);
    if(!next)
      goto done;
    DT_OMP_FOR()
    for(int j = 0; j < mh; j++)
      for(int i = 0; i < mw; i++)
        for(int c = 0; c < 4; c++)
          next[4 * ((size_t)j * mw + i) + c] = rb_at(s.a, (i + .5f) / mw, (j + .5f) / mh, c);
    s.b = (rb_level){next, mw, mh};
    if(k < (int)floorf(lod))
    {
      if(s.a.p != src.p)
        dt_free_align((void *)s.a.p);
      s.a = s.b;
      s.b = (rb_level){0};
    }
  }
  dt_colormatrix_t to709;
  dt_colormatrix_mul(to709, dt_ioppr_get_pipe_work_profile_info(piece->pipe)->matrix_in_transposed,
                     xyz_to_srgb_transposed);
  dt_iop_roi_t roi = {.width = w, .height = h, .scale = (float)h / src.h};
  double a = 0, b = 0;
  for(int round_idx = 0; round_idx < 2; round_idx++)
  {
    double bands[3][3];
    for(int t = 0; t < 3; t++)
    {
      rb_sharpen(s, frame, w, h, pw, ph, a + (t == 1 ? .4 : 0), b + (t == 2 ? .4 : 0), weights);
      agx_render(self, piece, frame, mapped, &roi, &roi);
      DT_OMP_FOR()
      for(int i = 0; i < w * h; i++)
      {
        dt_aligned_pixel_t rgb = {0};
        dt_apply_transposed_color_matrix(mapped + 4 * i, to709, rgb);
        y[i] = .2126 * rb_encode(rgb[0]) + .7152 * rb_encode(rgb[1]) + .0722 * rb_encode(rgb[2]);
      }
      rb_bands(y, tmp, w, h, bands[t]);
    }
    double aa = 1e-4, ab = 0, bb = 1e-4, ra = 0, rb = 0;
    for(int i = 0; i < 3; i++)
    {
      if(bands[0][i] <= 0 || bands[1][i] <= 0 || bands[2][i] <= 0)
        continue;
      const double wt = i == 0 ? 1 : i == 1 ? .8 : .5;
      const double x = log(bands[1][i] / bands[0][i]) / .4, z = log(bands[2][i] / bands[0][i]) / .4;
      const double r = log(fmax(1e-3, goal[i]) / bands[0][i]);
      aa += wt * x * x;
      ab += wt * x * z;
      bb += wt * z * z;
      ra += wt * x * r;
      rb += wt * z * r;
    }
    const double det = aa * bb - ab * ab;
    double fine = a + (ra * bb - rb * ab) / det, broad = b + (rb * aa - ra * ab) / det;
    if(broad < 0)
    {
      broad = 0;
      fine = a + (ra + ab * b) / aa;
    }
    else if(fine < 0)
    {
      fine = 0;
      broad = b + (rb + ab * a) / bb;
    }
    a = CLAMP(fine, 0., 1.6);
    b = CLAMP(broad, 0., 1.);
  }
  boost[0] = round(a * 1000) / 1000;
  boost[1] = round(b * 1000) / 1000;
done:
  if(s.a.p != src.p)
    dt_free_align((void *)s.a.p);
  if(s.b.p)
    dt_free_align((void *)s.b.p);
  dt_free_align(buf);
}

static void rb_render(dt_iop_module_t *self, dt_dev_pixelpipe_iop_t *piece, const float *input, float *output,
                      const dt_iop_roi_t *in, const dt_iop_roi_t *out)
{
  const rb_level src = {input, in->width, in->height};
  const dt_iop_order_iccprofile_info_t *profile = dt_ioppr_get_pipe_work_profile_info(piece->pipe);
  const float *weights = profile->matrix_in[1];
  // As in Rembrandt, match once per working level. Re-fitting while moving
  // exposure or tone controls would compensate for the user's adjustments.
  dt_iop_agx_data_t *data = piece->data;
  double *boost = data->detail_boost;
  const dt_imgid_t id = self->dev->image_storage.id;
  if(data->detail_image != id || data->detail_width != src.w || data->detail_height != src.h)
  {
    boost[0] = boost[1] = 0;
    rb_fit(self, piece, src, weights, boost);
    data->detail_image = id;
    data->detail_width = src.w;
    data->detail_height = src.h;
    dt_print(DT_DEBUG_ALWAYS, "[Immage detail] before AgX %dx%d fine %.3f broad %.3f", src.w, src.h, boost[0],
             boost[1]);
  }
  if(boost[0] || boost[1])
  {
    rb_sharpen((rb_sampler){.a = src}, output, src.w, src.h, src.w, src.h, boost[0], boost[1], weights);
    input = output;
  }
  agx_render(self, piece, input, output, in, out);
}
#endif
