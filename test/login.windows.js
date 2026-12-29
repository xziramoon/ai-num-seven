'use strict';
// ล็อกอินโปรแกรมจำลองผ่านเมาส์และหน้าต่างจริงของ Windows รันเฉพาะใน GitHub Actions
if (process.platform !== 'win32' || !process.env.GITHUB_ACTIONS) { console.log('ข้าม'); process.exit(0); }
const assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process'), { pull } = require('../src/puller');
const dir = path.join(process.env['ProgramFiles(x86)'], 'seaandhill', 'seaandhillpos'), exe = path.join(dir, 'seaandhillpos.exe'); fs.mkdirSync(dir, { recursive: true });
execFileSync(path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), ['/nologo', '/target:winexe', '/out:' + exe, '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', path.join(__dirname, 'FakePos.cs')], { stdio: 'inherit' });
const stop = () => { try { execFileSync('taskkill', ['/F', '/IM', 'seaandhillpos.exe'], { stdio: 'ignore' }); } catch (e) { /* ไม่ได้เปิดอยู่ */ } };
async function go(login) { const seen = [], r = await pull({ dir: path.join(__dirname, '..', 'pos'), day: '2027-01-15', out: path.join(os.tmpdir(), 'seven-login'), login, onStage: (m) => { seen.push(m); console.log('   ' + m); } }); console.log('  =', r.kind, r.msg); return { ...r, seen: seen.join('\n') }; }
(async () => {
  let r = await go({ pass: 'p@ss|ไทย', db: 'DB_4', line: 4 }); assert(r.seen.includes('ปิดหน้าต่าง Check for Update')); assert(r.seen.includes('เข้า Sea & Hill แล้ว')); assert(r.seen.includes('เปิดเมนู 4.ขาย')); assert(!r.seen.includes('p@ss')); console.log('ok  login ถึงหน้าหลัก');
  r = await go({ pass: 'p@ss|ไทย', db: 'DB_9', line: 4 }); assert.equal(r.kind, 'notready'); assert(!r.seen.includes('เปิดเมนู')); console.log('ok  login ฐานอื่นเปิดอยู่'); stop();
  r = await go({ pass: 'ผิด', db: 'DB_4', line: 4 }); assert.equal(r.kind, 'login'); assert.match(r.msg, /ไม่ถูกต้อง/); console.log('ok  login รหัสผิด'); stop();
  r = await go({ pass: 'p@ss|ไทย', db: 'DB_4', line: 1 }); assert.equal(r.kind, 'login'); console.log('ok  login เลือกผิดบรรทัด'); stop();
  r = await go({ pass: '', db: 'DB_4', line: 4 }); assert.equal(r.kind, 'notready'); assert.match(r.msg, /ไม่เจอ Sea/); console.log('ok  login พักไว้ ไม่เปิดเอง');
})().then(() => process.exit(0), (e) => { console.error('FAIL', e.message); stop(); process.exit(1); });
