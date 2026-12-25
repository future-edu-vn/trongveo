// Phần dùng chung cho Windows và Android, không cần Node
const AUDIO = /\.(flac|wav|m4a|m4b|alac|aac|wv|mp3|opus|ogg|oga|ape|aif|aiff|dsf|dff|wma|tta|tak|mka)$/i;
const fold = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const norm = s => fold(s).replace(/\((feat|ft)[^)]*\)|\[[^\]]*\]|\b(feat|ft)\.? .*/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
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
module.exports = { AUDIO, fold, norm, isArchive, isPart, volume, smart };
