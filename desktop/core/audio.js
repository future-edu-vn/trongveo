// FFmpeg: chuyển đổi, phát định dạng Chromium không đọc được, phổ âm, đoán tần số cắt
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const FORMATS = {
  flac: { ext: 'flac', args: () => ['-c:a', 'flac', '-compression_level', '8'] }, wav: { ext: 'wav', args: t => ['-c:a', t.bits > 16 ? 'pcm_s24le' : 'pcm_s16le', '-rf64', 'auto'] },
  alac: { ext: 'm4a', args: t => ['-c:a', 'alac', '-sample_fmt', t.bits > 16 ? 's32p' : 's16p', '-f', 'ipod'] }, wavpack: { ext: 'wv', args: () => ['-c:a', 'wavpack'] },
  mp3: { ext: 'mp3', lossy: [128, 192, 256, 320], args: (t, q) => ['-c:a', 'libmp3lame', '-b:a', q + 'k', '-id3v2_version', '3'], max: 48000 }, aac: { ext: 'm4a', lossy: [128, 192, 256, 320], args: (t, q) => ['-c:a', 'aac', '-b:a', q + 'k', '-f', 'ipod'], max: 48000 },
  opus: { ext: 'opus', lossy: [96, 128, 160, 256], args: (t, q) => ['-c:a', 'libopus', '-b:a', q + 'k'], fix: 48000 }, ogg: { ext: 'ogg', lossy: [128, 192, 256, 320], args: (t, q) => ['-c:a', 'libvorbis', '-b:a', q + 'k'], max: 48000 },
};
function ff(bin, args, { signal, onTime, collect } = {}) {
  return new Promise((ok, no) => {
    const p = spawn(bin, ['-hide_banner', '-nostdin', ...args], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }), out = []; let e = '';
    if (signal) signal.addEventListener('abort', () => p.kill(), { once: true });
    p.stdout.on('data', d => { if (collect) out.push(d); }); p.stderr.on('data', d => { e = (e + d).slice(-4000); const m = [...String(d).matchAll(/time=(\d+):(\d+):([\d.]+)/g)].pop(); if (m && onTime) onTime(+m[1] * 3600 + +m[2] * 60 + +m[3]); });
    p.on('error', no); p.on('close', c => c === 0 ? ok(Buffer.concat(out)) : no(Error(signal && signal.aborted ? 'Đã hủy.' : 'FFmpeg báo lỗi: ' + (e.trim().split('\n').pop() || c))));
  });
}
async function convert(bin, t, { format, quality, rate, bits, dest }, opt = {}) {
  const F = FORMATS[format]; if (!F) throw Error('Định dạng không hỗ trợ.'); await fs.promises.mkdir(dest, { recursive: true });
  const base = path.parse(t.path).name; let out = path.join(dest, `${base}.${F.ext}`), i = 1; while (fs.existsSync(out)) out = path.join(dest, `${base} (${++i}).${F.ext}`);
  const tb = { bits: +bits || t.bits || 16 }, a = ['-y', '-i', t.path, '-map', '0:a:0', '-map_metadata', '0', ...F.args(tb, quality || (F.lossy && F.lossy[3]))];
  if (format === 'flac' || format === 'wavpack') a.push('-sample_fmt', format === 'flac' ? (tb.bits > 16 ? 's32' : 's16') : (tb.bits > 16 ? 's32p' : 's16p'));
  if (tb.bits === 24 && format !== 'wav' && !F.lossy) a.push('-bits_per_raw_sample', '24');
  const sr = F.fix || +rate || (F.max && t.sr > F.max ? F.max : 0); if (sr && sr !== t.sr) a.push('-ar', String(sr));
  const tmp = out + '.tam'; const k = a.indexOf('-f'); if (k < 0) a.push('-f', { flac: 'flac', wav: 'wav', wv: 'wv', mp3: 'mp3', opus: 'opus', ogg: 'ogg' }[F.ext]);
  try { await ff(bin, [...a, tmp], opt); await fs.promises.rename(tmp, out); } catch (e) { await fs.promises.rm(tmp, { force: true }); throw e; } return out;
}
const toFlac = (bin, src, out, sr) => ff(bin, ['-y', '-i', src, '-map', '0:a:0', '-c:a', 'flac', '-compression_level', '1', ...(sr > 192000 ? ['-ar', '176400'] : []), '-f', 'flac', out]);

// FFT cơ số 2 tại chỗ
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l, wr = Math.cos(a), wi = Math.sin(a), h = l >> 1; for (let i = 0; i < n; i += l) { let cr = 1, ci = 0; for (let k = 0; k < h; k++) { const p = i + k, q = p + h, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } }
// Trả về lưới dB (cols × rows, 0..255 = -120..0 dB) và nhận xét tần số cắt
async function spectrum(bin, t, cols = 900, rows = 400) {
  const sr = Math.min(t.sr || 44100, 192000), N = 4096, dur = t.dur || 1, hop = Math.max(256, Math.floor(dur * sr / cols)), grid = Buffer.alloc(cols * rows), win = Float64Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (N - 1)));
  const sum = new Float64Array(N / 2), pk = new Float64Array(N / 2).fill(-200), re = new Float64Array(N), im = new Float64Array(N); let col = 0, used = 0, buf = Buffer.alloc(0), base = 0;
  await new Promise((ok, no) => {
    const p = spawn(bin, ['-hide_banner', '-nostdin', '-v', 'error', '-i', t.path, '-map', '0:a:0', '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); let e = '';
    p.stderr.on('data', d => e = (e + d).slice(-500)); p.on('error', no); p.on('close', c => c && !col ? no(Error('Không đọc được âm thanh: ' + e.trim())) : ok());
    p.stdout.on('data', d => { buf = buf.length ? Buffer.concat([buf, d]) : d; // base: vị trí mẫu đầu tiên trong buf
      while (col < cols) { const s = col * hop - base; if ((s + N) * 4 > buf.length) break; let en = 0;
        for (let i = 0; i < N; i++) { const v = buf.readFloatLE((s + i) * 4); re[i] = v * win[i]; im[i] = 0; en += v * v; }
        fft(re, im); const loud = en / N > 1e-6; if (loud) used++; let r = 0, mx = 0;
        for (let k = 0; k < N / 2; k++) { const w = (re[k] * re[k] + im[k] * im[k]) / (N * N / 16); if (loud) sum[k] += w; mx = Math.max(mx, w); const nr = Math.floor((k + 1) * rows / (N / 2)); if (nr > r) { const db = 10 * Math.log10(mx + 1e-20); for (let y = r; y < nr; y++) grid[(rows - 1 - y) * cols + col] = Math.max(0, Math.min(255, (db + 120) * 255 / 120)); r = nr; mx = 0; } }
        col++; }
      const keep = Math.max(0, Math.min(col * hop - base, Math.floor(buf.length / 4))); if (keep > 0) { buf = Buffer.from(buf.subarray(keep * 4)); base += keep; } });
  });
  const db = Array.from(sum, v => 10 * Math.log10(v / Math.max(1, used) + 1e-20)), hz = sr / N;
  return { cols, rows, used: col, sr, grid: grid.toString('base64'), ...judge(db, hz, t) };
}
// Tần số cắt: điểm sụt mạnh nhất mà phía trên gần như chỉ còn nền nhiễu
function judge(db, hz, t) {
  const top = Math.max(...db); db = db.map(v => Math.max(v, top - 95)); // dưới mức này coi như im lặng
  const n = db.length, avg = (a, b) => { let s = 0, c = 0; for (let i = Math.max(0, a | 0); i < Math.min(n, b | 0); i++) { s += db[i]; c++; } return c ? s / c : -200; }; let best = { d: 0, f: 0 }; const w = 400 / hz;
  for (let f = 10000; f < n * hz - 600; f += 100) { const i = f / hz, d = avg(i - w, i - w / 4) - avg(i + w / 4, i + w); if (d > best.d && avg(i + w, n) < avg(i - w, i) - 15) best = { d, f }; }
  const nyq = n * hz, cut = best.d > 14 ? Math.round(best.f / 100) * 100 : null; let level = 'ok', note;
  if (!t.lossless) { level = 'lossy'; note = `Đây là định dạng nén mất dữ liệu (${t.fmt}).`; }
  else if (cut && cut < 20700 && nyq >= 22000) { level = 'warn'; note = `Phổ bị cắt gọn ở khoảng ${(cut / 1000).toFixed(1)} kHz. Nhiều khả năng tệp được chuyển từ bản nén (MP3, AAC) sang ${t.fmt}.`; }
  else if (cut && cut < 26500 && nyq > 40000) { level = 'warn'; note = `Tệp ghi ${t.sr / 1000} kHz nhưng nội dung dừng ở ${(cut / 1000).toFixed(1)} kHz. Có thể được nâng tần số lấy mẫu từ bản CD.`; }
  else note = 'Không thấy vết cắt phổ bất thường.';
  return { cut, level, note };
}
module.exports = { FORMATS, convert, toFlac, spectrum, ff, judge };
