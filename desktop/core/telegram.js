// Telegram bằng tài khoản của chính người dùng (MTProto)
const { TelegramClient, Api } = require('telegram'), { StringSession } = require('telegram/sessions'), { Logger } = require('telegram/extensions/Logger'), bigInt = require('big-integer');
const A = require('./chung'), { AUDIO } = A;
const gap = 45 * 60;
// Gom tin nhắn (cũ → mới) thành album: ảnh bìa mở album, các tệp theo sau thuộc album đó
function groupAlbums(msgs) {
  const out = []; let cur = null;
  const open = m => { cur = { id: m.id, date: m.date, title: '', caption: '', cover: null, files: [] }; out.push(cur); return cur; };
  for (const m of msgs) {
    if (m.photo) { if (!cur || cur.files.length || cur.cover) open(m); cur.cover = m.photo; cur.caption = m.text || ''; cur.last = m; continue; }
    if (!m.file) { if (m.text && !m.service) { if (!cur || cur.files.length) { open(m); } if (!cur.caption) cur.caption = m.text; cur.last = m; } continue; }
    const p = cur && cur.last;
    if (!cur || (cur.files.length || !cur.cover) && !(p.group && p.group === m.group) && (m.date - p.date > gap || (m.file.album && p.file && p.file.album && m.file.album !== p.file.album) || p.from !== m.from)) open(m);
    else if (!cur.files.length && m.date - p.date > gap) open(m);
    cur.files.push(m.file); if (m.text && !cur.caption) cur.caption = m.text; cur.last = m;
  }
  return out.filter(a => a.files.length).map(({ last, ...a }) => {
    const line = a.caption.split('\n').map(s => s.trim()).find(s => s && !/^[#@]|^https?:/.test(s)), art = [...new Set(a.files.map(f => f.artist).filter(Boolean))];
    a.title = (line || a.files[0].album || (art.length === 1 ? art[0] : art.length ? 'Nhiều nghệ sĩ' : a.files[0].name)).slice(0, 140); return a;
  });
}
class Telegram {
  constructor({ load, store, emit }) { Object.assign(this, { load, store, emit }); this.docs = new Map(); this.ent = new Map(); }
  async connect() {
    if (this.c && this.c.connected) return this.c; const s = this.load(); if (!s.apiId || !s.apiHash) throw Object.assign(Error('Chưa nhập API ID.'), { code: 'NOAPI' });
    this.c = new TelegramClient(new StringSession(s.session || ''), +s.apiId, s.apiHash, { connectionRetries: 5, useWSS: typeof window !== 'undefined', baseLogger: new Logger('none'), deviceModel: 'Trong Veo', appVersion: '1.0' });
    this.c.setLogLevel && this.c.setLogLevel('none'); await this.c.connect(); return this.c;
  }
  async status() { const s = this.load(); if (!s.apiId) return { state: 'noapi' }; if (!s.session) return { state: 'out' }; try { const c = await this.connect(); if (!await c.isUserAuthorized()) return { state: 'out' }; const me = await c.getMe(); return { state: 'in', name: [me.firstName, me.lastName].filter(Boolean).join(' ') }; } catch (e) { return { state: 'error', error: e.message }; } }
  async login() { // đăng nhập bằng mã QR; mật khẩu 2 lớp hỏi qua giao diện
    const s = this.load(), c = await this.connect();
    await c.signInUserWithQrCode({ apiId: +s.apiId, apiHash: s.apiHash }, { qrCode: async q => this.emit('tg-qr', 'tg://login?token=' + Buffer.from(q.token).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')), password: hint => new Promise(r => { this.pw = r; this.emit('tg-password', hint || ''); }), onError: async e => { this.emit('tg-error', /PASSWORD_HASH_INVALID/.test(e.message) ? 'Mật khẩu không đúng.' : e.message); return !/PASSWORD_HASH_INVALID/.test(e.message); } });
    this.store({ session: c.session.save() }); return this.status();
  }
  async loginPhone(phone) { // trên điện thoại: không tự quét được mã QR của chính mình
    const s = this.load(), c = await this.connect(); let fail = null;
    await c.signInUser({ apiId: +s.apiId, apiHash: s.apiHash }, { phoneNumber: async () => phone, phoneCode: async app => new Promise((r, no) => { this.code = v => v ? r(v) : no(Error('Đã hủy đăng nhập.')); this.emit('tg-code', !!app); }), password: hint => new Promise((r, no) => { this.pw = v => v ? r(v) : no(Error('Đã hủy đăng nhập.')); this.emit('tg-password', hint || ''); }),
      onError: async e => { const m = e.message; if (/PHONE_CODE_INVALID/.test(m)) { this.emit('tg-error', 'Mã không đúng.'); return false; } if (/PASSWORD_HASH_INVALID/.test(m)) { this.emit('tg-error', 'Mật khẩu không đúng.'); return false; } fail = /PHONE_NUMBER_INVALID/.test(m) ? 'Số điện thoại không đúng. Nhập cả mã nước, ví dụ +84.' : e.seconds ? `Telegram yêu cầu chờ ${Math.ceil(e.seconds / 60)} phút.` : m; return true; } }).catch(e => { throw Error(fail || e.message); });
    this.store({ session: c.session.save() }); return this.status();
  }
  codeIs(v) { if (this.code) { this.code(v); this.code = null; } }
  password(p) { if (this.pw) { this.pw(p); this.pw = null; } }
  async logout() { try { const c = await this.connect(); await c.invoke(new Api.auth.LogOut()); await c.disconnect(); } catch {} this.c = null; this.store({ session: '' }); }
  async dialogs() { const c = await this.connect(), l = await c.getDialogs({ limit: 300 }); return l.filter(d => d.isGroup || d.isChannel).map(d => { const id = String(d.id); this.ent.set(id, d.inputEntity); return { id, name: d.title || d.name, forum: !!d.entity.forum, locked: !!d.entity.noforwards }; }); }
  async open(link) { // t.me/ten hoặc t.me/ten/123
    const c = await this.connect(), m = link.match(/(?:t|telegram)\.me\/(?:s\/)?(c\/)?([\w+]+)(?:\/(\d+))?(?:\/(\d+))?/); if (!m || m[2].startsWith('+') || m[2] === 'joinchat') throw Error('Link mời vào nhóm: hãy tham gia nhóm trong Telegram trước, rồi chọn nhóm trong danh sách.');
    const e = await c.getEntity(m[1] ? bigInt('-100' + m[2]) : m[2]), id = String(await c.getPeerId(e)); this.ent.set(id, await c.getInputEntity(e)); return { id, name: e.title || m[2], forum: !!e.forum, locked: !!e.noforwards, msg: +(m[4] || m[3]) || 0 };
  }
  async peer(id) { if (!this.ent.has(id)) await this.dialogs(); const e = this.ent.get(id); if (!e) throw Error('Không tìm thấy nhóm này trong tài khoản.'); return e; }
  async topics(id) { const c = await this.connect(), r = await c.invoke(new Api.channels.GetForumTopics({ channel: await this.peer(id), limit: 100, offsetDate: 0, offsetId: 0, offsetTopic: 0 })); return r.topics.filter(t => t.title).map(t => ({ id: t.id, name: t.title })); }
  simple(m, chat) {
    const o = { id: m.id, date: m.date, text: m.message || '', from: String(m.postAuthor || m.senderId || ''), group: m.groupedId ? String(m.groupedId) : null, service: m.className === 'MessageService' };
    if (m.photo) { this.docs.set(`${chat}/${m.id}`, m); o.photo = { chat, msg: m.id }; }
    const d = m.document; if (d) {
      const at = d.attributes.find(a => a.className === 'DocumentAttributeAudio'), fn = d.attributes.find(a => a.className === 'DocumentAttributeFilename'), name = fn ? fn.fileName : at && at.title ? `${at.performer ? at.performer + ' - ' : ''}${at.title}.mp3` : '';
      if (!(at && at.voice) && (AUDIO.test(name) || A.isArchive(name) || A.isPart(name) || at)) { this.docs.set(`${chat}/${m.id}`, m);
        o.file = { chat, msg: m.id, name, size: Number(d.size), dur: at ? at.duration : 0, title: at && at.title || '', artist: at && at.performer || '', audio: !!at || AUDIO.test(name), thumb: !!(d.thumbs && d.thumbs.length), locked: !!m.noforwards }; }
    } return o;
  }
  async albums(chat, { topic, before = 0, q = '' } = {}) {
    const c = await this.connect(), p = await this.peer(chat), l = await c.getMessages(p, { limit: 200, offsetId: before, ...(topic ? { replyTo: topic } : {}), ...(q ? { search: q } : {}) });
    const s = l.map(m => this.simple(m, chat)).reverse(); return { albums: groupAlbums(s).reverse(), next: l.length >= 200 ? l[l.length - 1].id : 0 };
  }
  async msg({ chat, msg }) { const k = `${chat}/${msg}`; if (!this.docs.has(k)) { const c = await this.connect(), [m] = await c.getMessages(await this.peer(chat), { ids: [msg] }); if (!m) throw Error('Tin nhắn đã bị xóa.'); this.docs.set(k, m); } return this.docs.get(k); }
  async image(ref) { const c = await this.connect(), m = await this.msg(ref); return m.photo ? c.downloadMedia(m, {}) : c.downloadMedia(m, { thumb: m.document.thumbs.length - 1 }); }
  async chunk(ref, pos) { for await (const b of this.chunks(ref, pos)) return b; return Buffer.alloc(0); }
  async *chunks(ref, offset = 0, signal) {
    const c = await this.connect(); for (let tries = 0, pos = offset; ;) { const m = await this.msg(ref); if (m.noforwards) throw Error('Nhóm này đã khóa lưu nội dung, ứng dụng không tải được.');
      try { for await (const b of c.iterDownload({ file: m.media, offset: bigInt(pos), requestSize: 512 * 1024, fileSize: m.document.size })) { if (signal && signal.aborted) return; pos += b.length; tries = 0; yield Buffer.from(b); } return; }
      catch (e) { if (signal && signal.aborted) return; if (++tries > 4) throw e; if (/FILE_REFERENCE/.test(e.message)) this.docs.delete(`${ref.chat}/${ref.msg}`); await new Promise(r => setTimeout(r, (e.seconds || tries) * 1000)); } }
  }
}
module.exports = { Telegram, groupAlbums };
