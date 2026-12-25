// Nhận link → danh sách tệp tải được. Mỗi tệp: {name, url, size?, headers?, dir?, crypt?, fresh?}
const crypto = require('crypto');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const err = (m, code) => Object.assign(new Error(m), { code });
const unhtml = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function kind(link) {
  let u; try { u = new URL(link.trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const h = u.hostname.toLowerCase(), is = d => h === d || h.endsWith('.' + d);
  if (is('drive.google.com') || is('docs.google.com') || is('drive.usercontent.google.com')) return 'drive';
  if (is('mediafire.com')) return /^\/(folder\/|\?)/.test(u.pathname + u.search) ? 'mediafire-folder' : 'mediafire';
  if (is('dropbox.com') || is('dropboxusercontent.com')) return 'dropbox';
  if (is('transfer.it')) return 'transferit';
  if (is('mega.nz') || is('mega.co.nz') || is('mega.io')) return 'mega';
  if (is('t.me') || is('telegram.me')) return 'telegram';
  if (is('youtube.com') || is('youtu.be')) return 'youtube';
  return 'direct';
}
// Tách mọi link trong một đoạn văn bản dán vào
const extract = t => [...new Set((t.match(/https?:\/\/[^\s<>"'`]+/g) || []).map(s => s.replace(/[),.;\]]+$/, '')))];

function nameFrom(res, url) {
  const cd = res.headers.get('content-disposition') || '';
  let m = cd.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (m) try { return decodeURIComponent(m[1].replace(/"/g, '')); } catch {}
  m = cd.match(/filename\s*=\s*"((?:[^"\\]|\\.)*)"/i) || cd.match(/filename\s*=\s*([^;]+)/i);
  if (m) { // header là latin1, tên thật thường là UTF-8
    const raw = m[1].trim(); const b = Buffer.from(raw, 'latin1').toString('utf8');
    return b.includes('\ufffd') ? raw : b;
  }
  const last = new URL(url).pathname.split('/').filter(Boolean).pop() || 'tep-tai-ve';
  try { return decodeURIComponent(last); } catch { return last; }
}

async function text(url, f, opt = {}) {
  const r = await f(url, { ...opt, headers: { 'user-agent': UA, ...(opt.headers || {}) } });
  if (r.status === 404) throw err('Link không còn tồn tại (404).');
  if (r.status === 403 || r.status === 429) throw err(`Máy chủ từ chối (${r.status}). Có thể link đã hết lượt tải hoặc cần mở bằng trình duyệt.`);
  if (!r.ok) throw err(`Máy chủ trả lỗi ${r.status}.`);
  return r.text();
}

/* ---------- Google Drive ---------- */
function driveId(link) {
  const u = new URL(link);
  let m = u.pathname.match(/\/folders\/([\w-]+)/); if (m) return { folder: m[1] };
  m = u.pathname.match(/\/d\/([\w-]+)/) || [0, u.searchParams.get('id')];
  if (!m[1]) throw err('Không đọc được mã tệp Google Drive trong link.');
  if (/folderview/.test(u.pathname)) return { folder: m[1] };
  return { file: m[1], key: u.searchParams.get('resourcekey') };
}
const driveUrl = (id, key) => `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t${key ? '&resourcekey=' + key : ''}`;
function parseDriveFolder(html) {
  const out = [], title = unhtml((html.match(/<title>([^<]*)<\/title>/) || [])[1] || 'Google Drive');
  const re = /<a href="([^"]+)"[^>]*>[\s\S]*?<div class="flip-entry-title">([^<]*)<\/div>/g; let m;
  while ((m = re.exec(html))) {
    const href = unhtml(m[1]), name = unhtml(m[2]);
    const fo = href.match(/\/folders\/([\w-]+)/), fi = href.match(/\/d\/([\w-]+)/) || href.match(/[?&]id=([\w-]+)/);
    if (fo) out.push({ folder: fo[1], name });
    else if (fi) out.push({ file: fi[1], name, native: /docs\.google\.com\/(document|spreadsheets|presentation)/.test(href) });
  }
  return { title, items: out };
}
const driveFolder = async (id, f) => parseDriveFolder(await text(`https://drive.google.com/embeddedfolderview?id=${id}#list`, f));
async function drive(link, f) {
  const d = driveId(link);
  if (d.file) return { files: [{ url: driveUrl(d.file, d.key), name: null }] };
  const files = []; let title = null, seen = new Set();
  const walk = async (id, dir, depth) => {
    if (depth > 6 || seen.has(id) || files.length > 5000) return; seen.add(id);
    const r = await driveFolder(id, f); title = title || r.title;
    for (const it of r.items) it.folder ? await walk(it.folder, [...dir, it.name], depth + 1)
      : it.native || files.push({ url: driveUrl(it.file), name: it.name, dir });
  };
  await walk(d.folder, [], 0);
  if (!files.length) throw err('Thư mục Drive trống hoặc chưa được chia sẻ công khai.');
  return { title, files };
}

/* ---------- MediaFire ---------- */
function parseMediafire(html) {
  let m = html.match(/id="downloadButton"[\s\S]{0,2000}?data-scrambled-url="([^"]+)"/) || html.match(/data-scrambled-url="([^"]+)"/);
  if (m) { const u = Buffer.from(m[1], 'base64').toString(); if (/^https?:/.test(u)) return u; }
  m = html.match(/href="(https?:\/\/download\d*\.mediafire\.com\/[^"]+)"/) || html.match(/(https?:\/\/download\d*\.mediafire\.com\/[^"'\s\\]+)/);
  return m ? unhtml(m[1]) : null;
}
async function mediafire(link, f) {
  if (/^https?:\/\/download\d*\.mediafire\.com\//.test(link)) return { files: [{ url: link, name: null }] };
  const url = parseMediafire(await text(link, f));
  if (!url) throw err('Không lấy được link tải từ MediaFire. Tệp có thể đã bị gỡ hoặc trang đang yêu cầu xác minh.');
  return { files: [{ url, name: decodeURIComponent(new URL(url).pathname.split('/').pop().replace(/\+/g, ' ')), page: link }] };
}
async function mediafireFolder(link, f) {
  const u = new URL(link), key = (u.pathname.match(/\/folder\/(\w+)/) || [])[1] || u.search.slice(1).split('&')[0];
  const files = []; let title;
  const api = async (p) => JSON.parse(await text('https://www.mediafire.com/api/1.5/folder/' + p + '&response_format=json', f)).response;
  const walk = async (k, dir, depth) => {
    if (depth > 6) return;
    for (const type of ['files', 'folders']) for (let c = 1; c < 100; c++) {
      const r = (await api(`get_content.php?folder_key=${k}&content_type=${type}&chunk=${c}&chunk_size=100`)).folder_content;
      for (const x of r.files || []) files.push({ page: x.links.normal_download, url: null, name: x.filename, size: +x.size, dir });
      for (const x of r.folders || []) await walk(x.folderkey, [...dir, x.name], depth + 1);
      if (r.more_chunks !== 'yes') break;
    }
  };
  try { title = (await api(`get_info.php?folder_key=${key}`)).folder_info.name; } catch {}
  await walk(key, [], 0);
  if (!files.length) throw err('Thư mục MediaFire trống hoặc không còn tồn tại.');
  return { title, files };
}

/* ---------- transfer.it (nền MEGA, mã hóa AES-CTR) ---------- */
const b64u = s => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64'), b64url = b => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const xor8 = k => k.length >= 32 ? Buffer.from(k.subarray(0, 16).map((b, i) => b ^ k[16 + i])) : k.subarray(0, 16);
function megaAttr(a, k) {
  let raw = b64u(a); if (raw.length % 16) raw = Buffer.concat([raw, Buffer.alloc(16 - raw.length % 16)]);
  const d = crypto.createDecipheriv('aes-128-cbc', xor8(k), Buffer.alloc(16)).setAutoPadding(false);
  const s = Buffer.concat([d.update(raw), d.final()]).toString('utf8');
  if (!s.startsWith('MEGA')) return null;
  try { return JSON.parse(s.slice(4, s.lastIndexOf('}') + 1)); } catch { return null; }
}
async function mega(payload, xh, pw, f) {
  for (let i = 0; ; i++) {
    const r = await f(`https://bt7.api.mega.co.nz/cs?id=${Math.random() * 1e9 | 0}&x=${xh}${pw ? '&pw=' + pw : ''}`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify([payload]) });
    let d = await r.json(); if (Array.isArray(d)) d = d[0];
    if (typeof d !== 'number') return d;
    if (d === -3 && i < 5) { await new Promise(s => setTimeout(s, 1000 * (i + 1))); continue; }
    if (d === -14) throw err(pw ? 'Sai mật khẩu của link transfer.it.' : 'Link transfer.it này có mật khẩu.', 'LINK_PASSWORD');
    if (d === -9 || d === -16) throw err('Link transfer.it đã hết hạn hoặc bị gỡ.');
    throw err(`transfer.it trả lỗi ${d}.`);
  }
}
const megaPw = (xh, p) => { const t = b64u(xh).subarray(-6); return b64url(crypto.pbkdf2Sync(p.trim(), Buffer.concat([t, t, t]), 1e5, 32, 'sha256')); };
async function transferit(link, f, { password } = {}) {
  const xh = (new URL(link).pathname.match(/\/t\/([\w-]{12})/) || [])[1];
  if (!xh) throw err('Link transfer.it không đúng dạng.');
  const pw = password ? megaPw(xh, password) : null;
  const r = await mega({ a: 'f', c: 1, r: 1 }, xh, pw, f), by = {}, files = [];
  for (const n of r.f || []) { const k = n.k ? b64u(n.k) : null, at = k && n.a ? megaAttr(n.a, k) : null; by[n.h] = { ...n, key: k, name: at && (at.n || at.name) }; }
  const all = Object.values(by), root = all.find(n => n.t && !by[n.p]);
  for (const n of all) if (n.t === 0) {
    const dir = []; let p = by[n.p]; while (p && p !== root) { dir.unshift(p.name || p.h); p = by[p.p]; }
    files.push({ name: n.name || n.h, size: n.s, dir, mega: { xh, h: n.h, pw }, url: null, crypt: { key: xor8(n.key).toString('hex'), nonce: n.key.subarray(16, 24).toString('hex') } });
  }
  if (!files.length) throw err('Không thấy tệp nào trong link transfer.it.');
  return { title: root && root.name, files };
}

/* ---------- mega.nz: link tệp và thư mục công khai, khóa giải mã nằm sau dấu # ---------- */
function megaLink(link) { const u = new URL(link), h = decodeURIComponent(u.hash); let m = u.pathname.match(/^\/(file|folder)\/([\w-]{8})/); if (m) { const [k, ...r] = h.slice(1).split('/'); return { loai: m[1], id: m[2], khoa: k, con: r[0] === 'folder' ? r[1] : '', tep: r[0] === 'file' ? r[1] : '' }; } m = h.match(/^#(F?)!([\w-]{8})(?:!([\w-]+))?(?:!([\w-]{8}))?/); return m ? { loai: m[1] ? 'folder' : 'file', id: m[2], khoa: m[3] || '', con: m[4] || '', tep: '' } : null; }
const MEGA = { '-2': 'Link MEGA không đúng dạng.', '-6': 'Link MEGA có quá nhiều người đang tải. Hãy thử lại sau.', '-9': 'Link MEGA không còn tồn tại.', '-11': 'Link MEGA không cho truy cập.', '-14': 'Khóa giải mã trong link MEGA chưa đúng.', '-16': 'Link MEGA đã bị gỡ.', '-17': 'MEGA báo mạng này đã dùng hết lượng tải miễn phí. Hãy đợi vài giờ rồi bấm tải tiếp.', '-18': 'Tệp trên MEGA tạm thời chưa truy cập được. Hãy thử lại sau.' };
async function megaNz(payload, n, f) { for (let i = 0; ; i++) { const r = await f(`https://g.api.mega.co.nz/cs?id=${Math.random() * 1e9 | 0}${n ? '&n=' + n : ''}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify([payload]) }); let d; try { d = await r.json(); } catch { d = r.status >= 500 ? -3 : null; } if (Array.isArray(d)) d = d[0]; if (d && typeof d === 'object') { if (typeof d.e === 'number' && d.e < 0) d = d.e; else return d; } if ((d === -3 || d === -4) && i < 5) { await new Promise(s => setTimeout(s, 1000 * 2 ** i)); continue; } throw err(MEGA[d] || `MEGA trả lỗi ${d ?? r.status}.`); } }
const moKhoa = (k, m) => { const d = crypto.createDecipheriv('aes-128-ecb', m, null).setAutoPadding(false); return Buffer.concat([d.update(k), d.final()]); }, khoaTep = k => ({ key: xor8(k).toString('hex'), nonce: k.subarray(16, 24).toString('hex') });
async function megaNzResolve(link, f) {
  const l = megaLink(link); if (!l) throw err('Link MEGA không đúng dạng.'); if (!l.khoa) throw err('Link MEGA thiếu khóa giải mã. Hãy chép cả phần sau dấu #.'); const kh = b64u(l.khoa);
  if (l.loai === 'file') { if (kh.length !== 32) throw err(MEGA[-14]); const r = await megaNz({ a: 'g', p: l.id }, '', f), at = r.at && megaAttr(r.at, kh); if (!at) throw err(MEGA[-14]); return { files: [{ name: at.n, size: r.s, dir: [], url: null, mega: { p: l.id }, crypt: khoaTep(kh) }] }; }
  if (kh.length !== 16) throw err(MEGA[-14]); const r = await megaNz({ a: 'f', c: 1, r: 1, ca: 1 }, l.id, f), by = {}, files = [];
  for (const n of r.f || []) { let k = null, at = null; for (const p of String(n.k || '').split('/')) try { const x = moKhoa(b64u(p.split(':').pop()), kh); if (x.length !== (n.t ? 16 : 32)) continue; const a = megaAttr(n.a, x); if (a) { k = x; at = a; break; } } catch {} by[n.h] = { ...n, key: k, name: at && at.n }; }
  const all = Object.values(by), goc = by[l.con] || all.find(n => n.t && !by[n.p]); if (goc && !goc.key) throw err(MEGA[-14]);
  for (const n of all) if (n.t === 0 && n.key && (!l.tep || n.h === l.tep)) { const dir = []; let p = by[n.p]; while (p && p !== goc) { dir.unshift(p.name || p.h); p = by[p.p]; } if (!p && !l.tep) continue; files.push({ name: n.name || n.h, size: n.s, dir: l.tep ? [] : dir, url: null, mega: { n: l.id, h: n.h }, crypt: khoaTep(n.key) }); }
  if (!files.length) throw err('Thư mục MEGA này trống.'); files.sort((a, b) => [...a.dir, a.name].join('/').localeCompare([...b.dir, b.name].join('/'), 'vi', { numeric: true })); return { title: l.tep ? '' : goc && goc.name, files };
}

/* ---------- Chung ---------- */
function dropbox(link) {
  const u = new URL(link); if (u.hostname.endsWith('dropbox.com')) u.searchParams.set('dl', '1');
  return { files: [{ url: u.href, name: null }] };
}
async function resolve(link, { fetch: f = fetch, password } = {}) {
  switch (kind(link)) {
    case 'drive': return drive(link, f);
    case 'mediafire': return mediafire(link, f);
    case 'mediafire-folder': return mediafireFolder(link, f);
    case 'dropbox': return dropbox(link);
    case 'transferit': return transferit(link, f, { password });
    case 'mega': return megaNzResolve(link, f);
    case 'direct': return { files: [{ url: link, name: null }] };
    case 'telegram': throw err('Link Telegram: mở mục Telegram để xem và tải album.', 'TELEGRAM');
    case 'youtube': throw err('Ứng dụng chỉ phát YouTube trong mục YouTube, không tải về.', 'YOUTUBE');
    default: throw err('Link không hợp lệ.');
  }
}
// Link tạm (MediaFire, MEGA) phải xin lại ngay trước khi tải và khi hết hạn
async function freshUrl(file, f = fetch) {
  if (file.mega && !file.mega.xh) { const g = (await megaNz({ a: 'g', g: 1, ssl: 2, ...(file.mega.p ? { p: file.mega.p } : { n: file.mega.h }) }, file.mega.n, f)).g; if (!g) throw err(MEGA[-17]); return String(g).replace(/^http:/, 'https:'); }
  if (file.mega) return (await mega({ a: 'g', n: file.mega.h, g: 1, ssl: 1 }, file.mega.xh, file.mega.pw, f)).g;
  if (file.page) return (await mediafire(file.page, f)).files[0].url;
  return file.url;
}
module.exports = { megaLink, kind, extract, resolve, freshUrl, nameFrom, driveFolder, driveUrl, driveId, parseDriveFolder, parseMediafire, megaAttr, xor8, unhtml, UA };
