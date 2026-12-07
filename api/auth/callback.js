// GET /api/auth/callback  Google 登入完跳回這裡：換取身分 → 比對名單 → 發 session
const { nameOf, cookie, readCookie, sessionCookie } = require('../../lib/auth');

module.exports = async (req, res) => {
  const host = req.headers.host || '';
  const origin = `${host.startsWith('localhost') ? 'http' : 'https'}://${host}`;
  const cookies = [cookie(req, 'cl_state', '', 0)];
  const back = (err) => {
    res.statusCode = 302;
    res.setHeader('Set-Cookie', cookies);
    res.setHeader('Location', err ? `/?err=${err}` : '/');
    res.end();
  };
  try {
    const { code, state, error } = req.query || {};
    if (error) return back('cancel');
    if (!code || !state || state !== readCookie(req, 'cl_state')) return back('expired');

    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        code, grant_type: 'authorization_code', redirect_uri: origin + '/api/auth/callback',
        client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET,
      }),
    });
    const j = await r.json();
    if (!r.ok || !j.id_token) return back('failed');

    // id_token 是伺服器直接向 Google 用 HTTPS 換來的，不經過瀏覽器
    const p = JSON.parse(Buffer.from(j.id_token.split('.')[1], 'base64url').toString());
    if (p.aud !== process.env.GOOGLE_CLIENT_ID || p.exp * 1000 < Date.now() || p.email_verified !== true) return back('failed');
    if (!nameOf(p.email)) return back('denied');

    cookies.push(sessionCookie(req, p.email, p.picture));
    back();
  } catch {
    back('failed');
  }
};
