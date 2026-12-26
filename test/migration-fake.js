'use strict';
// Start the actual Electron main process with a disposable profile, never the shop profile.
process.env.SEVEN_FAKE = 'migration';
const {app, BrowserWindow} = require('electron');
const fs = require('fs'), path = require('path'), assert = require('node:assert/strict');
const {key,addDays} = require('../src/auto');
const scenario = process.argv[2];
const owner = 'U'+'b'.repeat(32);
const day = addDays(key(new Date()),-1), prev = addDays(day,-1);
const legacy = {auto:true, day:'today', since:prev, boss:'U'+'a'.repeat(32), owner,
  toOwner:true,toBoss:scenario==='mixed',idle:60, from:450,to:1200};
const history = {days:{[day]:{msg:'fixture',keys:{owner:'old'},sent:{boss:'sent'}},
  [prev]:{done:'sent'}}};
const before = app.getPath('userData');
require('../src/main');
const dir = app.getPath('userData');
assert.notEqual(dir,before);
assert(path.basename(dir).startsWith('seven-fake-'));
const file = name=>path.join(dir,name);
const put = (name,x)=>fs.writeFileSync(file(name), JSON.stringify(x));
put('settings.json',legacy);
if (scenario!=='missing') put('state.json',history);
if (scenario==='interrupted') put('state.json.new',history);
const sentinel = Buffer.from('fake encrypted bytes');
fs.writeFileSync(file('line-token.bin'),sentinel);
app.whenReady().then(async()=>{
  const win = BrowserWindow.getAllWindows()[0];
  if (win.webContents.isLoading()) await new Promise(r=>win.webContents.once('did-finish-load',r));
  const run = js=>win.webContents.executeJavaScript(js);
  const state = await run('window.seven.state()');
  assert.equal(state.cfg.auto, scenario==='clear');
  assert.equal(state.cfg.owner,scenario==='mixed'?'':owner);
  assert.equal(state.cfg.day,'yesterday');
  assert(state.hasToken);
  if (scenario==='mixed') {
    const result = await run("window.seven.save({cfg:{owner:'U'+'b'.repeat(32), auto:true},confirmOwner:false})");
    assert(result.error);
    const confirmed = await run("window.seven.save({cfg:{owner:'U'+'b'.repeat(32), auto:true},confirmOwner:true})");
    assert(!confirmed.error);
    assert(!(await run('window.seven.state()')).cfg.auto);
  }
  if (['clear','mixed'].includes(scenario)) {
    assert(state.history[0].problem);
    assert.equal(state.history.length,2);
    await run('window.seven.pull()');
    assert((await run('window.seven.preview()')).again); // เตือนก่อนส่งซ้ำเสมอ
    assert.deepEqual(JSON.parse(fs.readFileSync(file('state.json'))),history);
  }
  assert.deepEqual(fs.readFileSync(file('line-token.bin')),sentinel);
  if (fs.existsSync(file('log.txt'))) assert(!fs.readFileSync(file('log.txt'),'utf8').includes('FAKE push'));
  console.log('PASS migration '+scenario);
  app.exit(0);
}).catch(e=>{console.error(e.message);app.exit(1);});
