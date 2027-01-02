'use strict';
// จอใหญ่ตอนบอททำงาน: คลิกทะลุได้ ขอให้ Windows ซ่อนจากภาพถ่ายหน้าจอ ถ้าซ่อนไม่ได้ PosPull.Cover จะเลื่อนหลบเองตอนถ่าย
const { BrowserWindow, screen } = require('electron');
function open() {
  const a = screen.getPrimaryDisplay().workArea, w = new BrowserWindow({ x: a.x + a.width - 372, y: a.y + a.height - 70, width: 364, height: 62, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, focusable: false, show: false, enableLargerThanScreen: true, backgroundColor: '#2a100e', webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
  w.setContentProtection(true); w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, 'screen-saver'); return w;
}
function size(w, big) {
  const d = screen.getPrimaryDisplay(), a = d.workArea; w.setBounds(big ? d.bounds : { x: a.x + a.width - 372, y: a.y + a.height - 70, width: 364, height: 62 });
  w.webContents.executeJavaScript(`{document.body.dataset.v=${JSON.stringify(big ? 'big' : 'small')};const v=document.getElementById('work');${big ? 'v.play().catch(()=>{})' : 'v.pause()'}}`).catch(() => {}); // แถบเล็กไม่ต้องเล่นคลิป
}
// จบงาน: เล่นคลิปดีใจรอบเดียว
function done(w) { w.webContents.executeJavaScript(`{const d=document.getElementById('done');d.currentTime=0;d.play().catch(()=>{});document.getElementById('work').pause()}`).catch(() => {}); }
const id = (w) => { const b = w.getNativeWindowHandle(); return String(b.length >= 8 ? b.readBigUInt64LE(0) : b.readUInt32LE(0)); };
// คลิปเดินอยู่ไหม: คืน { ok, text } ไว้ลง log และโชว์ตอนกดทดลอง
async function film(w) {
  const q = () => w.webContents.executeJavaScript("(()=>{const v=document.getElementById('work');return {t:v.currentTime,paused:v.paused,err:v.error?v.error.code+' '+v.error.message:'',ready:v.readyState,drop:v.getVideoPlaybackQuality().droppedVideoFrames}})()");
  const a = await q(); await new Promise((r) => setTimeout(r, 1500)); const b = await q(), g = w.getBounds(); return { ok: b.t !== a.t && !b.err, text: `${g.width}x${g.height} คลิป ${a.t.toFixed(1)}→${b.t.toFixed(1)} ready ${b.ready} ตกเฟรม ${b.drop}${b.paused ? ' หยุดอยู่' : ''}${b.err ? ' ผิดพลาด ' + b.err : ''}` };
}
module.exports = { open, size, done, id, film };
