// 登入與 session：用 Google 登入，只放行環境變數 ALLOWED_USERS 裡的 Gmail；session 用簽章 cookie，不需要資料庫
const crypto = require('crypto');

const COOKIE = 'cl_session';
const DAYS = 30;

// ALLOWED_USERS 範例：{"a@gmail.com":"WD","b@gmail.com":"小美"}（Gmail → 顯示名稱）
function nameOf(email) {
  let list = {};
  try { list = JSON.parse(process.env.ALLOWED_USERS || '{}'); } catch { return null; }
  const want = String(email || '').toLowerCase();
  const hit = Object.entries(list).find(([k]) => k.trim().toLowerCase() === want);
  return want && hit ? String(hit[1]) : null;
}
function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error('伺服器未設定 SESSION_SECRET（至少 16 個字元）');
  return s;
}
const sign = (v) => crypto.createHmac('sha256', secret()).update(v).digest('base64url');

const secureFlag = (req) => ((req.headers.host || '').startsWith('localhost') ? '' : '; Secure');
const cookie = (req, name, val, maxAge) => `${name}=${val}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureFlag(req)}`;
function readCookie(req, name) {
  const raw = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(name + '='));
  return raw ? raw.slice(name.length + 1) : '';
}

function sessionCookie(req, email) {
  const val = Buffer.from(JSON.stringify({ m: email, e: Date.now() + DAYS * 864e5 })).toString('base64url');
  return cookie(req, COOKIE, `${val}.${sign(val)}`, DAYS * 86400);
}
function clearSession(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

// 讀 cookie，回傳登入者名稱；沒登入回傳 null
function currentUser(req) {
  const [val, sig] = readCookie(req, COOKIE).split('.');
  if (!val || !sig) return null;
  const good = sign(val);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try {
    const { m, e } = JSON.parse(Buffer.from(val, 'base64url').toString());
    if (Date.now() > e) return null;
    return nameOf(m); // 從名單移除就失效
  } catch { return null; }
}

// API 用：沒登入就回 401
function requireUser(req, res) {
  const u = currentUser(req);
  if (!u) { res.status(401).json({ error: '請先登入' }); return null; }
  return u;
}

module.exports = { nameOf, cookie, readCookie, sessionCookie, clearSession, currentUser, requireUser };
