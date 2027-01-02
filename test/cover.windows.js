'use strict';
// เปิดจอใหญ่ของแอปค้างไว้ แล้วให้ login.windows.js รันบอทข้างใต้ (GitHub Actions เท่านั้น) · electron test/cover.windows.js
const { app, screen } = require('electron'), path = require('path'), { spawn } = require('child_process'), cover = require('../src/cover');
app.commandLine.appendSwitch('disable-accelerated-video-decode');
app.whenReady().then(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), w = cover.open(); await w.loadFile(path.join(__dirname, '..', 'src', 'ui', 'status.html')); cover.size(w, true); w.showInactive(); await sleep(2500);
  const b = w.getBounds(), d = screen.getPrimaryDisplay().bounds; console.log('cover', JSON.stringify(b), JSON.stringify(d));
  if (b.width < d.width || b.height < d.height) throw new Error('จอใหญ่ไม่เต็มจอ');
  const f = await cover.film(w); console.log('cover film', f.text); if (!f.ok) throw new Error('คลิปไม่เล่น');
  for (const [hide, want] of [[true, 'hidden'], [false, 'dodge']]) { // Windows ที่ซ่อนได้ และที่ซ่อนไม่ได้
    w.setContentProtection(hide); await sleep(800); let out = '';
    const code = await new Promise((r) => { const p = spawn('node', [path.join(__dirname, 'login.windows.js')], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, SEVEN_COVER_TEST: cover.id(w) } }); p.stdout.on('data', (x) => { out += x; process.stdout.write(x); }); p.on('close', r); });
    if (code) throw new Error('บอททำงานใต้จอใหญ่ไม่ผ่าน ' + want); if (!out.includes('cover mode ' + want)) throw new Error('โหมดจอใหญ่ไม่ใช่ ' + want);
    const c = w.getBounds(); if (c.x !== d.x || c.y !== d.y || !w.isVisible()) throw new Error('จอใหญ่ไม่กลับที่เดิม ' + JSON.stringify(c)); console.log('ok  cover บอททำงานใต้จอใหญ่ ' + want);
  }
  app.exit(0);
}).catch((e) => { console.error('FAIL cover', e.message); app.exit(1); });
