#!/bin/bash
# Tệp cho máy chủ thử: bash test/tao-may-chu.sh <thư mục nhạc mẫu> <thư mục ra>
set -e; N=$(cd "$1" && pwd); mkdir -p "$2"; cd "$2"; Z=$(command -v 7zz || command -v 7z); FF="ffmpeg -v error -y -f lavfi"
$Z a -pmatkhau -mhe=on Ben-cau.7z "$N"/*"Bên cầu" >/dev/null; $FF -i "anoisesrc=d=120:r=96000:a=0.05" -c:a pcm_s24le To.wav; mkdir -p goc nghe
$FF -i "sine=f=1300:d=12:r=44100" -af volume=3 -ac 2 -c:a wavpack -metadata title="Gốc WavPack" -metadata album="Gốc" "goc/Gốc WavPack.wv"; $FF -i "sine=f=1400:d=12:r=44100" -af volume=3 -ac 2 -metadata title="Gốc AIFF" -metadata album="Gốc" -write_id3v2 1 "goc/Gốc AIFF.aiff"; $Z a -tzip Goc.zip ./goc/* >/dev/null
$FF -i "sine=f=1500:d=14:r=44100" -af volume=3 -ac 2 -sample_fmt s16 "nghe/01 - Không nén.flac"; $FF -i "sine=f=1600:d=14:r=44100" -af volume=3 -ac 2 "nghe/02 - Nén.wav"
python3 -c "import zipfile;z=zipfile.ZipFile('Nghe.zip','w');z.write('nghe/01 - Không nén.flac','01 - Không nén.flac',0);z.write('nghe/02 - Nén.wav','02 - Nén.wav',8);z.close()"; rm -r goc nghe; ls -la
