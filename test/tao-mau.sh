#!/bin/bash
# Tạo nhạc mẫu (âm thanh sinh bằng máy): bash test/tao-mau.sh <thư mục>
set -e; mkdir -p "$1"; cd "$1"; k=0
mk(){ # artist|album|year|sr|bits|ext|n
IFS='|' read ar al y sr b ex n <<< "$1"; mkdir -p "$ar - $al"; for i in $(seq 1 $n); do k=$((k+1)); sf=s16; [ $b = 24 ] && sf=s32; f="$ar - $al/0$i - Bài số $i.$ex"
extra=""; [ $ex = flac ] && extra="-sample_fmt $sf -bits_per_raw_sample $b"; [ $ex = wv ] && extra="-c:a wavpack"; [ $ex = m4a ] && extra="-c:a alac"
ffmpeg -v error -y -f lavfi -i "anoisesrc=d=9:r=$sr:a=0.06:c=pink:seed=$k" -f lavfi -i "sine=f=$((200+k*37)):d=9:r=$sr" -filter_complex amix $extra -metadata title="Bài số $i" -metadata artist="$ar" -metadata album="$al" -metadata date=$y -metadata track=$i "$f" </dev/null; done; }
mkdir -p "Máy thử - Thử tiếng"; i=0; for hz in 440 660 880; do i=$((i+1)); ffmpeg -v error -y -f lavfi -i "sine=f=$hz:d=14:r=44100" -af volume=3 -ac 2 -sample_fmt s16 -metadata title="Âm $hz" -metadata artist="Máy thử" -metadata album="Thử tiếng" -metadata track=$i "Máy thử - Thử tiếng/0$i - Âm $hz.flac" </dev/null; done
# mỗi định dạng một tần số riêng, để bài thử nghe được đúng bài (kể cả đuôi .m4a chứa ALAC, 24 bit, AIFF, Dolby)
D="Máy thử - Định dạng"; mkdir -p "$D"; i=0; dd() { i=$((i+1)); ffmpeg -v error -y -f lavfi -i "sine=f=$2:d=12:r=44100" -af volume=3 -ac 2 "${@:3}" -metadata title="$1" -metadata artist="Máy thử" -metadata album="Định dạng" -metadata track=$i "$D/$i.$X" </dev/null; }
X=m4a dd "Thử AAC" 500 -c:a aac -b:a 192k; X=m4a dd "Thử ALAC16" 600 -c:a alac -sample_fmt s16p; X=m4a dd "Thử ALAC24" 700 -c:a alac -sample_fmt s32p; X=mp3 dd "Thử MP3" 800 -b:a 192k; X=opus dd "Thử Opus" 900 -c:a libopus -ar 48000; X=ogg dd "Thử Vorbis" 1000 -c:a libvorbis; X=wav dd "Thử WAV24" 1100 -c:a pcm_s24le; X=m4a dd "Thử Dolby" 1200 -c:a eac3 -ar 48000 -b:a 256k -f mp4
mk "Hải Yến|Phố biển chiều đông|1998|96000|24|flac|4"; mk "Minh Quân|Đường về Trà Cổ|2004|44100|16|flac|3"; mk "Tổ khúc Bắc Luân|Bên cầu|2011|48000|24|flac|3"; mk "Lan Phương|Mưa trên mái ngói|1995|44100|16|wv|2"; mk "Quốc Bảo|Sáu dây|2016|44100|16|m4a|2"; mk "Hoàng Oanh|Lời ru đảo Vĩnh Thực|2001|44100|16|mp3|3"
cp "Minh Quân - Đường về Trà Cổ/01 - Bài số 1.flac" ban-sao.flac
# ảnh bìa nhúng trong tệp cho một album
ffmpeg -v error -y -f lavfi -i "gradients=s=640x640:c0=0x5a1f33:c1=0xe0b04a:d=1" -frames:v 1 bia.jpg; for f in "Hải Yến - Phố biển chiều đông"/*.flac; do ffmpeg -v error -y -i "$f" -i bia.jpg -map 0:a -map 1:v -c:a copy -c:v copy -disposition:v:0 attached_pic -metadata:s:v comment="Cover (front)" tam.flac </dev/null; mv tam.flac "$f"; done; rm bia.jpg
