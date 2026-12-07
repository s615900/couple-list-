const { requireUser } = require('../lib/auth');

module.exports = (req, res) => {
  try {
    const user = requireUser(req, res);
    if (user) res.json({ user });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
