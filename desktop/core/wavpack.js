// Đọc thông số WavPack và đọc/ghi thẻ APEv2 (thư viện thẻ chính không hỗ trợ .wv)
const fs = require('fs');
const SR = [6000, 8000, 9600, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000, 64000, 88200, 96000, 192000];
function info(file) {
  const b = Buffer.alloc(4096), fd = fs.openSync(file, 'r'); try { fs.readSync(fd, b, 0, 4096, 0); } finally { fs.closeSync(fd); }
  if (b.toString('latin1', 0, 4) !== 'wvpk') throw Error('Không phải tệp WavPack.'); const f = b.readUInt32LE(24), n = b.readUInt32LE(12) + b[11] * 2 ** 32; let sr = SR[(f >> 23) & 15] || 0;
  for (let p = 32, e = Math.min(4096, 8 + b.readUInt32LE(4)); p + 2 < e;) { const id = b[p]; let z = b[p + 1] * 2, h = 2; if (id & 0x80) { z += b.readUInt16LE(p + 2) * 512; h = 4; } if ((id & 0x3f) === 0x27) sr = b.readUIntLE(p + h, 3); p += h + z; }
  return { sr, bits: ((f & 3) + 1) * 8 - ((f >> 13) & 31), ch: f & 4 ? 1 : 2, dur: sr && n < 0xffffffff ? n / sr : 0 };
}
function find(file) { // vị trí thẻ APEv2 ở cuối tệp (có thể đứng trước ID3v1)
  const n = fs.statSync(file).size, fd = fs.openSync(file, 'r'); try { const rd = (p, z) => { const b = Buffer.alloc(z); fs.readSync(fd, b, 0, z, p); return b; }; let end = n; if (n > 128 && rd(n - 128, 3).toString('latin1') === 'TAG') end -= 128;
    if (end < 32) return { at: n }; const h = rd(end - 32, 32); if (h.toString('latin1', 0, 8) !== 'APETAGEX') return { at: n }; const size = h.readUInt32LE(12), count = h.readUInt32LE(16), head = h.readUInt32LE(20) & 0x80000000 ? 32 : 0; if (size > end || size > 5e7) return { at: n };
    return { at: end - size - head, count, body: rd(end - size, size - 32) }; } finally { fs.closeSync(fd); }
}
function read(file) { const t = find(file), o = {}; if (!t.body) return o; let p = 0; for (let i = 0; i < t.count && p + 8 < t.body.length; i++) { const z = t.body.readUInt32LE(p), fl = t.body.readUInt32LE(p + 4), e = t.body.indexOf(0, p + 8), k = t.body.toString('latin1', p + 8, e), v = t.body.subarray(e + 1, e + 1 + z); if ((fl >> 1 & 3) === 1) o[k] = Buffer.from(v); else o[k] = v.toString('utf8'); p = e + 1 + z; } return o; }
function write(file, tags) {
  const t = find(file), it = Object.entries(tags).filter(([, v]) => v !== '' && v != null).map(([k, v]) => { const d = Buffer.isBuffer(v) ? v : Buffer.from(String(v)), h = Buffer.alloc(8); h.writeUInt32LE(d.length, 0); h.writeUInt32LE(Buffer.isBuffer(v) ? 2 : 0, 4); return Buffer.concat([h, Buffer.from(k + '\0', 'latin1'), d]); }), body = Buffer.concat(it);
  const mk = fl => { const h = Buffer.alloc(32); h.write('APETAGEX', 'latin1'); h.writeUInt32LE(2000, 8); h.writeUInt32LE(body.length + 32, 12); h.writeUInt32LE(it.length, 16); h.writeUInt32LE(fl >>> 0, 20); return h; };
  const fd = fs.openSync(file, 'r+'); try { fs.writeSync(fd, Buffer.concat([mk(0xa0000000), body, mk(0x80000000)]), 0, body.length + 64, t.at); fs.ftruncateSync(fd, t.at + body.length + 64); } finally { fs.closeSync(fd); }
}
module.exports = { info, read, write };
