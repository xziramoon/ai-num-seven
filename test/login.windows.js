'use strict';
// ล็อกอินโปรแกรมจำลองผ่านเมาส์และหน้าต่างจริงของ Windows รันเฉพาะใน GitHub Actions
if (process.platform !== 'win32' || !process.env.GITHUB_ACTIONS) { console.log('ข้าม'); process.exit(0); }
const assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process'), { pull } = require('../src/puller');
const dir = path.join(process.env['ProgramFiles(x86)'], 'seaandhill', 'seaandhillpos'), exe = path.join(dir, 'seaandhillpos.exe'); fs.mkdirSync(dir, { recursive: true });
execFileSync(path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), ['/nologo', '/target:winexe', '/out:' + exe, '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', path.join(__dirname, 'FakePos.cs')], { stdio: 'inherit' });
const stop = () => { try { execFileSync('taskkill', ['/F', '/IM', 'seaandhillpos.exe'], { stdio: 'ignore' }); } catch (e) { /* ไม่ได้เปิดอยู่ */ } };
const count = () => (execFileSync('tasklist', ['/FI', 'IMAGENAME eq seaandhillpos.exe', '/NH']).toString().match(/seaandhillpos/gi) || []).length, memo = path.join(os.tmpdir(), 'fakepos-code.txt');
async function go(login, more) { const seen = [], r = await pull({ dir: path.join(__dirname, '..', 'pos'), day: '2027-01-15', out: path.join(os.tmpdir(), 'seven-login'), login, cover: process.env.SEVEN_COVER_TEST || '', onNote: (m, mode) => console.log('cover mode ' + mode, m), ...more, onStage: (m) => { seen.push(m); console.log('   ' + m); } }); console.log('  =', r.kind, r.msg); return { ...r, seen: seen.join('\n') }; }
(async () => {
  let r = await go({ pass: 'p@ss|ไทย', db: 'DB_4', line: 4 }); assert(r.seen.includes('ปิดหน้าต่าง Check for Update')); assert(r.seen.includes('เข้า Sea & Hill แล้ว')); assert(r.seen.includes('เปิดเมนู 4.ขาย')); assert(!r.seen.includes('p@ss')); console.log('ok  login ถึงหน้าหลัก');
  r = await go({ pass: 'p@ss|ไทย', db: 'DB_9', line: 4 }); assert.equal(r.kind, 'notready'); assert(!r.seen.includes('เปิดเมนู')); console.log('ok  login ฐานอื่นเปิดอยู่'); 
  const home = [], shop = { pass: 'p@ss|ไทย', db: 'DB_4', line: 4, code: 'HOME', north: 'NORTH', take: 'C-1', northPass: 'p@ss|ไทย' }, opt = { from: '2027-01-01', csv: true, north: true, base: { from: '2026-09-01', to: '2026-09-30', cut: '2026-09-15', sales: true, take: true }, onHome: (x) => home.push(x) };
  r = await go(shop, opt); assert(r.seen.includes('ปิดวงเวียนก่อน') && !r.seen.includes('หน้าต่างแยก') && r.seen.includes('พิมพ์รหัสผู้ให้บริการ') && r.seen.includes('เปิดเมนู 4.ขาย')); assert.match(r.msg, /4\.ขาย/); // ร้านจำลองไม่มีเมนู จึงหยุดตรงนี้
  assert.deepEqual(home, [false, true]); assert.equal(fs.readFileSync(memo, 'utf8'), 'HOME'); assert.equal(count(), 1); console.log('ok  login ปิดวงเวียน เข้าร้านเหนือ แล้วเปิดวงเวียนกลับมา');
  home.length = 0; r = await go({ ...shop, northPass: 'ผิด' }, opt); assert.equal(r.kind, 'login'); assert.deepEqual(home, [false, true]); assert.equal(fs.readFileSync(memo, 'utf8'), 'HOME'); assert.equal(count(), 1); console.log('ok  login ร้านเหนือรหัสผิด');
  stop(); fs.writeFileSync(memo, 'NORTH'); r = await go({ pass: 'p@ss|ไทย', db: 'DB_4', line: 4, code: 'HOME' }); assert(r.seen.includes('เข้า Sea & Hill แล้ว')); assert.equal(fs.readFileSync(memo, 'utf8'), 'HOME'); console.log('ok  login หน้าล็อกอินค้างเป็นร้านเหนือ แก้ให้เอง');
  stop();
  r = await go({ pass: 'ผิด', db: 'DB_4', line: 4 }); assert.equal(r.kind, 'login'); assert.match(r.msg, /ไม่ถูกต้อง/); console.log('ok  login รหัสผิด'); stop();
  r = await go({ pass: 'p@ss|ไทย', db: 'DB_4', line: 1 }); assert.equal(r.kind, 'login'); console.log('ok  login เลือกผิดบรรทัด'); stop();
  // เมนู 4.17 ของจริงบน Windows: ค้นหา 4017 แล้วเปิดถูกรายงาน ทั้งที่ไม่ได้อยู่บรรทัด 17
  const ps = `Add-Type -Path '${path.join(__dirname, '..', 'pos', 'PosPull.cs')}' -IgnoreWarnings -ReferencedAssemblies System, System.Core, System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes, WindowsBase
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false); $b = New-Object PosSales.Bot((New-Object PosSales.Ui), [Action[string]]{ param($s) [Console]::WriteLine($s) })
$b.Pass = 'p@ss|' + [string][char]0x0E44 + [char]0x0E17 + [char]0x0E22; $b.Db = 'DB_4'; $b.Line = 4; try { [void]$b.Took([datetime]'2027-01-15', [datetime]'2027-01-15', (Join-Path $env:TEMP 'seven-take'), 'C-1') } catch { [Console]::WriteLine('END ' + $_.Exception.Message) }`;
  process.env.SEVEN_COVER = process.env.SEVEN_COVER_TEST || '';
  for (const mode of ['1', '2']) {
  process.env.FAKE_MENU = mode; const out = execFileSync('powershell.exe', ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], { timeout: 240000, stdio: ['ignore', 'pipe', 'inherit'] }).toString(); console.log(out.replace(/^/gm, '   '));
  assert.equal(out.includes('ค้นหารายงาน 4017'), mode === '2'); assert(out.includes('เปิดถูกรายงานแล้ว')); assert(!out.includes('เปิดได้รายงานอื่น')); delete process.env.FAKE_MENU; stop(); console.log('ok  login 4.17 เปิดถูกรายงาน แบบ ' + mode);
  }
  r = await go({ pass: '', db: 'DB_4', line: 4 }); assert.equal(r.kind, 'notready'); assert.match(r.msg, /ไม่เจอ Sea/); console.log('ok  login พักไว้ ไม่เปิดเอง');
})().then(() => process.exit(0), (e) => { console.error('FAIL', e.message); stop(); process.exit(1); });
