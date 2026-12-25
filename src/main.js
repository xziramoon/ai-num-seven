'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, powerMonitor, safeStorage, clipboard, shell, nativeImage, Notification, screen } = require('electron');
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const { Auto, key, addDays, thai, hm, money, message, cleanConfig, checkConfig, recipients } = require('./auto');
const line = require('./line'), store = require('./store'), { pull } = require('./puller'), { createUpdater } = require('./updater');
const NAME = 'ไอ้หนุ่มเซเว่น', TICK_MS = 10000, FAKE = !app.isPackaged && process.env.SEVEN_FAKE; // FAKE ใช้ตอนทดสอบเท่านั้น
let win, warnWin, tray, auto, upd = null, busy = false, quitting = false, locked = false, last = null, live = { mood: 'idle', text: '' };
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
const tokenOk = (t) => /^[\x21-\x7e]{20,1000}$/.test(t);
async function push(to, text, k) { if (FAKE) { log('FAKE push ' + to.slice(0, 3)); return { ok: true, retry: false, error: '' }; } let t; try { t = readToken(); } catch (e) { return { ok: false, retry: false, error: 'เปิดรหัส LINE ไม่ได้ ให้ใส่ token ใหม่' }; } return line.push(t, to, text, k); }

function state() {
  const c = auto.c, p = auto.next(new Date(), 0, hasToken());
  return { version: app.getVersion(), update: upd ? upd.state() : { status: 'dev' }, cfg: c, hasToken: hasToken(), boot: bootOn(), busy, live, last: last && { ...last, dayText: thai(last.date), netText: money(last.net), goodsText: money(last.goods), discountText: money(last.discount) }, plan: p.why || 'กำลังจะทำงาน', range: `${hm(c.from)}–${hm(c.to)}`, to: whoText(), history: Object.keys(auto.s.days).filter((k) => auto.s.days[k].done).sort().reverse().slice(0, 5).map((k) => ({ day: thai(k), note: auto.s.days[k].done === 'nosale' ? 'ไม่มียอดขาย' : 'ส่งแล้ว' })) };
}
const whoText = () => { const n = { boss: 'Boss', owner: 'เถ้าแก่' }; return recipients(auto.c).map((w) => n[w]).join(' และ ') || 'ยังไม่ได้ตั้ง'; };
function refresh(mood, text) { if (mood) live = { mood, text }; if (win && !win.isDestroyed()) win.webContents.send('state', state()); if (tray) tray.setToolTip(`${NAME}: ${auto.c.auto ? auto.next(new Date(), 0, hasToken()).why || 'กำลังจะทำงาน' : 'ส่งอัตโนมัติปิดอยู่'}`.slice(0, 120)); }

const loginOpt = { args: ['--tray'] };
function bootOn() { try { return app.getLoginItemSettings(loginOpt).openAtLogin; } catch (e) { return false; } }
function show() { if (!win || win.isDestroyed()) createWin(true); win.show(); if (win.isMinimized()) win.restore(); win.focus(); }

function lock(w) { w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e) => e.preventDefault()); }
function createWin(visible) {
  win = new BrowserWindow({ width: 820, height: 668, useContentSize: true, resizable: false, maximizable: false, show: false, title: NAME, icon: icon(), backgroundColor: '#b3201c', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.setMenu(null); lock(win); win.loadFile(path.join(__dirname, 'ui', 'index.html')); if (visible) win.once('ready-to-show', () => win.show());
  win.on('close', (e) => { if (!quitting && auto.c.auto) { e.preventDefault(); win.hide(); notify(NAME, 'ยังทำงานอยู่นะครับ ปิดจริงได้จากไอคอนมุมขวาล่าง'); } });
}
// แถบเตือนก่อนใช้เมาส์ ขยับเมาส์หรือกดปุ่มใดก็ได้เพื่อเลื่อน
async function warn(sec) {
  const a = screen.getPrimaryDisplay().workArea; warnWin = new BrowserWindow({ x: a.x + a.width - 430, y: a.y + a.height - 110, width: 420, height: 100, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, focusable: false, show: false, backgroundColor: '#b3201c', webPreferences: { sandbox: true, contextIsolation: true } });
  lock(warnWin); const started = Date.now();
  try { await warnWin.loadFile(path.join(__dirname, 'ui', 'warn.html'), { query: { sec: String(sec) } }); warnWin.showInactive(); while (Date.now() - started < sec * 1000) { await sleep(200); if (locked) return false; if (Date.now() - started > 1500 && powerMonitor.getSystemIdleTime() < 1) return false; } return true; } finally { warnWin.destroy(); warnWin = null; }
}
async function doPull(day) {
  log('เริ่มดึงยอด ' + day); refresh('work', 'กำลังไปเปิด Sea & Hill'); if (win && win.isVisible()) win.minimize(); await sleep(400);
  const r = FAKE ? (await sleep(300), FAKE === 'fail' ? { ok: false, kind: 'stop', msg: 'ไม่เจอเมนู 4.14 จึงไม่คลิก', image: '' } : { ok: true, date: day, goods: 12500, discount: 155, net: 12345, image: '' }) : await pull({ dir: posDir, day, out: results(), onStage: (m) => { log(m); refresh('work', m); } });
  if (r.ok) { last = { ...r, at: new Date() }; log('สำเร็จ'); const csv = path.join(results(), 'sales.csv'); try { if (!fs.existsSync(csv)) fs.writeFileSync(csv, '\ufeffdate,run_at,goods,discount,net,image\r\n'); fs.appendFileSync(csv, `${r.date},${key(last.at)} ${last.at.toTimeString().slice(0, 8)},${r.goods.toFixed(2)},${r.discount.toFixed(2)},${r.net.toFixed(2)},${path.basename(r.image || '')}\r\n`); } catch (e) { log('เขียน sales.csv ไม่ได้: ' + e.message); } } else log(`หยุด (${r.kind}): ${r.msg}`);
  return r;
}
// งานเดียวต่อครั้ง ใครมาทีหลังรอรอบหน้า
async function exclusive(f) { if (busy) return { error: 'กำลังทำงานอยู่ รอสักครู่' }; busy = true; refresh(); try { return await f(); } catch (e) { log('ผิดพลาด: ' + (e && e.stack || e)); refresh('sad', 'มีปัญหา: ' + (e && e.message)); return { error: String(e && e.message) }; } finally { busy = false; refresh(); } }

async function sendDay(day) { refresh('work', 'กำลังส่งเข้า LINE'); const e = await auto.send(day, new Date(), push); log(e ? 'ส่ง LINE ไม่ได้: ' + e : 'ส่ง LINE แล้ว ' + day); if (e) { refresh('sad', 'ส่ง LINE ไม่ได้ ' + e); notify('ส่งยอดเข้า LINE ไม่ได้', e); } else refresh('happy', `ส่งยอด${thai(day)} ให้ ${whoText()} แล้วครับ`); return e; }
async function tick() {
  if (busy || (upd && upd.installing())) return; const now = new Date(); auto.prune(now); if (locked) { refresh(); return; }
  const p = auto.next(now, powerMonitor.getSystemIdleTime(), hasToken()); if (p.do === 'none') { if (upd) upd.install(false); refresh(); return; }
  await exclusive(async () => {
    if (p.do === 'send') return void await sendDay(p.day);
    if (p.do === 'alert') { const r = await push(auto.c.boss, auto.alertText(now), crypto.randomUUID()); auto.alerted(now, r); log('แจ้ง Boss: ' + (r.ok ? 'แล้ว' : r.error)); refresh('sad', auto.s.errPull || 'วันนี้ยังดึงยอดไม่ได้'); return; }
    if (!await warn(10)) { auto.pullFailed(p.day, new Date(), 'user', 'มีคนใช้เครื่องอยู่'); return; }
    const r = await doPull(p.day), at = new Date();
    if (r.ok) { const newest = auto.c.day === 'today' ? key(at) : addDays(key(at), -1); auto.pulled(p.day, message(r, at, p.day < newest)); refresh('happy', 'ได้ยอดแล้ว กำลังจะส่ง'); setTimeout(tick, 500); return; }
    if (auto.pullFailed(p.day, at, r.kind, r.msg)) await push(auto.c.boss, `ไม่มียอดขายในรายงานของ${thai(p.day)}\nถ้าวันนั้นร้านปิดก็ไม่ต้องทำอะไร ถ้าร้านเปิด ช่วยเช็กใน POS`, crypto.randomUUID());
    refresh(r.kind === 'user' ? 'idle' : 'sad', r.msg);
  });
}

function ipc() {
  const on = (ch, f) => ipcMain.handle(ch, (e, a) => { if (!win || e.sender !== win.webContents) throw new Error('denied'); return f(a); });
  on('state', () => state());
  on('pull', (which) => exclusive(async () => { const day = which === 'today' ? key(new Date()) : addDays(key(new Date()), -1); const r = await doPull(day); refresh(r.ok ? 'happy' : 'sad', r.ok ? 'ได้ยอดแล้วครับ เทียบกับภาพรายงานก่อนส่งได้' : r.msg); show(); return {}; }));
  on('copy', () => { if (last) clipboard.writeText(message(last, last.at, false)); return {}; });
  on('preview', () => (last ? { text: message(last, last.at, false), to: whoText(), again: !!auto.peek(last.date).done, ready: hasToken() && recipients(auto.c).length > 0 } : null));
  on('send', () => exclusive(async () => { if (!last || !hasToken() || !recipients(auto.c).length) return { error: 'ตั้งค่า LINE ก่อนครับ' }; const d = last.date; if (auto.peek(d).done) auto.resend(d); auto.pulled(d, message(last, last.at, false)); const e = await sendDay(d); if (e && !auto.c.auto) { delete auto.day(d).msg; auto.save(); } return { error: e }; }));
  on('save', (a) => {
    const c = cleanConfig({ ...a.cfg, since: auto.c.since }), token = String(a.token || '').trim(), bad = checkConfig(c, hasToken() || !!token); if (bad) return { error: bad }; if (token && !tokenOk(token)) return { error: 'LINE token ไม่ถูกต้อง คัดลอกมาใหม่ทั้งก้อน' };
    try { if (token) setToken(token); if (c.auto && (!auto.c.auto || c.day !== auto.c.day)) c.since = c.day === 'today' ? key(new Date()) : addDays(key(new Date()), -1); store.write(file('settings.json'), c); auto.c = c; if (!!a.boot !== bootOn()) app.setLoginItemSettings({ openAtLogin: !!a.boot, ...loginOpt }); } catch (e) { return { error: 'บันทึกไม่ได้: ' + e.message }; }
    refresh(); return {};
  });
  on('test', () => exclusive(async () => { if (!hasToken() || !auto.c.boss) return { error: 'ใส่ token และ User ID ของ Boss ก่อน' }; const r = await push(auto.c.boss, `${NAME}มารายงานตัวครับ ต่อ LINE ได้แล้ว`, crypto.randomUUID()); return { error: r.ok ? '' : r.error }; }));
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
    app.setAppUserModelId('th.uenglakseng.ainumseven'); auto = new Auto(cleanConfig(store.read(file('settings.json'))), store.read(file('state.json')), (s) => store.write(file('state.json'), s));
    ipc(); const fresh = store.read(file('after-update.json')); if (fresh) { fs.rmSync(file('after-update.json'), { force: true }); log('อัปเดตเป็นรุ่น ' + app.getVersion()); }
    createWin(!((process.argv.includes('--tray') || (fresh && fresh.hidden)) && auto.c.auto));
    tray = new Tray(icon().resize({ width: 16, height: 16 })); tray.on('click', show); tray.setContextMenu(Menu.buildFromTemplate([{ label: 'เปิดหน้าต่าง', click: show }, { type: 'separator' }, { label: 'ปิดแอป (หยุดส่งอัตโนมัติ)', click: () => { if (!busy) { quitting = true; app.quit(); } else notify(NAME, 'กำลังทำงานอยู่ รอให้เสร็จก่อนนะครับ'); } }]));
    powerMonitor.on('lock-screen', () => { locked = true; }); powerMonitor.on('unlock-screen', () => { locked = false; }); setInterval(() => { tick().catch((e) => log('tick: ' + e.message)); }, TICK_MS); refresh('idle', '');
    if (app.isPackaged) { const { autoUpdater } = require('electron-updater'); upd = createUpdater({ updater: autoUpdater, log, onChange: () => refresh(), isBusy: () => busy, idleSec: () => powerMonitor.getSystemIdleTime(), beforeInstall: () => { quitting = true; store.write(file('after-update.json'), { hidden: !win || win.isDestroyed() || !win.isVisible() || win.isMinimized() }); } }); upd.start(); }
    if (fresh) notify(NAME, 'อัปเดตเป็นรุ่น ' + app.getVersion() + ' แล้วครับ');
  });
}
