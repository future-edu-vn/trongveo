const { app, BrowserWindow, ipcMain, protocol, dialog, shell, safeStorage, clipboard, session } = require('electron');
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process'), { Readable } = require('stream'), dns = require('dns').promises, net = require('net');
const L = require('./core/links'), { Downloader, safe } = require('./core/downloader'), A = require('./core/archive'), { Library, NATIVE, AUDIO } = require('./core/library'), Au = require('./core/audio'), { Telegram } = require('./core/telegram'), Dav = require('./core/webdav'), { TaiKhoan } = require('./core/taikhoan'), { taoThongTin } = require('./core/thongtin'), { taoNghe } = require('./core/nghexa'), { Dong } = require('./core/dong'), { banMoi } = require('./core/banmoi');
if (process.env.GOM_DATA) app.setPath('userData', process.env.GOM_DATA); else { const n = path.join(app.getPath('appData'), 'TrongVeo'), cu = path.join(app.getPath('appData'), 'GomNhac'); if (!fs.existsSync(n) && fs.existsSync(cu)) try { fs.renameSync(cu, n); } catch {} app.setPath('userData', n); } // bản 0.1.0 dùng tên Gom Nhạc
if (!app.requestSingleInstanceLock()) app.quit();
protocol.registerSchemesAsPrivileged([{ scheme: 'trongveo', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);

const DATA = app.getPath('userData'), UI = path.join(__dirname, '../ui'), WIN = process.platform === 'win32', BIN = app.isPackaged ? path.join(process.resourcesPath, 'bin') : path.join(__dirname, '../bin', WIN ? 'win' : 'linux');
const FF = path.join(BIN, WIN ? 'ffmpeg.exe' : 'ffmpeg'), SZ = path.join(BIN, WIN ? '7z.exe' : '7z'), TMP = path.join(DATA, 'tam'), EXT = path.join(DATA, 'extension');
fs.rmSync(TMP, { recursive: true, force: true }); for (const d of [TMP, EXT]) fs.mkdirSync(d, { recursive: true });
let win, S = { dir: path.join(app.getPath('music'), 'Trong Veo'), threads: 8, parallel: 2, autoExtract: true, trashArchive: false, theme: 'sonmai', sources: [], favRadio: [], extOff: [] }, X = {};
const SF = path.join(DATA, 'cai-dat.json'), XF = path.join(DATA, 'bi-mat.bin');
try { Object.assign(S, JSON.parse(fs.readFileSync(SF, 'utf8'))); } catch {}
const saveS = () => { fs.writeFileSync(SF + '.tmp', JSON.stringify(S)); fs.renameSync(SF + '.tmp', SF); };
// Mật khẩu và phiên Telegram được hệ điều hành mã hóa; không mã hóa được thì chỉ giữ trong bộ nhớ
const loadX = () => { try { X = JSON.parse(safeStorage.decryptString(fs.readFileSync(XF))); } catch {} }, saveX = () => { if (safeStorage.isEncryptionAvailable()) fs.writeFileSync(XF, safeStorage.encryptString(JSON.stringify(X))); };
const emit = (n, d) => { if (win && !win.isDestroyed()) win.webContents.send('gom', n, d); };

const lib = new Library(DATA, FF); if (!lib.d.folders.length) lib.d.folders = [S.dir];
const tg = new Telegram({ load: () => X.tg || {}, store: v => { X.tg = { ...X.tg, ...v }; saveX(); }, emit });
const dl = new Downloader({ dir: S.dir, state: path.join(DATA, 'tai-ve.json'), threads: S.threads, parallel: S.parallel, tg });
dl.on('job', j => emit('job', j)); dl.on('gone', id => emit('job-gone', id)); dl.on('done', j => after(j).catch(e => { j.note = e.message; dl.touch(j); }));

/* ---------- Tài khoản, thông tin bài hát ---------- */
const TKF = path.join(DATA, 'dong-bo.json'), docJ = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const tk = new TaiKhoan({ fetch: (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(30000) }), cfg: process.env.TV_MAY_CHU ? JSON.parse(process.env.TV_MAY_CHU) : require('./core/may-chu'), doc: () => docJ(TKF), luu: d => { try { fs.writeFileSync(TKF + '.tmp', JSON.stringify(d)); fs.renameSync(TKF + '.tmp', TKF); } catch (e) { console.error(e.message); } }, docKin: () => X.tk, luuKin: v => { X.tk = v || undefined; saveX(); }, bao: emit,
  app: { bai: () => lib.all(), ds: () => lib.d.playlists, datDs(l) { lib.d.playlists = l; lib.save(); }, datBai(l) { for (const { id, ...v } of l) if (lib.d.tracks[id]) Object.assign(lib.d.tracks[id], v); lib.save(); }, cai: () => S, datCai(v) { Object.assign(S, v); saveS(); } } });
const gia = u => process.env.TV_GIA ? u.replace(/^https:\/\//, process.env.TV_GIA + '/') : u; // chỉ dùng khi thử
const tt = taoThongTin({ ban: app.getVersion(), fetch: (u, o) => fetch(gia(u), { ...o, signal: AbortSignal.timeout(30000) }), anh: async u => { const r = await fetch(gia(u), { headers: { 'user-agent': 'TrongVeo/' + app.getVersion() }, signal: AbortSignal.timeout(40000) }); if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) return null; return Buffer.from(await r.arrayBuffer()).toString('base64'); } });

const dong = new Dong(TMP), xa = taoNghe({ fetch: (...a) => fetch(...a), nguon: tu => api.sources.file(...tu), async lay(u, o) { const r = await fetch(u, { ...o, signal: AbortSignal.timeout(40000) }); if (r.status === 200 && o.headers.range) { const b = (r.headers.get('content-type') || '').startsWith('text/html') ? Buffer.from(await r.arrayBuffer()) : (r.body.cancel().catch(() => {}), Buffer.alloc(0)); return { status: 200, headers: Object.fromEntries(r.headers), buf: b, url: r.url }; } return { status: r.status, headers: Object.fromEntries(r.headers), buf: Buffer.from(await r.arrayBuffer()), url: r.url }; } });
const PF = path.join(DATA, 'phien.json');

/* ---------- Sau khi tải xong: giải nén, đưa vào thư viện ---------- */
let scanning = null; const scan = dirs => scanning = (scanning || Promise.resolve()).then(() => lib.scan(dirs, (n, t) => emit('scan', { n, t }))).then(r => { tk.ap(); emit('library', r); return r; }).catch(e => { console.error(e); return { total: 0, added: 0, gone: 0 }; });
async function after(j) {
  if (S.autoExtract && (A.isArchive(j.name) || A.isPart(j.name))) {
    const v = A.volume(j.name); let main = j;
    if (v) { const same = dl.jobs.filter(o => o.dir === j.dir && o.name && (A.volume(o.name) || {}).base === v.base); if (same.some(o => o.status !== 'done')) { j.note = 'Chờ đủ các phần rồi giải nén'; return dl.touch(j); } main = same.find(o => A.volume(o.name).first) || null; if (!main) { j.note = 'Thiếu phần đầu của bộ tệp nén'; return dl.touch(j); } for (const o of same) if (o !== main) { o.note = 'Đã gộp vào phần đầu'; dl.touch(o); } }
    await unpack(main);
  }
  await scan(lib.d.folders.filter(d => (j.dir + path.sep).startsWith(d + path.sep)));
}
async function unpack(j, pw) {
  j.status = 'extract'; j.note = null; j.needPw = false; dl.touch(j); const out = path.join(j.dir, safe(j.name.replace(/(\.part0*1)?\.(zip|rar|7z|tar|tgz|iso)(\.\w+)?$/i, '')));
  try { const r = await A.extract(SZ, j.path, out, [pw, ...(X.passwords || [])], p => { j.pct = p; emit('job', dl.view(j)); });
    if (r.password) { X.passwords = [r.password, ...(X.passwords || []).filter(p => p !== r.password)].slice(0, 30); saveX(); }
    j.status = 'done'; j.extracted = out; const n = A.listAll(out).filter(f => AUDIO.test(f)).length; j.note = n ? `Đã giải nén ${n} bài` : 'Đã giải nén, không có tệp nhạc';
    if (S.trashArchive) { const v = A.volume(j.name); for (const f of fs.readdirSync(j.dir)) if (f === j.name || v && (A.volume(f) || {}).base === v.base) await shell.trashItem(path.join(j.dir, f)).catch(() => {}); }
  } catch (e) { j.status = 'done'; j.needPw = e.code === 'PASSWORD'; j.note = j.needPw ? (pw ? 'Mật khẩu chưa đúng' : 'Tệp nén có mật khẩu') : e.message; }
  dl.touch(j);
}

/* ---------- Phát nhạc: trongveo://media/... ---------- */
const tokens = new Map(), H = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
const token = o => { const k = crypto.randomBytes(12).toString('hex'); tokens.set(k, o); if (tokens.size > 600) tokens.delete(tokens.keys().next().value); return 'trongveo://media/r/' + k; };
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', svg: 'image/svg+xml', png: 'image/png', flac: 'audio/flac', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', m4b: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg' };
function range(req, size) { const m = (req.headers.get('range') || '').match(/bytes=(\d*)-(\d*)/); if (!m) return null; let a = m[1] ? +m[1] : Math.max(0, size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1; return a > b ? null : { a, b }; }
function serve(req, file) {
  let st; try { st = fs.statSync(file); } catch { return new Response('', { status: 404, headers: H }); } const r = range(req, st.size), type = MIME[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream', { a, b } = r || { a: 0, b: st.size - 1 };
  return new Response(st.size ? Readable.toWeb(fs.createReadStream(file, { start: a, end: b })) : '', { status: r ? 206 : 200, headers: { ...H, 'content-type': type, 'accept-ranges': 'bytes', 'content-length': String(b - a + 1), ...(r ? { 'content-range': `bytes ${a}-${b}/${st.size}` } : {}) } });
}
const conv = new Map(); async function playable(t) { // ALAC, WavPack, APE, DSD, AIFF… → FLAC tạm, vẫn không mất dữ liệu (trừ DSD)
  if (NATIVE.has(t.ext) || t.fmt === 'AAC' || t.fmt === 'WAV' && t.bits <= 32) return t.path; const out = path.join(TMP, t.id + '.flac');
  if (!conv.has(t.id)) { conv.set(t.id, Au.toFlac(FF, t.path, out, t.sr).catch(e => { conv.delete(t.id); throw e; })); if (conv.size > 30) { const k = conv.keys().next().value; conv.delete(k); fs.rm(path.join(TMP, k + '.flac'), { force: true }, () => {}); } } await conv.get(t.id); return out;
}
function icy(body, every, onTitle) { let left = every, need = 0, meta = [], last = ''; // tách tên bài khỏi luồng radio
  return body.pipeThrough(new TransformStream({ transform(c, ctl) { let p = 0; while (p < c.length) { if (need) { const k = Math.min(need, c.length - p); meta.push(c.slice(p, p + k)); p += k; if (!(need -= k)) { const s = Buffer.concat(meta).toString('utf8').match(/StreamTitle='(.*?)';/); meta = []; left = every; if (s && s[1] !== last) onTitle(last = s[1]); } } else if (!left) { need = c[p++] * 16; if (!need) left = every; } else { const k = Math.min(left, c.length - p); ctl.enqueue(c.slice(p, p + k)); p += k; left -= k; } } } }));
}
function viaFfmpeg(url, signal) { const p = spawn(FF, ['-hide_banner', '-nostdin', '-v', 'error', '-protocol_whitelist', 'http,https,tcp,tls,crypto,hls', '-user_agent', 'TrongVeo/1.0', '-i', url, '-vn', '-c:a', 'libmp3lame', '-b:a', '256k', '-f', 'mp3', '-'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); signal.addEventListener('abort', () => p.kill()); p.on('error', () => {}); const s = Readable.toWeb(p.stdout); return new Response(s, { headers: { ...H, 'content-type': 'audio/mpeg' } }); }
async function remote(req, k) {
  const o = tokens.get(k); if (!o) return new Response('', { status: 404, headers: H });
  if (o.tg) { const r = range(req, o.size) || { a: 0, b: o.size - 1 }, ac = new AbortController(), pos = r.a - r.a % 4096; let skip = r.a - pos, left = r.b - r.a + 1; req.signal.addEventListener('abort', () => ac.abort());
    const it = (async function* () { for await (let c of tg.chunks(o.tg, pos, ac.signal)) { if (skip) { c = c.subarray(skip); skip = 0; } if (c.length > left) c = c.subarray(0, left); left -= c.length; yield c; if (!left) return; } })();
    return new Response(Readable.toWeb(Readable.from(it, { objectMode: false })), { status: 206, headers: { ...H, 'content-type': o.type || 'application/octet-stream', 'accept-ranges': 'bytes', 'content-length': String(left), 'content-range': `bytes ${r.a}-${r.b}/${o.size}` } }); }
  if (o.xa && !o.lien) { const n = o.z ? o.z.u : o.size, r = range(req, n), { a, b } = r || { a: 0, b: n - 1 }, s = await dong.mo(o, r, req.signal); return new Response(Readable.toWeb(Readable.from(s, { objectMode: false }).on('error', e => console.error('nghe từ xa:', e.message))), { status: r ? 206 : 200, headers: { ...H, 'content-type': MIME[path.extname(o.name).slice(1).toLowerCase()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'content-length': String(b - a + 1), ...(r ? { 'content-range': `bytes ${a}-${b}/${n}` } : {}) } }); }
  if (o.radio && /\.m3u8(\?|$)/i.test(o.url)) return viaFfmpeg(o.url, req.signal);
  const h = { 'user-agent': o.radio ? 'TrongVeo/1.0' : L.UA, ...(o.headers || {}) }; if (o.radio) h['icy-metadata'] = '1'; else if (req.headers.get('range')) h.range = req.headers.get('range');
  let r; try { r = o.ext ? await extGet(o.ext, o.url, { headers: h, signal: req.signal }) : await fetch(o.url, { headers: h, signal: req.signal }); } catch (e) { if (o.radio && !req.signal.aborted) return viaFfmpeg(o.url, req.signal); return new Response('', { status: 502, headers: H }); }
  const type = r.headers.get('content-type') || ''; if (o.radio && /mpegurl|video\/mp2t/i.test(type)) { r.body && r.body.cancel().catch(() => {}); return viaFfmpeg(o.url, req.signal); }
  if (!r.ok || /text\/html/.test(type)) return new Response('', { status: r.ok ? 415 : r.status, headers: H });
  const out = { ...H, 'content-type': type.startsWith('audio/') || !o.name ? type : MIME[path.extname(o.name).slice(1).toLowerCase()] || type }; for (const n of ['content-length', 'content-range', 'accept-ranges']) if (r.headers.get(n) && !(o.radio)) out[n] = r.headers.get(n);
  const mi = +r.headers.get('icy-metaint'); return new Response(o.radio && mi ? icy(r.body, mi, t => emit('icy', t)) : r.body, { status: r.status, headers: out });
}
async function handler(req) {
  const u = new URL(req.url), p = decodeURIComponent(u.pathname).slice(1);
  try {
    if (u.host === 'app' || u.host === 'ext') { const f = path.join(UI, p || 'index.html'); if (!f.startsWith(UI + path.sep)) return new Response('', { status: 403 }); return serve(req, f); }
    if (u.host === 'cover') { if (!/^[0-9a-f]{20}$/.test(p)) return new Response('', { status: 404 }); const f = path.join(lib.covers, p); return fs.existsSync(f) ? new Response(fs.readFileSync(f), { headers: { ...H, 'cache-control': 'max-age=31536000' } }) : new Response('', { status: 404 }); }
    if (u.host === 'media') { const [k, id] = p.split('/'); if (k === 'r') return remote(req, id); const t = lib.d.tracks[id]; if (!t) return new Response('', { status: 404, headers: H }); return serve(req, await playable(t)); }
    if (u.host === 'tg') { const [chat, msg] = p.split('/'), b = await tg.image({ chat, msg: +msg }); return new Response(b, { headers: { ...H, 'cache-control': 'max-age=86400' } }); }
  } catch (e) { console.error(e); return new Response('', { status: 500, headers: H }); } return new Response('', { status: 404 });
}

/* ---------- Extension: mã chạy trong khung cách ly, chỉ được gọi các máy chủ đã khai ---------- */
function manifest(src) { const m = src.match(/\/\*\s*@trongveo([\s\S]*?)\*\//); if (!m) throw Error('Tệp này không phải extension Trong Veo.'); let j; try { j = JSON.parse(m[1]); } catch { throw Error('Phần khai báo của extension bị lỗi.'); }
  if (!/^[a-z0-9-]{2,40}$/.test(j.id || '') || !j.name || !Array.isArray(j.hosts) || !j.hosts.length || !j.hosts.every(h => /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h))) throw Error('Extension phải khai đủ id, name và hosts.'); return { id: j.id, name: String(j.name).slice(0, 60), version: String(j.version || '1'), about: String(j.about || '').slice(0, 300), hosts: j.hosts }; }
function exts() { const o = new Map(); for (const [d, builtin] of [[path.join(UI, 'ext'), true], [EXT, false]]) for (const f of fs.readdirSync(d)) if (f.endsWith('.js')) try { const src = fs.readFileSync(path.join(d, f), 'utf8'), m = manifest(src); if (!o.has(m.id)) o.set(m.id, { ...m, builtin, file: path.join(d, f), off: S.extOff.includes(m.id) }); } catch (e) { console.error(f, e.message); } return o; }
const okHost = (hs, h) => hs.some(x => x.startsWith('*.') ? h === x.slice(2) || h.endsWith(x.slice(1)) : h === x);
const priv = ip => net.isIP(ip) === 6 ? /^(::1?$|f[cd]|fe[89ab]|::ffff:)/i.test(ip) : /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(ip);
async function extGet(id, url, o = {}) { const e = exts().get(id); if (!e || e.off) throw Error('Extension đang tắt.');
  for (let i = 0; i < 6; i++) { const u = new URL(url); if (u.protocol !== 'https:' || !okHost(e.hosts, u.hostname)) throw Error(`Extension chưa khai báo máy chủ ${u.hostname}.`); if ((await dns.lookup(u.hostname, { all: true })).some(a => priv(a.address))) throw Error('Extension không được truy cập mạng nội bộ.');
    const r = await fetch(u, { ...o, redirect: 'manual' }); if (![301, 302, 303, 307, 308].includes(r.status)) return r; r.body && r.body.cancel().catch(() => {}); url = new URL(r.headers.get('location'), u).href; } throw Error('Máy chủ chuyển hướng quá nhiều lần.'); }

/* ---------- Radio Browser ---------- */
let rb = null; async function radio(p) { const hosts = rb ? [rb] : []; if (!rb) try { hosts.push(...(await dns.resolveSrv('_api._tcp.radio-browser.info')).map(r => r.name).sort(() => Math.random() - .5)); } catch {} hosts.push('de1.api.radio-browser.info', 'fi1.api.radio-browser.info', 'all.api.radio-browser.info');
  let e; for (const h of [...new Set(hosts)]) try { const r = await fetch(`https://${h}/json/${p}`, { headers: { 'user-agent': 'TrongVeo/1.0' }, signal: AbortSignal.timeout(12000) }); if (!r.ok) throw Error(r.status); rb = h; return r.json(); } catch (x) { e = x; rb = null; } throw Error('Không kết nối được danh bạ radio. Hãy kiểm tra mạng.'); }

/* ---------- Các lệnh giao diện gọi ---------- */
const tracksOf = ids => ids.map(i => lib.d.tracks[i]).filter(Boolean); let conAbort = null;
const api = {
  boot: () => ({ settings: S, folders: lib.d.folders, tracks: lib.all(), playlists: lib.d.playlists, jobs: dl.list(), exts: [...exts().values()], phien: docJ(PF), version: app.getVersion(), passwords: (X.passwords || []).length, secure: safeStorage.isEncryptionAvailable() }),
  tracks: () => lib.all(), clip: () => clipboard.readText().slice(0, 20000),
  set(v) { const ok = ['threads', 'parallel', 'autoExtract', 'trashArchive', 'theme', 'favRadio', 'extOff', 'eq', 'volume', 'autoLyrics', 'recentRadio', 'lichSu', 'em', 'dia', 'kieu', 'vu', 'baoMoi', 'lucHoi', 'boQua']; for (const k of ok) if (k in v) S[k] = v[k]; tk.caiDat(v); dl.threads = Math.max(1, Math.min(32, +S.threads || 8)); dl.parallel = Math.max(1, Math.min(6, +S.parallel || 2)); dl.pump(); saveS(); return S; },
  async pickDir(what) { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] }); if (r.canceled) return null; const d = r.filePaths[0]; if (what === 'download') { S.dir = dl.dir = d; saveS(); lib.addFolder(d); scan([d]); } if (what === 'library') { lib.addFolder(d); scan([d]); } return { dir: d, settings: S, folders: lib.d.folders }; },
  addFolderPath(d) { if (!fs.statSync(d).isDirectory()) throw Error('Không phải thư mục.'); lib.addFolder(d); scan([path.resolve(d)]); return lib.d.folders; },
  dropFolder(d) { lib.removeFolder(d); emit('library', {}); return lib.d.folders; }, scan: () => scan(),
  resolve: async (link, password) => { const r = await L.resolve(link, { password }); return { ...r, link, kind: L.kind(link) }; },
  download: (r, picks) => { const l = picks ? picks.map(i => r.files[i]) : r.files, sub = r.title && (l.length > 1 || r.kind === 'transferit') ? r.title : ''; return l.map(f => dl.add(f, { sub, source: r.kind })); },
  job(op, id, arg) { if (op === 'pause') dl.pause(id); if (op === 'resume') dl.resume(id); if (op === 'remove') return dl.remove(id); const j = dl.get(id); if (op === 'unpack' && j && j.path) return unpack(j, arg).then(() => scan([S.dir])); if (op === 'show' && j) shell.showItemInFolder(j.extracted || j.path || j.dir); if (op === 'clear') { dl.jobs = dl.jobs.filter(x => x.status !== 'done' || x.needPw); dl.save(); return dl.list(); } },
  played(id) { const t = lib.d.tracks[id]; if (t) { t.plays++; t.last = Date.now(); lib.save(); tk.nghe(t); } }, like(id, v) { const t = lib.d.tracks[id]; if (t) { t.liked = v; lib.save(); tk.thich(t, v); } },
  show(id) { const t = lib.d.tracks[id]; if (t) shell.showItemInFolder(t.path); }, tag: (ids, v) => ids.map(i => lib.tag(i, v)), lyrics: id => lib.lyrics(id), dupes: () => lib.dupes(),
  saveLrc(id, text) { const t = lib.d.tracks[id]; if (t) fs.writeFileSync(t.path.replace(/\.[^.]+$/, '.lrc'), text); },
  async onlineLyrics(q) { const h = { 'user-agent': 'TrongVeo/1.0' }, u = new URLSearchParams({ track_name: q.title, artist_name: q.artist || '', ...(q.album ? { album_name: q.album } : {}), ...(q.dur ? { duration: Math.round(q.dur) } : {}) }); let r = await fetch('https://lrclib.net/api/get?' + u, { headers: h, signal: AbortSignal.timeout(15000) }), d; if (r.ok) d = await r.json(); else { r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams({ track_name: q.title, ...(q.artist ? { artist_name: q.artist } : {}) }), { headers: h, signal: AbortSignal.timeout(15000) }); d = r.ok ? (await r.json()).find(x => !q.dur || Math.abs(x.duration - q.dur) < 4) : null; } return d && (d.syncedLyrics || d.plainLyrics) ? { text: d.syncedLyrics || d.plainLyrics, from: 'LRCLIB' } : null; },
  async trash(ids) { const bad = []; for (const t of tracksOf(ids)) try { await shell.trashItem(t.path); delete lib.d.tracks[t.id]; } catch { bad.push(t.title); } lib.save(); return bad; },
  async pickImage() { const r = await dialog.showOpenDialog(win, { filters: [{ name: 'Ảnh', extensions: ['jpg', 'jpeg', 'png'] }] }); if (r.canceled) return null; if (fs.statSync(r.filePaths[0]).size > 15e6) throw Error('Ảnh lớn hơn 15 MB.'); return fs.readFileSync(r.filePaths[0]).toString('base64'); },
  playlists(l) { lib.d.playlists = l; lib.save(); tk.dsPhat(l); }, smart: p => lib.smart(p).map(t => t.id),
  formats: () => Object.fromEntries(Object.entries(Au.FORMATS).map(([k, v]) => [k, v.lossy || null])),
  async convert(ids, o) { conAbort = new AbortController(); const l = tracksOf(ids), dest = o.dest || path.join(S.dir, 'Đã chuyển đổi'), res = []; let i = 0, n = 0; const w = async () => { while (i < l.length && !conAbort.signal.aborted) { const t = l[i++]; try { const f = await Au.convert(FF, t, { ...o, dest }, { signal: conAbort.signal, onTime: s => emit('convert', { id: t.id, p: t.dur ? s / t.dur : 0, n, all: l.length }) }); const nt = lib.read(f, fs.statSync(f)); if (t.cover && !(nt.cover)) try { lib.d.tracks[nt.id] = nt; lib.tag(nt.id, { coverData: fs.readFileSync(path.join(lib.covers, t.cover)).toString('base64') }); } catch {} if (!lib.d.folders.some(d => f.startsWith(d + path.sep))) delete lib.d.tracks[nt.id]; else lib.d.tracks[nt.id] = lib.d.tracks[nt.id] || nt; n++; res.push({ id: t.id, ok: true }); } catch (e) { res.push({ id: t.id, ok: false, e: e.message }); } emit('convert', { id: t.id, p: 1, n, all: l.length }); } }; await Promise.all([w(), w()]); lib.save(); emit('library', {}); return { dest, res }; },
  stopConvert: () => conAbort && conAbort.abort(), openDir: d => { if (fs.existsSync(d) && fs.statSync(d).isDirectory()) shell.openPath(d); }, spectrum: id => Au.spectrum(FF, lib.d.tracks[id]),
  radio: { countries: () => radio('countries?hidebroken=true'), search: q => radio('stations/search?' + new URLSearchParams({ hidebroken: 'true', order: 'clickcount', reverse: 'true', limit: '100', ...q })) },
  radioPlay(s) { if (!/^https?:/.test(s.url)) throw Error('Địa chỉ kênh không hợp lệ.'); radio('url/' + encodeURIComponent(s.uuid)).catch(() => {}); return token({ url: s.url, radio: true }); },
  sources: { list: () => S.sources.map(({ id, name, type, url }) => ({ id, name, type, url })), add(s) { const o = { id: crypto.randomUUID(), name: s.name, type: s.type, url: s.url }; if (s.type === 'drive' && !L.driveId(s.url).folder) throw Error('Cần link thư mục Google Drive.'); if (s.user) { X.dav = { ...X.dav, [o.id]: { user: s.user, pass: s.pass } }; saveX(); } S.sources.push(o); saveS(); tk.caiDat({ sources: S.sources }); return o.id; }, login(id, user, pass) { X.dav = { ...X.dav, [id]: { user, pass } }; saveX(); }, drop(id) { S.sources = S.sources.filter(s => s.id !== id); if (X.dav) delete X.dav[id]; saveS(); saveX(); tk.caiDat({ sources: S.sources }); },
    async browse(id, at) { const s = S.sources.find(x => x.id === id); if (s.type === 'drive') { const r = await L.driveFolder(at || L.driveId(s.url).folder, fetch); return r.items.filter(i => !i.native).map(i => ({ name: i.name, dir: !!i.folder, at: i.folder || i.file })); } return (await Dav.list({ ...s, ...(X.dav || {})[id] }, at)).map(e => ({ name: e.name, dir: e.dir, at: e.url, size: e.size })); },
    file(id, f) { const s = S.sources.find(x => x.id === id); return s.type === 'drive' ? { url: L.driveUrl(f.at), name: f.name } : { url: f.at, name: f.name, headers: Dav.auth((X.dav || {})[id] || {}) }; },
    play(id, f) { return token(api.sources.file(id, f)); }, get(id, fs2, sub) { return fs2.map(f => dl.add(api.sources.file(id, f), { sub, source: 'cloud' })); } },
  tg: { status: () => tg.status(), setApi(id, hash) { if (!/^\d+$/.test(id) || !/^[0-9a-f]{32}$/i.test(hash)) throw Error('API ID là dãy số, API hash gồm 32 ký tự.'); X.tg = { apiId: id, apiHash: hash }; saveX(); tg.c = null; return tg.status(); }, login: () => tg.login(), password: p => tg.password(p), logout: () => tg.logout(), dialogs: () => tg.dialogs(), open: l => tg.open(l), topics: i => tg.topics(i), albums: (c, o) => tg.albums(c, o),
    play: f => token({ tg: { chat: f.chat, msg: f.msg }, size: f.size, type: MIME[path.extname(f.name).slice(1).toLowerCase()] }),
    async get(a) { const dir = safe(a.title); if (a.cover) try { const d = path.join(S.dir, dir); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'cover.jpg'), await tg.image(a.cover)); } catch {} return a.files.map(f => dl.add({ tg: { chat: f.chat, msg: f.msg }, name: f.name, size: f.size }, { sub: dir, source: 'telegram' })); } },
  ext: { list: () => [...exts().values()], source: id => fs.readFileSync(exts().get(id).file, 'utf8'), async pick(url) { let src; if (url) { if (!/^https:/.test(url)) throw Error('Chỉ nhận link https.'); src = await (await fetch(url)).text(); } else { const r = await dialog.showOpenDialog(win, { filters: [{ name: 'Extension', extensions: ['js'] }] }); if (r.canceled) return null; src = fs.readFileSync(r.filePaths[0], 'utf8'); } if (src.length > 1e6) throw Error('Extension quá lớn.'); return { ...manifest(src), src }; },
    add(src) { const m = manifest(src); if ((exts().get(m.id) || {}).builtin) throw Error('Trùng mã với extension có sẵn.'); fs.writeFileSync(path.join(EXT, m.id + '.js'), src); return [...exts().values()]; }, drop(id) { const e = exts().get(id); if (e && !e.builtin) fs.rmSync(e.file); return [...exts().values()]; },
    async fetch(id, url, o = {}) { const r = await extGet(id, url, { method: o.method === 'POST' ? 'POST' : 'GET', headers: { ...(o.headers || {}), 'user-agent': 'TrongVeo/1.0' }, body: o.body, signal: AbortSignal.timeout(20000) }); const t = await r.text(); if (t.length > 8e6) throw Error('Máy chủ trả về quá nhiều dữ liệu.'); return { status: r.status, body: t }; },
    play: (id, s) => { const e = exts().get(id); if (!okHost(e.hosts, new URL(s.url).hostname)) throw Error('Extension trả về máy chủ chưa khai báo.'); return token({ url: s.url, name: s.name, ext: id }); }, get: (id, l, sub) => { const e = exts().get(id); return l.map(f => { if (!/^https:/.test(f.url) || !okHost(e.hosts, new URL(f.url).hostname)) throw Error('Extension trả về máy chủ chưa khai báo.'); return dl.add({ url: f.url, name: f.name }, { sub, source: e.name }); }); } },
  phien: { ghi(v) { try { fs.writeFileSync(PF + '.tmp', JSON.stringify(v)); fs.renameSync(PF + '.tmp', PF); } catch (e) { console.error(e.message); } } }, nghe: { mo: (l, p) => xa.mo(l, p), zip: m => xa.zip(m), phat: async m => token(await xa.phat(m)) }, banMoi: () => banMoi(app.getVersion(), (u, o) => fetch(gia(u), { ...o, signal: AbortSignal.timeout(15000) })),
  tk: { trangThai: () => tk.trangThai(), dangNhap: (e, m, c) => tk.dangNhap(e, m, c), dangKy: (e, m, c) => tk.dangKy(e, m, c), quen: e => tk.quen(e), dongBo: async () => { await tk.dongBo(); return tk.trangThai(); }, hoTen: () => tk.hoTen(), guiXacMinh: () => tk.guiXacMinh(), doiMatKhau: (a, b) => tk.doiMatKhau(a, b), dangXuat: x => tk.dangXuat(x), xoaTaiKhoan: m => tk.xoaTaiKhoan(m), thucDay: () => tk.thucDay() },
  tt: { album: q => tt.album(q), dia: (id, l) => tt.dia(id, l), bai: q => tt.bai(q), timO: q => tt.timO(q), moO: q => tt.moO(q), coBia: id => !!(lib.d.tracks[id] || {}).cover, async ghi(l, bia) { const b = bia ? await tt.bia(bia.id, bia.nhom) : null, bai = [], loi = []; for (const { id, v } of l) try { bai.push(lib.tag(id, b && bia.cho.includes(id) ? { ...v, coverData: b } : v)); } catch (e) { loi.push(e.message); } tk.gop(); return { bai, loi, bia: !!b }; } },
  external: u => { if (/^https:\/\//.test(u)) shell.openExternal(u); }, qr: t => require('qrcode').toDataURL(t, { margin: 2, width: 280 }),
  forgetPasswords() { X.passwords = []; saveX(); },
  mini(on) { if (on) { api._b = win.getBounds(); if (win.isMaximized()) win.unmaximize(); win.setMinimumSize(300, 120); win.setSize(380, 148); win.setAlwaysOnTop(true); } else { win.setAlwaysOnTop(false); win.setMinimumSize(880, 600); win.setBounds(api._b || { width: 1240, height: 800 }); } },
};
ipcMain.handle('gom', async (e, m, a) => { if (!e.senderFrame || e.senderFrame !== win.webContents.mainFrame) return { ok: false, e: 'Từ chối' }; let f = api, me = api; for (const k of m.split('.')) { if (!Object.hasOwn(f, k)) return { ok: false, e: 'Không có lệnh ' + m }; me = f; f = f[k]; } try { return { ok: true, v: await f.apply(me, a) }; } catch (x) { return { ok: false, e: x.cause && x.cause.code || /ENOTFOUND|EAI_AGAIN|ETIMEDOUT/.test(x.code) || x.name === 'TimeoutError' ? 'Không kết nối được máy chủ. Hãy kiểm tra mạng.' : x.message, code: x.code }; } });

app.whenReady().then(() => {
  loadX(); protocol.handle('trongveo', handler); fs.mkdirSync(S.dir, { recursive: true });
  win = new BrowserWindow({ width: 1240, height: 800, minWidth: 880, minHeight: 600, show: false, backgroundColor: '#17100e', title: 'Trong Veo', icon: path.join(UI, 'icon.png'), autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, webviewTag: true, backgroundThrottling: false } });
  win.once('ready-to-show', () => win.show()); win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', (e, u) => { if (!u.startsWith('trongveo://app/')) e.preventDefault(); });
  const yt = u => /^https:\/\/([\w-]+\.)*(youtube\.com|youtu\.be|google\.com|google\.com\.vn|youtube-nocookie\.com)\//.test(u);
  win.webContents.on('will-attach-webview', (e, p, q) => { delete p.preload; p.nodeIntegration = false; p.contextIsolation = true; p.sandbox = true; if (!yt(q.src) || q.partition !== 'persist:youtube') e.preventDefault(); });
  win.webContents.on('did-attach-webview', (_, w) => { w.setWindowOpenHandler(({ url }) => { if (yt(url)) w.loadURL(url); return { action: 'deny' }; }); w.on('will-navigate', (e, u) => { if (!yt(u)) e.preventDefault(); }); });
  for (const s of [session.defaultSession, session.fromPartition('persist:youtube')]) { s.setPermissionRequestHandler((_, p, cb) => cb(p === 'fullscreen')); s.on('will-download', e => e.preventDefault()); }
  win.loadURL('trongveo://app/index.html'); win.webContents.once('did-finish-load', () => { tk.khoiDong(); scan(); }); win.on('focus', () => tk.thucDay());
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit()); app.on('before-quit', () => { for (const j of dl.jobs) if (j.status === 'active') dl.pause(j.id); dl.flush(); try { lib.flush(); } catch {} });
