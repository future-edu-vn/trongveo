# Trong Veo
Tải, gom và nghe nhạc lossless từ nhiều nguồn. Bản 0.1.1 cho Windows 10/11 64 bit.

## Cấu trúc
- `desktop/core/`: lõi tải, giải nén, thư viện, FFmpeg, Telegram, WebDAV (Node thuần, chạy test không cần giao diện)
- `desktop/main.js`: tiến trình chính Electron, phát nhạc qua `trongveo://media/`
- `ui/`: giao diện web, sẽ dùng chung cho bản Android qua `window.trongveo` (`call`, `on`)
- `bin/win/` (không có trong gói mã nguồn): `ffmpeg.exe` cùng các dll từ BtbN `win64-lgpl-shared`; `7z.exe`, `7z.dll` từ 7-Zip 25.01
- `build/`: kịch bản bộ cài NSIS

## Lệnh
`npm install` · `npm test` · `xvfb-run -a node test/ui.test.js` · `npx electron-builder --win dir` rồi `python3 build/dong-goi.py <đường dẫn makensis>`

## Viết extension
Một tệp `.js`, mở đầu bằng khai báo, xem mẫu `ui/ext/internet-archive.js`:

    /* @trongveo { "id": "ma-nguon", "name": "Tên", "version": "1.0", "about": "...", "hosts": ["api.vidu.com"] } */
    trongveo.register({ sections: [{id,name}], list(muc, trang), search(tu, trang, muc), album(id) })

`list`, `search` trả `{items:[{type:'album',id,title,artist,sub,image}], more}`; `album` trả `{title, artist, tracks:[{title,artist,dur,fmt,play:{url,name},file:{url,name}}]}`.
Mã chạy trong iframe cách ly, chỉ gọi mạng bằng `trongveo.fetch` tới các máy chủ https đã khai trong `hosts`.
