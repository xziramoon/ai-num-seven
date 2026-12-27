'use strict';
// เรียกตัวกด POS (PowerShell + C# ในโฟลเดอร์ pos) แล้วแปลงผลเป็นอ็อบเจกต์
const { spawn } = require('child_process');
const path = require('path');
function pull({ dir, day, out, onStage = () => {}, timeoutMs = 240000, cmd, args }) {
  return new Promise((resolve) => {
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const p = spawn(cmd || ps, args || ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', path.join(dir, 'pos-pull.ps1'), '-Day', day, '-Out', out], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '', errText = '', result = null, done = false;
    const end = (r) => { if (done) return; done = true; clearTimeout(timer); resolve(r); };
    let timer; const alive = () => { clearTimeout(timer); timer = setTimeout(() => { p.kill(); end({ ok: false, kind: 'stop', msg: 'ค้างนานเกินไป จึงหยุด', image: '' }); }, timeoutMs); }; alive(); // นับใหม่ทุกครั้งที่ตัวดึงยอดรายงานตัว
    const line = (l) => { let j; try { j = JSON.parse(l); } catch (e) { return; } if (done) return; if (j.t === 'stage') { alive(); onStage(String(j.msg)); } else if (j.t === 'ok') result = { ok: true, date: j.date, goods: j.goods, discount: j.discount, net: j.net, image: j.image }; else if (j.t === 'err') result = { ok: false, kind: j.kind, msg: String(j.msg), image: j.image || '' }; };
    p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i).trim()); buf = buf.slice(i + 1); } });
    p.stderr.setEncoding('utf8'); p.stderr.on('data', (d) => { errText = (errText + d).slice(-400); });
    p.on('error', (e) => end({ ok: false, kind: 'stop', msg: 'เปิด PowerShell ไม่ได้: ' + e.message, image: '' }));
    p.on('close', () => {
      if (buf.trim()) line(buf.trim());
      if (result && result.ok && (result.date !== day || ![result.net, result.goods, result.discount].every(Number.isFinite))) result = { ok: false, kind: 'stop', msg: 'ผลที่ได้ไม่ตรงวันที่ขอ จึงไม่ใช้', image: result.image };
      end(result || { ok: false, kind: 'stop', msg: 'ตัวดึงยอดหยุดไปเอง ' + errText.trim(), image: '' });
    });
  });
}
module.exports = { pull };
