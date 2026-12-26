#!/bin/bash
# Cài bản thử vào máy mô phỏng iPhone, bấm thật và chụp ảnh: bash test/ios.sh <TrongVeo.app> <thư mục nhạc mẫu> <thư mục máy chủ>
set -uo pipefail; A=$1; N=$2; W=$3; mkdir -p anh; P=vn.trongveo.app
M=$(xcrun simctl list devices available -j | python3 -c "import json,sys;d=json.load(sys.stdin)['devices'];l=[(k,x['udid'],x['name']) for k in sorted(d) for x in d[k] if 'iOS' in k and x['name'].startswith('iPhone') and 'SE' not in x['name']];print(l[-1][1]);print(l[-1],file=sys.stderr)")
xcrun simctl boot "$M"; xcrun simctl bootstatus "$M" -b >/dev/null; xcrun simctl install "$M" "$A"; H=$(xcrun simctl get_app_container "$M" $P data)/Documents; mkdir -p "$H"
for d in "$N"/*/; do case "$d" in *"Bên cầu"*|*"Mưa"*) ;; *) cp -R "${d%/}" "$H/";; esac; done; cp test/ios.js "$H/thu.js"; ls "$H"
python3 test/may-chu-doan.py "$W" 8765 & SV=$!
( xcrun simctl spawn "$M" log stream --style compact --predicate 'process == "TrongVeo" AND (eventMessage CONTAINS "TVJS" OR eventMessage CONTAINS "7z " OR eventMessage CONTAINS "CarPlay")' > anh/nhatky-may.txt 2>&1 ) & L=$!
SIMCTL_CHILD_THU=1 xcrun simctl launch "$M" $P; T=0
while [ ! -f "$H/xong.txt" ] && [ $T -lt 1500 ]; do if [ -f "$H/anh.txt" ]; then xcrun simctl io "$M" screenshot "anh/i-$(cat "$H/anh.txt").png" >/dev/null 2>&1; rm -f "$H/anh.txt"; fi; sleep 0.4; T=$((T+1)); if [ $((T%40)) = 0 ] && [[ "$(xcrun simctl spawn "$M" launchctl list 2>/dev/null)" != *$P* ]]; then echo "ứng dụng đã tắt"; break; fi; done
cat "$H/nhatky.txt"; R=$(cat "$H/xong.txt" 2>/dev/null || echo "HỎNG không chạy hết"); xcrun simctl io "$M" screenshot anh/i-9-cuoi.png >/dev/null 2>&1; ls ~/Library/Logs/DiagnosticReports 2>/dev/null | grep TrongVeo && for f in ~/Library/Logs/DiagnosticReports/TrongVeo*; do head -c 7000 "$f"; done
cmp "$W/To.wav" "$H/To.wav" && echo "✔ tệp tải về nguyên vẹn" || { echo "✖ tệp tải về nguyên vẹn"; R="HỎNG tệp tải về; $R"; }; grep TVJS anh/nhatky-may.txt | cut -c1-300 | tail -12; kill $SV $L; for f in anh/i-*.png; do sips -s format jpeg -s formatOptions 55 --resampleWidth 330 "$f" --out /tmp/x.jpg >/dev/null 2>&1; echo "ANHNHO $(basename "$f" .png) $(base64 -i /tmp/x.jpg | tr -d "\n")"; done; echo "KẾT QUẢ: $R"; case "$R" in *HỎNG*) exit 1;; esac
