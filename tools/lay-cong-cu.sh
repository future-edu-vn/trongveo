#!/bin/bash
# Lấy FFmpeg (LGPL) và 7-Zip cho Windows vào bin/win. Chạy trên Windows (Git Bash) hoặc Linux.
set -euo pipefail; cd "$(dirname "$0")/.."; mkdir -p bin/win tam; cd tam
curl -fsSL --retry 5 -o 7z.exe https://github.com/ip7z/7zip/releases/download/25.01/7z2501-x64.exe
echo "78afa2a1c773caf3cf7edf62f857d2a8a5da55fb0fff5da416074c0d28b2b55f  7z.exe" | sha256sum -c
B=https://github.com/BtbN/FFmpeg-Builds/releases/download/latest; F=ffmpeg-master-latest-win64-lgpl-shared.zip
curl -fsSL --retry 5 -o "$F" "$B/$F"; curl -fsSL --retry 5 -o sums "$B/checksums.sha256"; grep " $F\$" sums | tr '*' ' ' | sha256sum -c
Z=$(command -v 7z || command -v 7zz); "$Z" x -y -o7z 7z.exe >/dev/null; "$Z" x -y -off "$F" >/dev/null
cp 7z/7z.exe 7z/7z.dll ../bin/win/; cp ff/*/bin/{ffmpeg.exe,av*.dll,sw*.dll} ../bin/win/; cd ..; rm -rf tam; ls -la bin/win
