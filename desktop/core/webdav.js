// WebDAV: NAS Synology, QNAP, TrueNAS, Nextcloud…
const { unhtml } = require('./links');
const auth = s => s.user ? { authorization: 'Basic ' + Buffer.from(`${s.user}:${s.pass || ''}`).toString('base64') } : {};
function parse(xml, self) {
  const out = []; for (const r of xml.match(/<(?:\w+:)?response[\s>][\s\S]*?<\/(?:\w+:)?response>/gi) || []) {
    const g = n => { const m = r.match(new RegExp(`<(?:\\w+:)?${n}[^>]*>([\\s\\S]*?)</(?:\\w+:)?${n}>`, 'i')); return m ? unhtml(m[1].trim()) : ''; };
    const href = new URL(g('href'), self).href, dir = /<(?:\w+:)?collection\s*\/?>/i.test(r); if (href.replace(/\/$/, '') === new URL(self).href.replace(/\/$/, '')) continue;
    out.push({ url: href, name: decodeURIComponent(new URL(href).pathname.replace(/\/$/, '').split('/').pop()), dir, size: +g('getcontentlength') || 0 });
  } return out.sort((a, b) => b.dir - a.dir || a.name.localeCompare(b.name, 'vi', { numeric: true }));
}
async function list(src, url, f = fetch) {
  url = url || src.url; if (!url.endsWith('/')) url += '/'; if (new URL(url).origin !== new URL(src.url).origin) throw Error('Địa chỉ không thuộc máy chủ này.');
  const r = await f(url, { method: 'PROPFIND', headers: { depth: '1', 'content-type': 'application/xml', ...auth(src) }, body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontentlength/></d:prop></d:propfind>' });
  if (r.status === 401) throw Error('Sai tên đăng nhập hoặc mật khẩu.'); if (r.status !== 207) throw Error(`Máy chủ không trả lời theo chuẩn WebDAV (mã ${r.status}).`); return parse(await r.text(), url);
}
module.exports = { list, auth, parse };
