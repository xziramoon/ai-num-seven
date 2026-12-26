'use strict';
// LINE Messaging API — ส่งไปที่ api.line.me ที่เดียว ถึงผู้รับที่ตั้งไว้เท่านั้น
const API = 'https://api.line.me';
async function push(token, to, text, retryKey, { api = API, fetchFn = fetch, timeoutMs = 20000 } = {}) {
  let res;
  try {
    res = await fetchFn(api + '/v2/bot/message/push', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeoutMs), headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, 'X-Line-Retry-Key': retryKey }, body: JSON.stringify({ to, messages: [{ type: 'text', text }] }) });
  } catch (e) { return { ok: false, retry: true, error: 'ต่อ LINE ไม่ได้ (เน็ตอาจหลุด)' }; }
  const c = res.status; if (c === 200 || c === 409) return { ok: true, retry: false, error: '' }; // 409 = LINE รับข้อความนี้ไปแล้ว
  const why = { 400: 'LINE ไม่รับ User ID นี้', 401: 'LINE token ไม่ถูกต้องหรือหมดอายุ', 403: 'LINE ไม่อนุญาตให้บัญชีนี้ส่ง', 429: 'โควตา LINE เดือนนี้เต็ม หรือส่งถี่เกินไป' }[c] || 'LINE ตอบ ' + c;
  return { ok: false, retry: c === 429 || c >= 500, error: why };
}
// เช็กการเชื่อมต่อทีละจุด: token → Webhook ใน LINE → ตัวรับข้อความบน Cloudflare (ให้ LINE ยิงทดสอบเอง ไม่ส่งข้อความหาใคร)
async function check(token, { api = API, fetchFn = fetch, timeoutMs = 20000 } = {}) {
  const call = async (method, p) => {
    const r = await fetchFn(api + '/v2/bot/' + p, { method, redirect: 'error', signal: AbortSignal.timeout(timeoutMs), headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, ...(method === 'POST' ? { body: '{}' } : {}) });
    let body = {}; try { body = await r.json() || {}; } catch (e) { /* บางคำตอบไม่มีเนื้อหา */ } return { code: r.status, body };
  };
  const bad = (error) => ({ ok: false, name, error }); let name = '';
  try {
    const info = await call('GET', 'info');
    if (info.code === 401) return bad('token ไม่ถูกต้องหรือหมดอายุ คัดลอก Channel access token มาใหม่'); if (info.code !== 200) return bad('LINE ตอบ ' + info.code + ' ลองใหม่อีกครั้ง');
    name = String(info.body.displayName || '');
    const hook = await call('GET', 'channel/webhook/endpoint');
    if (hook.code === 404 || (hook.code === 200 && !hook.body.endpoint)) return bad('ยังไม่ได้ใส่ Webhook URL ใน LINE Developers'); if (hook.code !== 200) return bad('ดู Webhook ไม่ได้ LINE ตอบ ' + hook.code);
    if (!hook.body.active) return bad('ยังไม่ได้เปิด Use webhook ใน LINE Developers');
    const t = await call('POST', 'channel/webhook/test');
    if (t.code === 429) return bad('เช็กถี่เกินไป รอสักพักแล้วลองใหม่'); if (t.code !== 200) return bad('ทดสอบ Webhook ไม่ได้ LINE ตอบ ' + t.code);
    if (t.body.success) return { ok: true, name, error: '' };
    const s = Number(t.body.statusCode);
    return bad({ 401: 'LINE_SECRET บน Cloudflare ไม่ตรงกับ Channel secret', 500: 'บน Cloudflare ยังตั้งค่าไม่ครบ' }[s] || (s > 0 ? 'ตัวรับข้อความบน Cloudflare ตอบ ' + s : 'LINE ติดต่อ Cloudflare ไม่ได้'));
  } catch (e) { return bad('ต่อ LINE ไม่ได้ (เน็ตอาจหลุด)'); }
}
// ดูว่าผู้รับคือใคร: LINE ตอบว่าส่งสำเร็จแม้คนนั้นยังไม่ได้เพิ่มเพื่อน จึงต้องเช็กโปรไฟล์ก่อน
async function who(token, to, { api = API, fetchFn = fetch, timeoutMs = 20000 } = {}) {
  try {
    const r = await fetchFn(api + '/v2/bot/profile/' + to, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(timeoutMs), headers: { Authorization: 'Bearer ' + token } });
    if (r.status === 200) return { ok: true, name: String((await r.json()).displayName || ''), error: '' };
    return { ok: false, name: '', error: { 400: 'รหัส U ไม่ถูกต้อง', 401: 'token ไม่ถูกต้องหรือหมดอายุ', 404: 'ไลน์นี้ยังไม่ได้เพิ่มหนุ่มเซเว่นเป็นเพื่อน หรือรหัส U ผิด' }[r.status] || 'LINE ตอบ ' + r.status };
  } catch (e) { return { ok: false, name: '', error: 'ต่อ LINE ไม่ได้ (เน็ตอาจหลุด)' }; }
}
// ลิงก์เพิ่มเพื่อนของบอท
async function bot(token, { api = API, fetchFn = fetch, timeoutMs = 20000 } = {}) {
  try {
    const r = await fetchFn(api + '/v2/bot/info', { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(timeoutMs), headers: { Authorization: 'Bearer ' + token } });
    if (r.status !== 200) return { error: r.status === 401 ? 'token ไม่ถูกต้องหรือหมดอายุ' : 'LINE ตอบ ' + r.status };
    const b = await r.json(), id = String(b.basicId || ''); if (!/^@[a-z0-9._-]+$/i.test(id)) return { error: 'LINE ไม่ได้บอก ID ของบอท' };
    return { id, name: String(b.displayName || ''), url: 'https://line.me/R/ti/p/' + encodeURIComponent(id), error: '' };
  } catch (e) { return { error: 'ต่อ LINE ไม่ได้ (เน็ตอาจหลุด)' }; }
}
module.exports = { push, check, who, bot };
