#!/bin/bash
# Biên dịch 7-Zip 25.01 cho Android bằng NDK, đặt vào jniLibs dưới tên lib7z.so
set -euo pipefail; G=$(cd "$(dirname "$0")/.." && pwd); NDK=${ANDROID_NDK_LATEST_HOME:-${ANDROID_NDK_HOME:-$ANDROID_NDK_ROOT}}; T=$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin; W=$(mktemp -d)
curl -fsSL --retry 5 https://github.com/ip7z/7zip/archive/refs/tags/25.01.tar.gz | tar xz -C "$W"; cd "$W"/7zip-*/CPP/7zip/Bundles/Alone2
for x in "arm64-v8a aarch64-linux-android" "armeabi-v7a armv7a-linux-androideabi" "x86_64 x86_64-linux-android"; do set -- $x; mkdir -p "$W/l-$1"; "$T/llvm-ar" rc "$W/l-$1/libpthread.a"
  make -j"$(nproc)" -f makefile.gcc O="b-$1" CC="$T/${2}26-clang" CXX="$T/${2}26-clang++" CFLAGS_WARN_WALL="-w" LDFLAGS_STATIC="-static-libstdc++ -L$W/l-$1 -Wl,-z,max-page-size=16384 -s" >"$W/log-$1" 2>&1 || { tail -30 "$W/log-$1"; exit 1; }
  mkdir -p "$G/android/app/src/main/jniLibs/$1"; cp "b-$1/7zz" "$G/android/app/src/main/jniLibs/$1/lib7z.so"; ls -la "$G/android/app/src/main/jniLibs/$1"; done
