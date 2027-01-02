'use strict';
const assert = require('assert'), http = require('http'), os = require('os'), path = require('path'), fs = require('fs');
const { Auto, message, cleanConfig, checkConfig } = require('../src/auto'); const { push, check, who, bot } = require('../src/line'); const { pull } = require('../src/puller'); const store = require('../src/store');
const B = 'U' + 'a'.repeat(32), O = 'U' + 'b'.repeat(32), t = (d, h, m) => new Date(2026, 11, d, h, m);
const mk = (o = {}, s = {}) => new Auto(cleanConfig({ auto: true, schema: 2, owner: O, since: '2026-12-23', ...o }), s);
const D = '2026-12-23', ok = async () => ({ ok: true }), net = async () => ({ ok: false, retry: true, error: 'net' });
let n = 0; const T = async (name, f) => { await f(); n++; console.log('ok  ' + name); };
(async () => {
  await T('ช่วงเวลา เครื่องว่าง token', () => { const a = mk(); assert.equal(a.next(t(24, 7, 0), 999, true).do, 'none'); assert.equal(a.next(t(24, 8, 0), 60, true).do, 'none'); assert.deepEqual(a.next(t(24, 8, 0), 300, true), { do: 'pull', day: D, why: '' }); assert.equal(a.next(t(24, 8, 0), 999, false).do, 'none'); assert.equal(a.next(t(24, 20, 0), 999, true).do, 'none'); });
  await T('คนใช้เครื่องอยู่ รอแล้วลองใหม่ ไม่นับครั้ง', () => { const a = mk(); a.pullFailed(D, t(24, 8, 0), 'user', 'x'); assert.equal(a.next(t(24, 8, 1), 999, true).do, 'none'); assert.equal(a.next(t(24, 8, 3), 999, true).do, 'pull'); assert.equal(a.tries(D, t(24, 8, 3)), 0); });
  await T('เน็ตหลุดแล้วแอปดับ ใช้รหัสเดิมส่งต่อ ไม่ส่งซ้ำ', async () => { let saved; const keys = []; const a = new Auto(mk().c, {}, (s) => { saved = JSON.stringify(s); }); a.pulled(D, 'm'); await a.send(D, t(24, 8, 0), async (to, m, k) => { keys.push(k); return net(); }); assert.equal(a.next(t(24, 8, 1), 0, true).do, 'none'); const b = new Auto(a.c, JSON.parse(saved)); assert.equal(b.next(t(24, 8, 6), 0, true).do, 'send'); await b.send(D, t(24, 8, 6), async (to, m, k) => { keys.push(k); return { ok: true }; }); assert.equal(keys[0], keys[1]); assert.equal(b.next(t(24, 9, 0), 999, true).do, 'none'); assert.equal(b.next(t(25, 8, 0), 999, true).day, '2026-12-24'); });
  await T('owner migration', () => {
    for (const old of [{boss:B}, {boss:B,owner:O,toBoss:true,toOwner:true}, {owner:O,toOwner:false}]) {
      const c = cleanConfig({...old,auto:true});
      assert(!c.owner && !c.auto);
    }
    assert(mk({toBoss:false,toOwner:true,schema:undefined}).c.auto);
    assert.equal(mk({day:'today'}).c.day,'yesterday');
    assert.equal(mk({day:'today'}).pending(t(24,8,0)).join(),D);
  });
  await T('mixed failures never close day', () => {
    const a=mk();
    for (const kind of ['stop','nosale','nosale']) a.pullFailed(D,t(24,8,0),kind,'x');
    assert(!a.peek(D).done);
    assert.equal(a.next(t(24,9,0),999,true).do,'none');
    assert.equal(a.next(t(25,9,0),999,true).day,D);
  });
  await T('recipient change and expiry', async () => {
    const a=mk();
    a.pulled(D,'zero');
    let calls=0;
    const mock=async to=>{calls++; assert.equal(to,O);return net();};
    await a.send(D,t(24,8,0),mock);
    a.c.owner=B;
    await a.send(D,t(24,9,0),mock);
    a.c.owner=O;
    await a.send(D,t(25,8,0),mock);
    assert.equal(calls,1);
    assert.throws(()=>a.pulled(D,'new'));
    assert.equal(a.next(t(25,8,0),999,true).day,'2026-12-24');
  });
  await T('permanent error allows pulls, no send outside hours',async()=>{
    const a=mk();
    a.pulled(D,'m');
    assert.equal(a.next(t(24,21,0),999,true).do,'none');
    await a.send(D,t(24,8,0),async()=>({ok:false,retry:false,error:'401'}));
    assert.equal(a.next(t(24,9,0),999,true).do,'none');
    assert.equal(a.next(t(25,9,0),999,true).do,'pull');
    assert.equal(mk().pending(new Date(2027,0,20)).length,7);
  });
  await T('ลบรายการ และส่งซ้ำเมื่อคนยืนยัน', async () => {
    const a = mk(), to = []; const p = async (x) => { to.push(x); return { ok: true }; };
    a.pulled(D, 'm'); await a.send(D, t(24, 8, 0), p); a.c.owner = B; // เปลี่ยนไลน์แล้วส่งวันเดิมอีกครั้ง
    a.again(D, 'm'); await a.send(D, t(24, 8, 1), p); assert.deepEqual(to, [O, B]); assert(a.peek(D).done);
    a.remove(D); assert.equal(a.next(t(24, 9, 0), 999, true).do, 'none'); assert(!a.pending(t(24, 9, 0)).includes(D));
    a.again(D, 'm'); await a.send(D, t(24, 9, 1), p); assert.equal(to.length, 3);
    const b = mk(); b.pullFailed(D, t(24, 8, 0), 'nosale', 'x'); b.remove(D); assert.equal(b.next(t(24, 9, 0), 999, true).do, 'none'); b.prune(new Date(2027, 1, 20)); assert(!b.s.days[D]);
  });
  await T('ดึงเสร็จส่งเลย ไม่ส่งซ้ำไลน์เดิม', async () => {
    const now = t(24, 8, 0), a = mk(); assert.equal(a.manual(D, now), 'new'); a.pullFailed(D, now, 'stop', 'x'); assert.equal(a.manual(D, now), 'new');
    a.again(D, 'm'); await a.send(D, now, net); assert.equal(a.manual(D, t(24, 8, 10)), 'retry'); assert.equal(a.manual(D, t(26, 8, 0)), 'ask');
    await a.send(D, t(24, 8, 10), ok); assert.equal(a.manual(D, now), 'sent'); a.c.owner = B; assert.equal(a.manual(D, now), 'new'); a.remove(D); assert.equal(a.manual(D, now), 'new');
    const b = mk({}, { days: { [D]: { done: 'sent' } } }); assert.equal(b.manual(D, now), 'sent'); b.s.days[D] = { msg: 'x', keys: {} }; assert.equal(b.manual(D, now), 'ask');
    const f = (s, o) => ({ fetchFn: async () => ({ status: s, json: async () => o }) }); assert.equal((await bot('t', f(200, { basicId: '@abc1', displayName: 'n' }))).url, 'https://line.me/R/ti/p/%40abc1'); assert((await bot('t', f(401, {}))).error); assert((await bot('t', f(200, {}))).error);
  });
  await T('ชื่อผู้รับจาก LINE', async () => { const f = (s, o = {}) => async (u) => { assert(u.endsWith('/v2/bot/profile/' + O)); return { status: s, json: async () => o }; }; assert.equal((await who('t', O, { fetchFn: f(200, { displayName: 'ร้าน' }) })).name, 'ร้าน'); assert.match((await who('t', O, { fetchFn: f(404) })).error, /เพิ่ม/); assert.match((await who('t', O, { fetchFn: async () => { throw 1; } })).error, /เน็ต/); });
  await T('legacy job held; repeated uncertain responses capped',async()=>{
    const a=mk();
    a.day(D).msg='old';
    assert.equal(a.next(t(24,8,0),999,true).do,'none');
    const b=mk();
    b.pulled(D,'x');
    for(let i=0;i<4;i++) await b.send(D,t(24,8,6*i),net);
    assert.equal(b.peek(D).job.count,3);
    assert(b.peek(D).job.hold);
  });
  await T('confirmed numeric zero, reboot after interrupted third attempt', async()=>{
    const a=mk();
    const msg=message({date:D,net:0,goods:0,discount:0},t(24,8,0),false);
    assert.match(msg,/\n0 บาท$/);
    a.pulled(D,msg);
    const job=a.day(D).job;
    job.start=+t(24,8,0);
    job.count=3;
    assert.equal(a.next(t(24,9,0),999,true).do,'none');
    let pushed=false;
    await a.send(D,t(24,9,0),async()=>{pushed=true;return ok();});
    assert(!pushed);
  });
  await T('ยอดสะสมเดือน', async () => {
    const M = require('../src/month'), s = (date, net) => ({ date, net, goods: net + 1, discount: 1 }), days = {}, D2 = '2026-12-26'; M.add(days, s(D2, 100.1)); const asked = [];
    for (let c; (c = M.next(days, D2));) { asked.push(c.from.slice(8) + '-' + c.to.slice(8)); const rows = []; for (let d = +c.from.slice(8); d <= +c.to.slice(8); d++) if (d !== 5) rows.push(s('2026-12-' + String(d).padStart(2, '0'), d === 26 ? 100.1 : 10.2)); assert.equal(M.absorb(days, { ...c, rows }, D2), ''); assert(asked.length < 9); }
    assert.deepEqual(asked, ['01-08', '09-16', '17-24', '25-26']); const t = M.total(days, D2); assert.equal(t.net, 344.9 + 0); assert.deepEqual(t.empty, [5]);
    M.add(days, s('2026-12-27', 50)); assert.equal(M.next(days, '2026-12-27'), null); assert.equal(M.total(days, '2026-12-27').net, 394.9); // วันถัดไปไม่ต้องดึงเพิ่ม
    M.add(days, s('2026-12-29', 5)); assert.deepEqual(M.next(days, '2026-12-29'), { from: '2026-12-28', to: '2026-12-29' }); assert.equal(M.total(days, '2026-12-29'), null);
    assert.match(M.absorb(days, { from: '2026-12-28', to: '2026-12-29', rows: [s('2026-12-29', 6)] }, '2026-12-29'), /ไม่ตรง/);
    const j = {}; M.add(j, s('2027-01-01', 7)); assert.equal(M.next(j, '2027-01-01'), null); assert.equal(M.total(j, '2027-01-01').net, 7); M.clear(days, D2); assert.deepEqual(days, {}); assert.deepEqual(M.load({ days: { 'x': 1, '2026-12-01': { net: 'a' } } }), {});
    const msg = message({ date: D2, net: 1, goods: 1, discount: 0, month: t }, new Date(2026, 11, 27, 8, 0), false); assert.match(msg, /📅 รวมเดือน ธ\.ค\. \(วันที่ 1–26\)\n344\.90 บาท\n/); assert.match(msg, /\(ไม่มียอดขายวันที่ 5\)/); assert.match(message({ date: D2, net: 1, goods: 1, discount: 0, month: { error: 'x' } }, new Date(), false), /ยังนับไม่ครบ/);
    const run = (rows) => pull({ day: '2026-12-02', from: '2026-12-01', cmd: process.execPath, args: ['-e', `console.log(JSON.stringify({t:'ok',date:'2026-12-02',net:3.3,goods:3.3,discount:0,image:'',rows:${JSON.stringify(rows)}}))`] }); const r1 = { date: '2026-12-01', net: 1.1, goods: 1.1, discount: 0 }, r2 = { date: '2026-12-02', net: 2.2, goods: 2.2, discount: 0 };
    assert.equal((await run([r1, r2])).ok, true); assert.equal((await run([r2, r1])).ok, false); assert.equal((await run([r2])).ok, false); assert.equal((await run([])).ok, false);
  });
  await T('รหัสแป้นไทยเป็นอังกฤษ', () => {
    const { eng, EN, TH } = require('../src/eng'); assert.equal(EN.length, TH.length); assert.equal(new Set(TH).size, TH.length);
    assert.equal(eng('ฟหกด'), 'asdf'); assert.equal(eng('ๅ/-ภ'), '1234'); assert.equal(eng('ฟิแๅ/-'), 'abc123'); assert.equal(eng('Shop-1/2'), 'Shop-1/2'); assert.equal(eng('ab-ฟ'), 'ab-a'); assert.equal(eng(''), '');
  });
  await T('ดัชนีเทียบกันยา', () => {
    const M = require('../src/month'), g = M.base('2026-09'), base = {}, p = (n) => String(n).padStart(2, '0'); for (let i = 1; i <= 30; i++) M.add(base, { date: '2026-09-' + p(i), net: 100, goods: 100, discount: 0 });
    const t = (to, net) => ({ from: to.slice(0, 8) + '01', to, net, goods: net, discount: 0, empty: [] });
    let x = M.index(base, t('2026-12-28', 3150), g); assert.deepEqual([x.base.to, x.base.net, x.diff, x.pct], ['2026-09-28', 2800, 350, 12.5]);
    const m = message({ date: '2026-12-28', net: 1, goods: 1, discount: 0, month: { ...t('2026-12-28', 3150), index: x } }, new Date(2026, 11, 29, 8, 0), false); assert.match(m, /📈 ดัชนีเทียบเดือน ก\.ย\. 2569 \(วันที่ 1–28\)\nขายดีขึ้น 12\.50%\nมากกว่าเดิม 350 บาท$/); assert.match(message({ date: '2026-12-28', net: 1, goods: 1, discount: 0, month: { ...t('2026-12-28', 2000), index: M.index(base, t('2026-12-28', 2000), g) } }, new Date(), false), /📉 .*\nขายลดลง 28\.57%\nน้อยกว่าเดิม 800 บาท$/);
    x = M.index(base, t('2026-12-31', 2000), g); assert.deepEqual([x.base.to, x.pct], ['2026-09-30', -33.33]); assert.equal(M.index(base, t('2027-01-01', 100), g).pct, 0); assert.equal(M.index(base, t('2026-09-15', 1), g), null);
    delete base['2026-09-03']; assert(M.index(base, t('2026-12-28', 1), g).error); assert.equal(M.index({}, t('2026-12-28', 1), g).base, undefined);
  });
  await T('เปลี่ยนเดือนที่ใช้เทียบ', () => {
    const M = require('../src/month'), { cleanConfig } = require('../src/auto'); assert.deepEqual(['', 'x', '2026-13', '2025-02'].map((b) => cleanConfig({ base: b }).base), ['2026-09', '2026-09', '2026-09', '2025-02']);
    assert.deepEqual([M.base('2026-12').to, M.base('2026-02').to, M.base('2028-02').to, M.base('2026-01').name], ['2026-12-31', '2026-02-28', '2028-02-29', 'ม.ค. 2569']);
    assert.deepEqual([M.cut('2026-12-31', M.base('2026-12')), M.cut('2027-01-01', M.base('2026-12')), M.cut('2027-01-31', M.base('2026-02'))], ['', '2026-12-01', '2026-02-28']);
    const c0 = M.choices('2027-01-01', '2026-09'), c = c0.slice(1); assert.equal(c0[0][0], 'custom'); assert.equal(M.choices('2027-01-01', 'custom').length, 37); assert.equal(c.length, 36); assert.deepEqual([c[0], c[35][0]], [['2026-12', 'ธ.ค. 2569'], '2024-01']); assert(M.choices('2027-01-01', '2023-05').some(([b]) => b === '2023-05'));
    const d = {}; M.add(d, { date: '2026-01-01', net: 200, goods: 200, discount: 0 }); const x = M.index(d, { from: '2027-01-01', to: '2027-01-01', net: 250, goods: 250, discount: 0, empty: [] }, M.base('2026-01')); assert.equal(x.pct, 25); assert.match(message({ date: '2027-01-01', net: 250, month: { from: '2027-01-01', to: '2027-01-01', net: 250, empty: [], index: x } }, new Date(), false), /ม\.ค\. 2569 \(วันที่ 1\)/);
  });
  await T('ใส่ยอดที่ใช้เทียบเอง', () => {
    const M = require('../src/month'), { cleanConfig, northMessage } = require('../src/auto'), c = cleanConfig({ base: 'custom', goal: { home: '3,100,000', north: ' 620000.555 ', unit: 'x' } }); assert.deepEqual([c.base, c.goal], ['custom', { unit: 'month', home: 3100000, north: 620000.56 }]);
    assert.deepEqual(cleanConfig({ goal: { home: '-5', north: 'abc', unit: 'day' } }).goal, { unit: 'day', home: 0, north: 0 }); assert.equal(cleanConfig({}).big, true); assert.equal(cleanConfig({ big: false }).big, false);
    const t = (to, net) => ({ from: to.slice(0, 8) + '01', to, net, empty: [] }); let x = M.goal(c, t('2027-01-10', 1100000), 'home'); assert.deepEqual([x.base.net, x.diff, x.pct], [1000000, 100000, 10]); assert.equal(M.goal(c, t('2027-01-31', 1), 'home').base.net, 3100000); assert.equal(M.goal(cleanConfig({ goal: { home: 2800000 } }), t('2027-02-14', 1), 'home').base.net, 1400000);
    x = M.goal(cleanConfig({ goal: { home: 1000, unit: 'day' } }), t('2027-01-10', 9000), 'home'); assert.deepEqual([x.base.net, x.pct], [10000, -10]); assert.equal(M.goal(cleanConfig({ goal: { home: 1 } }), t('2027-01-10', 9), 'north'), null);
    assert.match(message({ date: '2027-01-10', net: 1, month: { ...t('2027-01-10', 9000), index: x } }, new Date(), false), /📉 ดัชนีเทียบยอดที่ตั้งไว้ \(วันที่ 1–10\)\nต่ำกว่าที่ตั้งไว้ 10\.00%\nขาดอีก 1,000 บาท\n\(ยอดที่ตั้งไว้ 10,000 บาท\)$/);
  });
  await T('ยอดทั้งปี', () => {
    const M = require('../src/month'), D3 = '2026-12-29', g = M.past(D3); assert.deepEqual(g, { from: '2026-01-01', to: '2026-11-30' }); assert.equal(M.past('2027-01-05'), null); assert.deepEqual(M.past('2028-03-01'), { from: '2028-01-01', to: '2028-02-29' });
    assert.deepEqual(M.parts(g).map((x) => x.from + x.to), ['2026-01-012026-03-31', '2026-04-012026-06-30', '2026-07-012026-09-30', '2026-10-012026-11-30']);
    const days = {}, t = { from: '2026-12-01', to: D3, net: 10.1, goods: 10.3, discount: .2, empty: [] }; assert.equal(M.year(days, t), null);
    M.absorb(days, { ...g, rows: [{ date: '2026-03-05', net: 100.2, goods: 100.2, discount: 0 }, { date: '2026-11-30', net: 1, goods: 1, discount: 0 }] }, ''); const y = M.year(days, t); assert.deepEqual([y.net, y.goods, y.discount, y.start], [111.3, 111.5, .2, '2026-03-05']); assert(M.lacks(days, M.past('2027-02-01')));
    const say = (year) => message({ date: D3, net: 1, goods: 1, discount: 0, month: t, year }, new Date(2026, 11, 30, 8, 0), false); assert.match(say(y), /🗓 รวมทั้งปี 2569 \(1 ม\.ค\.–29 ธ\.ค\.\)\n111\.30 บาท\n\(ในระบบเริ่มมียอด 5 มี\.ค\.\)$/); assert.match(say({ error: 'x' }), /รวมทั้งปี: ยังดึงไม่ได้$/); assert(!say(undefined).includes('ทั้งปี')); assert(!say({ ...y, start: '2026-01-02' }).includes('เริ่มมี'));
  });
  await T('ร้านเหนือหักที่วงเวียนเบิก', () => {
    const M = require('../src/month'), { customer } = require('../src/csv'), D3 = '2026-12-29', F = '2026-12-01', t = { from: F, to: D3, net: 1000.5, goods: 1000.5, discount: 0, empty: [] };
    const enc = (x) => Buffer.from([...x].map((c) => c.charCodeAt(0) >= 0xe00 ? c.charCodeAt(0) - 0xe00 + 0xa0 : c.charCodeAt(0))), row = (code, v) => `${code},"ชื่อ, ร้าน",${'.00,'.repeat(11)}${v},${v}`;
    const make = (rows, total) => enc(['ร้าน', `จากวันที่ : 1/12/2569 ถึงวันที่ : 29/12/2569 รหัสลูกค้า/ลูกหนี้ : `, '', 'รหัสลูกค้า/ลูกหนี้,ชื่อลูกหนี้,ม.ค.,ก.พ.,มี.ค.,เม.ย.,พ.ค.,มิ.ย.,ก.ค.,ส.ค.,ก.ย.,ต.ค.,พ.ย.,ธ.ค.,รวมมูลค่า', ...rows, ...(total ? [`,Grand Total :,${'.00,'.repeat(11)}${total},${total}`] : [])].join('\r\n'));
    assert.equal(customer(make([row('A-1', '50.25'), row('C-1', '1000.75')], '1051.00'), F, D3, 'c-1'), 1000.75); assert.equal(customer(make([row('A-1', '50.25')], '50.25'), F, D3, 'C-1'), 0);
    assert.throws(() => customer(make([row('C-1', '5.00')], ''), F, D3, 'C-1'), /ไม่มียอดรวม/); assert.throws(() => customer(make([row('C-1', '5.00')], '6.00'), F, D3, 'C-1'), /ไม่ตรงยอดรวม/); assert.throws(() => customer(make([], '.00'), D3, D3, 'C-1'), /วันที่/); assert.throws(() => customer(enc('x'), F, D3, 'C-1'), /หัวตาราง/);
    const n = M.north({ from: F, net: 5000.75, rows: [{ date: F, net: 4700.75 }, { date: D3, net: 300 }], take: { day: 100.1, month: 1000.5 } }, D3); assert.deepEqual([n.day.net, n.month.net], [199.9, 4000.25]);
    const at = new Date(2026, 11, 30, 8, 0), { northMessage, label, nkey } = require('../src/auto'), s = { date: D3, net: 100.1, goods: 100.1, discount: 0, month: t };
    assert.equal(northMessage({ ...n, date: D3 }, at, false), '🏬 ร้านเหนือ\nวันอังคารที่ 29 ธ.ค. 2569\n\n💰 ขายวันที่ 29 ธ.ค.\n199.90 บาท\n(หักของที่วงเวียนเบิกไปแล้ว 100.10 บาท)\n\n📅 รวมเดือน ธ.ค. (วันที่ 1–29)\n4,000.25 บาท\n(หักของที่วงเวียนเบิกไปแล้ว 1,000.50 บาท)');
    assert.match(message(s, at, false), /^🏪 ร้านวงเวียน\nวันอังคาร(?![^]*เหนือ)/); assert.equal(label(nkey(D3)), 'ร้านเหนือ วันอังคารที่ 29 ธ.ค. 2569');
  });
  await T('ดัชนีร้านเหนือ หักยอดเบิกทั้งสองเดือน', () => {
    const M = require('../src/month'), g = M.base('2026-09'), { northMessage } = require('../src/auto'), p = (n) => String(n).padStart(2, '0'), s = { days: {}, take: { '2026-09-28': 800, '2026-09-30': 1000 } };
    for (let i = 1; i <= 30; i++) M.add(s.days, { date: '2026-09-' + p(i), net: 100, goods: 100, discount: 0 }); const mk2 = (to, net) => ({ date: to, day: { net: 1, sold: 1, take: 0 }, month: { net, sold: net + 5, take: 5, from: to.slice(0, 8) + '01', to, empty: [] } });
    assert.deepEqual([M.cut('2026-12-28', g), M.cut('2026-12-31', g), M.cut('2027-01-01', g), M.cut('2026-09-30', g)], ['2026-09-28', '2026-09-30', '2026-09-01', '']);
    const n = mk2('2026-12-28', 2500); n.index = M.northIndex(s, n, g); assert.deepEqual([n.index.base.net, n.index.diff, n.index.pct], [2000, 500, 25]); assert.match(northMessage(n, new Date(), false), /เบิกไปแล้ว 5 บาท\)\n\n📈 ดัชนีเทียบเดือน ก\.ย\. 2569 \(วันที่ 1–28\)\nขายดีขึ้น 25\.00%\nมากกว่าเดิม 500 บาท$/);
    assert(M.northIndex(s, mk2('2026-12-29', 1), g).error); assert(M.northIndex({}, mk2('2026-12-28', 1), g).error); assert(!northMessage({ ...n, index: { error: 'x' } }, new Date(), false).includes('ดัชนี')); assert.equal(M.northIndex(s, mk2('2026-12-31', 2000), g).pct, 0);
  });
  await T('คิวร้านเหนือแยกจากวงเวียน', async () => {
    const { nkey } = require('../src/auto'), a = mk(), N = nkey(D), ok = async () => ({ ok: true }); a.north = () => true;
    assert.equal(a.next(t(24, 8, 0), 999, true).do, 'pull'); a.pulled(D, 'm'); await a.send(D, t(24, 8, 1), ok); // วงเวียนก่อนเสมอ
    assert.deepEqual(a.next(t(24, 8, 2), 999, true), { do: 'north', day: D, why: '' }); assert.equal(a.next(t(24, 8, 2), 10, true).do, 'none');
    a.pullFailed(N, t(24, 8, 3), 'stop', 'x'); assert.equal(a.next(t(24, 8, 5), 999, true).do, 'none'); assert.equal(a.next(t(24, 8, 14), 999, true).do, 'north'); assert(a.peek(D).done);
    a.pulled(N, 'n'); assert.deepEqual(a.next(t(24, 8, 15), 0, true), { do: 'send', day: N, why: '' }); await a.send(N, t(24, 8, 15), ok); assert.equal(a.next(t(24, 8, 16), 999, true).do, 'none'); assert.equal(a.manual(N, t(24, 8, 17)), 'sent');
    const b = mk(); b.pulled(D, 'm'); await b.send(D, t(24, 8, 1), ok); assert.equal(b.next(t(24, 8, 2), 999, true).do, 'none'); // ไม่ได้เปิดร้านเหนือ
    b.north = () => true; for (let i = 0; i < 3; i++) b.pullFailed(N, t(24, 9, i * 15), 'stop', 'x'); assert.equal(b.next(t(24, 11, 0), 999, true).do, 'none'); b.prune(new Date(2027, 5, 1)); assert(b.peek(N).error);
  });
  await T('ไฟล์ CSV', async () => {
    const { parse } = require('../src/csv'), M = require('../src/month'), fs = require('fs'), os = require('os'), path = require('path');
    const enc = (t) => Buffer.from([...t].map((c) => c.charCodeAt(0) >= 0xe00 ? c.charCodeAt(0) - 0xe00 + 0xa0 : c.charCodeAt(0))), head = 'เอกสารวันที่,มูลค่าสินค้า,มูลค่าส่วนลด,มูลค่าหลังหักส่วนลด,มูลค่ายกเว้นภาษี,ยอดก่อนภาษี,ภาษีมูลค่าเพิ่ม,มูลค่าหลังคิดภาษี,มูลค่าสินค้าภาษีอัตราศูนย์,มูลค่าสุทธิ';
    const make = (rows, total, to = '4/12/2569') => enc(['ร้านทดสอบ', 'จากวันที่ : 1/12/2569 ถึงวันที่ : ' + to + ' ', 'Printed Date : 5/12/2569', '', head, ...rows, 'Grand Total : ,' + total, ''].join('\r\n'));
    const A = '1/12/2569,100.50,.50,100.00,.00,93.46,6.54,100.00,.00,100.00', B = '3/12/2569,"1,200.00",.00,1200.00,200.00,934.58,65.42,1000.00,.00,1200.00', C = '4/12/2569,50.00,.00,50.00,.00,46.73,3.27,50.00,.00,50.00', S = '1350.50,.50,1350.00,200.00,1074.77,75.23,1150.00,.00,1350.00', a = '2026-12-01', b = '2026-12-04';
    const r = parse(make([A, B, C], S), a, b); assert.equal(r.net, 1350); assert.deepEqual(r.rows.map((x) => [x.date, x.net]), [[a, 100], ['2026-12-03', 1200], [b, 50]]);
    assert.equal(parse(make([A, head, B, C], S), a, b).net, 1350); assert.throws(() => parse(make([A, B, C], S), a, '2026-12-05'), /ไม่ตรง/); assert.throws(() => parse(make([A, C], S), a, b), /ไม่ตรงยอดรวม/); assert.throws(() => parse(make([B, A, C], S), a, b), /วันที่ในตาราง/); assert.throws(() => parse(make([A, B, C.replace('50.00', '5x')], S), a, b), /ตัวเลขแปลก/); assert.throws(() => parse(enc('ว่าง'), a, b), /หัวตาราง/); assert.throws(() => parse(make([A, B, C], S).subarray(0, -90), a, b));
    assert.equal(parse(make([A, B, C], S.replace('1074.77,75.23', '1074.79,75.21')), a, b).net, 1350); assert.throws(() => parse(make([A, B, C], S.replace(/1350\.00$/, '1350.01')), a, b), /ไม่ตรงยอดรวม/); assert.throws(() => parse(make([A, B, C], S.replace('75.23', '76.23')), a, b), /ไม่ตรงยอดรวม/);
    const one = '31/12/2569,100.00,2.00,90.00,.00,84.11,5.89,90.00,.00,90.00', day1 = (x) => enc(['ร้าน', 'จากวันที่ : 31/12/2569 ถึงวันที่ : 31/12/2569', head, x, x.replace('31/12/2569', 'Grand Total : ')].join('\r\n')); // วันเดียว และส่วนลดไม่ลงตัวเอง
    const d1 = parse(day1(one), '2026-12-31', '2026-12-31'); assert.deepEqual([d1.date, d1.net, d1.goods, d1.discount, d1.rows.length], ['2026-12-31', 90, 100, 2, 1]);
    const now = {}; M.add(now, { date: b, net: 50, goods: 50, discount: 0 }); assert.equal(M.absorb(now, r, b), ''); const t2 = M.total(now, b); assert.equal(t2.net, 1350); assert.deepEqual(t2.empty, [2]);
    const old = {}; M.add(old, { date: a, net: 120, goods: 120, discount: 0 }); assert.deepEqual(M.changed(old, now), [{ date: a, was: 120, now: 100 }]);
    const f = path.join(os.tmpdir(), 'seven-test.csv'); fs.writeFileSync(f, make([A, B, C], S)); const run = (file) => pull({ day: b, from: a, csv: true, cmd: process.execPath, args: ['-e', `console.log(JSON.stringify({t:'csv',file:${JSON.stringify(file)}}))`] });
    assert.equal((await run(f)).net, 1350); assert.equal((await run(f + 'x')).ok, false); fs.unlinkSync(f);
  });
  await T('ข้อความ', () => { assert.equal(message({ date: D, net: 12345, goods: 12500, discount: 155 }, t(24, 8, 30), false), '🏪 ร้านวงเวียน\nวันพุธที่ 23 ธ.ค. 2569\n\n💰 ขายวันที่ 23 ธ.ค.\n12,345 บาท'); assert.match(message({ date: D, net: 1.5, goods: 2, discount: .5 }, t(24, 8, 30), true), /ส่งย้อนหลัง[^]*1\.50 บาท$/); });
  await T('ตรวจค่าตั้ง', () => { const c = (o) => checkConfig(cleanConfig({ schema:2, auto:true, owner:O, ...o }), true); assert.equal(c({}), ''); assert.ok(c({ owner: 'abc' })); assert.ok(c({ owner:'C'+'b'.repeat(32) })); assert.ok(c({ from: 600, to: 610 })); assert.ok(c({ owner: '' })); assert.ok(checkConfig(cleanConfig({ auto: true, boss: B }), false)); });
  await T('LINE จำลอง', async () => { let code = 200, got; const s = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { got = { url: q.url, h: q.headers, b: JSON.parse(b) }; r.statusCode = code; r.end('{}'); }); }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); const api = 'http://127.0.0.1:' + s.address().port, go = () => push('tok', B, 'ยอด "1"\nสอง', 'k1', { api }); assert.ok((await go()).ok); assert.equal(got.url, '/v2/bot/message/push'); assert.equal(got.h.authorization, 'Bearer tok'); assert.equal(got.h['x-line-retry-key'], 'k1'); assert.equal(got.b.messages[0].text, 'ยอด "1"\nสอง'); for (const [c, o, r] of [[409, true, false], [401, false, false], [400, false, false], [429, false, true], [500, false, true]]) { code = c; const x = await go(); assert.deepEqual([x.ok, x.retry], [o, r]); } s.closeAllConnections(); s.close(); assert.equal((await go()).retry, true); });
  await T('เช็กการเชื่อมต่อ LINE บอกจุดที่ติด', async () => {
    const run = async (o) => { const seen = [], r = await check('tok', { fetchFn: async (u, q) => { const p = u.split('/v2/bot/')[1]; seen.push(q.method + ' ' + p); if (o.down) throw new Error('x'); const [s, b] = { info: o.info || [200, { displayName: 'หนุ่ม' }], 'channel/webhook/endpoint': o.hook || [200, { endpoint: 'https://a.test/', active: true }], 'channel/webhook/test': o.test || [200, { success: true, statusCode: 200 }] }[p]; return { status: s, json: async () => b }; } }); return { ...r, seen }; };
    const good = await run({}); assert.equal(good.ok, true); assert.equal(good.name, 'หนุ่ม'); assert.deepEqual(good.seen, ['GET info', 'GET channel/webhook/endpoint', 'POST channel/webhook/test']);
    for (const [o, w] of [[{ info: [401, {}] }, /token/], [{ hook: [404, {}] }, /Webhook URL/], [{ hook: [200, { endpoint: 'x', active: false }] }, /Use webhook/], [{ test: [200, { success: false, statusCode: 401 }] }, /LINE_SECRET บน/], [{ test: [200, { success: false, statusCode: 500 }] }, /ไม่ครบ/], [{ test: [200, { success: false, statusCode: 0 }] }, /ติดต่อ Cloudflare/], [{ test: [429, {}] }, /ถี่/], [{ down: true }, /เน็ต/]]) { const r = await run(o); assert.equal(r.ok, false); assert.match(r.error, w); }
  });
  await T('อ่านผลจากตัวดึงยอด', async () => { const run = (code, o = {}) => pull({ day: D, cmd: process.execPath, args: ['-e', code], ...o }); const st = []; const r = await run(`console.log('{"t":"stage","msg":"เปิดเมนู"}');console.log('{"t":"ok","date":"2026-12-23","goods":2.00,"discount":1.00,"net":1.00,"image":"x"}')`, { onStage: (m) => st.push(m) }); assert.ok(r.ok && r.net === 1 && st[0] === 'เปิดเมนู'); assert.equal((await run(`console.log('{"t":"ok","date":"2026-12-22","goods":2,"discount":1,"net":1}')`)).ok, false); assert.equal((await run(`console.log('{"t":"err","kind":"user","msg":"m"}');process.exit(1)`)).kind, 'user'); assert.equal((await run('process.exit(3)')).kind, 'stop'); assert.equal((await run('setTimeout(()=>{},9999)', { timeoutMs: 200 })).ok, false); assert.equal((await pull({ day: D, cmd: '/no/such', args: [] })).ok, false); });
  await T('ไฟล์สถานะเสีย ใช้สำรอง', () => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 's7-')), 'a.json'); store.write(f, { a: 1 }); assert.equal(store.read(f).a, 1); fs.writeFileSync(f, '{bad'); fs.writeFileSync(f + '.new', '{"a":2}'); assert.equal(store.read(f).a, 2); });
  await T('อัปเดต: ติดตั้งตอนว่างเท่านั้น', async () => { const { createUpdater } = require('../src/updater'), E = require('events'); class U extends E { async checkForUpdates() { this.emit('checking-for-update'); this.emit('update-available', { version: '9.9.9' }); this.emit('update-downloaded', { version: '9.9.9' }); } quitAndInstall(...a) { this.q = a; } } const u = new U(); let busy = true, idle = 999, before = 0; const x = createUpdater({ updater: u, log() {}, onChange() {}, isBusy: () => busy, idleSec: () => idle, beforeInstall: () => { before++; } }); assert.equal(x.install(false), false); await x.check(); assert.equal(x.state().status, 'ready'); assert.equal(x.install(true), false); busy = false; idle = 10; assert.equal(x.install(false), false); assert.equal(x.install(true), true); assert.deepEqual(u.q, [true, true]); assert.equal(before, 1); assert.equal(x.install(true), false); u.emit('error', new Error('x')); assert.equal(x.state().status, 'ready'); });
  console.log(n + ' ผ่านทั้งหมด');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
