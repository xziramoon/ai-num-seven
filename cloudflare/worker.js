// หนุ่มเซเว่น — ตัวรับข้อความจาก LINE บน Cloudflare Workers (วางทั้งไฟล์นี้ในหน้า Edit code ได้เลย)
// ตั้งค่า 2 ตัวใน Settings > Variables and Secrets (ทั้งคู่อยู่แท็บ Basic settings ของ LINE Developers) ห้ามใส่รหัสในโค้ด:
//   LINE_CHANNEL_ID = Channel ID (ไม่ใช่ความลับ)
//   LINE_SECRET     = Channel secret (ตั้งเป็น Secret)
// ไม่ต้องใส่ token: ขอ token ชั่วคราว 15 นาทีจาก LINE เองทุกครั้งที่ตอบ

// คำสั่งทั้งหมดอยู่ตรงนี้ เพิ่มคำสั่งใหม่ = เพิ่มบรรทัดใหม่ คืนข้อความที่จะตอบ
const COMMANDS = {
  id: (event) => event.source.userId,
};

const NEEDED = ['LINE_CHANNEL_ID', 'LINE_SECRET'];
const setting = (env, name) => String((env && env[name]) || '').trim();
const text = (body, status = 200) => new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

// ตรวจลายเซ็นว่าข้อความมาจาก LINE จริง
async function fromLine(body, signature, secret) {
  let sig;
  try { sig = Uint8Array.from(atob(signature || ''), (c) => c.charCodeAt(0)); } catch (e) { return false; }
  if (sig.length !== 32) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, sig, body);
}

async function shortToken(env) {
  const r = await fetch('https://api.line.me/oauth2/v3/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: setting(env, 'LINE_CHANNEL_ID'), client_secret: setting(env, 'LINE_SECRET') }).toString(),
  });
  if (!r.ok) throw new Error('LINE token failed ' + r.status);
  return (await r.json()).access_token;
}

async function reply(env, replyToken, message) {
  const token = await shortToken(env);
  const r = await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ replyToken, messages: [{ type: 'text', text: message }] }),
  });
  if (!r.ok) console.log('LINE reply failed', r.status);
}

async function handle(event, env) {
  if (!event || event.type !== 'message' || !event.message || event.message.type !== 'text' || !event.replyToken) return;
  if (!event.source || event.source.type !== 'user' || !event.source.userId) return; // คุยกันตัวต่อตัวเท่านั้น ไม่ตอบในกลุ่ม
  const word = String(event.message.text).trim().toLowerCase();
  if (!Object.hasOwn(COMMANDS, word)) return; // คำอื่นเงียบไว้
  const answer = await COMMANDS[word](event);
  if (answer) await reply(env, event.replyToken, answer);
}

export default {
  async fetch(request, env) {
    const missing = NEEDED.filter((n) => !setting(env, n));
    if (request.method === 'GET') return text(missing.length ? 'ยังขาดการตั้งค่า: ' + missing.join(', ') : 'หนุ่มเซเว่นพร้อมทำงาน');
    if (request.method !== 'POST') return text('method not allowed', 405);
    if (missing.length) return text('not configured', 500);
    const body = await request.arrayBuffer();
    if (!(await fromLine(body, request.headers.get('x-line-signature'), setting(env, 'LINE_SECRET')))) return text('bad signature', 401);
    let events;
    try { events = JSON.parse(new TextDecoder().decode(body)).events; } catch (e) { return text('bad json', 400); }
    for (const event of Array.isArray(events) ? events : []) {
      try { await handle(event, env); } catch (e) { console.log('event failed', e && e.message); }
    }
    return text('ok');
  },
};
