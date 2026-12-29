'use strict';
// รหัสที่พิมพ์ตอนแป้นเป็นไทย (เกษมณี) แปลงกลับเป็นปุ่มอังกฤษตำแหน่งเดียวกัน
const EN = '`1234567890-=qwertyuiop[]\\asdfghjkl;\'zxcvbnm,./~!@#$%^&*()_+QWERTYUIOP{}|ASDFGHJKL:"ZXCVBNM<>?';
const TH = '_ๅ/-ภถุึคตจขชๆไำพะัีรนยบลฃฟหกดเ้่าสวงผปแอิืทมใฝ%+๑๒๓๔ู฿๕๖๗๘๙๐"ฎฑธํ๊ณฯญฐ,ฅฤฆฏโฌ็๋ษศซ.()ฉฮฺ์?ฒฬฦ';
const thai = (s) => /[\u0e00-\u0e7f]/.test(s);
function eng(s) {
  if (!thai(s)) return s; const all = !/[A-Za-z0-9]/.test(s); // ไม่มีอังกฤษปนเลย = พิมพ์ด้วยแป้นไทยทั้งก้อน เครื่องหมายก็ต้องแปลงด้วย
  return [...s].map((c) => { const i = TH.indexOf(c); return i >= 0 && (all || thai(c)) ? EN[i] : c; }).join('');
}
module.exports = { eng, EN, TH };
