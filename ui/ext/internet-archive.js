/* @trongveo
{ "id": "internet-archive", "name": "Internet Archive", "version": "1.0",
  "about": "Bản ghi hòa nhạc được nghệ sĩ cho phép chia sẻ và nhạc của các netlabel, nhiều bản có FLAC.",
  "hosts": ["archive.org", "*.archive.org"] }
*/
const KHO = { etree: 'Hòa nhạc', netlabels: 'Netlabel' }, giay = s => String(s || '').split(':').reduce((a, b) => a * 60 + parseFloat(b), 0) || 0;
async function tim(kho, tu, trang) {
  const q = `collection:${kho} AND mediatype:(${kho === 'etree' ? 'etree' : 'audio'})` + (tu ? ` AND (${tu.replace(/[^\p{L}\p{N}\s'-]/gu, ' ')})` : '');
  const u = new URLSearchParams({ q, rows: '40', page: String(trang), output: 'json' }); for (const f of ['identifier', 'title', 'creator', 'date']) u.append('fl[]', f); u.append('sort[]', 'downloads desc');
  const r = JSON.parse((await trongveo.fetch('https://archive.org/advancedsearch.php?' + u)).body).response;
  return { items: r.docs.map(d => ({ type: 'album', id: d.identifier, title: d.title, artist: [].concat(d.creator || '')[0], sub: (d.date || '').slice(0, 10), image: 'https://archive.org/services/img/' + d.identifier })), more: r.start + r.docs.length < r.numFound };
}
trongveo.register({
  sections: Object.entries(KHO).map(([id, name]) => ({ id, name })),
  list: (muc, trang) => tim(muc, '', trang),
  search: (tu, trang, muc) => tim(muc || 'etree', tu, trang),
  async album(id) {
    const m = JSON.parse((await trongveo.fetch('https://archive.org/metadata/' + encodeURIComponent(id))).body), bo = {};
    for (const f of m.files || []) { if (f.private === 'true') continue; const e = (f.name.match(/\.(flac|mp3|ogg)$/i) || [])[1]; if (e) { const k = f.name.replace(/\.[^.]+$/, '').replace(/_(vbr|64kb)$/i, ''), o = bo[k] = bo[k] || {}; o[e.toLowerCase()] = f; } }
    const link = f => 'https://archive.org/download/' + encodeURIComponent(id) + '/' + f.name.split('/').map(encodeURIComponent).join('/');
    return { title: [].concat(m.metadata.title)[0], artist: [].concat(m.metadata.creator || '')[0], tracks: Object.entries(bo).sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true })).map(([k, o]) => { const t = o.flac || o.mp3 || o.ogg, p = o.flac || o.mp3 || o.ogg; return { title: t.title || k.split('/').pop(), artist: t.artist || t.creator || '', dur: giay(t.length), fmt: t.name.split('.').pop().toUpperCase(), play: { url: link(p), name: p.name.split('/').pop() }, file: { url: link(t), name: t.name.split('/').pop() } }; }) };
  },
});
