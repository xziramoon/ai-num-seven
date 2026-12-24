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
module.exports = { push };
