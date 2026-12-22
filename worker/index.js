/* خادم صغير مجاني (Cloudflare Worker) يرسل إشعار "ذكّره" إلى هاتف العضو عبر Firebase Cloud Messaging.
   السر الوحيد: المتغير السري SA_JSON (مفتاح حساب الخدمة من Firebase). لا يُكتب في أي ملف. */

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};
const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

const b64u = (buf) => {
  let s = '';
  const a = new Uint8Array(buf);
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64uJson = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));
const fromB64u = (s) => {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s), a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
};
const SAFE = /^[A-Za-z0-9_-]{1,128}$/;

/* ---------- التحقق من هوية المستخدم (Firebase ID token) ---------- */
let jwkCache = { at: 0, keys: null };
async function googleKeys() {
  if (jwkCache.keys && Date.now() - jwkCache.at < 3600e3) return jwkCache.keys;
  const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
  if (!r.ok) throw new Error('jwk');
  jwkCache = { at: Date.now(), keys: (await r.json()).keys };
  return jwkCache.keys;
}
async function verifyIdToken(token, projectId) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('bad-token');
  const head = JSON.parse(new TextDecoder().decode(fromB64u(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(fromB64u(parts[1])));
  if (head.alg !== 'RS256') throw new Error('bad-alg');
  const jwk = (await googleKeys()).find((k) => k.kid === head.kid);
  if (!jwk) throw new Error('bad-kid');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromB64u(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  const now = Math.floor(Date.now() / 1000);
  if (!ok || claims.aud !== projectId || claims.iss !== 'https://securetoken.google.com/' + projectId ||
      !claims.sub || claims.exp < now || claims.iat > now + 300) throw new Error('bad-claims');
  return { uid: claims.sub, name: claims.name || '' };
}

/* ---------- صلاحية الخادم (حساب الخدمة) ---------- */
let tokCache = { at: 0, tok: null };
async function serverToken(sa) {
  if (tokCache.tok && Date.now() - tokCache.at < 3000e3) return tokCache.tok;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = b64uJson({ alg: 'RS256', typ: 'JWT' }) + '.' + b64uJson({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  });
  const pem = sa.private_key.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
  const key = await crypto.subtle.importKey('pkcs8', fromB64u(pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + unsigned + '.' + b64u(sig),
  });
  if (!r.ok) throw new Error('oauth');
  tokCache = { at: Date.now(), tok: (await r.json()).access_token };
  return tokCache.tok;
}

const FS = (p) => 'https://firestore.googleapis.com/v1/projects/' + p + '/databases/(default)/documents';

async function handle(req, env) {
  if (!env.SA_JSON) return json({ ok: false, error: 'SA_JSON-missing' }, 500);
  const sa = JSON.parse(env.SA_JSON), P = sa.project_id;
  let me;
  try { me = await verifyIdToken((req.headers.get('Authorization') || '').replace(/^Bearer /, ''), P); }
  catch (e) { return json({ ok: false, error: 'unauthorized' }, 401); }

  let b; try { b = await req.json(); } catch (e) { return json({ ok: false, error: 'bad-body' }, 400); }
  const gid = b && b.gid, to = b && b.to;
  if (!SAFE.test(gid || '') || !SAFE.test(to || '') || to === me.uid) return json({ ok: false, error: 'bad-args' }, 400);

  const at = await serverToken(sa), H = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' };

  // الطرفان عضوان في المجموعة؟
  const g = await fetch(FS(P) + '/groups/' + gid, { headers: H });
  if (!g.ok) return json({ ok: false, error: 'no-group' }, 403);
  const members = (((await g.json()).fields || {}).members || {}).arrayValue;
  const list = ((members && members.values) || []).map((v) => v.stringValue);
  if (!list.includes(me.uid) || !list.includes(to)) return json({ ok: false, error: 'not-member' }, 403);

  // تذكير واحد في الساعة لكل زوج (حماية من الإزعاج)
  const bucket = Math.floor(Date.now() / 3600e3);
  const dup = await fetch(FS(P) + '/groups/' + gid + '/pushed?documentId=' + encodeURIComponent(me.uid + '_' + to + '_' + bucket),
    { method: 'POST', headers: H, body: JSON.stringify({ fields: { at: { integerValue: String(Date.now()) } } }) });
  if (dup.status === 409) return json({ ok: true, skipped: 'already-sent' });
  if (!dup.ok) return json({ ok: false, error: 'db' }, 500);

  // رمز هاتف المستلم
  const t = await fetch(FS(P) + '/tokens/' + to, { headers: H });
  if (!t.ok) return json({ ok: false, error: 'no-token' });
  const token = (((await t.json()).fields || {}).token || {}).stringValue;
  if (!token) return json({ ok: false, error: 'no-token' });

  const name = String((b && typeof b.name === 'string' && b.name.trim()) || me.name || 'أحد أفراد مجموعتك').replace(/\s+/g, ' ').trim().slice(0, 40);
  const r = await fetch('https://fcm.googleapis.com/v1/projects/' + P + '/messages:send', {
    method: 'POST', headers: H,
    body: JSON.stringify({ message: {
      token,
      notification: { title: 'تذكير بالصلاة', body: name + ' يذكّرك بالصلاة، تقبّل الله' },
      android: { priority: 'HIGH', notification: { channel_id: 'nudge' } },
      data: { type: 'nudge', gid },
    } }),
  });
  return json({ ok: r.ok, status: r.status });
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST') return json({ ok: true, service: 'salati-push' });
    try { return await handle(req, env); }
    catch (e) { return json({ ok: false, error: 'server' }, 500); }
  },
};
