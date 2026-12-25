#!/bin/bash
# Biên dịch FFmpeg 7.1.1 (LGPL 2.1, không bật GPL) cho Android, chỉ giữ phần giải mã âm thanh và ghi FLAC; đặt vào jniLibs dưới tên libffmpeg.so
set -euo pipefail; G=$(cd "$(dirname "$0")/.." && pwd); NDK=${ANDROID_NDK_LATEST_HOME:-${ANDROID_NDK_HOME:-$ANDROID_NDK_ROOT}}; T=$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin; W=$(mktemp -d)
curl -fsSL --retry 5 https://github.com/FFmpeg/FFmpeg/archive/refs/tags/n7.1.1.tar.gz | tar xz -C "$W"; S=$(echo "$W"/FFmpeg-*)
for x in "arm64-v8a aarch64-linux-android aarch64 armv8-a" "armeabi-v7a armv7a-linux-androideabi arm armv7-a" "x86_64 x86_64-linux-android x86_64 x86-64"; do set -- $x; mkdir -p "$W/b-$1"; cd "$W/b-$1"
  "$S/configure" --target-os=android --arch="$3" --cpu="$4" --enable-cross-compile --cc="$T/${2}26-clang" --cxx="$T/${2}26-clang++" --ar="$T/llvm-ar" --ranlib="$T/llvm-ranlib" --nm="$T/llvm-nm" --strip="$T/llvm-strip" --disable-x86asm --enable-pic --extra-ldflags="-Wl,-z,max-page-size=16384" \
    --disable-everything --disable-autodetect --disable-doc --disable-debug --disable-network --disable-avdevice --disable-swscale --disable-postproc --disable-ffprobe --disable-ffplay --enable-small --enable-ffmpeg --enable-swresample \
    --enable-protocol=file,pipe --enable-encoder=flac --enable-muxer=flac --enable-filter=aresample,aformat,anull,atrim,abuffer,abuffersink \
    --enable-demuxer=mov,wv,ape,dsf,iff,tta,tak,asf,aiff,matroska,flac,wav,mp3,caf,aac,ac3,eac3,ogg,truehd,dts \
    --enable-decoder=alac,wavpack,ape,dsd_lsbf,dsd_msbf,dsd_lsbf_planar,dsd_msbf_planar,tta,tak,ac3,eac3,aac,aac_latm,wmav1,wmav2,wmapro,wmalossless,flac,mp3,vorbis,opus,truehd,mlp,dca,pcm_s16le,pcm_s16be,pcm_s24le,pcm_s24be,pcm_s32le,pcm_s32be,pcm_f32le,pcm_f32be,pcm_f64le,pcm_f64be,pcm_u8,pcm_s8 \
    --enable-parser=ac3,aac,aac_latm,flac,mpegaudio,vorbis,opus,mlp,dca,tak > "$W/c-$1" 2>&1 || { tail -20 "$W/c-$1" ffbuild/config.log; exit 1; }
  grep -E "^License" "$W/c-$1"; make -j"$(nproc)" ffmpeg > "$W/m-$1" 2>&1 || { tail -30 "$W/m-$1"; exit 1; }
  mkdir -p "$G/android/app/src/main/jniLibs/$1"; cp ffmpeg "$G/android/app/src/main/jniLibs/$1/libffmpeg.so"; ls -la "$G/android/app/src/main/jniLibs/$1"; done
