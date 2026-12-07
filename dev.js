// 本機開發伺服器（npm run dev）：模擬 Vercel 的 req.query／req.body／res.status().json()
// 每次請求都重讀 .env.local 和後端程式，改完重新整理就生效
const http = require('http'), fs = require('fs'), path = require('path');
const root = __dirname;
const PORT = 3012;
const loadEnv = () => {
  for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) process.env[m[1]] = m[2].trim();
  }
};
loadEnv();

// 本機免登入：自動用 ALLOWED_USERS 的第一個人。只在這個檔案生效，dev.js 不會部署到 Vercel
// 想測真正的 Google 登入，把這行改成 false 再重開伺服器
const SKIP_LOGIN = true;
function autoLogin(req) {
  const email = Object.keys(JSON.parse(process.env.ALLOWED_USERS || '{}'))[0];
  if (email) req.headers.cookie = require(path.join(root, 'lib/auth')).sessionCookie(req, email).split(';')[0];
}

const RULES = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).headers;
const API = ['items', 'me', 'logout', 'auth/google', 'auth/callback'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer(async (req, res) => {
  loadEnv();
  // 免登入時要擋掉別的網站偷連本機：網址和來源都必須是自己
  const { host, origin } = req.headers;
  if (host !== `localhost:${PORT}` || (origin && origin !== `http://localhost:${PORT}`)) { res.statusCode = 403; return res.end(); }
  const u = new URL(req.url, 'http://localhost');
  for (const r of RULES) if (new RegExp(`^${r.source}$`).test(u.pathname)) r.headers.forEach((h) => res.setHeader(h.key, h.value));
  if (u.pathname.startsWith('/api/')) {
    const name = u.pathname.slice(5);
    if (!API.includes(name)) { res.statusCode = 404; return res.end(); }
    let raw = ''; for await (const c of req) raw += c;
    req.query = Object.fromEntries(u.searchParams);
    try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (o) => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); };
    Object.keys(require.cache).filter((k) => k.startsWith(root + path.sep)).forEach((k) => delete require.cache[k]);
    if (SKIP_LOGIN && !name.startsWith('auth/')) autoLogin(req);
    return require(path.join(root, 'api', name))(req, res);
  }
  const pub = path.join(root, 'public');
  const f = path.join(pub, u.pathname === '/' ? 'index.html' : u.pathname);
  if (!f.startsWith(pub + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
}).listen(PORT, 'localhost', () => console.log(`http://localhost:${PORT}`));
