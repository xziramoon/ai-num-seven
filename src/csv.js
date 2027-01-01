'use strict';
// อ่านไฟล์ที่ได้จากปุ่ม CSV Export ของรายงาน 4.14.2 (ภาษาไทย Windows-874) ตัวเลขต้องลงตัวทุกช่อง ไม่งั้นไม่ใช้
const HEAD = 'เอกสารวันที่,มูลค่าสินค้า,มูลค่าส่วนลด,มูลค่าหลังหักส่วนลด,มูลค่ายกเว้นภาษี,ยอดก่อนภาษี,ภาษีมูลค่าเพิ่ม,มูลค่าหลังคิดภาษี,มูลค่าสินค้าภาษีอัตราศูนย์,มูลค่าสุทธิ'.split(',');
function cells(line) { // รองรับช่องที่มีเครื่องหมายคำพูดและลูกน้ำข้างใน
  const r = []; let s = '', q = false;
  for (let i = 0; i < line.length; i++) { const c = line[i]; if (q) { if (c !== '"') s += c; else if (line[i + 1] === '"') { s += c; i++; } else q = false; } else if (c === '"') q = true; else if (c === ',') { r.push(s.trim()); s = ''; } else s += c; }
  r.push(s.trim()); return r;
}
function date(s) { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s); if (!m) return ''; const y = m[3] > 2400 ? m[3] - 543 : +m[3], d = new Date(Date.UTC(y, m[2] - 1, +m[1])); return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[1] ? d.toISOString().slice(0, 10) : ''; }
function satang(s) { if (!s) return 0; const t = s.replace(/,/g, ''); if (!/^-?(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(t)) throw new Error('ตัวเลขแปลก "' + s + '"'); return Math.round(Number(t) * 100); }
function parse(buf, from, to) {
  const lines = new TextDecoder(buf[0] === 0xef && buf[1] === 0xbb ? 'utf-8' : 'windows-874').decode(buf).split(/\r?\n/), bad = (m) => { throw new Error(m); };
  const at = lines.findIndex((l) => { const c = cells(l); return HEAD.every((h, i) => c[i] === h); }); if (at < 0) bad('หัวตารางไม่เหมือนเดิม');
  const span = (lines.slice(0, at).find((l) => (l.match(/\d{1,2}\/\d{1,2}\/\d{4}/g) || []).length === 2) || '').match(/\d{1,2}\/\d{1,2}\/\d{4}/g) || [];
  if (date(span[0] || '') !== from || date(span[1] || '') !== to) bad('วันที่ในไฟล์ไม่ตรง');
  const top = new Set(lines.slice(0, at + 1).filter((l) => l.trim())); // รายงานหลายหน้าอาจพิมพ์หัวซ้ำ ข้ามได้ เพราะยอดรวมตรวจอีกชั้น
  const rows = []; let total = null;
  for (const l of lines.slice(at + 1)) {
    if (!l.trim() || top.has(l)) continue; const c = cells(l), n = () => c.slice(1, 10).map(satang); if (total) bad('มีข้อมูลต่อท้ายยอดรวม'); if (c.length < 10) bad('แถวไม่ครบ');
    if (/^Grand Total/i.test(c[0])) { total = n(); continue; }
    const d = date(c[0]); if (!d || d < from || d > to || (rows.length && d <= rows[rows.length - 1].d)) bad('วันที่ในตารางผิด "' + c[0] + '"');
    rows.push({ d, v: n() }); // ไม่บวกลบข้ามช่องเอง ยึดตัวเลขที่ POS ให้มา แล้วตรวจกับ Grand Total
  }
  if (!total || !rows.length) bad('ไม่มียอดรวม');
  // ยอดที่ใช้จริง (มูลค่า ส่วนลด สุทธิ) ต้องตรงทุกสตางค์ ช่องภาษีเผื่อปัดเศษวันละ 1 สตางค์ ช่วงยาวหลายเดือน POS ปัดไม่เท่ากัน
  if (total.some((t, i) => Math.abs(rows.reduce((s, r) => s + r.v[i], 0) - t) > ([0, 1, 8].includes(i) ? 0 : rows.length))) bad('รวมรายวันแล้วไม่ตรงยอดรวม');
  const out = (v) => ({ goods: v[0] / 100, discount: v[1] / 100, net: v[8] / 100 });
  return { ok: true, date: to, from, to, rows: rows.map((r) => ({ date: r.d, ...out(r.v) })), ...out(total) };
}
// รายงาน 4017 มูลค่าการขาย 12 เดือน แยกตามลูกค้า: คืนยอดรวมของลูกค้ารหัสนั้น ไม่มีแถว = ไม่ได้เบิก (ต้องมี Grand Total ยืนยันว่าไฟล์ครบ)
function customer(buf, from, to, code) {
  const text = new TextDecoder(buf[0] === 0xef && buf[1] === 0xbb ? 'utf-8' : 'windows-874').decode(buf), lines = text.split(/\r?\n/), bad = (m) => { throw new Error(m); };
  const at = lines.findIndex((l) => { const c = cells(l); return c.includes('ม.ค.') && c.includes('ธ.ค.') && c.includes('รวมมูลค่า'); }); if (at < 0) bad('หัวตารางยอดเบิกไม่เหมือนที่รู้จัก');
  const head = cells(lines[at]), first = head.indexOf('ม.ค.'), last = head.indexOf('รวมมูลค่า'); if (last - first !== 12) bad('หัวตารางยอดเบิกไม่เหมือนที่รู้จัก');
  const span = (lines.slice(0, at).find((l) => (l.match(/\d{1,2}\/\d{1,2}\/\d{4}/g) || []).length >= 2) || '').match(/\d{1,2}\/\d{1,2}\/\d{4}/g) || []; if (date(span[0] || '') !== from || date(span[1] || '') !== to) bad('วันที่ในไฟล์ยอดเบิกไม่ตรง');
  const top = new Set(lines.slice(0, at + 1).filter((l) => l.trim())); let sum = 0, total = null, got = 0, hit = 0;
  for (const l of lines.slice(at + 1)) {
    if (!l.trim() || top.has(l)) continue; const c = cells(l); if (total !== null) bad('มีข้อมูลต่อท้ายยอดรวมในไฟล์ยอดเบิก'); if (c.length <= last) bad('แถวในไฟล์ยอดเบิกไม่ครบ');
    const v = satang(c[last]), months = c.slice(first, last).reduce((s, x) => s + satang(x), 0); if (months !== v) bad('ยอดเบิกรายเดือนรวมแล้วไม่ตรง');
    if (c.slice(0, first).some((x) => /^Grand Total/i.test(x))) { total = v; continue; }
    sum += v; if (c.slice(0, first).some((x) => x.toUpperCase() === code.toUpperCase())) { got += v; hit++; }
  }
  if (total === null) bad('ไฟล์ยอดเบิกไม่มียอดรวม'); if (sum !== total) bad('ยอดเบิกรวมแล้วไม่ตรงยอดรวม'); if (hit > 1) bad('รหัสลูกค้าซ้ำในไฟล์ยอดเบิก'); return got / 100;
}
module.exports = { parse, customer };
