#!/bin/bash
# Biên dịch FFmpeg 7.1.1 (LGPL 2.1) và 7-Zip 25.01 thành thư viện tĩnh cho iPhone và máy mô phỏng: bash tools/dung-ios-thu-vien.sh (chạy trên macOS)
set -euo pipefail; G=$(cd "$(dirname "$0")/.." && pwd); W=$(mktemp -d); N=$(sysctl -n hw.ncpu)
curl -fsSL --retry 5 https://github.com/FFmpeg/FFmpeg/archive/refs/tags/n7.1.1.tar.gz | tar xz -C "$W"; curl -fsSL --retry 5 https://github.com/ip7z/7zip/archive/refs/tags/25.01.tar.gz | tar xz -C "$W"; S=$(echo "$W"/FFmpeg-*); Z=$(echo "$W"/7zip-*)
# 7-Zip vốn là chương trình dòng lệnh: đổi tên main, cho in vào tệp do ứng dụng chọn
perl -0pi -e 's/int Z7_CDECL main\n/extern "C" FILE *tv7z_ra;\nextern "C" int tv7z_main\n/; s/g_ErrStream = &g_StdErr;/g_StdOut = CStdOutStream(tv7z_ra); g_StdErr = CStdOutStream(tv7z_ra); g_ErrStream = &g_StdErr;/' "$Z/CPP/7zip/UI/Console/MainAr.cpp"; grep -q tv7z_main "$Z/CPP/7zip/UI/Console/MainAr.cpp"
for P in iphoneos iphonesimulator; do SDK=$(xcrun --sdk $P --show-sdk-path); K=$([ $P = iphoneos ] && echo arm64 || uname -m); D=$K-apple-ios16.4$([ $P = iphoneos ] || echo -simulator); C="$(xcrun --sdk $P -f clang)"; F="-target $D -isysroot $SDK"; O="$G/ios/thu-vien/$P"; mkdir -p "$O/lib" "$W/f-$P"; cd "$W/f-$P"
  "$S/configure" --prefix="$O" --target-os=darwin --arch=$K --disable-x86asm --enable-cross-compile --cc="$C" --extra-cflags="$F" --extra-ldflags="$F" --enable-static --disable-shared --enable-pic --disable-everything --disable-autodetect --disable-programs --disable-doc --disable-debug --disable-network --disable-avdevice --disable-avfilter --disable-swscale --disable-postproc --enable-swresample \
    --enable-protocol=file --enable-encoder=flac --enable-muxer=flac --enable-demuxer=mov,wv,ape,dsf,iff,tta,tak,asf,aiff,matroska,flac,wav,mp3,caf,aac,ac3,eac3,ogg,truehd,dts \
    --enable-decoder=alac,wavpack,ape,dsd_lsbf,dsd_msbf,dsd_lsbf_planar,dsd_msbf_planar,tta,tak,ac3,eac3,aac,aac_latm,wmav1,wmav2,wmapro,wmalossless,flac,mp3,vorbis,opus,truehd,mlp,dca,pcm_s16le,pcm_s16be,pcm_s24le,pcm_s24be,pcm_s32le,pcm_s32be,pcm_f32le,pcm_f32be,pcm_f64le,pcm_f64be,pcm_u8,pcm_s8 \
    --enable-parser=ac3,aac,aac_latm,flac,mpegaudio,vorbis,opus,mlp,dca,tak > c.log 2>&1 || { tail -20 c.log ffbuild/config.log; exit 1; }
  grep -E "^License" c.log; make -j"$N" install > m.log 2>&1 || { tail -30 m.log; exit 1; }
  cd "$Z/CPP/7zip/Bundles/Alone2"; rm -rf "b-$P"; make -k -j"$N" -f makefile.gcc O="b-$P" CC="$C $F" CXX="$(xcrun --sdk $P -f clang++) $F -std=c++14" CFLAGS_WARN_WALL="-w" > "$W/z-$P.log" 2>&1 || true
  test -f "b-$P/MainAr.o" && ! grep -E "error:" "$W/z-$P.log" | grep -v "ld:\|linker" || { grep -E "error" "$W/z-$P.log" | head -20; exit 1; }; xcrun libtool -static -o "$O/lib/libtv7z.a" b-$P/*.o 2>/dev/null; ls -la "$O/lib"; done
