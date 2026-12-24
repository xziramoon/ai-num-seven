'use strict';
// อัปเดตเองจาก GitHub Releases: โหลดเงียบๆ แล้วติดตั้งตอนเครื่องว่างเท่านั้น จะได้ไม่ขวางคนขาย
const HOUR = 3600000;
function createUpdater({ updater, log, onChange, isBusy, idleSec, beforeInstall, idleNeed = 300 }) {
  const s = { status: 'idle', version: '', percent: 0 }; let installing = false;
  const set = (o) => { Object.assign(s, o); onChange(); };
  updater.autoDownload = true; updater.autoInstallOnAppQuit = true; updater.allowDowngrade = false; updater.logger = null;
  updater.on('checking-for-update', () => { if (s.status !== 'ready') set({ status: 'checking' }); });
  updater.on('update-available', (i) => { log('พบรุ่นใหม่ ' + i.version); set({ status: 'downloading', version: i.version, percent: 0 }); });
  updater.on('download-progress', (p) => { const n = Math.round(p.percent); if (n >= s.percent + 5) set({ percent: n }); });
  updater.on('update-not-available', () => { if (s.status !== 'ready') set({ status: 'latest' }); });
  updater.on('update-downloaded', (i) => { log('โหลดรุ่น ' + i.version + ' เสร็จ รอเครื่องว่าง'); set({ status: 'ready', version: i.version }); });
  updater.on('error', (e) => { log('อัปเดต: ' + String(e && e.message).split('\n')[0].slice(0, 200)); if (s.status !== 'ready') set({ status: 'error' }); });
  const check = async () => { if (s.status === 'ready' || s.status === 'downloading') return; try { await updater.checkForUpdates(); } catch (e) { /* แจ้งผ่าน event error แล้ว */ } };
  function install(force) { if (installing || s.status !== 'ready' || isBusy() || (!force && idleSec() < idleNeed)) return false; installing = true; log('ติดตั้งรุ่น ' + s.version); beforeInstall(s.version); updater.quitAndInstall(true, true); return true; }
  return { state: () => ({ ...s }), check, install, installing: () => installing, start() { setTimeout(check, 15000); setInterval(check, 4 * HOUR); } };
}
module.exports = { createUpdater };
