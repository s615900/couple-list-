// GET /api/auth/google  導去 Google 登入頁
const crypto = require('crypto');
const { cookie } = require('../../lib/auth');

module.exports = (req, res) => {
  const host = req.headers.host || '';
  const origin = `${host.startsWith('localhost') ? 'http' : 'https'}://${host}`;
  const id = process.env.GOOGLE_CLIENT_ID;
  let location = '/?err=config';
  if (id && process.env.GOOGLE_CLIENT_SECRET) {
    const state = crypto.randomBytes(16).toString('hex'); // 防止別人偽造登入回呼
    res.setHeader('Set-Cookie', cookie(req, 'cl_state', state, 600));
    location = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      client_id: id, redirect_uri: origin + '/api/auth/callback',
      response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account',
    });
  }
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.end();
};
