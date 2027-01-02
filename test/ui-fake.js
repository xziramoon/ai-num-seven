'use strict';
// Run only with Electron. The app creates a disposable fake profile before ready.
process.env.SEVEN_FAKE = 'sequence';
const {app,BrowserWindow} = require('electron');
const assert = require('node:assert/strict');
require('../src/main');
app.whenReady().then(async()=>{
  const win = BrowserWindow.getAllWindows()[0];
  const run = js => win.webContents.executeJavaScript(js);
  async function wait(expr) {
    for(let i=0;i<100;i++) {
      if (await run(expr)) return;
      await new Promise(r=>setTimeout(r,100));
    }
    throw Error('timeout '+expr);
  }
  await wait("document.querySelector('#plan')?.textContent");
  await run("document.getElementById('nav').click()");
  assert(await run("!$('settings').hidden && $('from').value==='07:30' && $('to').value==='20:00' && $('idle').value==='5'"));
  await run("$('owner').value='U'+'a'.repeat(32); $('owner').oninput(); $('confirm').checked=true; $('token').value='x'.repeat(30); $('settings').requestSubmit()");
  await wait("$('settings').hidden && state.hasToken && !state.busy && $('conn').className==='ok'"); // บันทึกแล้วส่งทดสอบเอง
  await run("$('nav').click(); $('posOn').click()");
  assert(await run("!$('posBox').hidden && $('posPass').required"));
  await run("$('posPass').value='ฟหก'; $('posPass').oninput(); $('posShow').click()"); assert(await run("!$('posThai').hidden && $('posPass').type==='text'"));
  if (process.env.SHOT) { await new Promise(r=>setTimeout(r,400)); require('fs').writeFileSync(process.env.SHOT+'2.png',(await win.webContents.capturePage()).toPNG()); }
  await run("$('posDb').value='DB_1'; $('posLine').value='4'; $('settings').requestSubmit()"); await wait("state.pos.on && $('say').textContent.includes('แปลงเป็นอังกฤษ')"); await run("$('nav').click()"); assert(await run("$('posPass').type==='password'"));
  await run("$('posPass').value='secret'; $('posDb').value='DB_1'; $('posLine').value='4'; $('settings').requestSubmit()");
  await wait("state.pos.on && state.pos.line===4 && $('settings').hidden");
  assert(!(await run("JSON.stringify(state)")).includes('secret'));
  await run("$('nav').click()"); assert(await run("$('posPass').value==='' && !$('posPass').required && $('posOn').checked"));
  if (process.env.SHOT) { await new Promise(r=>setTimeout(r,400)); require('fs').writeFileSync(process.env.SHOT,(await win.webContents.capturePage()).toPNG()); }
  await run("$('northOn').click()"); assert(await run("!$('northBox').hidden && $('northCode').required && $('posCode').required"));
  await run("$('posCode').value='HOME'; $('northCode').value='home'; $('northTake').value='C-1'; $('settings').requestSubmit()"); await wait("$('say').textContent.includes('ซ้ำ')");
  await run("$('northCode').value='NORTH'; $('northPass').value='secret2'; $('settings').scrollTop=999");
  if (process.env.SHOT) { await new Promise(r=>setTimeout(r,400)); require('fs').writeFileSync(process.env.SHOT+'4.png',(await win.webContents.capturePage()).toPNG()); }
  await run("$('settings').requestSubmit()"); await wait("state.pos.north==='NORTH' && state.pos.northOwn && $('settings').hidden"); assert(!(await run("JSON.stringify(state)")).includes('secret2'));
  await run("$('friend').click()");
  await wait("$('friendBox').open && document.querySelector('#qr path')");
  await run("$('friendOk').click(); $('pull').click()");
  await wait("!$('send').disabled && $('net').textContent.includes('12,345')");
  assert(await run("$('north').textContent.includes('ร้านเหนือ 26,000.00  สะสม 85,000.00 บาท  ดัชนี +70.00%')"));
  assert(await run("$('month').textContent.includes('สะสม') && $('index').textContent.includes('ดัชนีส่วนต่าง') && (new Date(Date.now()-864e5).getMonth()===0 || $('year').textContent.includes('บาท'))"));
  if (process.env.SHOT) { await new Promise(r=>setTimeout(r,1500)); require('fs').writeFileSync(process.env.SHOT+'3.png',(await win.webContents.capturePage()).toPNG()); console.log(await run("api.preview().then(x=>x&&x.text)")); }
  await wait("state.history.length===2 && !state.busy && document.querySelector('#history').textContent.includes('ร้านเหนือ') && $('conn').className==='ok'");
  assert(await run("!$('northrow').hidden && !$('northSend').disabled"));
  // เปลี่ยนเดือนที่เทียบ: ยังไม่เคยดึง ต้องไม่ค้างดัชนีเดิม แล้วเปลี่ยนกลับใช้ยอดที่จำไว้ได้เลย
  const pick = async (b) => { await run(`$('nav').click(); $('byMonth').checked=true; $('byMonth').onchange(); $('base').value='${b}'; $('settings').requestSubmit()`); await wait(`!state.cfg.own && state.cfg.base==='${b}' && $('settings').hidden && !state.busy`); };
  await run("$('nav').click()"); assert(await run("$('base').value==='2026-09' && $('base').options.length>=36")); await run("$('back').click()");
  await pick('2025-02'); assert(await run("$('index').textContent.includes('ก.พ. 2568') && $('index').textContent.includes('ดึงยอดใหม่') && $('north').textContent.includes('ดึงยอดใหม่')")); assert(!(await run("api.previewNorth().then(x=>x.text)")).includes('ดัชนี'));
  await pick('2026-09'); assert(await run("$('index').textContent.includes('ดัชนีส่วนต่าง') && $('north').textContent.includes('+70.00%')"));
  await run("$('nav').click(); $('byMonth').click()"); assert(await run("!$('goalBox').hidden && $('baseBox').hidden && $('goalHome').required")); await run("$('goalHome').value='0'; $('settings').requestSubmit()"); await wait("$('say').textContent.includes('มากกว่า 0')");
  await run("$('goalHome').value='1000'; $('goalNorth').value='2,000'; $('goalHome').oninput(); $('settings').scrollTop=0"); if (process.env.SHOT) { await new Promise(r=>setTimeout(r,300)); require('fs').writeFileSync(process.env.SHOT+'5.png',(await win.webContents.capturePage()).toPNG()); }
  await run("$('settings').requestSubmit()"); await wait("state.cfg.own && $('settings').hidden && $('index').textContent.includes('ยอดที่ตั้งไว้') && $('north').textContent.includes('ดัชนี')"); assert((await run("api.previewNorth().then(x=>x.text)")).includes('ยอดที่ตั้งไว้'));
  await pick('2026-09');
  await run("$('tryBig').click()"); await wait("state.status.text.includes('ทดลองจอใหญ่')"); await wait("!state.busy && $('say').textContent.includes('จอใหญ่ใช้ได้')");
  await run("$('northGo').click()"); await wait("!state.busy && $('say').textContent.includes('ยังไม่ได้ส่ง')"); assert(await run("state.history.length===2 && $('net').textContent.includes('12,345')"));
  await run("$('northSend').click()"); await wait("$('confirmSend').open && $('again').textContent.includes('ร้านเหนือวันนี้เคยส่ง') && !$('text').textContent.includes('วงเวียน\\n')"); await run("$('ok').click()"); await wait("!state.busy && $('say').textContent.includes('ส่งยอดร้านเหนือ')");
  await run("$('send').click()"); // ส่งซ้ำได้ แต่ต้องเตือน
  await wait("$('confirmSend').open && $('again').textContent.includes('เคยส่ง')");
  await run("$('cancel').click(); document.querySelector('#history .del').click()");
  await wait("$('confirmDel').open");
  await run("$('delYes').click()");
  await wait("state.history.length===1");
  await run("$('auto').click()");
  await wait("state.cfg.auto");
  await run("$('auto').click()");
  await wait("!state.cfg.auto");
  await run("$('pull').click()");
  await wait("state.live.mood==='sad' && !state.busy");
  assert(await run("!state.last && $('copy').disabled && $('send').disabled"));
  console.log('PASS fake UI');
  app.exit(0);
}).catch(e=>{ console.error(e); app.exit(1); });
