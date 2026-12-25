// Trình phát: hàng đợi, equalizer 10 dải, hẹn giờ tắt, phím media
export const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const PRESETS = { 'Phẳng': [0,0,0,0,0,0,0,0,0,0], 'Trầm ấm': [5,4,3,1,0,0,0,0,1,1], 'Giọng hát': [-2,-1,0,2,3,3,2,1,0,-1], 'Acoustic': [3,3,2,1,1,1,2,2,2,1], 'Bolero': [2,2,1,1,2,2,1,1,2,2], 'Nhạc điện tử': [5,4,1,0,-1,1,0,2,4,5], 'Nghe khuya': [-3,-2,0,1,1,1,0,-1,-2,-3] };
export class Player extends EventTarget {
  constructor(resolve) { super(); this.resolve = resolve; this.a = new Audio(); this.a.crossOrigin = 'anonymous'; this.q = []; this.i = -1; this.shuffle = false; this.repeat = 'off'; this.eqv = { on: false, pre: 0, g: Array(10).fill(0) }; this.seq = 0; this.fails = 0;
    for (const e of ['timeupdate', 'play', 'pause', 'waiting', 'playing', 'durationchange']) this.a.addEventListener(e, () => this.fire(e)); this.a.addEventListener('playing', () => { this.fails = 0; });
    this.a.addEventListener('ended', () => { if (this.sleepEnd) { this.sleepEnd = false; this.fire('sleep'); return; } this.fire('finished'); this.repeat === 'one' ? (this.a.currentTime = 0, this.a.play()) : this.next(true); });
    this.a.addEventListener('error', () => { if (!this.a.src || !this.cur) return; this.fire('fail', this.cur); if (!this.cur.live && ++this.fails < 4 && this.i < this.q.length - 1) setTimeout(() => this.next(true), 900); });
    const m = navigator.mediaSession; if (m) for (const [k, f] of [['play', () => this.toggle(true)], ['pause', () => this.toggle(false)], ['nexttrack', () => this.next()], ['previoustrack', () => this.prev()]]) m.setActionHandler(k, f); }
  fire(n, d) { this.dispatchEvent(new CustomEvent(n, { detail: d })); }
  get cur() { return this.q[this.i]; }
  graph() { if (this.ctx) return; const c = this.ctx = new AudioContext({ latencyHint: 'playback' }); let n = c.createMediaElementSource(this.a); this.pre = c.createGain(); n.connect(this.pre); n = this.pre; this.f = BANDS.map((hz, i) => { const b = c.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking'; b.frequency.value = hz; b.Q.value = 1.1; n.connect(b); return n = b; }); n.connect(c.destination); this.setEq(this.eqv); }
  setEq(v) { this.eqv = v; if (!this.ctx) return; const t = this.ctx.currentTime, boost = v.on ? Math.max(0, ...v.g) : 0; this.pre.gain.setTargetAtTime(v.on ? 10 ** ((v.pre - boost) / 20) : 1, t, .03); this.f.forEach((b, i) => b.gain.setTargetAtTime(v.on ? v.g[i] : 0, t, .03)); }
  set(list, i = 0) { this.q = [...list]; this.i = i; if (this.shuffle) this.mix(); this.load(); }
  mix() { const c = this.cur, r = this.q.filter((_, k) => k !== this.i); for (let k = r.length - 1; k > 0; k--) { const j = Math.random() * (k + 1) | 0; [r[k], r[j]] = [r[j], r[k]]; } this.q = c ? [c, ...r] : r; this.i = c ? 0 : -1; }
  add(l, now) { now ? this.q.splice(this.i + 1, 0, ...l) : this.q.push(...l); if (this.i < 0) { this.i = 0; this.load(); } this.fire('queue'); }
  drop(k) { if (k === this.i) return; this.q.splice(k, 1); if (k < this.i) this.i--; this.fire('queue'); }
  async load() { const t = this.cur, s = ++this.seq; if (!t) return; this.fire('track', t); this.graph(); this.ctx.resume(); this.a.pause();
    try { const u = await this.resolve(t); if (s !== this.seq) return; this.a.src = u; await this.a.play(); } catch (e) { if (s === this.seq && e.name !== 'AbortError' && !this.a.error) this.fire('fail', { ...t, why: e.message }); }
    if (navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title: t.title || '', artist: t.artist || '', album: t.album || '' }); }
  jump(i) { this.i = i; this.load(); }
  toggle(on = this.a.paused) { if (!this.cur) return; if (!on) return this.a.pause(); this.ctx && this.ctx.resume(); this.cur.live || this.a.error ? this.load() : this.a.play().catch(() => {}); }
  next(auto) { if (this.i < this.q.length - 1) this.jump(this.i + 1); else if (this.repeat === 'all' && this.q.length) this.jump(0); else if (!auto) this.a.pause(); }
  prev() { if (this.a.currentTime > 4 || this.i < 1) this.a.currentTime = 0; else this.jump(this.i - 1); }
  sleep(min) { clearTimeout(this._s); this.sleepEnd = min === 'end'; this.sleepAt = 0; if (min > 0) { this.sleepAt = Date.now() + min * 6e4; this._s = setTimeout(() => { const v = this.a.volume; let k = 20; const f = setInterval(() => { this.a.volume = Math.max(0, v * --k / 20); if (!k) { clearInterval(f); this.a.pause(); this.a.volume = v; this.sleepAt = 0; this.fire('sleep'); } }, 400); }, min * 6e4); } this.fire('sleep'); }
}
export function lrc(s) { const o = []; for (const l of s.split(/\r?\n/)) { const t = [...l.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)]; if (t.length) for (const m of t) o.push({ t: +m[1] * 60 + parseFloat(m[2].replace(':', '.')), s: l.replace(/\[[^\]]*\]|<[\d:.]+>/g, '').trim() }); } return o.length ? { sync: true, l: o.sort((a, b) => a.t - b.t) } : { sync: false, l: s.split(/\r?\n/).filter(l => !/^\[\w+:.*\]$/.test(l)).map(s => ({ s })) }; }
