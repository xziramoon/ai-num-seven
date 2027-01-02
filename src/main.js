'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, powerMonitor, safeStorage, clipboard, shell, nativeImage, Notification, screen } = require('electron');
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const { Auto, key, addDays, thai, hm, money, message, northMessage, nkey, label, spanText, signed, yearSpan, yearNote, cleanConfig, checkConfig, recipients } = require('./auto');
const month = require('./month'), line = require('./line'), store = require('./store'), { pull } = require('./puller'), { createUpdater } = require('./updater'), { eng } = require('./eng');
const NAME = 'ไอ้หนุ่มเซเว่น', TICK_MS = 10000, FAKE = !app.isPackaged && process.env.SEVEN_FAKE; // FAKE ใช้ตอนทดสอบเท่านั้น
app.commandLine.appendSwitch('disable-accelerated-video-decode'); // คลิปเล็ก ถอดด้วย CPU ชัวร์กว่าไดรเวอร์จอเก่า
if (FAKE) app.setPath('userData', fs.mkdtempSync(path.join(app.getPath('temp'), 'seven-fake-')));
let win, warnWin, tray, auto, upd = null, busy = false, quitting = false, locked = false, last = null, live = { mood: 'idle', text: '' };
let conn = null, toName = ''; // ผลต่อ LINE ล่าสุด
let fakePulls = 0, preview = null, storageFault = false;
const yesterday = () => addDays(key(new Date()), -1);
const file = (n) => path.join(app.getPath('userData'), n), results = () => { const d = file('results'); fs.mkdirSync(d, { recursive: true }); return d; };
const posDir = app.isPackaged ? path.join(process.resourcesPath, 'pos') : path.join(__dirname, '..', 'pos');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function log(s) { const d = new Date(); try { fs.appendFileSync(file('log.txt'), `${key(d)} ${d.toTimeString().slice(0, 8)} ${s}\r\n`); } catch (e) { /* log ไม่สำคัญเท่างานหลัก */ } }
function notify(title, body) { try { if (Notification.isSupported()) new Notification({ title, body, icon: icon() }).show(); } catch (e) { /* ignore */ } }
const icon = () => nativeImage.createFromPath(path.join(__dirname, 'ui', 'icon.png'));

// token เข้ารหัสด้วยบัญชี Windows เครื่องนี้ ไม่ส่งกลับไปที่หน้าจอ
const hasToken = () => fs.existsSync(file('line-token.bin'));
function setToken(t) { if (FAKE) return fs.writeFileSync(file('line-token.bin'), 'x'); if (!safeStorage.isEncryptionAvailable()) throw new Error('เครื่องนี้เข้ารหัส token ไม่ได้'); fs.writeFileSync(file('line-token.bin'), safeStorage.encryptString(t)); }
const readToken = () => safeStorage.decryptString(fs.readFileSync(file('line-token.bin')));
// ล็อกอิน Sea & Hill เอง: รหัสเข้ารหัสด้วยบัญชี Windows แบบเดียวกับ token ไม่ส่งกลับไปที่หน้าจอ ไม่ลง log
const posCfg = () => { const p = store.read(file('pos.json')); return p && fs.existsSync(file('pos-pass.bin')) ? p : null; };
function setPos(p) { // p = {on,pass,db,line,code,north,northPass} north = รหัสร้านเหนือ ว่าง = ไม่ดึง
  if (!p.on) { for (const f of ['pos.json', 'pos-pass.bin', 'north-pass.bin']) fs.rmSync(file(f), { force: true }); return; }
  if (p.pass) { if (!FAKE && !safeStorage.isEncryptionAvailable()) throw new Error('เครื่องนี้เข้ารหัสไม่ได้'); fs.writeFileSync(file('pos-pass.bin'), FAKE ? 'x' : safeStorage.encryptString(p.pass)); }
  if (!p.north) fs.rmSync(file('north-pass.bin'), { force: true }); else if (p.northPass) fs.writeFileSync(file('north-pass.bin'), FAKE ? 'x' : safeStorage.encryptString(p.northPass));
  const old = store.read(file('pos.json')) || {}, same = !p.pass && p.db === old.db && p.line === old.line && (p.code || '') === (old.code || '');
  store.write(file('pos.json'), { db: p.db, line: p.line, code: p.code || '', north: p.north || '', take: p.north ? p.take : '', bad: same ? old.bad || '' : '', northBad: same && !p.northPass && p.north === old.north ? old.northBad || '' : '' });
}
const checkPos = (p) => !p.on ? '' : !p.pass && !posCfg() ? 'ใส่รหัสผ่าน Sea & Hill' : p.pass.length > 100 ? 'รหัสผ่านยาวเกินไป' : !p.db || p.db.length > 60 ? 'ใส่ชื่อฐานข้อมูล' : !Number.isInteger(p.line) || p.line < 1 || p.line > 10 ? 'บรรทัดฐานข้อมูลต้องเป็น 1–10' : [p.code, p.north, p.take].some((x) => x && !/^[\x21-\x7e]{1,40}$/.test(x)) ? 'รหัสร้านต้องเป็นอังกฤษ ไม่มีเว้นวรรค' : p.north && !p.code ? 'ใส่รหัสร้านวงเวียนด้วย' : p.north && !p.take ? 'ใส่รหัสลูกค้าที่วงเวียนใช้เบิก' : p.north && p.north.toUpperCase() === p.code.toUpperCase() ? 'รหัสร้านเหนือซ้ำกับวงเวียน' : '';
function fixPos() { // รหัสที่บันทึกไว้ก่อนหน้าเป็นแป้นไทย แปลงให้แล้วเริ่มลองใหม่
  try { const c = posCfg(); if (!c || FAKE) return; const old = safeStorage.decryptString(fs.readFileSync(file('pos-pass.bin'))), now = eng(old); if (now !== old) { setPos({ on: true, pass: now, db: c.db, line: c.line, code: c.code, north: c.north, take: c.take }); log('รหัส Sea & Hill ถูกพิมพ์ด้วยแป้นไทย แปลงเป็นอังกฤษแล้ว'); } } catch (e) { log('ตรวจรหัส Sea & Hill ไม่ได้: ' + e.message); }
}
async function posPull(o) {
  const c = posCfg(); let login = null;
  if (c) { let pass = ''; if (!c.bad) try { pass = safeStorage.decryptString(fs.readFileSync(file('pos-pass.bin'))); } catch (e) { log('เปิดรหัส Sea & Hill ไม่ได้ ให้ใส่ใหม่'); } login = { pass, db: c.db, line: c.line, code: c.code }; if (o.north) { login.north = c.north; login.take = c.take; login.northPass = pass; if (fs.existsSync(file('north-pass.bin'))) try { login.northPass = safeStorage.decryptString(fs.readFileSync(file('north-pass.bin'))); } catch (e) { log('เปิดรหัสร้านเหนือไม่ได้ ใช้รหัสเดียวกับวงเวียน'); } } }
  const r = await pull({ dir: posDir, login, cover: bar && !bar.isDestroyed() && barBig ? cover.id(bar) : '', onNote: log, ...o });
  if (r.kind === 'login' && o.north) { store.write(file('pos.json'), { ...c, northBad: r.msg }); notify(NAME, 'ร้านเหนือ: ' + r.msg); }
  else if (r.kind === 'login') { store.write(file('pos.json'), { ...c, bad: r.msg }); r.msg += ' • หยุดล็อกอินเองแล้ว แก้ในหน้าตั้งค่า'; notify(NAME, r.msg); }
  return r;
}
const tokenOk = (t) => /^[\x21-\x7e]{20,1000}$/.test(t);
async function push(to, text, k) { if (FAKE) { log('FAKE push ' + to.slice(0, 3)); return { ok: true, retry: false, error: '' }; } let t; try { t = readToken(); } catch (e) { return { ok: false, retry: false, error: 'เปิดรหัส LINE ไม่ได้ ให้ใส่ token ใหม่' }; } return line.push(t, to, text, k); }

// สถานะบรรทัดเดียว: ตอนนี้ทำงานอยู่ไหม แล้วรอบหน้าจะทำอะไร
function statusNow(plan) {
  if (busy) return pausing() ? { kind:'pause', text:live.text } : { kind:'work', text:'กำลังทำงาน • ' + (live.text || 'รอสักครู่') };
  if (storageFault || (auto.c.auto && (auto.s.pause || !hasToken() || !auto.c.owner))) return { kind:'bad', text:'หยุดอยู่ • ต้องตรวจสอบ' };
  if (!auto.c.auto) return { kind:'off', text:'ไม่ได้ทำงาน • ปิดส่งอัตโนมัติอยู่' };
  if (locked) return { kind:'pause', text:'รออยู่ • หน้าจอล็อก' };
  return { kind:'on', text:'เปิดอยู่ • ' + (plan.why || 'กำลังจะเริ่ม') };
}
function state() {
  const now = new Date(), c = auto.c, pending = new Set(auto.pending(now));
  const plan = auto.next(now, powerMonitor.getSystemIdleTime(), hasToken());
  const history = Object.keys(auto.s.days).filter(k => !auto.peek(k).skip).sort().reverse().map(k => {
    const d = auto.peek(k);
    const issue = auto.issue(d, now);
    const overdue = !d.done && !pending.has(k);
    return { key:k, day: label(k), note: issue || (d.done ? (d.job ? 'LINE รับแล้ว' : 'ประวัติเดิม • ตรวจผู้รับ') :
      (overdue ? 'เกินช่วงย้อนหลัง • ' : '') + (d.error || 'รอส่ง')), problem: !!(issue || overdue || d.error) };
  });
  return { version:app.getVersion(), update:upd ? upd.state() : {status:'dev'}, cfg:c, bases:month.choices(key(now), c.base),
    hasToken:hasToken(), boot:!FAKE && bootOn(), busy, live, history, conn, status:statusNow(plan),
    warning:storageFault ? 'ข้อมูลสถานะเสีย ระงับส่ง ให้ผู้ดูแลตรวจสอบ' :
      !c.owner ? 'ยังไม่ได้ใส่ไลน์ที่รับยอด ดูหน้าตั้งค่า' : posCfg()?.bad ? 'ล็อกอิน Sea & Hill เองไม่ได้ ดูหน้าตั้งค่า' : northOpen() ? 'หน้าล็อกอิน Sea & Hill อาจค้างเป็นรหัสร้านเหนือ ก่อนล็อกอินเช็กว่าเป็น '+(posCfg()?.code || 'วงเวียน') : posCfg()?.northBad ? 'ล็อกอินร้านเหนือไม่ได้ ดูหน้าตั้งค่า' : auto.s.pause ||
      (history.some(x=>x.problem) ? 'มีรายการต้องตรวจสอบ ดูประวัติด้านล่าง' : ''),
    last:last && {dayText:thai(last.date),netText:money(last.net),goodsText:money(last.goods),discountText:money(last.discount),
      monthText:!last.month ? '' : last.month.error ? 'ยอดสะสม: '+last.month.error : 'สะสม '+spanText(last.month)+'  '+money(last.month.net)+' บาท'+(last.month.via ? last.month.via === 'csv' ? ' · จาก CSV' : ' · อ่านจากภาพ' : ''),
      indexText:!last.month?.index ? '' : last.month.index.error ? 'ดัชนี: '+last.month.index.error : 'ดัชนีส่วนต่าง '+signed(last.month.index.pct)+'%  เทียบ '+(last.month.index.goal ? 'ยอดที่ตั้งไว้' : spanText(last.month.index.base))+' '+money(last.month.index.base.net),
      yearText:!last.year ? '' : last.year.error ? 'ยอดทั้งปี: '+last.year.error : 'ทั้งปี '+yearSpan(last.year)+'  '+money(last.year.net)+' บาท'+yearNote(last.year),
      available:last.date === yesterday() && !storageFault},
    northText:!north ? '' : north.error ? 'ร้านเหนือ: '+north.error : 'ร้านเหนือ '+money(north.day.net)+'  สะสม '+money(north.month.net)+' บาท'+(!north.index ? '' : north.index.error ? '  ดัชนี: '+north.index.error : '  ดัชนี '+signed(north.index.pct)+'%'), northReady:!!north && !north.error,
    pos:(c => c ? {on:true, db:c.db, line:c.line, code:c.code || '', north:c.north || '', take:c.take || '', northOwn:fs.existsSync(file('north-pass.bin')), bad:c.bad || '', northBad:c.northBad || ''} : {on:false, db:'', line:'', code:'', north:'', take:'', bad:'', northBad:''})(posCfg()),
    plan:plan.why || 'กำลังจะทำงาน', range:hm(c.from)+'–'+hm(c.to) };
}
const whoText = () => (toName ? 'ไลน์ "'+toName+'"' : 'ไลน์ที่ลงท้าย '+auto.c.owner.slice(-4));
async function connect(sendTest) { // เช็กผู้รับ แล้วส่งข้อความทดสอบถ้าสั่ง
  let r;
  if (!hasToken() || !auto.c.owner) r = { ok:false, error:'ใส่รหัส U และ token ก่อน' };
  else if (FAKE) r = { ok:true, name:'ไลน์ทดสอบ' };
  else { let t = ''; try { t = readToken(); } catch (e) { /* แจ้งข้างล่าง */ } r = t ? await line.who(t, auto.c.owner) : { ok:false, error:'เปิดรหัส LINE ไม่ได้ ให้ใส่ token ใหม่' }; }
  toName = r.ok ? r.name : '';
  if (r.ok && sendTest) { const p = await push(auto.c.owner, NAME+'มารายงานตัวครับ นี่คือข้อความทดสอบ ต่อ LINE ได้แล้ว', crypto.randomUUID()); if (!p.ok) r = { ok:false, error:p.error }; }
  conn = { ok:!!r.ok, text:r.ok ? 'เชื่อมต่อแล้ว • ส่งให้ '+whoText() : 'ยังส่งไม่ได้ • '+r.error };
  log((sendTest ? 'ส่งทดสอบ: ' : 'เช็กผู้รับ: ')+(r.ok ? 'ได้' : r.error)); return r;
}
function refresh(mood, text) { if (mood) live = { mood, text }; if (win && !win.isDestroyed()) win.webContents.send('state', state()); if (tray) tray.setToolTip(`${NAME}: ${auto.c.auto ? auto.next(new Date(), 0, hasToken()).why || 'กำลังจะทำงาน' : 'ส่งอัตโนมัติปิดอยู่'}`.slice(0, 120)); }

const loginOpt = { args: ['--tray'] };
function bootOn() { try { return app.getLoginItemSettings(loginOpt).openAtLogin; } catch (e) { return false; } }
function show() { if (!win || win.isDestroyed()) createWin(true); win.show(); if (win.isMinimized()) win.restore(); win.focus(); }

function lock(w) { w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e) => e.preventDefault()); }
function createWin(visible) {
  win = new BrowserWindow({ width: 820, height: 690, useContentSize: true, resizable: false, maximizable: false, show: false, title: NAME, icon: icon(), backgroundColor: '#b3201c', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.setMenu(null); lock(win); win.loadFile(path.join(__dirname, 'ui', 'index.html')); if (visible) win.once('ready-to-show', () => win.show());
  win.on('close', (e) => { if (!quitting && auto.c.auto) { e.preventDefault(); win.hide(); notify(NAME, 'ยังทำงานอยู่นะครับ ปิดจริงได้จากไอคอนมุมขวาล่าง'); } });
}
// จอใหญ่ตอนบอททำงาน / แถบเล็กมุมขวาล่างตอนพักหรือไม่สำเร็จ · คลิกทะลุได้ ไม่แย่งโฟกัส และไม่ติดในภาพที่บอทถ่าย (บอทอ่านยอดจากจอ)
let bar = null, barAt = 0, barTimer = null, barEnd = null, barBig = false, barView = '';
const cover = require('./cover');
function barSize(big) {
  const v = big ? 'big' : 'small'; if (!bar || bar.isDestroyed() || barView === v) return; barView = v; cover.size(bar, big);
}
function barDraw(kind, title, sub) {
  if (!bar || bar.isDestroyed()) return; const sec = Math.floor((Date.now() - barAt) / 1000);
  bar.webContents.executeJavaScript(`(()=>{const a=${JSON.stringify([kind, title, sub, Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')])};document.body.dataset.k=a[0];for(const[q,v]of[['.t',a[1]],['.s',a[2]],['.c',a[3]],['.step',a[2].split(' • กด Esc')[0]]])for(const e of document.querySelectorAll(q))if(e.textContent!==v)e.textContent=v;document.body.dataset.shop=${JSON.stringify(barShop())}})()`).catch(() => {});
}
async function barOpen(force = false) {
  clearTimeout(barEnd); if (bar && !bar.isDestroyed()) bar.destroy(); barAt = Date.now();
  bar = cover.open();
  barView = ''; barBig = false; lock(bar); const mine = bar; await mine.loadFile(path.join(__dirname, 'ui', 'status.html')); barSize(false); barShow(); if (!mine.isDestroyed()) mine.showInactive(); clearInterval(barTimer); barTimer = setInterval(barShow, 1000);
  if (!auto.c.big && !force) return; barBig = true; barShow();
  setTimeout(() => { if (!mine.isDestroyed() && barView === 'big') cover.film(mine).then((f) => log(`จอใหญ่: Windows ${require('os').release()} ${f.text}`), () => {}); }, 1500);
}
const barShop = () => !northOn() ? '' : live.text.startsWith('ร้านเหนือ') ? 'north' : 'home';
const pausing = () => /(^|: )พัก/.test(live.text);
function barShow() { if (busy) barSize(barBig && !pausing()); if (busy) barDraw(pausing() ? 'pause' : 'work', pausing() ? 'พักอยู่ เดี๋ยวทำต่อเอง' : 'ไอ้หนุ่มเซเว่นกำลังทำงาน', live.text + (pausing() ? '' : ' • กด Esc เพื่อหยุด')); }
function barClose() { // จบงาน: โชว์ผลค้างไว้ให้เห็นก่อนปิด
  clearInterval(barTimer); if (!bar || bar.isDestroyed()) return; const ok = live.mood === 'happy', big = ok && barBig; barSize(big); if (big) cover.done(bar); barDraw(ok ? 'ok' : 'bad', ok ? 'เสร็จแล้ว' : 'ยังไม่สำเร็จ', live.text);
  const mine = bar; barEnd = setTimeout(() => { if (!mine.isDestroyed()) mine.destroy(); }, big ? 3500 : ok ? 6000 : 15000);
}
// แถบเตือนก่อนใช้เมาส์ ขยับเมาส์หรือกดปุ่มใดก็ได้เพื่อเลื่อน
async function warn(sec) {
  const a = screen.getPrimaryDisplay().workArea; warnWin = new BrowserWindow({ x: a.x + a.width - 430, y: a.y + a.height - 110, width: 420, height: 100, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, focusable: false, show: false, backgroundColor: '#b3201c', webPreferences: { sandbox: true, contextIsolation: true } });
  lock(warnWin); const started = Date.now();
  try { await warnWin.loadFile(path.join(__dirname, 'ui', 'warn.html'), { query: { sec: String(sec) } }); warnWin.showInactive(); while (Date.now() - started < sec * 1000) { await sleep(200); if (locked) return false; if (Date.now() - started > 1500 && powerMonitor.getSystemIdleTime() < 1) return false; } return true; } finally { warnWin.destroy(); warnWin = null; }
}
// ยอดวันเดียว: เอาจาก CSV ก่อน (ตัวเลขตรงจาก POS) เซฟไม่ได้ค่อยอ่านจากภาพ
async function pullDay(day) {
  const onStage = (m) => { log(m); refresh('work', m); }, r = await posPull({ day, from: day, csv: true, out: results(), onStage });
  if (r.ok || r.kind !== 'stop') return r; log('CSV ไม่ได้ ใช้วิธีอ่านภาพแทน: ' + r.msg + (r.image ? ' ภาพ: ' + path.basename(r.image) : '')); return posPull({ day, out: results(), onStage });
}
async function doPull(day) {
  last = preview = null; log('เริ่มดึงยอด ' + day); refresh('work', 'กำลังไปเปิด Sea & Hill'); await barOpen().catch((e) => log('แถบสถานะ: ' + e.message)); if (win && win.isVisible()) win.minimize(); await sleep(400);
  const r = FAKE ? (await sleep(300), (FAKE === 'fail' || (FAKE === 'sequence' && fakePulls++ > 0)) ? { ok: false, kind: 'stop', msg: 'ไม่เจอเมนู 4.14 จึงไม่คลิก', image: '' } : { ok: true, date: day, goods: 12500, discount: 155, net: 12345, image: '' }) : await pullDay(day);
  if (r.ok) { last = { ...r, at: new Date(), two: northOn() }; log('สำเร็จ'); const csv = path.join(results(), 'sales.csv'); try { if (!fs.existsSync(csv)) fs.writeFileSync(csv, '\ufeffdate,run_at,goods,discount,net,image\r\n'); fs.appendFileSync(csv, `${r.date},${key(last.at)} ${last.at.toTimeString().slice(0, 8)},${r.goods.toFixed(2)},${r.discount.toFixed(2)},${r.net.toFixed(2)},${path.basename(r.image || '')}\r\n`); } catch (e) { log('เขียน sales.csv ไม่ได้: ' + e.message); } } else { if (r.kind === 'nosale') r.msg = 'รายงานไม่ครบ ยังยืนยันยอดศูนย์ไม่ได้'; if (r.image) log('ภาพที่อ่านไม่ได้: ' + path.basename(r.image)); log(`หยุด (${r.kind}): ${r.msg}`); }
  return r;
}
// ยอดสะสมต้นเดือนถึงวันนั้น: เซฟ CSV ทั้งช่วงก่อน ถ้าไม่ได้ค่อยอ่านจากภาพ เฉพาะวันที่ยังไม่มีในสมุด ถ้าพลาดยังส่งยอดเมื่อวานได้ตามปกติ
async function doMonth(day) {
  const days = month.load(store.read(file('month.json'))), keep = () => store.write(file('month.json'), { days }); month.add(days, last); keep();
  const from = month.first(day); let via = 'image';
  if (from !== day) {
    const say = (m) => refresh('work', `ยอดสะสม 1–${Number(day.slice(8))}: ${m}`); log(`ยอดสะสม ${from} ถึง ${day} จาก CSV`); say('กำลังดึง');
    const r = FAKE ? { ok: true, from, to: day, rows: Array.from({ length: Number(day.slice(8)) }, (_, i) => day.slice(0, 8) + String(i + 1).padStart(2, '0')).map((date) => date === day ? { date, net: last.net, goods: last.goods, discount: last.discount } : { date, net: 1000, goods: 1000, discount: 0 }) } : await posPull({ day, from, csv: true, out: results(), onStage: (m) => { log(m); say(m); } });
    if (r.ok) {
      const now = {}; month.add(now, last); const bad = month.absorb(now, r, day);
      if (bad) { log('ยอดสะสมไม่ได้: ' + bad); last.month = { error: bad }; return null; }
      for (const c of month.changed(days, now)) log(`ยอดวันที่ ${c.date} เปลี่ยนจาก ${money(c.was)} เป็น ${money(c.now)}`);
      Object.assign(days, now); keep(); via = 'csv';
    } else { if (r.kind === 'user') { last.month = { error: r.msg }; return r; } log('CSV ไม่ได้ ใช้วิธีอ่านภาพแทน: ' + r.msg + (r.image ? ' ภาพ: ' + path.basename(r.image) : '')); }
  }
  for (let i = 0, c; i < 6 && (c = month.next(days, day)); i++) {
    const say = (m) => refresh('work', `ยอดสะสม ${Number(c.from.slice(8))}–${Number(c.to.slice(8))}: ${m}`); log(`ยอดสะสม ${c.from} ถึง ${c.to}`); say('กำลังดึง');
    const r = FAKE ? { ok: true, from: c.from, to: c.to, rows: [c.from, c.to].map((date) => date === day ? { date, net: last.net, goods: last.goods, discount: last.discount } : { date, net: 1000, goods: 1000, discount: 0 }) } : await posPull({ day: c.to, from: c.from, out: results(), onStage: (m) => { log(m); say(m); } });
    const bad = r.ok ? month.absorb(days, r, day) : r.msg;
    if (bad) { log('ยอดสะสมไม่ได้: ' + bad + (r.image ? ' ภาพ: ' + path.basename(r.image) : '')); last.month = { error: bad }; return r.kind === 'user' ? r : null; }
    keep();
  }
  last.month = month.total(days, day) || { error: 'ยังนับไม่ครบ' }; if (!last.month.error && from !== day) last.month.via = via; log(last.month.error ? 'ยอดสะสม: ' + last.month.error : 'ยอดสะสมครบ'); if (last.month.error) return null; return await doIndex(day) || doYear(day);
}
// ยอดทั้งปี: เดือนก่อนๆ ดึงทีเดียวทั้งก้อน ถ้าไม่ได้แบ่งทีละ 3 เดือน ไม่สำเร็จก็ส่งยอดอื่นตามปกติ
async function doYear(day) {
  const g = month.past(day); delete last.year; if (!g) return null; const days = month.load(store.read(file('year.json')));
  { // ดึง 1 ม.ค. ถึงเมื่อวานตรงๆ ทุกวัน (Boss กำหนด 1 ม.ค. 2570) ไม่ได้ค่อยใช้เดือนก่อนๆ ที่จำไว้ + ยอดเดือนนี้
    const all = { from: g.from, to: day }, say = (m) => refresh('work', `ยอดทั้งปี ${yearSpan(all)}: ${m}`); log(`ยอดทั้งปี ${all.from} ถึง ${day} จาก CSV`); say('กำลังดึง');
    const r = FAKE ? { ok: true, ...all, rows: [{ date: g.from, net: 5000, goods: 5000, discount: 0 }], net: 47345, goods: 47500, discount: 155 } : await posPull({ day, from: g.from, csv: true, out: results(), onStage: (m) => { log(m); say(m); } });
    if (r.ok) { month.absorb(days, r, ''); store.write(file('year.json'), { days }); last.year = { ...all, net: r.net, goods: r.goods, discount: r.discount, start: r.rows[0].date }; return null; }
    log('ยอดทั้งปีแบบรวดเดียวไม่ได้: ' + r.msg + (r.image ? ' ภาพ: ' + path.basename(r.image) : '')); if (r.kind !== 'stop') { last.year = { error: r.msg + ' • จะลองใหม่รอบหน้า' }; return r.kind === 'user' ? r : null; }
  }
  if (month.lacks(days, g)) {
    let err = '';
    for (const [i, c] of [g, ...month.parts(g)].entries()) {
      if (i && !month.lacks(days, c)) continue;
      const say = (m) => refresh('work', `ยอดทั้งปี ${yearSpan(c)}: ${m}`); log(`ยอดทั้งปี ${c.from} ถึง ${c.to} จาก CSV`); say('กำลังดึง');
      const r = FAKE ? { ok: true, from: c.from, to: c.to, rows: [{ date: c.from, net: 5000, goods: 5000, discount: 0 }] } : await posPull({ day: c.to, from: c.from, csv: true, out: results(), onStage: (m) => { log(m); say(m); } });
      if (r.ok) { month.absorb(days, r, ''); store.write(file('year.json'), { days }); err = ''; if (!i) break; continue; }
      err = r.msg; log('ยอดทั้งปีไม่ได้: ' + r.msg + (r.image ? ' ภาพ: ' + path.basename(r.image) : '')); if (r.kind === 'user') { last.year = { error: r.msg }; return r; } if (i || r.kind === 'notready' || r.kind === 'login') break;
    }
    if (err) { last.year = { error: err + ' • จะลองใหม่รอบหน้า' }; return null; }
  }
  last.year = month.year(days, last.month) || { error: 'ยังนับไม่ครบ' }; return null;
}
// เดือนฐานตามหน้าตั้งค่า ดึงครั้งเดียวแล้วจำไว้ ไม่ได้ก็ส่งยอดตามปกติ แล้วลองใหม่รอบหน้า
async function doIndex(day) {
  if (auto.c.own) { last.month.index = month.goal(auto.c, last.month, 'home'); return null; }
  const g = month.base(auto.c.base), { from, to } = g; if (day <= to) return null; const base = month.load(store.read(file('base.json')));
  if (month.missing(base, to).length) {
    const say = (m) => refresh('work', `ยอด ${g.name} (ใช้เทียบดัชนี): ${m}`); log(`ยอดฐาน ${from} ถึง ${to} จาก CSV`); say('กำลังดึง');
    const r = FAKE ? { ok: true, from, to, rows: Array.from({ length: Number(to.slice(8)) }, (_, i) => ({ date: from.slice(0, 8) + String(i + 1).padStart(2, '0'), net: 800, goods: 800, discount: 0 })) } : await posPull({ day: to, from, csv: true, out: results(), onStage: (m) => { log(m); say(m); } });
    if (!r.ok) { log('ยอดเดือนฐานไม่ได้: ' + r.msg + (r.image ? ' ภาพ: ' + path.basename(r.image) : '')); last.month.index = { error: 'ดึงยอด ' + g.name + ' ไม่ได้ จะลองใหม่รอบหน้า' }; return r.kind === 'user' ? r : null; }
    month.absorb(base, r, ''); store.write(file('base.json'), { days: base });
  }
  last.month.index = month.index(base, last.month, g); return null;
}
// เปลี่ยนเดือนที่เทียบ: คิดใหม่จากยอดที่จำไว้ ถ้ายังไม่เคยดึงเดือนนั้นให้ดึงยอดใหม่ก่อน (ห้ามค้างดัชนีของเดือนเดิม)
function rebase() {
  if (auto.c.own) { if (last?.month && !last.month.error) last.month.index = month.goal(auto.c, last.month, 'home'); if (north && !north.error) north.index = month.goal(auto.c, north.month, 'north'); return; }
  const g = month.base(auto.c.base), fix = (x) => x && x.error ? { error: 'เปลี่ยนไปเทียบ ' + g.name + ' แล้ว กดดึงยอดใหม่' } : x;
  if (last?.month && !last.month.error) last.month.index = fix(month.index(month.load(store.read(file('base.json'))), last.month, g));
  if (north && !north.error) north.index = fix(month.northIndex(northHeld(), north, g));
}
function northHeld() { const c = posCfg() || {}, raw = store.read(file('north-base.json')) || {}, code = c.north + '|' + c.take; return raw.code === code ? { code, days: month.load(raw), take: raw.take || {} } : { code, days: {}, take: {} }; }
// ร้านเหนือ: ทำหลังวงเวียนส่งแล้ว ล็อกอินคนละรหัสร้าน ส่งเป็นข้อความแยก
let north = null; // ผลร้านเหนือล่าสุด {date, day, month, at} หรือ {date, error}
const northOn = () => { const c = posCfg(); return !!(c && c.north && !c.bad && !c.northBad); };
const northOpen = () => fs.existsSync(file('north-open.json')); // หน้าล็อกอินอาจค้างเป็นรหัสร้านเหนือ
function setHome(ok) { if (ok) { fs.rmSync(file('north-open.json'), { force: true }); log('หน้าล็อกอินกลับเป็นวงเวียนแล้ว'); } else store.write(file('north-open.json'), { at: new Date().toISOString() }); }
async function doNorth(day) { // คืน {ok} หรือ {ok:false,kind,msg}
  const c = posCfg(), from = month.first(day), say = (m) => refresh('work', m.startsWith('ร้านเหนือ') ? m : 'ร้านเหนือ: ' + m); north = null; log(`ร้านเหนือ ${from} ถึง ${day}`); await barOpen().catch((e) => log('แถบสถานะ: ' + e.message)); if (win && win.isVisible()) win.minimize(); say('กำลังดึง');
  const held = northHeld(), own = auto.c.own, g = own ? null : month.base(auto.c.base), cut = own ? '' : month.cut(day, g), base = cut ? { ...g, cut, sales: month.missing(held.days, g.to).length > 0, take: !Number.isFinite(held.take[cut]) } : null, need = base && (base.sales || base.take) ? base : null;
  const r = FAKE ? { ok: true, from, rows: [{ date: day, net: 30000 }], net: 100000, take: { day: 4000, month: 15000 }, base: own ? null : { error: '', sales: { from: g.from, to: g.to, rows: [{ date: g.from, net: 60000, goods: 60000, discount: 0 }] }, take: 10000 } } : await posPull({ day, from, csv: true, north: true, base: need, out: results(), onStage: (m) => { log(m); say(m); }, onHome: setHome });
  if (northOpen()) notify('เช็กก่อนล็อกอิน Sea & Hill', 'หน้าล็อกอินอาจค้างเป็นรหัสร้านเหนือ ต้องเป็น ' + c.code);
  if (!r.ok) { log('ร้านเหนือไม่ได้: ' + r.msg + (r.image ? ' ภาพ: ' + path.basename(r.image) : '')); north = { date: day, error: r.msg }; return { ok: false, kind: r.kind, msg: 'ร้านเหนือ: ' + r.msg }; }
  north = { ...month.north(r, day), date: day, at: new Date() };
  if (r.base) { if (r.base.sales) month.absorb(held.days, r.base.sales, ''); if (Number.isFinite(r.base.take)) held.take[cut] = r.base.take; store.write(file('north-base.json'), held); if (r.base.error) log('ดัชนีร้านเหนือไม่ได้: ' + r.base.error); }
  north.index = own ? month.goal(auto.c, north.month, 'north') : month.northIndex(held, north, g); if (north.index?.error) log('ดัชนีร้านเหนือ: ' + north.index.error); log('ร้านเหนือครบ'); return { ok: true };
}
// ดึงร้านเหนือแล้วส่ง ใช้ทั้งอัตโนมัติและกดเอง ไม่ส่งซ้ำถ้าวันนั้นส่งไปแล้ว
async function northJob(day, manual) {
  const k = nkey(day), r = await doNorth(day), at = new Date();
  if (!r.ok) { if (!auto.peek(k).done && !auto.peek(k).job) auto.pullFailed(k, at, r.kind, r.msg); if (r.kind !== 'user' && auto.tries(k, at) === 3) notify(NAME, 'ตรวจยอดร้านเหนือในแอป'); refresh(r.kind === 'user' ? 'idle' : 'sad', r.msg); return r; }
  const how = auto.manual(k, at); if (how === 'sent') { refresh('happy', 'ร้านเหนือได้ยอดแล้ว วันนี้ส่งไปแล้ว ถ้าจะส่งซ้ำกด ส่งเข้า LINE'); return r; } if (how === 'ask') { refresh('sad', 'ร้านเหนือได้ยอดแล้ว แต่งานเดิมอาจส่งถึงแล้ว เช็กใน LINE ก่อน'); return r; }
  if (how === 'new') { const pause = auto.s.pause; auto.again(k, northMessage(north, at, day < addDays(key(at), -1))); if (!manual && pause) auto.s.pause = pause; } await sendDay(k); return r;
}
const northReady = () => last && north && north.date === last.date && !north.error;
const bothText = () => message(last, last.at, false) + (northReady() ? '\n\n──────────\n\n' + northMessage(north, north.at, false) : '');
// งานเดียวต่อครั้ง ใครมาทีหลังรอรอบหน้า
async function exclusive(f) { if (busy) return { error: 'กำลังทำงานอยู่ รอสักครู่' }; busy = true; refresh(); try { return await f(); } catch (e) { log('ผิดพลาด: ' + (e && e.stack || e)); refresh('sad', 'มีปัญหา: ' + (e && e.message)); return { error: String(e && e.message) }; } finally { busy = false; if (bar && live.text) barClose(); refresh(); } }

async function sendDay(day) { refresh('work', 'กำลังส่งเข้า LINE'); const e = await auto.send(day, new Date(), push); log(e ? 'ส่ง LINE ไม่ได้: ' + e : 'ส่ง LINE แล้ว ' + label(day)); if (e) { refresh('sad', 'ส่ง LINE ไม่ได้ ' + e); notify('ส่งยอดเข้า LINE ไม่ได้', e); } else refresh('happy', `ส่งยอด${label(day)} ให้ ${whoText()} แล้วครับ`); return e; }
async function tick() {
  if (storageFault || busy || (upd && upd.installing())) return; const now = new Date(); auto.prune(now); if (locked) { refresh(); return; }
  const p = auto.next(now, powerMonitor.getSystemIdleTime(), hasToken()); if (p.do === 'none') { if (upd) upd.install(false); refresh(); return; }
  await exclusive(async () => {
    if (p.do === 'send') return void await sendDay(p.day);
    if (p.do === 'north') { if (!await warn(10)) { auto.pullFailed(nkey(p.day), new Date(), 'user', 'มีคนใช้เครื่องอยู่'); return; } return void await northJob(p.day, false); }
    if (!await warn(10)) { auto.pullFailed(p.day, new Date(), 'user', 'มีคนใช้เครื่องอยู่'); return; }
    let r = await doPull(p.day); if (r.ok) { r = await doMonth(p.day) || last; } const at = new Date();
    if (r.ok) { const newest = addDays(key(at), -1); auto.pulled(p.day, message(r, at, p.day < newest)); const e = await sendDay(p.day); if (!e && p.day === newest && northOn()) await northJob(p.day, false); return; }
    auto.pullFailed(p.day, at, r.kind, r.msg);
    if (r.kind !== 'user' && auto.tries(p.day, at) === 3) notify(NAME, 'ตรวจรายงาน ' + thai(p.day) + ' ในแอป');
    refresh(r.kind === 'user' ? 'idle' : 'sad', r.msg);
  });
}

function ipc() {
  const on = (ch, f) => ipcMain.handle(ch, (e, a) => { if (!win || e.sender !== win.webContents) throw new Error('denied'); return f(a); });
  on('state', () => state());
  on('pull', () => exclusive(async () => {
    try {
      const day = yesterday();
      const r = await doPull(day);
      if (r.ok) { const stop = await doMonth(day); if (stop) { refresh('sad', stop.msg + ' ยังไม่ได้ส่ง'); return {}; } }
      const d = auto.peek(day);
      if (!r.ok && !d.done && d.job) {
        d.job.hold = 'ดึงใหม่ไม่สำเร็จ พักยอดเดิม ตรวจ LINE ก่อน';
        auto.save();
      }
      if (!r.ok) { refresh('sad', r.msg); return {}; }
      if (storageFault || !hasToken() || !auto.c.owner) { refresh('happy', 'ได้ยอดแล้ว แต่ยังส่งไม่ได้ ตั้งค่า LINE ก่อน'); return {}; }
      const how = auto.manual(day, new Date()); // ส่งเลยไม่ต้องกดยืนยัน ยกเว้นไลน์นี้เคยได้ยอดวันนี้แล้ว
      if (how === 'sent') refresh('happy', 'ได้ยอดแล้ว วันนี้ส่งให้ '+whoText()+' ไปแล้ว ถ้าจะส่งซ้ำกด ส่งเข้า LINE');
      else if (how === 'ask') refresh('sad', 'ได้ยอดแล้ว แต่งานเดิมอาจส่งถึงแล้ว เช็กใน LINE ก่อน ถ้าไม่เจอกด ส่งเข้า LINE');
      else { if (how === 'new') auto.again(day, message(last, last.at, false)); await sendDay(day); }
      if (northOn()) await northJob(day, true);
      return {};
    } finally { show(); }
  }));
  on('north', () => exclusive(async () => { // เฉพาะร้านเหนือ ไม่ยุ่งกับวงเวียน ไม่ส่ง LINE
    if (!northOn()) return { error: 'ตั้งค่าร้านเหนือในหน้าตั้งค่าก่อน' };
    try { const r = await doNorth(yesterday()); refresh(r.ok ? 'happy' : 'sad', r.ok ? 'ได้ยอดร้านเหนือแล้ว ยังไม่ได้ส่ง ตรวจแล้วกด ส่งร้านเหนือ' : r.msg); return {}; } finally { show(); }
  }));
  on('steps', () => { const d = path.join(results(), 'north-steps'); if (!fs.existsSync(d)) return { error: 'ยังไม่มีภาพขั้นตอน กด ทำเฉพาะร้านเหนือ ก่อน' }; shell.openPath(d); return {}; });
  on('tryBig', () => exclusive(async () => { // ดูจอใหญ่โดยไม่ต้องดึงยอด
    refresh('work', 'ทดลองจอใหญ่ ไม่ได้ดึงยอด'); await barOpen(true); const mine = bar; await sleep(2500); const f = await cover.film(mine); log('ทดลองจอใหญ่: ' + f.text); await sleep(2500);
    refresh(f.ok ? 'happy' : 'sad', f.ok ? 'จอใหญ่ใช้ได้' : 'คลิปไม่เดิน: ' + f.text); return f.ok ? {} : { error: 'คลิปไม่เดิน: ' + f.text };
  }));
  on('previewNorth', () => {
    if (busy || !north || north.error || !hasToken() || !auto.c.owner) return null; const d = auto.peek(nkey(north.date));
    preview = { id: crypto.randomUUID(), text: northMessage(north, north.at, north.date < yesterday()), to: whoText(), north: true, again: d.done ? 'ร้านเหนือวันนี้เคยส่งแล้ว กดยืนยันจะส่งอีกครั้ง' : d.job || d.msg ? 'มีงานร้านเหนือค้างอยู่ อาจเคยส่งถึงแล้ว กดยืนยันจะส่งใหม่' : '' }; return preview;
  });
  on('recount', () => exclusive(async () => { // ล้างสมุดเดือนนี้แล้วนับใหม่ ใช้เมื่อมีคนแก้บิลย้อนหลัง
    try {
      const day = yesterday(), days = month.load(store.read(file('month.json'))); month.clear(days, day); store.write(file('month.json'), { days }); for (const f of ['base.json', 'year.json', 'north-base.json']) fs.rmSync(file(f), { force: true });
      const r = await doPull(day); if (!r.ok) { refresh('sad', r.msg); return {}; }
      const stop = await doMonth(day); refresh(stop || last.month.error ? 'sad' : 'happy', stop ? stop.msg : last.month.error ? 'นับยอดสะสมไม่ได้ ' + last.month.error : 'นับยอดสะสมใหม่แล้ว ยังไม่ได้ส่ง'); if (!stop && northOn()) { const n = await doNorth(day); refresh(n.ok ? 'happy' : 'sad', n.ok ? 'นับใหม่ครบทั้งสองร้าน ยังไม่ได้ส่ง' : n.msg); } return {};
    } finally { show(); }
  }));
  on('copy', () => { if (last) clipboard.writeText(bothText()); return {}; });
  on('preview', () => {
    if (busy || !state().last?.available || !hasToken() || !auto.c.owner) return null;
    const d = auto.peek(last.date);
    preview = {id:crypto.randomUUID(), text:bothText(), to:whoText(),
      again:d.done ? 'วันนี้เคยส่งแล้ว กดยืนยันจะส่งอีกครั้ง' : d.job || d.msg || d.keys || d.sent ? 'มีงานเดิมของวันนี้ค้างอยู่ อาจเคยส่งถึงแล้ว กดยืนยันจะส่งใหม่' : ''};
    return preview;
  });
  on('send', id => exclusive(async () => {
    if (preview && preview.id === id && preview.north && north && !north.error && hasToken()) { const k = nkey(north.date), text = preview.text; preview = null; auto.again(k, text); return {error:await sendDay(k)}; }
    if (!preview || preview.id !== id || !state().last?.available || !hasToken()) return {error:'ข้อมูลเปลี่ยน กรุณาตรวจใหม่'};
    preview = null;
    auto.again(last.date, message(last, last.at, false)); const error = await sendDay(last.date);
    if (error || !northReady()) return {error};
    auto.again(nkey(last.date), northMessage(north, north.at, false)); return {error:await sendDay(nkey(last.date))};
  }));
  on('save', a => {
    if (busy || storageFault) return {error:'ยังบันทึกไม่ได้ กรุณาตรวจสถานะ'};
    const token = String(a.token || '').trim();
    const c = cleanConfig({...a.cfg, schema:2, since:auto.c.since});
    if (a.cfg.auto && !c.auto) return {error:'ตรวจผู้รับและช่วงเวลาอย่างน้อย 30 นาที'};
    const bad = checkConfig(c,hasToken() || !!token);
    if (bad || (token && !tokenOk(token))) return {error:bad || 'ตรวจ LINE token อีกครั้ง'};
    const pos = a.pos && {on:!!a.pos.on, pass:String(a.pos.pass || ''), db:String(a.pos.db || '').trim(), line:Number(a.pos.line), code:String(a.pos.code || '').trim(), north:String(a.pos.north || '').trim(), take:String(a.pos.take || '').trim(), northPass:eng(String(a.pos.northPass || ''))}, typed = pos && pos.pass; if (pos) pos.pass = eng(pos.pass); const badPos = pos && checkPos(pos);
    if (badPos) return {error:badPos};
    if (!month.choices(key(new Date()), auto.c.base).some(([b]) => b === c.base)) return {error:'เลือกเดือนที่ใช้เทียบอีกครั้ง'};
    const typedGoal = (k) => String(a.cfg.goal?.[k] ?? '').trim(); if (c.own && (!c.goal.home || (Number(typedGoal('north').replace(/,/g, '')) !== 0 && !c.goal.north))) return {error:'ใส่ยอดที่จะใช้เทียบเป็นตัวเลขมากกว่า 0'};
    const changed = c.owner !== auto.c.owner, moved = JSON.stringify([c.own, c.base, c.goal]) !== JSON.stringify([auto.c.own, auto.c.base, auto.c.goal]), retest = changed || !!token;
    if (changed) c.auto = false;
    if (changed && !a.confirmOwner) return {error:'ติ๊กยืนยันไลน์ที่รับยอดก่อน'};
    if (!c.since || changed) c.since = yesterday();
    try {
      preview = null;
      if (c.auto) auto.save();
      if (token) setToken(token);
      if (pos) setPos(pos);
      store.write(file('settings.json'), c);
      auto.c = c; if (moved) { log('เปลี่ยนยอดที่ใช้เทียบเป็น ' + (c.own ? 'จำนวนที่ใส่เอง' : c.base)); rebase(); }
      if (a.confirmSettings && auto.s.pause) { delete auto.s.pause; auto.save(); }
      if (!FAKE && !!a.boot !== bootOn()) app.setLoginItemSettings({openAtLogin:!!a.boot,...loginOpt});
    } catch (e) { return {error:e.message}; }
    if (retest) { conn = null; toName = ''; }
    refresh('idle','บันทึกแล้ว');
    return {retest, note:typed && pos.on && typed !== pos.pass ? 'รหัส Sea & Hill พิมพ์เป็นไทยอยู่ แปลงเป็นอังกฤษให้แล้ว' : ''};
  });
  on('test', () => exclusive(async () => { const r = await connect(true); refresh(r.ok ? 'happy' : 'sad', r.ok ? 'ส่งข้อความทดสอบให้ '+whoText()+' แล้ว เปิด LINE ดูได้เลย' : 'ส่งทดสอบไม่ได้ '+r.error); return {}; }));
  on('friend', async () => {
    let b; if (FAKE) b = { id:'@demo', name:'หนุ่มเซเว่น', url:'https://line.me/R/ti/p/%40demo', error:'' };
    else { if (!hasToken()) return {error:'ใส่ token แล้วกดบันทึกก่อน QR ถึงจะขึ้น'}; let t = ''; try { t = readToken(); } catch (e) { return {error:'เปิดรหัส LINE ไม่ได้ ให้ใส่ token ใหม่'}; } b = await line.bot(t); }
    if (b.error) return b;
    const q = require('qrcode-generator')(0,'M'); q.addData(b.url); q.make(); const n = q.getModuleCount(); let path = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y,x)) path += `M${x} ${y}h1v1h-1z`;
    return {...b, n, path};
  });
  on('remove', k => { if (busy || storageFault) return {error:'กำลังทำงานอยู่ รอสักครู่'}; preview = null; auto.remove(String(k)); log('ลบรายการ '+k); refresh('idle','ลบรายการแล้ว'); return {}; });
  on('check', async (a) => { // ใช้ token ที่เพิ่งพิมพ์ ถ้าไม่มีใช้ตัวที่บันทึกไว้
    let t = String(a || '').trim(); if (t && !tokenOk(t)) return { ok: false, name: '', error: 'token ไม่ถูกต้อง คัดลอกมาใหม่ทั้งก้อน' }; if (!t && !hasToken()) return { ok: false, name: '', error: 'ใส่ token ก่อน' };
    if (FAKE) return { ok: true, name: 'หนุ่มเซเว่น', error: '' };
    if (!t) { try { t = readToken(); } catch (e) { return { ok: false, name: '', error: 'เปิดรหัส LINE ไม่ได้ ให้ใส่ token ใหม่' }; } }
    const r = await line.check(t); log('เช็ก LINE: ' + (r.ok ? 'ครบ' : r.error)); return r;
  });
  on('update', async () => { if (!upd) return { error: 'ใช้ได้เฉพาะตัวที่ติดตั้งแล้ว' }; if (upd.state().status === 'ready') return { error: upd.install(true) ? '' : 'กำลังทำงานอยู่ รอสักครู่' }; await upd.check(); return {}; });
  on('folder', () => { shell.openPath(results()); return {}; }); on('log', () => { if (fs.existsSync(file('log.txt'))) shell.showItemInFolder(file('log.txt')); return {}; });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', show); app.on('window-all-closed', () => { if (!auto || !auto.c.auto) app.quit(); }); app.on('before-quit', () => { quitting = true; });
  app.whenReady().then(() => {
    app.setAppUserModelId('th.uenglakseng.ainumseven'); const raw = store.read(file('settings.json'));
    const cfg = cleanConfig(raw);
    const saved = store.read(file('state.json'));
    storageFault = fs.existsSync(file('state.json.new')) || fs.existsSync(file('settings.json.new')) || (!saved && (fs.existsSync(file('state.json')) || fs.existsSync(file('state.json.new')))) ||
      !!(saved && (!saved.days || typeof saved.days !== 'object' || Array.isArray(saved.days) ||
        Object.values(saved.days).some(d => !d || typeof d !== 'object' || Array.isArray(d))));
    // Never infer unsent dates from missing history during an upgrade.
    if (storageFault || (raw?.auto && !saved)) cfg.auto = false;
    if (!storageFault && raw?.auto && !saved) {
      live = {mood:'sad', text:'ไม่พบประวัติเดิม ตรวจ LINE ก่อนเปิดอัตโนมัติ'};
    }
    if (!cfg.since) cfg.since = yesterday();
    auto = new Auto(cfg, storageFault ? {} : saved, s => {
      try { store.write(file('state.json'),s); }
      catch (e) { storageFault = true; auto.c.auto = false; throw e; }
    }); auto.north = northOn;
    fixPos(); ipc(); const fresh = store.read(file('after-update.json')); if (fresh) { fs.rmSync(file('after-update.json'), { force: true }); log('อัปเดตเป็นรุ่น ' + app.getVersion()); }
    createWin(!((process.argv.includes('--tray') || (fresh && fresh.hidden)) && auto.c.auto));
    tray = new Tray(icon().resize({ width: 16, height: 16 })); tray.on('click', show); tray.setContextMenu(Menu.buildFromTemplate([{ label: 'เปิดหน้าต่าง', click: show }, { type: 'separator' }, { label: 'ปิดแอป (หยุดส่งอัตโนมัติ)', click: () => { if (!busy) { quitting = true; app.quit(); } else notify(NAME, 'กำลังทำงานอยู่ รอให้เสร็จก่อนนะครับ'); } }]));
    powerMonitor.on('lock-screen', () => { locked = true; }); powerMonitor.on('unlock-screen', () => { locked = false; }); setInterval(() => { tick().catch((e) => log('tick: ' + e.message)); }, TICK_MS); refresh();
    if (app.isPackaged) { const { autoUpdater } = require('electron-updater'); upd = createUpdater({ updater: autoUpdater, log, onChange: () => refresh(), isBusy: () => busy, idleSec: () => powerMonitor.getSystemIdleTime(), beforeInstall: () => { quitting = true; store.write(file('after-update.json'), { hidden: !win || win.isDestroyed() || !win.isVisible() || win.isMinimized() }); } }); upd.start(); }
    if (!FAKE && hasToken() && auto.c.owner) setTimeout(() => connect(false).then(() => refresh()).catch(() => {}), 3000);
    if (fresh) notify(NAME, 'อัปเดตเป็นรุ่น ' + app.getVersion() + ' แล้วครับ');
  });
}
