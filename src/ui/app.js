'use strict';
const api = window.seven, $ = id => document.getElementById(id);
let state, ticket, delKey;
const say = text => $('say').textContent = text;
const clock = m => [Math.floor(m/60), m%60].map(n=>String(n).padStart(2,'0')).join(':');
function render(s) {
  const old = state;
  state = s;
  document.body.dataset.mood = s.live.mood;
  $('auto').checked = s.cfg.auto;
  $('warning').textContent = s.warning;
  $('plan').textContent = 'ช่วงเวลาส่ง '+s.range + ' น.';
  $('status').className = s.status.kind; $('status').lastElementChild.textContent = s.status.text;
  $('day').textContent = s.last ? 'ยอดขาย'+s.last.dayText : 'ยังไม่ได้ดึงยอด';
  $('net').textContent = s.last?.netText || '–';
  $('net').style.fontSize = '';
  if ($('net').clientWidth && $('net').scrollWidth > $('net').clientWidth)
    $('net').style.fontSize = Math.floor(46 * $('net').clientWidth / $('net').scrollWidth)+'px';
  $('sub').textContent = s.last ? 'ก่อนลด '+s.last.goodsText+'  ส่วนลด '+s.last.discountText : '';
  $('month').textContent = s.last?.monthText || 'ยอดสะสมจะขึ้นหลังดึงยอด';
  $('index').textContent = s.last?.indexText || '';
  $('year').textContent = s.last?.yearText || '';
  $('north').textContent = s.northText; $('northrow').hidden = !s.pos.north; $('northSend').disabled = s.busy || !s.northReady;
  $('conn').textContent = s.conn ? s.conn.text : s.cfg.owner && s.hasToken ? 'ยังไม่ได้ทดสอบ LINE' : 'ยังไม่ได้ตั้งค่า LINE';
  $('conn').className = s.conn ? (s.conn.ok ? 'ok' : 'bad') : '';
  for (const id of ['auto','pull','ok','test','delYes','recount','northGo']) $(id).disabled = s.busy;
  $('copy').disabled = !s.last || s.busy;
  $('send').disabled = s.busy || !s.last?.available;
  $('update').textContent = 'v'+s.version+' • '+({ready:'ติดตั้งรุ่นใหม่',latest:'รุ่นล่าสุด',downloading:'กำลังดาวน์โหลด',error:'ลองอัปเดตใหม่'}[s.update.status] || 'ตรวจอัปเดต');
  $('update').disabled = s.update.status === 'dev';
  $('history').replaceChildren(...s.history.map(h=>{
    const row = document.createElement('li');
    for (const value of [h.day,h.note]) {
      const span = document.createElement('span');
      span.textContent = value;
      row.append(span);
    }
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'del'; del.textContent = 'ลบ'; del.setAttribute('aria-label','ลบรายการ '+h.day);
    del.onclick = () => { delKey = h.key; $('delText').textContent = h.day+' • แอปจะไม่ส่งวันนี้อัตโนมัติอีก แต่ยังกดดึงและส่งเองได้'; $('confirmDel').showModal(); };
    row.append(del);
    if (h.problem) row.className = 'problem';
    return row;
  }));
  if (!s.history.length) $('history').textContent = 'ยังไม่มีประวัติ';
  if (!old || old.live.text !== s.live.text) say(s.live.text || (s.cfg.auto ? s.plan+' ครับ' : 'สวัสดีครับ'+(s.pos.on ? '' : ' เปิด Sea & Hill แล้วล็อกอินไว้ จากนั้น')+'กดดึงยอดได้เลย'));
}
function settings(open) {
  $('settings').hidden = !open;
  $('home').hidden = open;
  $('nav').setAttribute('aria-selected',String(open));
  $('t-home').setAttribute('aria-selected',String(!open));
  $('token').value = $('posPass').value = $('northPass').value = '';
  if (!open) return;
  const c = state.cfg;
  $('owner').value = c.owner;
  $('confirm').checked = false;
  $('owner').oninput();
  $('token').placeholder = state.hasToken ? 'บันทึกไว้แล้ว เว้นว่างเพื่อใช้ค่าเดิม' : 'ใส่ LINE token';
  $('more').open = !state.hasToken;
  $('boot').checked = state.boot;
  $('base').replaceChildren(...state.bases.map(([v,name]) => new Option(name,v))); $('base').value = c.base; $('big').checked = c.big;
  $('goalHome').value = comma(c.goal.home); $('goalNorth').value = comma(c.goal.north); $('byMonth').checked = !c.own; $('byMonth').onchange();
  const p = state.pos;
  $('posOn').checked = p.on; $('posPass').value = ''; $('posDb').value = p.db; $('posLine').value = p.line;
  $('posPass').placeholder = p.on ? 'บันทึกไว้แล้ว เว้นว่างเพื่อใช้ค่าเดิม' : '';
  $('posPass').type = 'password'; $('posShow').textContent = 'ดูรหัส'; $('posThai').hidden = true;
  $('posNote').className = p.bad ? 'bad' : ''; $('posNote').textContent = p.bad ? p.bad + ' • แก้แล้วใส่รหัสใหม่' : 'รหัสเก็บแบบเข้ารหัสในเครื่องนี้ ชื่อผู้ใช้ใช้ตัวที่ Sea & Hill จำไว้';
  $('posCode').value = p.code; $('northOn').checked = !!p.north; $('northCode').value = p.north; $('northTake').value = p.take; $('northPass').value = ''; $('northPass').placeholder = p.northOwn ? 'บันทึกไว้แล้ว' : 'ว่าง = เหมือนวงเวียน';
  $('northNote').className = p.northBad ? 'bad' : ''; $('northNote').textContent = p.northBad ? p.northBad + ' • แก้แล้วใส่รหัสใหม่' : 'ทำวงเวียนเสร็จแล้วปิด เข้าร้านเหนือ จากนั้นเปิดวงเวียนกลับมาให้';
  $('posOn').onchange();
  $('from').value = clock(c.from);
  $('to').value = clock(c.to);
  $('idle').value = c.idle;
}
const num = s => Number(String(s).replace(/[,\s]/g,'')), comma = n => n > 0 ? n.toLocaleString('en-US',{maximumFractionDigits:2}) : '';
function goalNote() { // บอกให้เห็นว่ายอดที่ใส่จะถูกเทียบอย่างไร
  const n = num($('goalHome').value);
  $('goalNote').textContent = 'ใส่เป็นยอดทั้งเดือน แอปเฉลี่ยตามวันให้' + (n > 0 ? ` เช่น ขายไป 10 จาก 30 วัน เทียบกับ ${comma(Math.round(n/3))} บาท` : '');
}
$('byMonth').onchange = () => { const on = $('byMonth').checked; $('baseBox').hidden = !on; $('goalBox').hidden = on; $('goalHome').required = !on; goalNote(); };
$('goalHome').oninput = goalNote;
$('goalHome').onblur = $('goalNorth').onblur = e => { const n = num(e.target.value); if (n > 0) e.target.value = comma(n); };
$('owner').oninput = () => {
  $('verify').hidden = !!state.cfg.owner && $('owner').value === state.cfg.owner;
  $('confirm').checked = false;
  $('confirm').required = !$('verify').hidden;
};
$('posPass').oninput = () => { $('posThai').hidden = !/[\u0e00-\u0e7f]/.test($('posPass').value); };
$('posShow').onclick = () => { const see = $('posPass').type === 'password'; $('posPass').type = see ? 'text' : 'password'; $('posShow').textContent = see ? 'ซ่อนรหัส' : 'ดูรหัส'; };
$('posOn').onchange = () => { const on = $('posOn').checked; $('posBox').hidden = !on; $('posDb').required = $('posLine').required = on; $('posPass').required = on && !state.pos.on; $('northOn').onchange(); };
$('northOn').onchange = () => { const on = $('posOn').checked && $('northOn').checked; $('northBox').hidden = !on; $('northCode').required = $('northTake').required = $('posCode').required = on; };
$('nav').onclick = () => { if ($('settings').hidden) settings(true); };
$('t-home').onclick = $('back').onclick = () => settings(false);
$('auto').onchange = async () => {
  const auto = $('auto').checked;
  $('auto').checked = state.cfg.auto;
  if (auto && (!state.cfg.owner || !state.hasToken)) { settings(true); say('บันทึกรหัส U และ token แล้วกลับมาเปิดสวิตช์'); return; }
  const r = await api.save({cfg:{...state.cfg, auto},boot:state.boot});
  if (r.error) say(r.error);
};
$('settings').onsubmit = async e => {
  e.preventDefault();
  const owner = $('owner').value;
  const cfg = {owner, auto:state.cfg.auto && owner === state.cfg.owner,
    from:$('from').valueAsNumber/60000,to:$('to').valueAsNumber/60000,idle:$('idle').valueAsNumber,base:$('base').value,big:$('big').checked,own:!$('byMonth').checked,goal:{home:$('goalHome').value,north:$('goalNorth').value}};
  const r = await api.save({cfg,boot:$('boot').checked,pos:{on:$('posOn').checked,pass:$('posPass').value,db:$('posDb').value,line:$('posLine').valueAsNumber,code:$('posCode').value,north:$('northOn').checked ? $('northCode').value : '',take:$('northTake').value,northPass:$('northPass').value},token:$('token').value,confirmOwner:$('confirm').checked,confirmSettings:true});
  if (r.error) return say(r.error);
  settings(false);
  if (r.note && !r.retest) say(r.note);
  else if (r.retest) { say('บันทึกแล้ว กำลังส่งข้อความทดสอบ'); await test(); }
  else say(cfg.auto ? 'บันทึกแล้ว' : 'บันทึกแล้ว • เปิดสวิตช์เมื่อต้องการส่งอัตโนมัติ');
};
async function test() { const r = await api.test(); if (r.error) say(r.error); }
$('test').onclick = test;
$('friend').onclick = async () => {
  $('friend').disabled = true; const r = await api.friend(); $('friend').disabled = false;
  if (r.error) return say(r.error);
  $('friendName').textContent = 'เพิ่มเพื่อน '+r.name+' ('+r.id+')';
  const ns = 'http://www.w3.org/2000/svg', p = document.createElementNS(ns,'path');
  $('qr').setAttribute('viewBox', `-4 -4 ${r.n+8} ${r.n+8}`); $('qr').setAttribute('shape-rendering','crispEdges'); p.setAttribute('d', r.path); $('qr').replaceChildren(p);
  $('friendBox').showModal();
};
$('friendOk').onclick = () => $('friendBox').close();
$('delNo').onclick = () => $('confirmDel').close();
$('delYes').onclick = async () => { $('confirmDel').close(); const r = await api.remove(delKey); if (r.error) say(r.error); };
$('pull').onclick = async () => { const r = await api.pull(); if (r.error) say(r.error); };
$('recount').onclick = async () => { const r = await api.recount(); if (r.error) say(r.error); };
$('northGo').onclick = async () => { const r = await api.north(); if (r.error) say(r.error); };
$('tryBig').onclick = async e => { e.preventDefault(); const r = await api.tryBig(); say(r.error || 'จอใหญ่ใช้ได้'); };
$('steps').onclick = async () => { const r = await api.steps(); if (r.error) say(r.error); };
$('northSend').onclick = () => sendTicket(api.previewNorth);
$('send').onclick = () => sendTicket(api.preview);
async function sendTicket(ask) {
  ticket = await ask();
  if (!ticket) {settings(true); say('ตรวจผู้รับและ token ก่อนส่ง'); return;}
  if (!ticket.again) { const r = await api.send(ticket.id); if (r.error) say(r.error); return; } // ถามเฉพาะตอนจะส่งซ้ำ
  $('text').textContent = ticket.text;
  $('toName').textContent = 'ส่งให้ '+ticket.to;
  $('again').textContent = ticket.again;
  $('confirmSend').showModal();
}
$('cancel').onclick = () => $('confirmSend').close();
$('ok').onclick = async () => {
  $('confirmSend').close();
  const r = await api.send(ticket.id);
  if (r.error) say(r.error);
};
$('check').onclick = async () => {
  const r = await api.check($('token').value);
  say(r.ok ? 'เชื่อมต่อแล้ว • '+r.name : r.error);
};
for (const id of ['folder','log','update','copy']) $(id).onclick = async () => {
  const r = await api[id]();
  if (r.error) say(r.error);
  else if (id === 'copy') say('คัดลอกแล้ว');
};
api.onState(render);
api.state().then(render);
