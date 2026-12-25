// Thư viện: quét thư mục, đọc/ghi thẻ, danh sách phát thường và thông minh, tìm trùng
const fs = require('fs'), fsp = fs.promises, path = require('path'), crypto = require('crypto');
const { File, Picture, PictureType, ByteVector } = require('node-taglib-sharp');
const W = require('./wavpack'), { spawnSync } = require('child_process');
const AUDIO = /\.(flac|wav|m4a|m4b|alac|aac|wv|mp3|opus|ogg|oga|ape|aif|aiff|dsf|dff|wma|tta|tak|mka)$/i;
const NATIVE = new Set(['flac', 'mp3', 'ogg', 'oga', 'opus', 'aac']); // Chromium phát thẳng
const TAGLIB = /\.(flac|wav|m4a|m4b|alac|aac|mp3|opus|ogg|oga|ape|aif|aiff|wma)$/i;
const LOSSLESS = new Set(['FLAC', 'WAV', 'ALAC', 'WavPack', 'APE', 'AIFF', 'DSD', 'TTA', 'TAK']);
const NAME = { flac: 'FLAC', wav: 'WAV', wv: 'WavPack', mp3: 'MP3', opus: 'Opus', ogg: 'OGG', oga: 'OGG', ape: 'APE', aif: 'AIFF', aiff: 'AIFF', dsf: 'DSD', dff: 'DSD', aac: 'AAC', wma: 'WMA', tta: 'TTA', tak: 'TAK', mka: 'MKA' };
const id = p => crypto.createHash('sha1').update(p).digest('hex').slice(0, 16);
const fold = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const norm = s => fold(s).replace(/\((feat|ft)[^)]*\)|\[[^\]]*\]|\b(feat|ft)\.? .*/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function guess(file) { // không có thẻ: đoán từ tên tệp và thư mục
  let n = path.parse(file).name, no = 0; const m = n.match(/^(\d{1,3})[\s.\-_]+(.+)$/); if (m) { no = +m[1]; n = m[2]; }
  const s = n.split(/\s+-\s+/); return { trackNo: no, artist: s.length > 1 ? s[0] : '', title: s.length > 1 ? s.slice(1).join(' - ') : n, album: path.basename(path.dirname(file)) };
}
// thư viện thẻ không nhận ra ALAC: tự đọc hộp 'alac' trong moov
function alac(file) {
  const fd = fs.openSync(file, 'r'); try { const h = Buffer.alloc(16); let p = 0; const n = fs.fstatSync(fd).size;
    while (p + 8 <= n) { fs.readSync(fd, h, 0, 16, p); let z = h.readUInt32BE(0); if (z === 1) z = Number(h.readBigUInt64BE(8)); if (z === 0) z = n - p; if (z < 8) return null;
      if (h.toString('latin1', 4, 8) === 'moov') { const b = Buffer.alloc(Math.min(z, 64e6)); fs.readSync(fd, b, 0, b.length, p); const s = b.indexOf('stsd'); if (s < 0) return null; const e = b.toString('latin1', s + 16, s + 20); if (e !== 'alac') return null; const k = b.indexOf('alac', s + 20); return k < 0 ? {} : { bits: b[k + 13], ch: b[k + 17], sr: b.readUInt32BE(k + 28) }; }
      p += z; } return null; } finally { fs.closeSync(fd); }
}
class Library {
  constructor(dir, ffmpeg = 'ffmpeg') {
    this.ff = ffmpeg;
    this.file = path.join(dir, 'thu-vien.json'); this.covers = path.join(dir, 'covers'); fs.mkdirSync(this.covers, { recursive: true });
    this.d = { folders: [], tracks: {}, playlists: [] };
    try { this.d = { ...this.d, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) }; }
    catch (e) { if (e.code !== 'ENOENT') try { fs.copyFileSync(this.file, this.file + '.hong'); } catch {} }
  }
  save() { clearTimeout(this._t); this._t = setTimeout(() => { try { this.flush(); } catch (e) { console.error('Không lưu được thư viện:', e.message); } }, 500); }
  flush() { fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.d)); fs.renameSync(this.file + '.tmp', this.file); }
  all() { return Object.values(this.d.tracks); }
  cover(buf) { const h = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20), p = path.join(this.covers, h); if (!fs.existsSync(p)) fs.writeFileSync(p, buf); return h; }

  read(file, st) {
    const ext = path.extname(file).slice(1).toLowerCase(), g = guess(file), old = this.d.tracks[id(file)] || {};
    const t = { id: id(file), path: file, size: st.size, mtime: Math.round(st.mtimeMs), ext, fmt: NAME[ext] || ext.toUpperCase(), added: old.added || Date.now(), plays: old.plays || 0, last: old.last || 0, liked: !!old.liked, ...g, albumArtist: '', year: 0, genre: '', disc: 0, dur: 0, sr: 0, bits: 0, br: 0, cover: null };
    if (ext === 'wv' || !TAGLIB.test(file)) {
      try { ext === 'wv' ? this.wv(t, file, g) : this.probe(t, file); } catch (e) { t.bad = String(e.message || e).slice(0, 120); }
      if (!t.cover) t.cover = this.sidecar(path.dirname(file)); if (!t.br && t.dur) t.br = Math.round(t.size * 8 / t.dur / 1000); t.lossless = LOSSLESS.has(t.fmt); return t;
    }
    let f; try {
      f = File.createFromPath(file); const a = f.tag, p = f.properties;
      if (a.title) { t.title = a.title; t.artist = ''; t.album = ''; t.trackNo = 0; }
      if (a.joinedPerformers) t.artist = a.joinedPerformers; if (a.album) t.album = a.album; else if (!t.album) t.album = g.album;
      t.albumArtist = a.joinedAlbumArtists || ''; t.year = a.year || 0; t.genre = a.joinedGenres || ''; t.trackNo = a.track || t.trackNo; t.disc = a.disc || 0; t.hasLyrics = !!a.lyrics;
      t.dur = p.durationMilliseconds / 1000; t.sr = p.audioSampleRate || 0; t.bits = p.bitsPerSample || 0; t.br = p.audioBitrate || 0; t.ch = p.audioChannels || 0;
      const c = (p.codecs || []).map(x => x && x.description || '').join(' '); if (/m4a|m4b|alac/.test(ext)) { const k = alac(file); t.fmt = k || /alac/i.test(c) ? 'ALAC' : 'AAC'; if (k) Object.assign(t, k); }
      const pic = a.pictures && a.pictures.find(x => x.type === PictureType.FrontCover) || a.pictures && a.pictures[0];
      if (pic && pic.data && pic.data.length > 100) t.cover = this.cover(Buffer.from(pic.data.toByteArray()));
    } catch (e) { t.bad = String(e.message || e).slice(0, 120); } finally { try { f && f.dispose(); } catch {} }
    if (!t.cover) t.cover = this.sidecar(path.dirname(file));
    if (!t.br && t.dur) t.br = Math.round(t.size * 8 / t.dur / 1000);
    if (!LOSSLESS.has(t.fmt)) t.bits = 0;
    t.lossless = LOSSLESS.has(t.fmt); return t;
  }
  wv(t, file, g) {
    Object.assign(t, W.info(file)); const a = W.read(file), n = k => { const x = Object.keys(a).find(y => y.toLowerCase() === k.toLowerCase()); return x ? a[x] : ''; };
    if (n('Title')) { t.title = n('Title'); t.artist = ''; t.album = ''; t.trackNo = 0; } const l = k => String(n(k)).split('\0').join('; ');
    t.artist = l('Artist') || t.artist; t.album = n('Album') || t.album || g.album; t.albumArtist = l('Album Artist'); t.genre = l('Genre'); t.year = parseInt(n('Year')) || 0; t.trackNo = parseInt(n('Track')) || t.trackNo; t.disc = parseInt(n('Disc')) || 0; t.hasLyrics = !!n('Lyrics');
    const c = n('Cover Art (Front)'); if (Buffer.isBuffer(c)) t.cover = this.cover(c.subarray(c.indexOf(0) + 1));
  }
  probe(t, file) { // DSD, TTA, TAK, MKA: chỉ đọc thông số qua FFmpeg
    const o = spawnSync(this.ff, ['-hide_banner', '-i', file], { windowsHide: true, timeout: 15000 }).stderr.toString(), d = o.match(/Duration: (\d+):(\d+):([\d.]+)/), a = o.match(/Audio: ([^\n]+)/); if (!a) throw Error('Không đọc được tệp.');
    if (d) t.dur = +d[1] * 3600 + +d[2] * 60 + +d[3]; t.sr = +(a[1].match(/(\d+) Hz/) || [])[1] || 0; t.bits = t.fmt === 'DSD' ? 1 : /s32|\(24 bit\)/.test(a[1]) ? 24 : 16; if (t.fmt === 'DSD') t.sr *= 8;
    for (const [k, r] of [['title', /^\s+title\s*: (.+)$/im], ['artist', /^\s+artist\s*: (.+)$/im], ['album', /^\s+album\s*: (.+)$/im]]) { const m = o.match(r); if (m) t[k] = m[1].trim(); }
  }
  sidecar(dir) {
    this._sc = this._sc || new Map(); if (this._sc.has(dir)) return this._sc.get(dir); let r = null;
    try { const l = fs.readdirSync(dir).filter(n => /\.(jpe?g|png|webp)$/i.test(n)); const n = l.find(n => /^(cover|folder|front|album|bia)/i.test(n)) || (l.length === 1 && l[0]); if (n && fs.statSync(path.join(dir, n)).size < 2e7) r = this.cover(fs.readFileSync(path.join(dir, n))); } catch {}
    this._sc.set(dir, r); return r;
  }
  async scan(dirs = this.d.folders, onProgress = () => {}) {
    this._sc = new Map(); const seen = new Set(), files = [], reached = [];
    const walk = async d => { for (const e of await fsp.readdir(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (!e.name.startsWith('.') && e.name !== '$RECYCLE.BIN') await walk(p).catch(() => {}); } else if (AUDIO.test(e.name)) files.push(p); } };
    for (const d of dirs) try { await walk(d); reached.push(d + path.sep); } catch {} // ổ mạng tắt thì giữ nguyên dữ liệu cũ
    let n = 0, added = 0;
    for (const p of files) {
      const k = id(p); seen.add(k); n++;
      try { const st = await fsp.stat(p), o = this.d.tracks[k]; if (!o || o.mtime !== Math.round(st.mtimeMs) || o.size !== st.size) { this.d.tracks[k] = this.read(p, st); added++; } } catch {}
      if (n % 20 === 0) { onProgress(n, files.length); await new Promise(r => setImmediate(r)); }
    }
    let gone = 0; for (const t of this.all()) if (!seen.has(t.id) && reached.some(d => t.path.startsWith(d))) { delete this.d.tracks[t.id]; gone++; }
    onProgress(files.length, files.length); this.save(); return { total: files.length, added, gone };
  }
  addFolder(d) { d = path.resolve(d); if (!this.d.folders.includes(d)) this.d.folders.push(d); this.save(); }
  removeFolder(d) { this.d.folders = this.d.folders.filter(x => x !== d); for (const t of this.all()) if (t.path.startsWith(d + path.sep) && !this.d.folders.some(f => t.path.startsWith(f + path.sep))) delete this.d.tracks[t.id]; this.save(); }

  tag(tid, v) { // v: các trường cần đổi; coverData: base64; coverRemove
    const t = this.d.tracks[tid]; if (!t) throw Error('Không tìm thấy bài hát.');
    if (t.ext !== 'wv' && !TAGLIB.test(t.path)) throw Error(`Chưa sửa được thẻ của định dạng ${t.fmt}.`);
    if (t.ext === 'wv') { const a = W.read(t.path), M = { title: 'Title', artist: 'Artist', album: 'Album', albumArtist: 'Album Artist', genre: 'Genre', year: 'Year', trackNo: 'Track', disc: 'Disc', lyrics: 'Lyrics' };
      const set = (k, x) => { for (const y of Object.keys(a)) if (y.toLowerCase() === k.toLowerCase()) delete a[y]; if (x) a[k] = x; };
      for (const k in M) if (k in v) set(M[k], /artist|genre/i.test(k) ? String(v[k] || '').split(/\s*;\s*/).filter(Boolean).join('\0') : v[k]);
      if (v.coverRemove) set('Cover Art (Front)'); else if (v.coverData) set('Cover Art (Front)', Buffer.concat([Buffer.from('cover.jpg\0'), Buffer.from(v.coverData, 'base64')]));
      W.write(t.path, a); return this.reread(tid); }
    const f = File.createFromPath(t.path);
    try {
      const a = f.tag, list = s => s ? s.split(/\s*;\s*/).filter(Boolean) : [];
      if ('title' in v) a.title = v.title || undefined; if ('artist' in v) a.performers = list(v.artist); if ('album' in v) a.album = v.album || undefined;
      if ('albumArtist' in v) a.albumArtists = list(v.albumArtist); if ('genre' in v) a.genres = list(v.genre);
      if ('year' in v) a.year = +v.year || 0; if ('trackNo' in v) a.track = +v.trackNo || 0; if ('disc' in v) a.disc = +v.disc || 0; if ('lyrics' in v) a.lyrics = v.lyrics || undefined;
      if (v.coverRemove) a.pictures = []; else if (v.coverData) a.pictures = [pic(Buffer.from(v.coverData, 'base64'))];
      f.save();
    } finally { f.dispose(); }
    return this.reread(tid);
  }
  reread(tid) { const p = this.d.tracks[tid].path; this._sc = new Map(); this.d.tracks[tid] = this.read(p, fs.statSync(p)); this.save(); return this.d.tracks[tid]; }
  lyrics(tid) {
    const t = this.d.tracks[tid]; if (!t) return null; const lrc = t.path.replace(/\.[^.]+$/, '.lrc');
    try { return { text: fs.readFileSync(lrc, 'utf8').replace(/^\ufeff/, ''), from: 'tệp .lrc' }; } catch {}
    if (t.ext === 'wv') { const x = W.read(t.path).Lyrics; return x ? { text: x, from: 'thẻ trong bài' } : null; } if (!TAGLIB.test(t.path)) return null;
    let f; try { f = File.createFromPath(t.path); if (f.tag.lyrics) return { text: f.tag.lyrics, from: 'thẻ trong bài' }; } catch {} finally { try { f && f.dispose(); } catch {} } return null;
  }
  async dupes() {
    const g = new Map(), out = [];
    for (const t of this.all()) { const k = norm(t.title) + '|' + norm(t.artist); if (norm(t.title)) (g.get(k) || g.set(k, []).get(k)).push(t); }
    for (const l of g.values()) { if (l.length < 2) continue; l.sort((a, b) => a.dur - b.dur); let c = [l[0]];
      const push = () => { if (c.length > 1) out.push(c); }; for (const t of l.slice(1)) if (t.dur - c[c.length - 1].dur <= 2) c.push(t); else { push(); c = [t]; } push(); }
    const score = t => (t.lossless ? 1e9 : 0) + (t.bits || 0) * 1e6 + (t.sr || 0) + (t.br || 0) / 1e4;
    const res = []; for (const c of out) {
      c.sort((a, b) => score(b) - score(a)); const h = {}; for (const t of c) if (c.some(o => o !== t && o.size === t.size)) h[t.id] = await hash(t.path).catch(() => null);
      const same = c.some((t, i) => c.some((o, k) => k > i && h[t.id] && h[t.id] === h[o.id])); res.push({ keep: c[0].id, exact: same, ids: c.map(t => t.id) });
    } return res;
  }
  smart(p) { return smart(p, this.all()); }
}
const hash = p => new Promise((ok, no) => { const h = crypto.createHash('sha1'); fs.createReadStream(p).on('data', d => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', no); });
function pic(buf) { const p = Picture.fromData(ByteVector.fromByteArray(buf)); p.type = PictureType.FrontCover; p.mimeType = buf[0] === 0x89 ? 'image/png' : buf[0] === 0x52 ? 'image/webp' : 'image/jpeg'; p.description = ''; return p; }
// Luật danh sách thông minh: {match:'all'|'any', rules:[{f,op,v}], sort, desc, limit}
function smart(p, tracks) {
  const now = Date.now(), test = (t, r) => { const x = t[r.f];
    if (r.op === 'has') return fold(x).includes(fold(r.v)); if (r.op === 'not') return !fold(x).includes(fold(r.v));
    if (r.op === 'is') return typeof x === 'boolean' ? x === (r.v === true || r.v === 'true') : fold(String(x)) === fold(String(r.v));
    if (r.op === 'gte') return +x >= +r.v; if (r.op === 'lte') return +x <= +r.v;
    if (r.op === 'within') return x > 0 && now - x <= r.v * 864e5; if (r.op === 'before') return !x || now - x > r.v * 864e5; return false; };
  const rs = (p.rules || []).filter(r => r.f && r.v !== ''); let l = tracks.filter(t => !rs.length || rs[p.match === 'any' ? 'some' : 'every'](r => test(t, r)));
  if (p.sort === 'random') l = l.map(t => [Math.random(), t]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  else if (p.sort) l.sort((a, b) => (typeof a[p.sort] === 'string' ? a[p.sort].localeCompare(b[p.sort], 'vi') : a[p.sort] - b[p.sort]) * (p.desc ? -1 : 1));
  return p.limit ? l.slice(0, +p.limit) : l;
}
module.exports = { fsHash: hash, Library, smart, norm, fold, AUDIO, NATIVE, LOSSLESS, pic, guess };
