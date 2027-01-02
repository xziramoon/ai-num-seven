'use strict';
// ตัดสินใจว่าตอนนี้ต้องทำอะไร (ตรรกะล้วน ไม่แตะเครื่องหรือเน็ต เพื่อให้ทดสอบได้)
const crypto = require('crypto');
const MAX_TRY = 3, BACK_DAYS = 7, MIN = 60000;
const DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const p2 = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const addDays = (k, n) => { const [y, m, d] = k.split('-').map(Number); return key(new Date(y, m - 1, d + n)); };
const thai = (k) => { const [y, m, d] = k.split('-').map(Number); return `วัน${DAYS[new Date(y, m - 1, d).getDay()]}ที่ ${d} ${MONTHS[m - 1]} ${y + 543}`; };
const hm = (m) => `${p2(Math.floor(m / 60))}:${p2(m % 60)}`;
const money = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const amount = (v) => { const n = Math.round(Number(String(v ?? '').replace(/[,\s]/g, '')) * 100) / 100; return n > 0 && n <= 1e9 ? n : 0; }; // ยอดที่เจ้าของตั้งเอง 0 = ไม่ได้ตั้ง
const baseOk = (b) => b === 'custom' || /^20\d\d-(0[1-9]|1[0-2])$/.test(b || ''), baseName = (b) => `${MONTHS[Number(b.slice(5, 7)) - 1]} ${Number(b.slice(0, 4)) + 543}`; // เดือนที่ใช้เทียบดัชนี ตั้งได้ในหน้าตั้งค่า
const idOk = s => /^U[0-9a-f]{32}$/.test(s || '');
function cleanConfig(c = {}) {
  c = c || {};
  const valid = c.schema === 2 || (c.toOwner === true && c.toBoss === false);
  const owner = valid && idOk(c.owner) ? c.owner : '';
  const int = (v, max, def) => Number.isInteger(v) && v >= 0 && v <= max ? v : def;
  const from = int(c.from, 1439, 450), to = int(c.to, 1439, 1200);
  return { schema: 2, owner, auto: !!owner && c.auto === true && to >= from + 30,
    from, to, idle: int(c.idle, 60, 5) || 5, day: 'yesterday', base: baseOk(c.base) ? c.base : '2026-09', big: c.big !== false,
    goal: { unit: c.goal?.unit === 'day' ? 'day' : 'month', home: amount(c.goal?.home), north: amount(c.goal?.north) },
    since: /^\d{4}-\d\d-\d\d$/.test(c.since) ? c.since : '' };
}
function checkConfig(c, hasToken) {
  if (c.to < c.from + 30) return 'ช่วงเวลาต้องยาวอย่างน้อย 30 นาที';
  if (!idOk(c.owner)) return 'ยืนยัน User ID ส่วนตัวของเถ้าแก่ก่อน';
  if (c.auto && !hasToken) return 'กรุณาใส่ LINE token';
  return '';
}
const recipients = c => idOk(c.owner) ? ['owner'] : [];
const spanText = (t) => { const [y, m, d] = t.to.split('-').map(Number); return `${d > 1 ? '1–' : ''}${d} ${MONTHS[m - 1]} ${y + 543}`; };
const signed = (n) => (n > 0 ? '+' : n < 0 ? '-' : '') + money(Math.abs(n));
// ---------- ข้อความถึงเถ้าแก่: แยกทีละร้าน หัวข้อสั้น ตัวเลขเดียวต่อหัวข้อ สตางค์เป็นศูนย์ไม่ต้องโชว์ ----------
const baht = (n) => money(n).replace(/\.00$/, '') + ' บาท';
function indexText(x) { // เทียบกับเดือนที่ตั้งไว้ ช่วงวันเดียวกัน บอกปีด้วยเพราะเทียบข้ามปีได้
  if (!x || x.error) return '';
  if (x.goal) { const d = Number(x.base.to.slice(8)), w = x.diff > 0 ? ['สูงกว่าที่ตั้งไว้', 'มากกว่า'] : x.diff < 0 ? ['ต่ำกว่าที่ตั้งไว้', 'ขาดอีก'] : null; return `\n${x.diff < 0 ? '📉' : '📈'} ดัชนีเทียบยอดที่ตั้งไว้ (วันที่ ${d > 1 ? '1–' : ''}${d})\n${w ? `${w[0]} ${money(Math.abs(x.pct))}%\n${w[1]} ${baht(Math.abs(x.diff))}` : 'เท่ากับที่ตั้งไว้'}\n(ยอดที่ตั้งไว้ ${baht(x.base.net)})\n`; }
  const m = baseName(x.base.to), days = Number(x.base.to.slice(8));
  const way = x.diff > 0 ? ['ขายดีขึ้น', 'มากกว่าเดิม'] : x.diff < 0 ? ['ขายลดลง', 'น้อยกว่าเดิม'] : null;
  return `\n${x.diff < 0 ? '📉' : '📈'} ดัชนีเทียบเดือน ${m} (วันที่ ${days > 1 ? '1–' : ''}${days})\n${way ? `${way[0]} ${money(Math.abs(x.pct))}%\n${way[1]} ${baht(Math.abs(x.diff))}` : 'ขายเท่าเดิม'}${x.base.empty.length ? `\n(เดือน ${m} ไม่มียอดขายวันที่ ${x.base.empty.join(', ')})` : ''}\n`;
}
const dm = (k) => { const [, m, d] = k.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; };
const yearSpan = (t) => `${dm(t.from)}–${dm(t.to)} ${Number(t.to.slice(0, 4)) + 543}`;
const late0 = (t) => t.start > t.from.slice(0, 5) + '01-07'; // ต้นปีไม่มียอดในระบบ ต้องบอก ไม่ให้เข้าใจว่าครบปี
function yearText(t) {
  if (!t) return ''; if (t.error) return '\n🗓 รวมทั้งปี: ยังดึงไม่ได้\n'; return `\n🗓 รวมทั้งปี ${Number(t.to.slice(0, 4)) + 543} (${dm(t.from)}–${dm(t.to)})\n${baht(t.net)}${late0(t) ? '\n(ในระบบเริ่มมียอด ' + dm(t.start) + ')' : ''}\n`;
}
const head = (shop, k, late) => `${shop}\n${thai(k)}${late ? ' (ส่งย้อนหลัง)' : ''}\n`;
const monthHead = (k) => { const d = Number(k.slice(8)); return `📅 รวมเดือน ${MONTHS[Number(k.slice(5, 7)) - 1]} (วันที่ ${d > 1 ? '1–' : ''}${d})`; };
// ข้อความร้านเหนือ ส่งแยกจากวงเวียน
function northMessage(n, now, late) {
  const part = (x) => `${baht(x.net)}\n(หักของที่วงเวียนเบิกไปแล้ว ${baht(x.take)})\n`;
  return (head('🏬 ร้านเหนือ', n.date, late) + `\n💰 ขายวันที่ ${dm(n.date)}\n${part(n.day)}` + (n.month.from === n.month.to ? '' : `\n${monthHead(n.month.to)}\n${part(n.month)}`) + indexText(n.index)).trimEnd();
}
// งานร้านเหนือเก็บแยกด้วยรหัสวัน + N
const nkey = (k) => k + 'N', isN = (k) => k.endsWith('N'), label = (k) => isN(k) ? 'ร้านเหนือ ' + thai(k.slice(0, -1)) : thai(k);
function monthText(t) { // ยอดสะสมต้นเดือนถึงเมื่อวาน ถ้าได้ไม่ครบต้องบอกตรงๆ
  if (!t) return ''; if (t.error) return '\n📅 รวมเดือนนี้: ยังนับไม่ครบ\n';
  return `\n${monthHead(t.to)}\n${baht(t.net)}${t.empty.length ? '\n(ไม่มียอดขายวันที่ ' + t.empty.join(', ') + ')' : ''}\n${indexText(t.index)}`;
}
function message(s, now, late) {
  return (head('🏪 ร้านวงเวียน', s.date, late) + `\n💰 ขายวันที่ ${dm(s.date)}\n${baht(s.net)}\n` + monthText(s.month) + (s.month ? yearText(s.year) : '')).trimEnd();
}

// Each day owns an immutable recipient and retry key until reviewed.
class Auto {
  constructor(cfg, state, save = () => {}) { this.c = cfg; this.s = state && typeof state === 'object' ? state : {}; if (!this.s.days || typeof this.s.days !== 'object') this.s.days = {}; this.save = () => save(this.s); this.north = () => false; } // north() = เปิดดึงร้านเหนือไว้ไหม
  day(k) { return this.s.days[k] || (this.s.days[k] = {}); }
  peek(k) { return this.s.days[k] || {}; }
  pending(now) {
    const today = key(now), end = addDays(today, -1); let k = addDays(today, -BACK_DAYS); if (this.c.since > k) k = this.c.since;
    const out = []; for (; k <= end; k = addDays(k, 1)) if (!this.peek(k).done && !this.peek(k).skip) out.push(k); return out;
  }
  tries(k, now) { return ((this.peek(k).tries || {})[key(now)]) || 0; }
  issue(d, now) {
    if (d.done === 'nosale') return 'รายงานเดิมว่าง ต้องตรวจสอบ';
    if (d.done) return '';
    if ((d.keys || d.sent || d.msg) && !d.job) return 'งานรุ่นเดิม ตรวจ LINE ก่อน';
    const j = d.job;
    if (!j) return '';
    if (j.to !== this.c.owner) return 'ผู้รับเปลี่ยน ระงับงานเดิม';
    if (j.hold) return j.hold;
    if (j.count >= 3) return 'พักหลังลอง 3 ครั้ง ตรวจ LINE ก่อน';
    if (j.start === null && !j.count && j.id) return '';
    if (!j.id || !Number.isFinite(j.start) || +now < j.start || +now - j.start >= 86400000 - MIN)
      return 'ไม่ทราบผลส่งหรือรหัสหมดอายุ ตรวจ LINE ก่อน';
    return '';
  }
  next(now, idleSec, hasToken) {
    const c = this.c, none = why => ({do:'none', why});
    if (!c.auto) return none('ปิดส่งอัตโนมัติ');
    if (checkConfig(c, hasToken)) return none(checkConfig(c, hasToken));
    const m = now.getHours()*60 + now.getMinutes();
    if (m < c.from || m >= c.to) return none('นอกเวลาส่ง ' + hm(c.from) + '–' + hm(c.to));
    const pending = this.pending(now);
    const days = pending.filter(k => !this.issue(this.peek(k), now));
    const ready = days.find(k => this.peek(k).msg && !(this.peek(k).job?.wait > +now));
    if (ready && !this.s.pause) return { do:'send', day:ready, why:'' };
    // ร้านเหนือ: ทำหลังวงเวียนวันนั้นส่งแล้ว เฉพาะเมื่อวาน
    const nk = nkey(addDays(key(now), -1)), nd = this.peek(nk), nsend = Object.keys(this.s.days).find(k => isN(k) && this.peek(k).msg && !this.issue(this.peek(k), now) && !(this.peek(k).job?.wait > +now));
    if (nsend && !this.s.pause) return { do:'send', day:nsend, why:'' };
    const go = days.find(k => !this.peek(k).msg && this.tries(k, now) < MAX_TRY && !(this.peek(k).wait > +now));
    const main = this.peek(nk.slice(0, -1)).done, ngo = !go && this.north() && main && main !== 'nosale' && !nd.done && !nd.skip && !nd.msg && !this.issue(nd, now) && this.tries(nk, now) < MAX_TRY && !(nd.wait > +now);
    if (ngo) return idleSec < c.idle*60 ? none('รอเครื่องว่าง ' + c.idle + ' นาที (ร้านเหนือ)') : { do:'north', day:nk.slice(0, -1), why:'' };
    if (!go) return none(pending.length ? this.s.pause || 'มีงานค้าง ดูประวัติ' : 'ส่งครบแล้ว รอวันถัดไป');
    if (idleSec < c.idle*60) return none('รอเครื่องว่าง ' + c.idle + ' นาที');
    return { do:'pull', day:go, why:'' };
  }
  // ลบรายการ: อัตโนมัติจะไม่แตะวันนี้อีก แต่กดดึงและส่งเองได้
  remove(k) { if (!this.s.days[k]) return; this.s.days[k] = {skip:true}; this.save(); }
  // ดึงเองเสร็จแล้วส่งเลยได้ไหม: new = งานใหม่, retry = งานเดิมส่งต่อด้วยรหัสเดิม, sent = ไลน์นี้ได้แล้ว, ask = ไม่แน่ใจว่าถึงหรือยัง
  manual(k, now) {
    const d = this.peek(k);
    if (d.done) return d.done !== 'nosale' && d.job && d.job.to !== this.c.owner ? 'new' : 'sent';
    if (!d.job) return d.msg || d.keys || d.sent ? 'ask' : 'new';
    if (d.job.to !== this.c.owner) return 'new';
    return this.issue(d, now) ? 'ask' : 'retry';
  }
  // ส่งเองอีกครั้งหลังคนยืนยันแล้ว: เริ่มงานใหม่ถึงผู้รับปัจจุบัน
  again(k, msg) { delete this.s.days[k]; delete this.s.pause; this.pulled(k, msg); }
  pulled(k, msg) {
    const d = this.day(k);
    if (d.done || d.msg || d.job || d.keys || d.sent) throw Error('มีงานเดิมแล้ว ตรวจประวัติ');
    d.msg = msg;
    d.job = {to:this.c.owner, id:crypto.randomUUID(), start:null};
    delete d.error;
    this.save();
  }
  pullFailed(k, now, kind, msg) {
    const d = this.day(k), soft = kind === 'user' || kind === 'notready';
    d.error = kind === 'nosale' ? 'อ่านรายงานไม่ครบ ยังยืนยันยอดศูนย์ไม่ได้' : msg;
    d.wait = +now + (soft ? 2 : 10)*MIN;
    if (!soft) d.tries = {[key(now)]:this.tries(k, now)+1};
    this.save();
  }
  async send(k, now, push) {
    const d = this.day(k), j = d.job;
    if (d.done || !d.msg || !j || !idOk(this.c.owner)) return 'ไม่มีงานพร้อมส่ง';
    const reason = this.issue(d, now) || this.s.pause;
    if (reason) return reason;
    if (j.wait > +now) return 'พักก่อนลองใหม่';
    if (j.start === null) j.start = +now;
    j.count = (j.count || 0) + 1;
    j.wait = +now + 5*MIN;
    this.save();
    let r;
    try { r = await push(j.to, d.msg, j.id); }
    catch { r = {retry:true, error:'ไม่ทราบผลการส่ง'}; }
    if (r.ok) {
      d.done = now.toISOString();
      delete d.msg;
      delete d.error;
    } else {
      d.error = r.error || 'ส่งไม่ได้';
      if (!r.retry) this.s.pause = d.error + ' • แก้ไขและบันทึกการตั้งค่า';
      else if (j.count >= 3) j.hold = 'พักหลังลอง 3 ครั้ง ตรวจ LINE ก่อน';
    }
    this.save();
    return d.error || '';
  }
  prune(now) { const old = addDays(key(now), -40); for (const k of Object.keys(this.s.days)) if (k < old && (this.peek(k).skip || (this.peek(k).done && this.peek(k).done !== 'nosale'))) delete this.s.days[k]; }
}
module.exports = { baseName, northMessage, nkey, isN, label, signed, yearSpan, yearNote: (t) => late0(t) ? ' • เริ่มมียอด ' + dm(t.start) : '', Auto, key, addDays, thai, hm, money, spanText, idOk, message, cleanConfig, checkConfig, recipients };
