// GET  /api/me                    目前登入的人（名稱、信箱、照片）
// POST /api/me {name} 或 {avatar}  修改自己的名稱或照片
const { requireUser } = require('../lib/auth');
const ragic = require('../lib/ragic');
const { fail } = require('../lib/error');

// 只收網頁端縮好的小 JPEG
const isAvatar = (v) => v === '' || (v.length <= 40000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v));

module.exports = async (req, res) => {
  try {
    const me = requireUser(req, res);
    if (!me) return;
    const send = (p) => res.json({ user: p.name || me.name, email: me.email, picture: p.avatar || me.picture, custom: !!p.avatar });

    if (req.method === 'POST') {
      const patch = {};
      if (req.body?.name !== undefined) {
        patch.name = String(req.body.name).trim().slice(0, 12);
        if (!patch.name) return res.status(400).json({ error: '請輸入名稱' });
      }
      if (req.body?.avatar !== undefined) {
        patch.avatar = String(req.body.avatar);
        if (!isAvatar(patch.avatar)) return res.status(400).json({ error: '照片格式不對' });
      }
      return send(await ragic.setProfile(me.email, patch));
    }
    // Ragic 暫時讀不到時仍讓人進得來，先用預設資料
    send(await ragic.getProfile(me.email).catch(() => ({ name: '', avatar: '' })));
  } catch (e) {
    fail(res, e);
  }
};
