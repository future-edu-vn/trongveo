// Gói Trọn bộ, dùng chung tài khoản với Liền Mạch. Giấy phép do máy chủ ký Ed25519; ở đây chỉ kiểm chữ ký, không có khóa riêng nào.
// Cách tính trùng với apps/desktop/src-tauri/src/account.rs của Liền Mạch: sửa một bên thì sửa bên kia.
const nacl = require('tweetnacl'), NGAY = 864e5, TE = new TextEncoder(), TD = new TextDecoder();
const go = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const TEN = { mo: 'Đang miễn phí', 'dung-thu': 'Dùng thử', 'tron-bo': 'Trọn bộ', 'mien-phi': 'Miễn phí' };
/** Ba phong cách Đang phát luôn miễn phí. */
const KIEU_MO = ['sonmai', 'toigian', 'laixe'];

class BanQuyen {
  /* o: tk (TaiKhoan), cfg { mayChu, khoaCong, moDen }, fetch, may (mã máy), ten, nenTang, doc()/luu(d), bao(tên, dữ liệu) */
  constructor(o) { Object.assign(this, o); const c = o.cfg || {}; this.co = !!(o.tk.co && c.mayChu && c.khoaCong); this.D = { giai: '', giay: '', thay: 0, ...(o.doc() || {}) }; this.loi = ''; }
  ghi(v) { Object.assign(this.D, v); this.luu(this.D); }
  xem(g, loai) { try { const [b, k] = String(g).split('.'), key = go(this.cfg.khoaCong), ky = go(k); if (key.length !== 32 || ky.length !== 64 || !nacl.sign.detached.verify(TE.encode(b), ky, key)) return null; const v = JSON.parse(TD.decode(go(b))); return v.v === 1 && v.loai === loai ? v : null; } catch { return null; } }
  goi(gio = Date.now()) {
    if (!this.co) return { goi: 'mo', han: null }; const p = this.tk.phien; gio = Math.max(gio, this.D.thay || 0);   // vặn lùi đồng hồ không kéo dài hạn
    const g = this.xem(this.D.giai, 'giai-doan'), l = this.xem(this.D.giay, 'giay-phep');
    if (l && p && l.may === this.may && l.uid === p.uid && l.het > gio && !(l.goi === 'mo' && g && g.giaiDoan !== 'mo' && g.luc >= l.luc)) return { goi: l.goi, han: l.han };
    const den = this.cfg.moDen || 0; return { goi: (g ? g.giaiDoan === 'mo' && (gio < den || gio - g.luc < 30 * NGAY) : gio < den) ? 'mo' : 'mien-phi', han: null };
  }
  can(viec) { if (this.goi().goi === 'mien-phi') throw Object.assign(Error(`${viec} nằm trong gói Trọn bộ. Mở Cài đặt, mục Tài khoản để dùng thử hoặc nâng cấp.`), { code: 'NANG_CAP' }); }
  trangThai() { const gio = Date.now(); if (this.co && gio > (this.D.thay || 0) + 36e5) this.ghi({ thay: gio }); const q = this.goi(gio); return { co: this.co, ...q, ten: TEN[q.goi] || q.goi, may: this.may, loi: this.loi }; }
  ai() { return { may: this.may, ten: String(this.ten || 'Máy của tôi').slice(0, 60), nenTang: this.nenTang, app: 'trong-veo' }; }
  async hoi(cach, duong, than, tu = true) { const { ma, j } = await this.tk.goi(this.cfg.mayChu + duong, { method: cach, headers: { ...(tu ? { authorization: 'Bearer ' + await this.tk.token() } : {}), ...(than ? { 'content-type': 'application/json' } : {}) }, body: than ? JSON.stringify(than) : undefined }); if (ma === 200) return j; if (ma === 401) this.tk._t = null; throw Object.assign(Error(j.thu || `Máy chủ tài khoản báo lỗi (${ma}).`), { code: j.loi }); }
  /** Hỏi lại giai đoạn và giấy phép. Mất mạng thì giấy cũ vẫn dùng được tới khi hết hạn ngoại tuyến. */
  async lamMoi() { if (!this.co) return this.trangThai(); this.loi = '';
    try { const j = await this.hoi('GET', '/v1/giai-doan', null, false), v = this.xem(j.giay, 'giai-doan'); if (v) this.ghi({ giai: j.giay, thay: v.luc });
      if (this.tk.phien) { const { giay } = await this.hoi('POST', '/v1/giay-phep', this.ai()); if (!this.xem(giay, 'giay-phep')) throw Error('Giấy phép máy chủ gửi về không hợp lệ.'); this.ghi({ giay }); } } catch (e) { this.loi = e.message; throw e; } finally { this.bao('ban-quyen', this.trangThai()); } return this.trangThai(); }
  khoiDong() { if (!this.co) return; const l = () => this.lamMoi().catch(() => {}); setTimeout(l, 2500).unref?.(); clearInterval(this._g); this._g = setInterval(l, 432e5); this._g.unref?.(); }
  tongQuan() { return this.hoi('GET', '/v1/tai-khoan'); }
  async dungThu() { await this.hoi('POST', '/v1/dung-thu', this.ai()); return this.lamMoi(); }
  don(goi) { return this.hoi('POST', '/v1/don', { goi }); }
  goMay(may) { return this.hoi('POST', '/v1/go-may', { may }); }
  xoa() { return this.co ? this.hoi('POST', '/v1/xoa', {}) : null; }
  quen() { this.ghi({ giay: '' }); this.bao('ban-quyen', this.trangThai()); }
}
module.exports = { BanQuyen, KIEU_MO };
