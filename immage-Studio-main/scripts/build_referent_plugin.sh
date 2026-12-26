#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# Local Linux build against Immage 0.53's packaged darktable 5.8 engine.
# Full builds use engine/CMakeLists.txt.
set -eu
cd "$(dirname "$0")/.."
build="$PWD/build/agx"
src="$PWD/darktable/src"
lib="$PWD/app/src-tauri/resources/darktable/lib/darktable"
mkdir -p "$build"
test -f "$lib/libdarktable.so"
grep -q DT_AGX_REFERENT "$src/iop/agx.c"
if [ ! -f "$build/referent_cube.inc" ] || [ scripts/referent_cube.py -nt "$build/referent_cube.inc" ]; then
  python3 scripts/referent_cube.py "$build/referent_cube.inc"
fi
if [ ! -x "$build/check-referent" ] || [ verify/referent.c -nt "$build/check-referent" ] ||
   [ engine/film_grade.h -nt "$build/check-referent" ] || [ engine/rembrandt.h -nt "$build/check-referent" ] ||
   [ engine/referent.h -nt "$build/check-referent" ] || [ "$build/referent_cube.inc" -nt "$build/check-referent" ]; then
  ${CC:-cc} -std=c11 -O2 -I"$build" verify/referent.c -lm -o "$build/check-referent"
fi
"$build/check-referent"
for module in agx spektrafilm; do
  plugin="$lib/plugins/lib$module.so"
  if [ -f "$build/lib$module.so" ] && cmp -s "$build/lib$module.so" "$plugin" &&
   [ "$plugin" -nt "$src/iop/$module.c" ] && [ "$plugin" -nt engine/referent.h ] &&
   [ "$plugin" -nt engine/film_grade.h ] && [ "$plugin" -nt engine/rembrandt.h ] &&
   [ "$plugin" -nt "$build/referent_cube.inc" ] && [ "$plugin" -nt scripts/build_referent_plugin.sh ]; then
    continue
  fi
  (cd darktable/tools/introspection && perl parser.pl "$src/" "$src/iop/$module.c" "$build/introspection_$module.c")
  # shellcheck disable=SC2046
  ${CC:-cc} -std=gnu11 -O3 -ffp-contract=off -DNDEBUG -DHAVE_OPENCL -DHAVE_AI -DCL_TARGET_OPENCL_VERSION=120 \
    -fPIC -fopenmp -I"$src" -I"$src/external/OpenCL" -Idarktable/data/kernels -I"$build" -Iengine \
    $(pkg-config --cflags gtk+-3.0 json-glib-1.0 lcms2 libxml-2.0 librsvg-2.0) \
    -shared "$build/introspection_$module.c" -L"$lib" -ldarktable \
    $(pkg-config --libs gtk+-3.0 json-glib-1.0) -lm -ljpeg \
    -Wl,-rpath,'$ORIGIN/..:$ORIGIN/../deps' -o "$build/lib$module.so"
done
for module in agx spektrafilm; do
  plugin="$lib/plugins/lib$module.so"
  cmp -s "$build/lib$module.so" "$plugin" && continue
  # Atomic replacement keeps the running engine's mapping intact.
  cp "$build/lib$module.so" "$plugin.new"
  mv "$plugin.new" "$plugin"
done
