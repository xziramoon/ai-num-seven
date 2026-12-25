'use strict';
const $ = (i) => document.getElementById(i), api = window.seven; let S = null, loaded = false;
const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), min = (v) => { const [h, m] = v.split(':').map(Number); return h * 60 + m; };
function say(s) { if (s.live.text) return s.live.text; if (!s.cfg.auto) return 'สวัสดีครับ เปิด Sea & Hill แล้วล็อกอินไว้ จากนั้นกดดึงยอดได้เลย'; return s.plan + ' ครับ'; }
function draw(s) {
  S = s; document.body.dataset.mood = s.live.mood; $('say').textContent = say(s); const l = s.last;
  $('day').textContent = l ? 'ยอดขาย' + l.dayText : 'ยังไม่ได้ดึงยอด'; $('net').textContent = l ? l.netText : '–'; $('sub').textContent = l ? `ก่อนลด ${l.goodsText}  ส่วนลด ${l.discountText}` : '';
  for (const i of ['yes', 'today']) $(i).disabled = s.busy; $('copy').disabled = !l; $('send').disabled = !l || s.busy; $('test').disabled = s.busy;
  $('autotxt').textContent = s.cfg.auto ? `เปิดอยู่ ${s.range} น. ส่งให้ ${s.to} · ${s.plan}` : 'ปิดอยู่ เปิดได้ที่หน้าตั้งเวลาและ LINE';
  $('hist').replaceChildren(...s.history.map((h) => { const li = document.createElement('li'); for (const t of [h.day, h.note]) { const e = document.createElement('span'); e.textContent = t; li.append(e); } return li; }));
  const u = s.update, ut = { checking: 'กำลังตรวจหารุ่นใหม่', downloading: `กำลังโหลดรุ่น ${u.version} ${u.percent || 0}%`, ready: `ติดตั้งรุ่น ${u.version} ตอนนี้`, latest: 'เป็นรุ่นล่าสุดแล้ว', error: 'ตรวจรุ่นใหม่ไม่ได้ ลองอีกครั้ง' }[u.status] || 'ตรวจหารุ่นใหม่'; $('upd').textContent = `รุ่น ${s.version} · ${ut}`;
  if (!loaded) { loaded = true; fill(s); } $('toklab').textContent = s.hasToken ? 'LINE Channel access token (ใส่ไว้แล้ว เว้นว่าง = ใช้ตัวเดิม)' : 'LINE Channel access token';
}
function fill(s) { const c = s.cfg; for (const k of ['auto', 'toBoss', 'toOwner']) $(k).checked = c[k]; $('boot').checked = s.boot; $('from').value = hm(c.from); $('to').value = hm(c.to); $('idle').value = c.idle; $('daysel').value = c.day; $('boss').value = c.boss; $('owner').value = c.owner; }
function tab(n) { for (const k of ['home', 'set']) { $(k).hidden = k !== n; $('t-' + k).setAttribute('aria-selected', String(k === n)); } }
function msg(t, bad) { $('msg').textContent = t; $('msg').className = bad ? 'bad' : ''; }
function preview(on) { $('confirm').hidden = !on; $('info').hidden = on; }
async function save() { const r = await api.save({ token: $('token').value, boot: $('boot').checked, cfg: { auto: $('auto').checked, toBoss: $('toBoss').checked, toOwner: $('toOwner').checked, from: min($('from').value), to: min($('to').value), idle: Number($('idle').value), day: $('daysel').value, boss: $('boss').value.trim(), owner: $('owner').value.trim() } }); if (r.error) { msg(r.error, true); return false; } $('token').value = ''; msg('บันทึกแล้ว'); return true; }
$('t-home').onclick = () => tab('home'); $('t-set').onclick = () => tab('set');
$('yes').onclick = () => { preview(false); api.pull('yesterday'); }; $('today').onclick = () => { preview(false); api.pull('today'); };
$('copy').onclick = async () => { await api.copy(); $('say').textContent = 'คัดลอกแล้ว วางใน LINE ได้เลยครับ'; };
$('send').onclick = async () => { const p = await api.preview(); if (!p) return; if (!p.ready) { tab('set'); msg('ตั้งค่า LINE ก่อนครับ', true); return; } $('pv').textContent = p.text; $('pvto').textContent = (p.again ? 'วันนี้เคยส่งไปแล้ว จะส่งซ้ำให้ ' : 'ส่งให้ ') + p.to; preview(true); };
$('sendno').onclick = () => preview(false); $('sendok').onclick = async () => { preview(false); const r = await api.send(); if (r && r.error) $('say').textContent = r.error; };
$('upd').onclick = async () => { const r = await api.update(); if (r && r.error) $('say').textContent = r.error; }; $('folder').onclick = () => api.folder(); $('log').onclick = () => api.log();
$('f').onsubmit = (e) => { e.preventDefault(); save(); }; $('test').onclick = async () => { if (!$('f').reportValidity() || !await save()) return; msg('กำลังส่งให้ Boss...'); const r = await api.test(); msg(r.error ? 'ส่งไม่ได้: ' + r.error : 'ส่งแล้ว ดูใน LINE ของ Boss ถ้าไม่เห็น ให้เช็กว่าแอด OA นี้เป็นเพื่อนแล้ว', !!r.error); };
$('check').onclick = async () => { $('check').disabled = true; msg('กำลังเช็กกับ LINE...'); try { const r = await api.check($('token').value), who = r.name ? `บัญชี "${r.name}": ` : ''; msg(r.ok ? who + 'ต่อครบแล้ว พิมพ์ id ในแชตเพื่อรับรหัสได้เลย' : who + r.error, !r.ok); } catch (e) { msg('เช็กไม่ได้ ลองอีกครั้ง', true); } finally { $('check').disabled = false; } };
api.onState(draw); api.state().then(draw);
