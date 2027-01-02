'use strict';
// เปิดจอใหญ่ของแอปค้างไว้ แล้วให้ login.windows.js รันบอทข้างใต้ (GitHub Actions เท่านั้น) · electron test/cover.windows.js
const { app, screen } = require('electron'), path = require('path'), { spawn } = require('child_process'), cover = require('../src/cover');
app.whenReady().then(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), w = cover.open(); await w.loadFile(path.join(__dirname, '..', 'src', 'ui', 'status.html')); cover.size(w, true); w.showInactive(); await sleep(2500);
  const b = w.getBounds(), d = screen.getPrimaryDisplay().bounds; console.log('cover build', cover.build(), JSON.stringify(b), JSON.stringify(d));
  if (b.width < d.width || b.height < d.height) throw new Error('จอใหญ่ไม่เต็มจอ');
  if (!await cover.check(w)) throw new Error('จอใหญ่ติดในภาพที่ถ่าย');
  w.setContentProtection(false); if (await cover.check(w)) throw new Error('ตัวตรวจไม่เห็นจอใหญ่ทั้งที่ไม่ได้ซ่อน'); w.setContentProtection(true);
  if (!await cover.check(w)) throw new Error('ซ่อนกลับไม่ได้'); console.log('ok  cover ซ่อนจากภาพถ่ายได้ และตัวตรวจจับได้');
  const film = () => w.webContents.executeJavaScript("(()=>{const v=document.getElementById('work');return [v.currentTime,v.paused,v.error&&v.error.message,v.getVideoPlaybackQuality().droppedVideoFrames]})()"), f1 = await film(); await sleep(1500); const f2 = await film(); console.log('cover film', JSON.stringify([f1, f2])); if (f2[1] || f2[2] || f1[0] === f2[0]) throw new Error('คลิปไม่เล่น');
  const code = await new Promise((r) => spawn('node', [path.join(__dirname, 'login.windows.js')], { stdio: 'inherit' }).on('close', r)); if (code) throw new Error('บอททำงานใต้จอใหญ่ไม่ผ่าน'); if (w.isDestroyed() || !w.isVisible()) throw new Error('จอใหญ่หาย');
  console.log('ok  cover บอททำงานใต้จอใหญ่ครบทุกข้อ'); app.exit(0);
}).catch((e) => { console.error('FAIL cover', e.message); app.exit(1); });
