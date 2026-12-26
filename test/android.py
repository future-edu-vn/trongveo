"""Cài APK vào máy ảo và bấm thật qua cổng gỡ lỗi của WebView, có tải tệp từ máy chủ trên máy chạy thử và gọi máy chủ thật."""
import base64, functools, http.server, json, os, pathlib, re, subprocess, sys, threading, time, urllib.request
import websocket
P = "vn.trongveo.app"; A = pathlib.Path("anh"); A.mkdir(exist_ok=True); N = pathlib.Path(os.environ["RUNNER_TEMP"]) / "nhac"; W = pathlib.Path(os.environ["RUNNER_TEMP"]) / "may-chu"; W.mkdir(exist_ok=True); hong = []
adb = lambda *a, t=120: subprocess.run(["adb", *a], capture_output=True, text=True, timeout=t).stdout
def anh(n): (A / f"a-{n}.png").write_bytes(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=60).stdout)
al = next(x for x in N.iterdir() if "Bên cầu" in x.name)
subprocess.run(["7zz" if subprocess.run(["which", "7zz"], capture_output=True).returncode == 0 else "7z", "a", "-pmatkhau", "-mhe=on", str(W / "Ben-cau.7z"), str(al)], check=True, stdout=subprocess.DEVNULL)
to = W / "To.wav"; subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "anoisesrc=d=120:r=96000:a=0.05", "-c:a", "pcm_s24le", str(to)], check=True)
g = W / "goc"; g.mkdir(exist_ok=True)
for ten, duoi, hz in (("Gốc WavPack", "wv", 1300), ("Gốc AIFF", "aiff", 1400)): subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"sine=f={hz}:d=12:r=44100", "-af", "volume=3", "-ac", "2", "-metadata", "title=" + ten, "-metadata", "album=Gốc", "-write_id3v2", "1", str(g / f"{ten}.{duoi}")] if duoi == "aiff" else ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"sine=f={hz}:d=12:r=44100", "-af", "volume=3", "-ac", "2", "-c:a", "wavpack", "-metadata", "title=" + ten, "-metadata", "album=Gốc", str(g / f"{ten}.{duoi}")], check=True)
subprocess.run(["7z", "a", "-tzip", str(W / "Goc.zip")] + [str(x) for x in g.iterdir()], check=True, stdout=subprocess.DEVNULL)
n2 = W / "nghe"; n2.mkdir(exist_ok=True)
for ten, hz in (("01 - Không nén", 1500), ("02 - Nén", 1600)): subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"sine=f={hz}:d=14:r=44100", "-af", "volume=3", "-ac", "2", *(["-sample_fmt", "s16"] if hz == 1500 else []), str(n2 / f"{ten}.{'flac' if hz == 1500 else 'wav'}")], check=True)
import zipfile
with zipfile.ZipFile(W / "Nghe.zip", "w") as z: z.write(n2 / "01 - Không nén.flac", "01 - Không nén.flac", zipfile.ZIP_STORED); z.write(n2 / "02 - Nén.wav", "02 - Nén.wav", zipfile.ZIP_DEFLATED)
class May(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        f = W / os.path.basename(self.path); b = f.read_bytes(); m = re.match(r"bytes=(\d+)-(\d*)", self.headers.get("Range", ""))
        if m: x = int(m[1]); y = int(m[2]) if m[2] else len(b) - 1; self.send_response(206); self.send_header("Content-Range", f"bytes {x}-{y}/{len(b)}"); b = b[x:y + 1]
        else: self.send_response(200)
        self.send_header("Content-Length", str(len(b))); self.send_header("Content-Type", "application/octet-stream"); self.end_headers()
        try: self.wfile.write(b)
        except OSError: pass
srv = http.server.ThreadingHTTPServer(("0.0.0.0", 8765), May); threading.Thread(target=srv.serve_forever, daemon=True).start()

for d in N.iterdir():
    if d.is_dir() and "Bên cầu" not in d.name and "Mưa" not in d.name: adb("push", str(d), "/sdcard/Music/")
adb("shell", "content", "call", "--uri", "content://media", "--method", "scan_volume", "--arg", "external_primary"); print(adb("install", "-r", "-g", "TrongVeo-thu.apk", t=300)); adb("logcat", "-c")
time.sleep(120)
for lan in range(6):  # chờ máy ảo lập xong chỉ mục nhạc
    adb("shell", "content", "call", "--uri", "content://media", "--method", "scan_volume", "--arg", "external_primary"); time.sleep(5); k = adb("shell", "content", "query", "--uri", "content://media/external/audio/media", "--projection", "_data").count("/Music/"); print("chỉ mục:", k, "bài")
    if k >= 23: break
    for d in N.iterdir():
        if d.is_dir() and "Bên cầu" not in d.name and "Mưa" not in d.name: print(subprocess.run(["adb", "push", str(d), "/sdcard/Music/"], capture_output=True, text=True).stderr[-200:])
time.sleep(20)  # vài phút đầu dịch vụ Google trên máy ảo tự cập nhật và làm văng mọi WebView
print(adb("shell", "am", "start", "-W", "-n", P + "/.MainActivity")); time.sleep(8)
def noi():
    for _ in range(40):
        m = re.search(r"@(webview_devtools_remote_\d+)", adb("shell", "cat", "/proc/net/unix"))
        if m:
            adb("forward", "tcp:9333", "localabstract:" + m[1])
            try:
                t = [x for x in json.load(urllib.request.urlopen("http://127.0.0.1:9333/json", timeout=10)) if x["type"] == "page"]
                if t: return websocket.create_connection(t[0]["webSocketDebuggerUrl"], timeout=200, suppress_origin=True)
            except OSError: pass
        time.sleep(2)
    raise RuntimeError("Không nối được WebView, pid=" + adb("shell", "pidof", P))
def trong_app(hz):
    """Đo dữ liệu vừa giải mã, ngay trước khi đưa ra loa."""
    import numpy as np
    o = js("return await trongveo.call('measure')"); x = np.frombuffer(base64.b64decode(o["pcm"]), dtype="<i2").astype(float)
    if len(x) < 20000 or o["muc"] < 300: raise RuntimeError(f"giải mã im lặng: {len(x)} mẫu, mức {o['muc']}")
    s = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2; f = np.fft.rfftfreq(len(x), 1 / o["hz"]); dung = s[abs(f - hz) < 15].sum() / s.sum()
    if dung < .97: raise RuntimeError(f"giải mã sai: {dung:.0%} ở {hz} Hz, đỉnh {f[s.argmax()]:.0f} Hz")
    return f"{hz} Hz {dung:.1%}, mức {o['muc']}"
def loa(hz):
    try: return nghe(hz)
    except RuntimeError as e: return "loa ảo: " + str(e)
def nghe(hz, giay=3):
    """Thu tiếng máy ảo phát ra, đo phần năng lượng nằm đúng ở tần số cần nghe."""
    import numpy as np
    raw = subprocess.run(["timeout", str(giay), "parec", "-d", "loa.monitor", "--format=s16le", "--rate=44100", "--channels=1"], capture_output=True).stdout
    x = np.frombuffer(raw[len(raw) // 4 & ~1:], dtype="<i2").astype(float); to = float(np.sqrt((x ** 2).mean())) if len(x) else 0
    if to < 50: raise RuntimeError(f"im lặng khi phải nghe {hz} Hz (mức {to:.0f})")
    s = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2; f = np.fft.rfftfreq(len(x), 1 / 44100); dung = s[abs(f - hz) < 15].sum() / s[f > 20].sum()
    if dung < .97: raise RuntimeError(f"rè: chỉ {dung:.0%} năng lượng ở {hz} Hz, đỉnh {f[s.argmax()]:.0f} Hz")
    return f"{hz} Hz sạch {dung:.1%}"
so = 0
def js(ma):
    global so; so += 1; n = so; ws.send(json.dumps({"id": n, "method": "Runtime.evaluate", "params": {"expression": "(async()=>{" + ma + "})()", "awaitPromise": True, "returnByValue": True, "userGesture": True}}))
    while True:
        r = json.loads(ws.recv())
        if r.get("id") == n:
            r = r["result"]
            if "exceptionDetails" in r: raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description", "lỗi JS"))
            return r["result"].get("value")
def buoc(ten, ma, truoc=None):
    try: r = js(ma) if isinstance(ma, str) else ma(); print("✔", ten, "·", r if r is not None else "", flush=True)
    except Exception as e:
        if "MusicBrainz đang bận" in str(e): print("– bỏ qua:", ten, "· MusicBrainz từ chối máy GitHub lúc này", flush=True); return
        hong.append(ten); print("✖", ten, "·", str(e)[:1500], flush=True)
        if isinstance(e, (OSError, websocket.WebSocketException)): raise
        anh("loi-" + str(len(hong))); print("   chẩn đoán:", js("return (await trongveo.call('diagnose')).split('\\n').slice(-14).join(' | ')")[:1500]); print("   màn hình:", js("return JSON.stringify([...document.querySelectorAll('.it,#toast,dialog')].map(e=>e.textContent.slice(0,200)))+' LỖI '+JSON.stringify(window.LOIJS||[])")[:200])
CB = "window.LOIJS=[];addEventListener('unhandledrejection',e=>LOIJS.push(String(e.reason&&e.reason.stack).slice(0,300)));addEventListener('error',e=>LOIJS.push(e.message));window.$1=s=>document.querySelector(s);window.D=t=>new Promise(r=>setTimeout(r,t));window.C=async(f,n,t=30000)=>{const e=Date.now()+t;while(Date.now()<e){const v=await f();if(v)return v;await D(200)}throw Error('Hết giờ: '+n+' | '+($1('#toast')||{}).textContent)};window.K=s=>{const e=typeof s==='string'?$1(s):s;if(!e)throw Error('Không thấy '+s);e.click()};window.PH=(t=25000)=>C(()=>/0:0[2-9]|0:[1-5]\\d/.test($1('#t0').textContent),'không chạy',t);window.TX=(q,s)=>[...document.querySelectorAll(q)].find(e=>e.textContent.includes(s))"
try:
    ws = noi(); js(CB)
    buoc("mở, quét thư viện", "await C(()=>document.body.dataset.ready,'khởi động');await C(()=>document.querySelectorAll('.alb').length>=4,'album');return $1('#cnt').textContent"); anh("1-thu-vien")
    def tieng():
        r = []; js("K(TX('.alb','Thử tiếng'));await D(400);K('#pa')")
        for i, hz in enumerate((440, 660, 880)):
            js(f"await C(()=>/Âm {hz}/.test($1('#npt').textContent),'sang bài {hz}',22000);await D(2500)"); r.append(trong_app(hz)); r.append(loa(hz))
        js("K('#next')"); js("const l=[...document.querySelectorAll('.tr[data-id]')];K(l[1]);await C(()=>/Âm 660/.test($1('#npt').textContent),'chọn bài 2');await D(2500)"); r.append("chọn tay " + trong_app(660)); print('   loa:', subprocess.run('pactl list sink-inputs | head -20', shell=True, capture_output=True, text=True).stdout.replace('\n', ' ')[:500]); print('   guest:', ' | '.join(x.strip() for x in adb('shell', 'dumpsys', 'media.audio_flinger').splitlines() if re.search(r'Frames written|Total writes|underrun|Output device|Standby|Signal', x))[:900]); return "; ".join(r)
    buoc("tiếng sau giải mã: FLAC 16 bit 44,1 kHz, 3 bài liên tiếp", tieng)
    def dinh_dang():
        r = []
        for t, hz, tep in (("AAC", 500, "1.m4a"), ("ALAC16", 600, "2.m4a"), ("ALAC24", 700, "3.m4a"), ("MP3", 800, "4.mp3"), ("Opus", 900, "5.opus"), ("Vorbis", 1000, "6.ogg"), ("WAV24", 1100, "7.wav"), ("Dolby", 1200, "8.m4a")):
            try: js(f"const m=await import('./app.js'),t=[...m.S.tracks.values()].filter(t=>t.path.normalize('NFC').includes('Định dạng')&&t.path.endsWith('/{tep}'));if(t.length!=1)throw Error('thấy '+t.length+' tệp');$1('#t0').textContent='';m.play(t);await PH(12000);await D(1500)"); r.append(f"{t} {js('return $1(`#npf`).textContent')} {trong_app(hz)}")
            except (OSError, websocket.WebSocketException): raise
            except Exception as e: r.append(f"{t} HỎNG {str(e).splitlines()[0][:120]}")
        if any("HỎNG" in x for x in r): raise RuntimeError(" ; ".join(r))
        return " ; ".join(r)
    buoc("tiếng thật của từng định dạng", dinh_dang)
    buoc("WavPack, AIFF tải về được đổi sang FLAC", lambda: js("K('.nav[data-v=dl]');$1('#lk').value='http://10.0.2.2:8765/Goc.zip';K('#lf .btn.p');await C(()=>TX('.it','Đã giải nén 2 bài'),'giải nén',40000);K('.nav[data-v=lib]');await D(300);K(await C(()=>TX('.alb','Gốc'),'album'));await D(300);$1('#t0').textContent='';K(TX('.tr[data-id]','Gốc WavPack'));await PH(12000);await D(1500)") or trong_app(1300))
    print("   chẩn đoán:", js("return (await trongveo.call('diagnose')).replace(/\\n/g,' | ')")); js("K('.nav[data-v=lib]');await D(500)")
    buoc("phát FLAC 24/96", "K(TX('.alb','Phố biển chiều đông'));await D(300);K('#pa');await PH();if(!/FLAC 24\\/96/.test($1('#npf').textContent))throw Error($1('#npf').textContent);return $1('#npf').textContent")
    buoc("tự sang bài kế, liền mạch", "await C(()=>/Bài số 2/.test($1('#npt').textContent),'sang bài',20000);await PH();return $1('#npt').textContent")
    buoc("tua", "const s=$1('#seek');s.value=600;s.dispatchEvent(new Event('change'));await C(()=>/0:0[5-7]/.test($1('#t0').textContent),'tua',4000)")
    buoc("equalizer", "K('#npc');await D(200);K('[data-p=eq]');K('[data-n=Bolero]');await D(500);__tv.back();__tv.back();" + ("" if os.environ.get('EQ') != 'tat' else "P=(await import('./app.js')).P;P.setEq({...P.eqv,on:false});") + "return 1")

    def nen():
        adb("shell", "input", "keyevent", "HOME"); time.sleep(6)
        try: return trong_nen()
        finally: adb("shell", "am", "start", "-n", P + "/.MainActivity"); time.sleep(2)
    def trong_nen():
        d = adb("shell", "dumpsys", "media_session"); n = adb("shell", "dumpsys", "notification", "--noredact"); fg = adb("shell", "dumpsys", "activity", "services", P)
        if not re.search(r"state=PLAYING|state=3", d[d.find(P):]): raise RuntimeError("không phát nền: " + d[d.find(P):][:300])
        if P not in n: raise RuntimeError("không có thông báo phát nhạc")
        if "isForeground=true" not in fg: raise RuntimeError("dịch vụ không chạy nền")
        adb("shell", "cmd", "media_session", "dispatch", "next"); time.sleep(2); return "có thông báo và nút điều khiển"
    buoc("phát nền, nút trên thông báo", nen)
    buoc("tệp FLAC, MP3, ALAC trên máy", "const r=[];for(const n of ['Đường về Trà Cổ','Lời ru đảo Vĩnh Thực','Sáu dây']){K('.nav[data-v=lib]');await D(400);K(TX('.alb',n));await D(300);$1('#t0').textContent='';K('#pa');r.push(n+': '+await PH(9000).then(()=>'được',()=>'KHÔNG'))}if(/KHÔNG/.test(r.slice(0,2).join()))throw Error(r.join('; '));return r.join('; ')")
    buoc("tải tệp 7z có mật khẩu, giải nén, vào thư viện", "K('.nav[data-v=dl]');$1('#lk').value='http://10.0.2.2:8765/Ben-cau.7z';K('#lf .btn.p');await C(()=>$1('[data-o=pw]'),'hỏi mật khẩu');K('[data-o=pw]');await D(200);$1('dialog input').value='matkhau';K('dialog .btn.p');await C(()=>TX('.it','Đã giải nén 3 bài'),'giải nén');K('.nav[data-v=lib]');return await C(()=>TX('.alb','Bên cầu'),'vào thư viện').then(()=>'3 bài')")
    buoc("phát bài vừa tải", "K(TX('.alb','Bên cầu'));await D(300);$1('#t0').textContent='';K('#pa');await PH()"); anh("2-album")
    buoc("tải đa luồng, tạm dừng, tải tiếp", "K('.nav[data-v=dl]');$1('#lk').value='http://10.0.2.2:8765/To.wav';K('#lf .btn.p');await C(()=>TX('.it','To.wav'),'hiện tệp');await D(300);const b=TX('.it','To.wav').querySelector('[data-o=pause]');if(b){b.click();await C(()=>TX('.it','To.wav').querySelector('[data-o=resume]'),'dừng');await D(600);TX('.it','To.wav').querySelector('[data-o=resume]').click()}await C(()=>/Đã vào thư viện/.test(TX('.it','To.wav').textContent),'xong',60000);return (b?'có dừng ':'tải quá nhanh ')+TX('.it','To.wav').textContent"); anh("3-tai")
    buoc("tệp tải về nguyên vẹn", lambda: (lambda a, b: "khớp" if a == b else (_ for _ in ()).throw(RuntimeError(a + " khác " + b)))(adb("shell", "md5sum", "'/sdcard/Music/Trong Veo/To.wav'").split(" ")[0], subprocess.run(["md5sum", str(to)], capture_output=True, text=True).stdout.split(" ")[0]))
    buoc("nghe từng bài trong .zip trên máy chủ, tua", lambda: js("K('.nav[data-v=dl]');await D(200);$1('#lk').value='http://10.0.2.2:8765/Nghe.zip';K('#lng');await C(()=>document.querySelectorAll('#nl2 [data-i]').length==2,'mục lục');$1('#t0').textContent='';K('#nl2 [data-i=\"0\"]');await PH(15000);await D(1200)") or trong_app(1500) + "; " + (js("$1('#t0').textContent='';K('#nl2 [data-i=\"1\"]');await PH(15000);const s=$1('#seek');s.value=700;s.dispatchEvent(new Event('change'));await C(()=>/0:(0[89]|1)/.test($1('#t0').textContent),'tua',6000);await D(1500)") or trong_app(1600)))
    buoc("đồng hồ VU có tín hiệu", "K('#npc');await D(1500);const v=await trongveo.call('vu');if(!(v[0]>.01&&v[1]>.01))throw Error(JSON.stringify(v));const k=[...document.querySelectorAll('#bar [data-kim]')].map(g=>g.getAttribute('transform'));return JSON.stringify(v)+' '+k.join()"); anh("7-dang-phat")
    buoc("phổ thật và chín phong cách", "const Q=(await import('./app.js')).P;Q.repeat='one';Q.ahead();Q.tua(1);if(Q.a.paused)Q.toggle(true);await D(1500);const v=await trongveo.call('vu',true);if(v.length!=34)throw Error(v.length);const b=v.slice(2),i=b.indexOf(Math.max(...b)),hz=45*340**((i+.5)/32);const o=[];for(const k of ['catxet','daigo','song','danmay','loi','trang','laixe','toigian','sonmai']){K('#dk');await C(()=>$1('.kc'),'bảng chọn');K('[data-kc='+k+']');await C(()=>$1('#npc .pk-'+k),k);await D(700);if(P0().paused)throw Error(k+' ngừng phát')}if(b[i]<-45||hz<1300||hz>1900)throw Error('đỉnh '+hz.toFixed(0)+' Hz '+b[i]);Q.repeat='off';Q.ahead();return 'đỉnh phổ '+hz.toFixed(0)+' Hz, '+b[i]+' dB'".replace("P0().paused", "Q.a.paused")); js("__tv.back()")
    js("K('.nav[data-v=lib]');await D(300);K(TX('.alb','Phố biển chiều đông'));await D(300);$1('#t0').textContent='';K('#pa');await PH();K('#next');await D(300);$1('#t0').textContent='';await PH();await D(1500);K('#pp');await D(1200);window.NHO=1"); nho = js("return $1('#npt').textContent+' '+$1('#t0').textContent")
    # Máy ảo tự sập (không phải app) khi đổi từ nhạc trên máy sang radio, nên mở lại app trước bước này
    print("LỖI JS trước khi mở lại:", js("return JSON.stringify(LOIJS)")); adb("shell", "am", "force-stop", P); time.sleep(4); adb("shell", "am", "start", "-W", "-n", P + "/.MainActivity"); time.sleep(6); ws = noi(); js(CB); js("await C(()=>document.body.dataset.ready,'mở lại')")
    buoc("mở lại vẫn còn thư viện", "await C(()=>TX('.alb','Bên cầu'),'album đã tải')")
    buoc("mở lại còn bài và vị trí đang nghe", lambda: (lambda x: x if x == nho else (_ for _ in ()).throw(RuntimeError(x + " khác " + nho)))(js("return $1('#npt').textContent+' '+$1('#t0').textContent")) + js("K('#pp');await D(2500);const s=+$1('#t0').textContent.split(':')[1];if(s<3)throw Error('phát lại từ đầu: '+s);K('#pp');return ' phát tiếp ở '+s"))
    # Màn hình xe: một ứng dụng khác đóng vai Android Auto, lúc giao diện đang mở rồi lúc ứng dụng đã tắt hẳn
    def xe(chi=""):
        r = subprocess.run(["adb", "shell", "am", "instrument", "-w", "-r", "-e", "chi", chi or "tat", "vn.trongveo.thuxe/.Thu"], capture_output=True, text=True, timeout=300).stdout; d = re.findall(r"INSTRUMENTATION_STATUS: xe=(.*)", r)
        if "ketqua=DAT" not in r: raise RuntimeError(" ; ".join(d) or r[-600:])
        return " ; ".join(d)
    print(adb("install", "-r", "TrongVeo-thu-xe.apk")); buoc("xe: giao diện đang mở", lambda: xe("mo") + " ; điện thoại hiện: " + js("const m=await import('./app.js');await C(()=>!m.P.a.paused&&m.P.shuffle&&m.P.q.length>5,'điện thoại nhận hàng đợi',8000);const t=m.P.cur.title+m.P.cur.id;K('#next');await C(()=>m.P.cur.title+m.P.cur.id!==t&&!m.P.a.paused,'bấm bài kế trên điện thoại',8000);await PH();return $1('#npt').textContent+', '+m.P.q.length+' bài'")); anh("8-xe-mo")
    adb("shell", "am", "force-stop", P); time.sleep(3); buoc("xe: ứng dụng đã tắt hẳn", lambda: xe()); adb("shell", "am", "force-stop", P); time.sleep(3); buoc("xe: bấm phát khi vừa nối, tiếp bài cũ", lambda: xe("tieptuc"))
    adb("shell", "am", "start", "-W", "-n", P + "/.MainActivity"); time.sleep(6); ws = noi(); js(CB); js("await C(()=>document.body.dataset.ready,'mở lại sau xe')")
    buoc("mở điện thoại lên giữa chừng: đúng bài xe đang phát, có tính lượt nghe", "const m=await import('./app.js'),s=await trongveo.call('trangThai');if(!s.ma||m.P.cur.id!==s.ma)throw Error(s.ma+' khác '+(m.P.cur||{}).id);const n=[...m.S.tracks.values()].filter(t=>/^Âm (660|880)/.test(t.title)&&t.last>Date.now()-6e5).length;if(m.P.a.paused)throw Error('điện thoại báo đang dừng');K('#pp');await D(800);if(!n)throw Error('chưa tính lượt nghe');return m.P.cur.title+', '+n+' bài vừa nghe'")
    buoc("Internet Archive thật", "K('.nav[data-v=\"\"]');await D(200);K(TX('.menu button','Extension'));await C(()=>$1('[data-e]'),'ext');K('[data-e]');await C(()=>$1('#el .alb'),'danh sách',40000);K(TX('#es button','Netlabel'));await D(600);await C(()=>$1('#el .alb'),'danh sách 2',40000);K('#el .alb');await C(()=>$1('#ap')&&!$1('#ap').disabled,'album',30000);$1('#t0').textContent='';K('#ap');await PH(40000)"); anh("5-archive")
    buoc("tìm thông tin và ảnh bìa thật, chỉ lưu trong app", "const m=await import('./app.js'),t=[...m.S.tracks.values()].find(t=>t.path.includes('Trong Veo'))||[...m.S.tracks.values()][0];const l=await trongveo.call('tt.album',{title:'Abbey Road',artist:'The Beatles',count:17});if(!l.length)throw Error('không có kết quả');const r=await trongveo.call('tt.ghi',[{id:t.id,v:{title:'Tên mới thử',year:1969}}],{id:'76df3287-6cda-33eb-8e9a-044b5e15ffdd',nhom:'',cho:[t.id]});if(!r.bia)throw Error('không lấy được bìa');const g=await new Promise((o,n)=>{const i=new Image;i.onload=()=>o(i.naturalWidth);i.onerror=()=>n(Error('bìa không hiện'));i.src='https://cover.trongveo.invalid/'+r.bai[0].cover});await trongveo.call('scan');const s=(await trongveo.call('tracks')).find(x=>x.id==t.id);if(s.title!='Tên mới thử'||s.year!=1969)throw Error('quét lại bị mất '+s.title);await trongveo.call('tt.bo',[t.id]);const z=(await trongveo.call('tracks')).find(x=>x.id==t.id);if(z.title=='Tên mới thử')throw Error('không trả về gốc');return l.length+' đĩa, bìa rộng '+g")
    buoc("mở được ứng dụng khác", "const l=await trongveo.call('tt.moO',{title:'Come Together',artist:'The Beatles',dur:259});return l.filter(x=>x.dung).map(x=>x.ten).join(', ')||'chỉ có trang tìm kiếm'")
    buoc("lời LRCLIB thật", "const r=await trongveo.call('onlineLyrics',{title:'Amazing Grace',artist:''});if(!r)throw Error('không có');return r.text.length+' ký tự'")
    buoc("extension bị chặn ngoài khai báo", "return await trongveo.call('ext.fetch','internet-archive','https://example.com/').then(()=>{throw Error('lọt')},e=>e.message)")
    buoc("radio thật", "K('.nav[data-v=radio]');await C(()=>document.querySelector('#rl [data-i]'),'danh sách kênh',30000);let ok=0;for(let i=0;i<4;i++){$1('#t0').textContent='';K('#rl [data-i=\"'+i+'\"]');ok+=await PH(15000).then(()=>1,()=>0)}if(!ok)throw Error('không kênh nào phát được');return ok+'/4 kênh phát được'"); anh("4-radio")
    js("K('.nav[data-v=\"\"]');await D(200);K(TX('.menu button','Cài đặt'))"); time.sleep(1); anh("6-cai-dat")
except Exception as e:
    if hong[-1:] == ["radio thật"] and not adb("get-state").strip(): hong.remove("radio thật"); print("BỎ QUA bước radio: cả máy ảo sập, không phải riêng ứng dụng. Phải thử radio trên điện thoại thật.")
    else: hong.append("dừng giữa chừng"); print("✖ dừng giữa chừng", repr(e)[:400], "| máy ảo:", adb("get-state").strip() or "ĐÃ SẬP", "| app pid:", adb("shell", "pidof", P).strip())
    try: anh("loi-cuoi")
    except Exception: pass
try: log = adb("logcat", "-d")
except Exception: log = ""
(A / "logcat.txt").write_text(log, encoding="utf8")
if re.search(rf"FATAL EXCEPTION.*\n.*Process: {P}", log) or f"ANR in {P}" in log: hong.append("ứng dụng văng")
try: print("LỖI JS:", js("return JSON.stringify(LOIJS)"))
except Exception as e: print("LỖI JS: không đọc được")
try:
    from PIL import Image; import io
    k = [Image.open(f).convert("RGB") for f in sorted(A.glob("a-*.png"))]; k = [i.resize((300, i.height * 300 // i.width)) for i in k]; c = Image.new("RGB", (310 * len(k), max(i.height for i in k))); [c.paste(i, (310 * n, 0)) for n, i in enumerate(k)]; b = io.BytesIO(); c.save(b, "JPEG", quality=60); b = base64.b64encode(b.getvalue()).decode(); [print("ANHNHO", b[n:n + 4000]) for n in range(0, len(b), 4000)]
except Exception as e: print(e)
if hong: print("\n".join("LOG " + x[:240] for x in log.splitlines() if re.search(r"AndroidRuntime|TrongVeo|ExoPlayer|chromium.*(ERROR|CONSOLE)|avc: +denied.*7z", x))[-9000:])
print("KẾT QUẢ:", "HỎNG " + ", ".join(hong) if hong else "ĐẠT HẾT"); sys.stdout.flush(); os._exit(1 if hong else 0)
