// Tải đa luồng, tạm dừng / tải tiếp được, xếp hàng, kiểm tra đủ dung lượng
const fs = require('fs'), fsp = fs.promises, path = require('path'), crypto = require('crypto');
const { EventEmitter } = require('events');
const L = require('./links');
const MIN_SEG = 1 << 20;
const safe = s => (String(s || '').normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').replace(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i, '_$1$2').slice(0, 180)) || 'khong-ten';
const wait = ms => new Promise(r => setTimeout(r, ms));

function ctr(crypt, offset) { // giải mã AES-CTR bắt đầu tại offset (bội số 16)
  const iv = Buffer.alloc(16); Buffer.from(crypt.nonce, 'hex').copy(iv); iv.writeBigUInt64BE(BigInt(offset / 16), 8);
  return crypto.createDecipheriv('aes-128-ctr', Buffer.from(crypt.key, 'hex'), iv);
}

class Downloader extends EventEmitter {
  constructor({ dir, state, threads = 8, parallel = 2, fetch: f = fetch, tg = null }) {
    super(); Object.assign(this, { dir, state, threads, parallel, fetch: f, tg }); this.jobs = []; this.run = new Map();
    try { this.jobs = JSON.parse(fs.readFileSync(state, 'utf8')); } catch {}
    for (const j of this.jobs) if (['active', 'extract'].includes(j.status)) j.status = 'paused';
  }
  save() { clearTimeout(this._t); this._t = setTimeout(() => this.flush(), 400); }
  flush() { try { fs.writeFileSync(this.state + '.tmp', JSON.stringify(this.jobs)); fs.renameSync(this.state + '.tmp', this.state); } catch {} }
  touch(j) { this.emit('job', this.view(j)); this.save(); }
  view(j) { const { segs, file, ...v } = j; return { ...v, threads: (segs || []).length }; }
  list() { return this.jobs.map(j => this.view(j)); }
  get(id) { return this.jobs.find(j => j.id === id); }

  add(file, { sub = '', source = '' } = {}) {
    const j = { id: crypto.randomUUID(), file, name: file.name ? safe(file.name) : null, size: file.size || 0, done: 0, speed: 0, source, status: 'queued', added: Date.now(),
      dir: path.join(this.dir, ...[sub, ...(file.dir || [])].filter(Boolean).map(safe)) };
    this.jobs.push(j); this.touch(j); this.pump(); return j.id;
  }
  pump() {
    while (this.run.size < this.parallel) { const j = this.jobs.find(x => x.status === 'queued' && !this.run.has(x.id)); if (!j) break; this.start(j); }
  }
  pause(id) { const j = this.get(id); if (!j) return; const r = this.run.get(id); if (['active', 'queued'].includes(j.status)) { j.status = 'paused'; j.speed = 0; } if (r) r.abort(); this.touch(j); }
  resume(id) { const j = this.get(id); if (j && ['paused', 'error'].includes(j.status)) { j.status = 'queued'; j.error = null; this.touch(j); this.pump(); } }
  async remove(id) {
    const j = this.get(id); if (!j) return; this.pause(id); this.jobs = this.jobs.filter(x => x !== j);
    if (j.status !== 'done' && j.part) { await wait(150); await fsp.rm(j.part, { force: true }).catch(() => {}); }
    this.emit('gone', id); this.save();
  }
  async start(j) {
    const ac = new AbortController(); this.run.set(j.id, ac); j.status = 'active'; j.error = null; this.touch(j);
    try {
      await (j.file.tg ? this.telegram(j, ac.signal) : this.http(j, ac.signal));
      if (ac.signal.aborted) return;
      await this.finish(j);
    } catch (e) {
      if (!ac.signal.aborted) { j.status = 'error'; j.error = e.code === 'ENOSPC' ? 'Ổ đĩa đã đầy.' : (e.cause && e.cause.code ? `Mất kết nối (${e.cause.code}).` : e.message); j.speed = 0; }
    } finally { this.run.delete(j.id); this.touch(j); this.pump(); }
  }
  async probe(url, file, signal) {
    if (file.mega) return { url, size: file.size, ranges: true };
    const r = await this.fetch(url, { headers: { 'user-agent': L.UA, range: 'bytes=0-0', ...(file.headers || {}) }, signal, redirect: 'follow' });
    const type = r.headers.get('content-type') || ''; let size = 0, ranges = false;
    if (r.status === 206) { ranges = true; size = +((r.headers.get('content-range') || '').split('/')[1]) || 0; }
    else if (r.ok) size = +r.headers.get('content-length') || 0;
    const name = L.nameFrom(r, r.url || url), cd = r.headers.get('content-disposition');
    const body = type.startsWith('text/html') && !cd ? await r.text() : (r.body && r.body.cancel().catch(() => {}), '');
    if (body) {
      if (/drive|google/.test(new URL(url).hostname)) {
        if (/quota|too many users|vượt quá/i.test(body)) throw Error('Tệp Google Drive đã hết lượt tải trong ngày. Hãy thử lại sau 24 giờ.');
        throw Error('Google Drive không cho tải: tệp chưa được chia sẻ công khai hoặc đã bị gỡ.');
      }
      throw Error('Link này mở ra một trang web, không phải tệp.');
    }
    if (!r.ok) throw Error(r.status === 404 ? 'Link không còn tồn tại (404).' : `Máy chủ trả lỗi ${r.status}.`);
    return { url: r.url || url, size, ranges: ranges && size > 0, name, etag: r.headers.get('etag') || '' };
  }
  async prepare(j) {
    await fsp.mkdir(j.dir, { recursive: true });
    if (!j.part) {
      const { name, ext } = path.parse(j.name); let n = j.name, i = 1;
      const taken = x => fs.existsSync(path.join(j.dir, x)) || fs.existsSync(path.join(j.dir, x + '.dangtai')) || this.jobs.some(o => o !== j && o.dir === j.dir && o.name === x && o.part);
      while (taken(n)) n = `${name} (${++i})${ext}`;
      j.name = n; j.part = path.join(j.dir, n + '.dangtai');
    }
  }
  split(j) {
    const n = j.ranges ? Math.max(1, Math.min(j.file.mega ? Math.min(6, this.threads) : this.threads, Math.ceil(j.size / MIN_SEG))) : 1;
    let step = Math.ceil(j.size / n / 4096) * 4096 || 4096; j.segs = []; // bội số 4096: hợp với AES-CTR và Telegram
    if (!j.size || n === 1) { j.segs = [{ a: 0, b: j.size || null, p: 0 }]; return; }
    for (let a = 0; a < j.size; a += step) j.segs.push({ a, b: Math.min(a + step, j.size), p: a });
  }
  meter(j) {
    let last = j.done, t = Date.now();
    return setInterval(() => { const now = Date.now(), v = (j.done - last) / ((now - t) / 1000); j.speed = Math.round(j.speed ? j.speed * .6 + v * .4 : v); last = j.done; t = now; this.touch(j); }, 500);
  }
  async http(j, signal) {
    let url = await L.freshUrl(j.file, this.fetch), p = await this.probe(url, j.file, signal);
    j.name = j.name || safe(p.name);
    if (j.segs && (p.size !== j.size || (j.etag && p.etag && j.etag !== p.etag) || !p.ranges)) { j.segs = null; j.done = 0; } // tệp trên máy chủ đã đổi
    j.size = p.size; j.ranges = p.ranges; j.etag = p.etag; url = p.url;
    await this.prepare(j);
    if (j.segs && !fs.existsSync(j.part)) j.segs = null;
    if (!j.segs) { this.split(j); j.done = 0; }
    const fh = await fsp.open(j.part, fs.existsSync(j.part) ? 'r+' : 'w+'); const m = this.meter(j);
    const stop = new AbortController(), sig = AbortSignal.any([signal, stop.signal]);
    const one = async s => {
      for (let tries = 0; ; ) {
        if (s.b !== null && s.p >= s.b) return;
        const from = s.p;
        try {
          const h = { 'user-agent': L.UA, ...(j.file.headers || {}) }; let u = url, pos = s.p;
          if (j.file.crypt) { pos = s.p - s.p % 16; u = `${url}/${pos}-${s.b - 1}`; }
          else if (j.ranges) h.range = `bytes=${s.p}-${s.b - 1}`;
          else if (s.p) { j.done -= s.p; s.p = pos = 0; }
          const r = await this.fetch(u, { headers: h, signal: sig });
          if (j.ranges && !j.file.crypt && r.status !== 206) throw Object.assign(Error(`Máy chủ trả lỗi ${r.status}.`), { status: r.status });
          if (r.status === 509) { stop.abort(); throw Error('MEGA báo mạng này đã dùng hết lượng tải miễn phí. Hãy đợi vài giờ rồi bấm tải tiếp, phần đã tải vẫn giữ.'); }
          if (!r.ok) throw Object.assign(Error(`Máy chủ trả lỗi ${r.status}.`), { status: r.status });
          const dec = j.file.crypt && ctr(j.file.crypt, pos); let skip = s.p - pos;
          for await (let c of r.body) {
            c = Buffer.from(c.buffer, c.byteOffset, c.byteLength); if (dec) c = dec.update(c);
            if (skip) { const k = Math.min(skip, c.length); c = c.subarray(k); skip -= k; }
            if (s.b !== null && s.p + c.length > s.b) c = c.subarray(0, s.b - s.p);
            if (!c.length) continue;
            await fh.write(c, 0, c.length, s.p); s.p += c.length; j.done += c.length;
          }
          if (s.b === null) { s.b = s.p; j.size = s.p; return; }
          if (s.p < s.b) throw Error('Kết nối bị ngắt giữa chừng.');
          return;
        } catch (e) {
          if (/^MEGA báo/.test(e.message)) throw e; if (sig.aborted) return;
          if (s.p > from) tries = 0; // có tiến triển thì đếm lại từ đầu
          if (++tries > 5) throw e;
          if ([401, 403, 410, 509].includes(e.status) && (j.file.page || j.file.mega)) url = await L.freshUrl(j.file, this.fetch);
          await wait(Math.min(8000, 500 * 2 ** tries));
        }
      }
    };
    try { await Promise.all(j.segs.map(s => one(s).catch(e => { stop.abort(); throw e; }))); }
    finally { clearInterval(m); await wait(0); await fh.close(); }
  }
  async telegram(j, signal) {
    await this.prepare(j); if (j.segs && !fs.existsSync(j.part)) j.segs = null;
    j.ranges = true; if (!j.segs) { this.split(j); j.done = 0; }
    // Telegram giới hạn số yêu cầu, nên gộp còn tối đa 4 luồng
    const fh = await fsp.open(j.part, fs.existsSync(j.part) ? 'r+' : 'w+'), m = this.meter(j), q = j.segs.filter(s => s.p < s.b);
    const worker = async () => { let s; while (!signal.aborted && (s = q.shift())) {
      const pos = s.p - s.p % 4096; let skip = s.p - pos;
      for await (let c of this.tg.chunks(j.file.tg, pos, signal)) {
        if (signal.aborted) return;
        if (skip) { c = c.subarray(skip); skip = 0; }
        if (s.p + c.length > s.b) c = c.subarray(0, s.b - s.p);
        await fh.write(c, 0, c.length, s.p); s.p += c.length; j.done += c.length;
        if (s.p >= s.b) break;
      }
      if (s.p < s.b && !signal.aborted) throw Error('Telegram ngắt kết nối giữa chừng.');
    } };
    try { await Promise.all([1, 2, 3, 4].map(worker)); } finally { clearInterval(m); await fh.close(); }
  }
  async finish(j) {
    const st = await fsp.stat(j.part);
    if (j.size && st.size !== j.size) { j.segs = null; throw Error('Tệp tải về thiếu dữ liệu, hãy tải lại.'); }
    j.path = path.join(j.dir, j.name); await fsp.rename(j.part, j.path); j.part = null; j.segs = null; j.speed = 0; j.done = j.size = st.size; j.status = 'done'; j.finished = Date.now();
    this.emit('done', j);
  }
}
module.exports = { Downloader, safe, ctr };
