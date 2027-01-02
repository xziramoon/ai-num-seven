'use strict';
// ยอดสะสมตั้งแต่วันที่ 1 ถึงเมื่อวาน: จำยอดรายวันไว้ ดึงเฉพาะวันที่ยังขาด (คิดเป็นสตางค์ กันเศษเพี้ยน)
const { addDays, baseName } = require('./auto');
const SPAN = 8, F = ['net', 'goods', 'discount'], sat = (n) => Math.round(n * 100);
const first = (k) => k.slice(0, 8) + '01';
function range(a, b) { const r = []; for (let k = a; k <= b; k = addDays(k, 1)) r.push(k); return r; }
const missing = (days, day) => range(first(day), day).filter((k) => !days[k]);
// ช่วงถัดไปที่ต้องดึง ต้องมีอย่างน้อย 2 วันเพื่อให้รู้ว่าวันไหนไม่มียอด
function next(days, day) {
  const m = missing(days, day)[0]; if (!m) return null;
  let from = m, to = addDays(m, SPAN - 1); if (to > day) to = day;
  if (from === to) { if (from > first(day)) from = addDays(from, -1); else to = addDays(to, 1); }
  return { from, to };
}
const cell = (s) => Object.fromEntries(F.map((f) => [f, sat(s[f])]));
function add(days, s) { days[s.date] = cell(s); }
// รับรายงานหลายวัน: วันที่ไม่มีแถวในรายงาน = วันนั้นไม่มียอด (ยอดรวมในรายงานตรวจแล้วว่าตรง)
function absorb(days, r, day) {
  const got = Object.fromEntries(r.rows.map((x) => [x.date, cell(x)]));
  if (days[day] && r.from <= day && day <= r.to && JSON.stringify(got[day]) !== JSON.stringify(days[day])) return 'ยอดเมื่อวานในรายงานหลายวันไม่ตรงกับรายงานวันเดียว';
  for (const k of range(r.from, r.to)) days[k] = got[k] || { net: 0, goods: 0, discount: 0, empty: true };
  return '';
}
function total(days, day) {
  const ks = range(first(day), day); if (ks.some((k) => !days[k])) return null;
  const t = { from: first(day), to: day, empty: ks.filter((k) => days[k].empty).map((k) => Number(k.slice(8))) };
  for (const f of F) t[f] = ks.reduce((s, k) => s + days[k][f], 0) / 100; return t;
}
function clear(days, day) { for (const k of Object.keys(days)) if (k.startsWith(day.slice(0, 8))) delete days[k]; }
const cellOk = (d) => d && F.every((f) => Number.isSafeInteger(d[f]));
const load = (o) => Object.fromEntries(Object.entries((o && o.days) || {}).filter(([k, v]) => /^\d{4}-\d\d-\d\d$/.test(k) && cellOk(v)));
// วันที่ยอดในสมุดเดิมไม่ตรงกับที่ดึงมาใหม่ (มีการแก้บิลย้อนหลัง)
const changed = (old, now) => Object.keys(now).filter((k) => old[k] && old[k].net !== now[k].net).map((k) => ({ date: k, was: old[k].net / 100, now: now[k].net / 100 }));
// ดัชนีส่วนต่าง = (เดือนนี้ - เดือนฐาน) / เดือนฐาน * 100 นับวันที่ 1 ถึงวันเดียวกันทั้งสองเดือน ไม่เกินวันสุดท้ายของเดือนฐาน
const base = (b) => ({ from: b + '-01', to: addDays(first(addDays(b + '-28', 5)), -1), name: baseName(b) }); // b = 'ปี-เดือน' จากหน้าตั้งค่า
// วันสุดท้ายของเดือนฐานที่เอามาเทียบ: เลขวันเดียวกับเมื่อวาน · ว่าง = ยอดที่รายงานอยู่ในเดือนฐานหรือก่อนหน้า ไม่มีอะไรให้เทียบ
const cut = (day, g) => day <= g.to ? '' : g.to.slice(0, 8) + String(Math.min(Number(g.to.slice(8)), Number(day.slice(8)))).padStart(2, '0');
// เดือนที่เลือกได้: 36 เดือนก่อนเดือนนี้ และเดือนที่ตั้งไว้อยู่แล้ว
function choices(today, now) { const r = []; let k = first(today); for (let i = 0; i < 36; i++) { k = first(addDays(k, -1)); r.push(k.slice(0, 7)); } if (now !== 'custom' && !r.includes(now)) r.push(now); return [['custom', 'ใส่จำนวนเอง'], ...r.map((b) => [b, baseName(b)])]; }
// เทียบกับยอดที่เจ้าของตั้งเอง: ต่อเดือนเฉลี่ยตามจำนวนวันของเดือนนั้น ต่อวันคูณจำนวนวัน · shop = home หรือ north (ร้านเหนือเทียบกับยอดหลังหักเบิก)
function goal(c, t, shop) {
  const a = c.goal[shop]; if (!a) return null; const n = Number(t.to.slice(8)), all = Number(addDays(first(addDays(first(t.to), 32)), -1).slice(8)), b = Math.round(c.goal.unit === 'day' ? sat(a) * n : sat(a) * n / all) / 100, diff = (sat(t.net) - sat(b)) / 100;
  return { goal: true, base: { from: t.from, to: t.to, net: b, empty: [] }, diff, pct: Math.round(diff / b * 10000) / 100 };
}
function index(days, t, g) {
  const c = cut(t.to, g); if (!c) return null; const b = total(days, c);
  if (!b) return { error: 'ยังไม่มียอด ' + g.name }; if (b.net <= 0) return { error: 'ยอด ' + g.name + ' เป็นศูนย์' };
  const diff = (sat(t.net) - sat(b.net)) / 100; return { base: b, diff, pct: Math.round(diff / b.net * 10000) / 100 };
}
// ยอดทั้งปี = เดือนก่อนๆ (ดึงครั้งเดียวแล้วจำ ดึงใหม่เมื่อขึ้นเดือนใหม่) + ยอดสะสมเดือนนี้ที่ดึงใหม่ทุกวัน · มกราคมเท่ากับยอดเดือน จึงไม่ต้องมี
const past = (day) => day.slice(5, 7) === '01' ? null : { from: day.slice(0, 5) + '01-01', to: addDays(first(day), -1) };
const lacks = (days, g) => range(g.from, g.to).some((k) => !days[k]);
// แบ่งช่วงละ 3 เดือน ใช้ตอนดึงทั้งก้อนไม่สำเร็จ
function parts(g) {
  const r = []; for (let m = 1; m <= 12; m += 3) { const from = g.from.slice(0, 5) + String(m).padStart(2, '0') + '-01'; if (from > g.to) break; const end = m === 10 ? g.from.slice(0, 5) + '12-31' : addDays(g.from.slice(0, 5) + String(m + 3).padStart(2, '0') + '-01', -1); r.push({ from, to: end < g.to ? end : g.to }); }
  return r;
}
function year(days, t) {
  const g = past(t.to); if (!g || lacks(days, g)) return null; const ks = range(g.from, g.to), r = { from: g.from, to: t.to };
  for (const f of F) r[f] = (ks.reduce((s, k) => s + days[k][f], 0) + sat(t[f])) / 100;
  r.start = ks.find((k) => !days[k].empty) || t.from; return r;
}
// ยอดร้านเหนือ = ยอดขายในระบบร้านเหนือ - ยอดที่วงเวียนเบิก (ลูกค้าในรายงาน 4017) ช่วงเดียวกัน (Boss กำหนด 1 ม.ค. 2570)
function north(r, day) {
  const less = (sold, take) => ({ sold, take, net: (sat(sold) - sat(take)) / 100 }), row = r.rows.find((x) => x.date === day);
  return { day: less(row ? row.net : 0, r.take.day), month: { ...less(r.net, r.take.month), from: r.from, to: day, empty: [] } };
}
// ดัชนีร้านเหนือ: ทั้งสองเดือนหักยอดเบิกแล้ว · s = {days: ยอดขายเดือนฐานรายวัน, take: {วันตัด: ยอดเบิกสะสม}}
function northIndex(s, n, g) {
  const c = cut(n.month.to, g), t = c && total(s.days || {}, c), took = (s.take || {})[c]; if (!c) return null; if (!t || !Number.isFinite(took)) return { error: 'ยังไม่มียอด ' + g.name };
  const b = (sat(t.net) - sat(took)) / 100; if (b <= 0) return { error: 'ยอด ' + g.name + ' เป็นศูนย์หรือติดลบ' };
  const diff = (sat(n.month.net) - sat(b)) / 100; return { base: { ...t, net: b, sold: t.net, take: took }, diff, pct: Math.round(diff / b * 10000) / 100 };
}
module.exports = { cut, northIndex, north, past, lacks, parts, year, base, choices, goal, index, first, changed, next, add, absorb, total, clear, load, missing };
