"""Máy chủ thử có hỗ trợ tải từng đoạn (Range): python3 test/may-chu-doan.py <thư mục> <cổng>"""
import http.server, os, pathlib, re, sys
W = pathlib.Path(sys.argv[1])
class May(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def do_GET(self):
        f = W / os.path.basename(self.path.split("?")[0])
        if not f.is_file(): self.send_response(404); self.send_header("Content-Length", "0"); self.end_headers(); return
        n = f.stat().st_size; m = re.match(r"bytes=(\d+)-(\d*)", self.headers.get("Range", "")); x, y = (int(m[1]), min(int(m[2] or n - 1), n - 1)) if m else (0, n - 1)
        self.send_response(206 if m else 200); m and self.send_header("Content-Range", f"bytes {x}-{y}/{n}"); self.send_header("Content-Length", str(y - x + 1)); self.send_header("Content-Type", "application/octet-stream"); self.end_headers()
        try:
            with open(f, "rb") as r:
                r.seek(x); c = y - x + 1
                while c > 0: b = r.read(min(c, 1 << 16)); self.wfile.write(b); c -= len(b)
        except OSError: pass
http.server.ThreadingHTTPServer(("0.0.0.0", int(sys.argv[2])), May).serve_forever()
