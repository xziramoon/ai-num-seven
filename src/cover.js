'use strict';
// จอใหญ่ต้องไม่ติดในภาพที่บอทถ่ายจากจอ: Windows 10 รุ่น 2004 (19041) ขึ้นไปซ่อนได้ และลองถ่ายดูจริงก่อนใช้ทุกครั้ง
const { BrowserWindow, desktopCapturer, screen } = require('electron'), os = require('os');
const build = () => process.platform === 'win32' ? Number(os.release().split('.')[2]) || 0 : 0;
// ภาพที่ถ่ายได้เป็นสีของจอใหญ่ หรือดำเกือบทั้งจอ = ซ่อนไม่ได้
function covered(buf) { let n = 0; const all = buf.length / 4; for (let i = 0; i < buf.length; i += 4) { const b = buf[i], g = buf[i + 1], r = buf[i + 2]; if ((r < 12 && g < 12 && b < 12) || (r > 90 && g < 60 && b < 60)) n++; } return !all || n / all > .5; }
async function hidden() { const s = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 320, height: 180 } }), id = String(screen.getPrimaryDisplay().id), one = s.find((x) => x.display_id === id) || s[0]; return !!one && !covered(one.thumbnail.toBitmap()); }
function open() {
  const a = screen.getPrimaryDisplay().workArea, w = new BrowserWindow({ x: a.x + a.width - 372, y: a.y + a.height - 70, width: 364, height: 62, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, focusable: false, show: false, enableLargerThanScreen: true, backgroundColor: '#2a100e', webPreferences: { sandbox: true, contextIsolation: true } });
  w.setContentProtection(true); w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, 'screen-saver'); return w;
}
function size(w, big) {
  const d = screen.getPrimaryDisplay(), a = d.workArea; w.setBounds(big ? d.bounds : { x: a.x + a.width - 372, y: a.y + a.height - 70, width: 364, height: 62 });
  w.webContents.executeJavaScript(`document.body.dataset.v=${JSON.stringify(big ? 'big' : 'small')}`).catch(() => {});
}
module.exports = { open, size, build, covered, hidden };
