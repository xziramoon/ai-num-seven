'use strict';
// เรียกตัวกด POS (PowerShell + C# ในโฟลเดอร์ pos) แล้วแปลงผลเป็นอ็อบเจกต์
const { spawn } = require('child_process');
const path = require('path'), fs = require('fs'), { parse, customer } = require('./csv');
// เดือนฐานของร้านเหนือ: อ่านไม่ได้ไม่กระทบยอดหลัก
function readBase(j, base, code) {
  const r = { error: '' };
  try { if (base.sales) { if (!j.baseSales) throw new Error('ดึงยอดขายเดือนฐานไม่ได้'); r.sales = parse(fs.readFileSync(String(j.baseSales)), base.from, base.to); } if (base.take) { if (!j.baseTake) throw new Error('ดึงยอดเบิกเดือนฐานไม่ได้'); r.take = customer(fs.readFileSync(String(j.baseTake)), base.from, base.cut, code); } } catch (e) { r.error = e.message; }
  return r;
}
function pull({ dir, day, from = '', csv = false, login = null, north = false, base = null, cover = '', out, onStage = () => {}, onNote = () => {}, onHome = () => {}, timeoutMs = 240000, cmd, args }) {
  return new Promise((resolve) => {
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const p = spawn(cmd || ps, args || ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', path.join(dir, 'pos-pull.ps1'), '-Day', day, '-Out', out, ...(from ? ['-From', from] : []), ...(csv ? ['-Csv'] : []), ...(login ? ['-Login'] : []), ...(north ? ['-North'] : []), ...(base ? ['-Cut', base.cut, ...(base.sales ? ['-BaseSales'] : []), ...(base.take ? ['-BaseTake'] : [])] : [])], { windowsHide: true, env: { ...process.env, SEVEN_COVER: cover || '' }, stdio: [login ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    if (login) { const b = (s) => Buffer.from(s || '', 'utf8').toString('base64'); p.stdin.on('error', () => {}); p.stdin.end(`${login.pass ? b(login.pass) : ''}|${b(login.db)}|${login.line}|${b(login.code)}|${b(login.northPass)}|${b(login.north)}|${b(login.take)}\n`); } // ส่งทาง stdin ไม่ให้รหัสโผล่ในรายการโปรแกรม
    let buf = '', errText = '', result = null, done = false;
    const end = (r) => { if (done) return; done = true; clearTimeout(timer); resolve(r); };
    let timer; const alive = () => { clearTimeout(timer); timer = setTimeout(() => { p.kill(); end({ ok: false, kind: 'stop', msg: 'ค้างนานเกินไป จึงหยุด', image: '' }); }, timeoutMs); }; alive(); // นับใหม่ทุกครั้งที่ตัวดึงยอดรายงานตัว
    const line = (l) => { let j; try { j = JSON.parse(l); } catch (e) { return; } if (done) return; if (j.t === 'note') onNote(String(j.msg), String(j.mode)); else if (j.t === 'stage') { alive(); onStage(String(j.msg)); } else if (j.t === 'ok') result = { ok: true, date: j.date, goods: j.goods, discount: j.discount, net: j.net, image: j.image, ...(from ? { from, to: day, rows: j.rows } : {}) }; else if (j.t === 'home') { alive(); onHome(j.ok === true); } else if (j.t === 'csv') { try { result = { ...parse(fs.readFileSync(String(j.file)), from, day), image: '', file: String(j.file), ...(north ? { take: { day: customer(fs.readFileSync(String(j.day)), day, day, login.take), month: customer(fs.readFileSync(String(j.month)), from, day, login.take) }, base: base ? readBase(j, base, login.take) : null } : {}) }; } catch (e) { result = { ok: false, kind: 'stop', msg: 'อ่านไฟล์ CSV ไม่ได้: ' + e.message, image: '' }; } } else if (j.t === 'err') result = { ok: false, kind: j.kind, msg: String(j.msg), image: j.image || '' }; };
    p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i).trim()); buf = buf.slice(i + 1); } });
    p.stderr.setEncoding('utf8'); p.stderr.on('data', (d) => { errText = (errText + d).slice(-400); });
    p.on('error', (e) => end({ ok: false, kind: 'stop', msg: 'เปิด PowerShell ไม่ได้: ' + e.message, image: '' }));
    p.on('close', () => {
      if (buf.trim()) line(buf.trim());
      if (result && result.ok && (result.date !== day || ![result.net, result.goods, result.discount].every(Number.isFinite))) result = { ok: false, kind: 'stop', msg: 'ผลที่ได้ไม่ตรงวันที่ขอ จึงไม่ใช้', image: result.image };
      if (result && result.ok && from) { // หลายวัน: วันต้องอยู่ในช่วง เรียงกัน และรวมกันเท่ายอดรวม
        const rows = Array.isArray(result.rows) ? result.rows : [], sum = (f) => Math.round(rows.reduce((s, x) => s + x[f] * 100, 0));
        if (!rows.length || rows.some((x, i) => !(x.date >= from && x.date <= day) || (i && x.date <= rows[i - 1].date)) || ['net', 'goods', 'discount'].some((f) => sum(f) !== Math.round(result[f] * 100))) result = { ok: false, kind: 'stop', msg: 'รายงานหลายวันรวมแล้วไม่ตรง จึงไม่ใช้', image: result.image };
      }
      end(result || { ok: false, kind: 'stop', msg: 'ตัวดึงยอดหยุดไปเอง ' + errText.trim(), image: '' });
    });
  });
}
module.exports = { pull };
