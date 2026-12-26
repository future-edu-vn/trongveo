const t = require('node:test'), as = require('assert'), { taoXe } = require('../desktop/core/xe');
const b = (id, title, artist, album, o = {}) => ({ id, title, artist, album, path: `/m/${album}/${id}.flac`, dur: 100, trackNo: 1, disc: 0, added: 1, cover: id + '?v=2', ...o });
t('thư viện cho màn hình xe', () => {
  const x = taoXe({ tracks: [b('b2', 'Bến', 'Hải Yến; Minh', 'Phố', { trackNo: 2, liked: true, added: 9 }), b('a1', 'Âm', 'Hải Yến', 'Phố', { last: 5 }), b('c3', 'Đò', '', '')], ds: [{ id: 'p', name: 'Tối', ids: ['c3', 'mat', 'a1'] }, { id: 'r', name: 'Lọc', rules: [] }], smart: () => ['b2'], radio: [{ uuid: 'u', title: 'VOV', url: 'https://a/b' }, { uuid: 'x', title: 'Hỏng', url: 'javascript:1' }] });
  as.deepEqual(x.nut.goc[2], ['nhac', 'album', 'danhsach', 'radio']); as.deepEqual(x.nut.tatca[2], ['a1', 'b2', 'c3']); as.deepEqual(x.nut.thich[2], ['b2']); as.deepEqual(x.nut.vuanghe[2], ['a1']); as.equal(x.nut.moi[2][0], 'b2');
  as.equal(x.nut.album[2].length, 1); const a = x.nut[x.nut.album[2][0]]; as.deepEqual(a[2], ['a1', 'b2']); as.equal(a[3], 'a1'); as.equal(x.nut.album[4], 'l'); as.deepEqual(x.nut['ds:p'][2], ['c3', 'a1']); as.deepEqual(x.nut['ds:r'][2], ['b2']); as.deepEqual(x.nut['ns:minh'][2], ['b2']);
  as.deepEqual(x.nut.radio[2], ['rd:u']); as.equal(x.bai.a1[4], 'a1'); as.deepEqual(taoXe({ tracks: [] }).nut.goc[2], []);
});
