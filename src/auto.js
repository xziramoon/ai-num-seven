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
const idOk = (s) => /^[UCR][0-9a-f]{32}$/.test(String(s || ''));

const DEFAULTS = { auto: false, from: 450, to: 1200, idle: 5, day: 'yesterday', toBoss: true, toOwner: false, boss: '', owner: '', since: '' };
function cleanConfig(c) {
  const o = { ...DEFAULTS, ...(c && typeof c === 'object' ? c : {}) };
  const int = (v, a, b, def) => (Number.isInteger(v) && v >= a && v <= b ? v : def);
  return { auto: o.auto === true, from: int(o.from, 0, 1439, 450), to: int(o.to, 0, 1439, 1200), idle: int(o.idle, 1, 60, 5), day: o.day === 'today' ? 'today' : 'yesterday', toBoss: o.toBoss !== false, toOwner: o.toOwner === true, boss: String(o.boss || '').trim(), owner: String(o.owner || '').trim(), since: /^\d{4}-\d{2}-\d{2}$/.test(o.since) ? o.since : '' };
}
function checkConfig(c, hasToken) {
  if (c.to < c.from + 30) return 'ช่วงเวลาต้องยาวอย่างน้อย 30 นาที และเวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม';
  if (c.boss && !idOk(c.boss)) return 'User ID ของ Boss ไม่ถูกต้อง ต้องเป็น U ตามด้วยตัวอักษร 32 ตัว';
  if (c.owner && !idOk(c.owner)) return 'User ID ของเถ้าแก่ไม่ถูกต้อง';
  if (c.toOwner && !c.owner) return 'ยังไม่ได้ใส่ User ID ของเถ้าแก่';
  if (c.auto && !c.boss) return 'ต้องใส่ User ID ของ Boss ไว้รับแจ้งเตือนเวลามีปัญหา';
  if (c.auto && !c.toBoss && !c.toOwner) return 'เลือกผู้รับอย่างน้อย 1 คน';
  if (c.auto && !hasToken) return 'ยังไม่ได้ใส่ LINE token';
  return '';
}
const recipients = (c) => [c.toBoss && idOk(c.boss) && 'boss', c.toOwner && idOk(c.owner) && 'owner'].filter(Boolean);

function message(s, now, late) {
  return `ยอดขาย${thai(s.date)}${late ? ' (ส่งย้อนหลัง)' : ''}\nสุทธิ ${money(s.net)} บาท\nก่อนลด ${money(s.goods)} / ส่วนลด ${money(s.discount)}\nดึงข้อมูลเมื่อ ${p2(now.getDate())}/${p2(now.getMonth() + 1)}/${now.getFullYear() + 543} ${p2(now.getHours())}:${p2(now.getMinutes())} น.`;
}

// state: { days: { 'YYYY-MM-DD': { done, msg, sent:{who:time}, keys:{who:uuid}, tries:{today:n} } }, waitPull, waitSend, errPull, errSend, alert }
class Auto {
  constructor(cfg, state, save = () => {}) { this.c = cfg; this.s = state && typeof state === 'object' ? state : {}; if (!this.s.days || typeof this.s.days !== 'object') this.s.days = {}; this.save = () => save(this.s); }
  day(k) { return this.s.days[k] || (this.s.days[k] = {}); }
  peek(k) { return this.s.days[k] || {}; }
  // เวลารอที่ไกลผิดปกติ (นาฬิกาเครื่องเคยเพี้ยน) ไม่นับ
  before(t, now) { return t > now.getTime() && t < now.getTime() + 120 * MIN; }
  pending(now) {
    const today = key(now), end = this.c.day === 'today' ? today : addDays(today, -1); let k = addDays(today, -BACK_DAYS); if (this.c.since > k) k = this.c.since;
    const out = []; for (; k <= end; k = addDays(k, 1)) if (!this.peek(k).done) out.push(k); return out;
  }
  tries(k, now) { return ((this.peek(k).tries || {})[key(now)]) || 0; }
  next(now, idleSec, hasToken) {
    const c = this.c, none = (why, day) => ({ do: 'none', day, why });
    if (!c.auto) return none('ปิดอยู่'); if (!hasToken) return none('ยังไม่ได้ใส่ LINE token'); if (!recipients(c).length) return none('ยังไม่ได้ตั้งผู้รับ');
    const l = this.pending(now); if (!l.length) return none('ส่งครบแล้ว รอวันถัดไป');
    const waiting = this.before(this.s.waitSend, now), ready = l.find((k) => this.peek(k).msg);
    if (ready) return waiting ? none('รอส่ง LINE อีกครั้ง: ' + this.s.errSend, ready) : { do: 'send', day: ready, why: '' };
    const m = now.getHours() * 60 + now.getMinutes(); if (m < c.from) return none('รอถึงเวลา ' + hm(c.from)); if (m >= c.to) return none('หมดช่วงเวลาวันนี้ จะส่งย้อนหลังให้พรุ่งนี้');
    const go = l.find((k) => this.tries(k, now) < MAX_TRY), gaveUp = l.some((k) => this.tries(k, now) >= MAX_TRY);
    if ((gaveUp || m >= c.to - 10) && this.s.alert !== key(now) && !waiting) return { do: 'alert', day: l[0], why: '' };
    if (!go) return none(`ลองครบ ${MAX_TRY} ครั้งแล้ว: ${this.s.errPull}`);
    if (this.before(this.s.waitPull, now)) return none('พักก่อนลองใหม่: ' + this.s.errPull, go); if (idleSec < c.idle * 60) return none(`รอเครื่องว่าง ${c.idle} นาที`, go);
    return { do: 'pull', day: go, why: '' };
  }
  pulled(k, msg) { this.day(k).msg = msg; this.s.errPull = ''; this.s.waitSend = 0; this.save(); }
  // คืน true ถ้าตัดสินว่าวันนั้นไม่มียอดขายจริง
  pullFailed(k, now, kind, msg) {
    this.s.errPull = msg; let skip = false;
    if (kind === 'user' || kind === 'notready') this.s.waitPull = now.getTime() + 2 * MIN; // คนใช้เครื่องอยู่ หรือ POS ยังไม่เปิด ไม่นับว่าพลาด
    else { const d = this.day(k), t = key(now), n = this.tries(k, now) + 1; d.tries = { [t]: n }; this.s.waitPull = now.getTime() + 10 * MIN; if (kind === 'nosale' && n >= 2) { d.done = 'nosale'; skip = true; } }
    this.save(); return skip;
  }
  // ส่งให้ผู้รับที่ยังไม่ได้รับ คืนข้อความผิดพลาด หรือ '' ถ้าครบ
  async send(k, now, push) {
    const d = this.day(k); d.sent = d.sent || {}; d.keys = d.keys || {}; let err = '', retry = true;
    for (const who of recipients(this.c)) {
      if (d.sent[who]) continue; if (!d.keys[who]) { d.keys[who] = crypto.randomUUID(); this.save(); } // จดรหัสก่อนส่ง แอปดับกลางทางก็ไม่ส่งซ้ำ
      const r = await push(this.c[who], d.msg, d.keys[who]); if (r.ok) d.sent[who] = now.toISOString(); else { err = r.error; if (!r.retry) { delete d.keys[who]; retry = false; } } this.save();
    }
    if (!err) { d.done = now.toISOString(); delete d.msg; delete d.keys; this.s.errSend = ''; this.s.waitSend = 0; } else { this.s.errSend = err; this.s.waitSend = now.getTime() + (retry ? 5 : 30) * MIN; }
    this.save(); return err;
  }
  alertText(now) { return `ยังส่งยอดขายไม่ได้\nวันที่ ${this.pending(now).map(thai).join(', ')}\nสาเหตุ: ${this.s.errPull || 'เครื่องยังไม่ว่างในช่วงเวลาที่ตั้งไว้'}\nยอดนี้ยังไม่ได้ส่งให้ใคร`; }
  alerted(now, r) { if (r.ok || !r.retry) this.s.alert = key(now); else this.s.waitSend = now.getTime() + 5 * MIN; if (!r.ok) this.s.errSend = r.error; this.save(); }
  resend(k) { const d = this.day(k); delete d.done; delete d.sent; delete d.keys; }
  prune(now) { const old = addDays(key(now), -40); for (const k of Object.keys(this.s.days)) if (k < old) delete this.s.days[k]; }
}
module.exports = { Auto, key, addDays, thai, hm, money, idOk, message, cleanConfig, checkConfig, recipients };
