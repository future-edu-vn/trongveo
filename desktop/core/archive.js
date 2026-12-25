// Giải nén ZIP/RAR/7Z/TAR… bằng 7-Zip đóng kèm; hỗ trợ mật khẩu và RAR nhiều phần
const { spawn } = require('child_process'), path = require('path'), fs = require('fs');
const EXT = /\.(zip|rar|7z|tar|tgz|tar\.gz|tar\.xz|iso|zip\.001|7z\.001|rar\.001)$/i;
const isArchive = n => EXT.test(n);
// RAR/7z nhiều phần: trả về {first, base}; phần không phải đầu thì first=false
function volume(n) {
  let m = n.match(/^(.*)\.part0*(\d+)\.rar$/i); if (m) return { base: m[1].toLowerCase(), first: +m[2] === 1 };
  m = n.match(/^(.*\.(?:7z|zip|rar))\.(\d{3})$/i); if (m) return { base: m[1].toLowerCase(), first: +m[2] === 1 };
  m = n.match(/^(.*)\.r\d\d$/i); if (m) return { base: m[1].toLowerCase(), first: false };
  m = n.match(/^(.*)\.rar$/i); if (m) return { base: m[1].toLowerCase(), first: true };
  return null;
}
const isPart = n => { const v = volume(n); return !!v && !v.first; };
function run(bin, args, onLine) {
  return new Promise((ok, no) => {
    const p = spawn(bin, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); let out = '';
    const f = d => { out += d; if (out.length > 200000) out = out.slice(-100000); const m = String(d).match(/(\d+)%/g); if (m && onLine) onLine(parseInt(m.pop())); };
    p.stdout.on('data', f); p.stderr.on('data', f); p.on('error', no); p.on('close', c => ok({ code: c, out }));
  });
}
const isPw = o => /wrong password|cannot open encrypted|enter password|headers error.*password/i.test(o);
async function extract(bin, file, dest, passwords = [], onProgress) {
  fs.mkdirSync(dest, { recursive: true }); let last = '';
  for (const pw of ['', ...new Set(passwords.filter(Boolean))]) {
    const r = await run(bin, ['x', '-y', '-aou', '-bsp1', '-bb0', '-sccUTF-8', '-p' + pw, '-o' + dest, '--', file], onProgress);
    if (r.code === 0 || r.code === 1) return { password: pw };
    last = r.out;
    if (!isPw(r.out)) {
      if (/Missing volume|Unexpected end of (archive|data)/i.test(r.out)) throw Error('Thiếu phần của bộ tệp nén, hoặc tệp tải chưa đủ.');
      throw Error('Không giải nén được: tệp hỏng hoặc sai định dạng.');
    }
    for (const n of listAll(dest)) try { if (!fs.statSync(n).size) fs.unlinkSync(n); } catch {} // xóa tệp rỗng do thử sai mật khẩu
  }
  throw Object.assign(Error('Tệp nén có mật khẩu.'), { code: 'PASSWORD' });
}
function listAll(d, out = []) { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch {} for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) listAll(p, out); else if (e.isFile()) out.push(p); } return out; }
module.exports = { isArchive, isPart, volume, extract, listAll };
