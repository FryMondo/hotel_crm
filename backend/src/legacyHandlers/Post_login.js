const bcrypt = require('bcrypt');
const db = require('./legacyDb');

module.exports = (req, res) => {
  const { email, password } = req.body;
  const sql = 'SELECT * FROM users WHERE email = ?';
  const values = [email];
  db.query(sql, values, async (err, results) => {
    if (err) {
      res.status(500).send('Error logging in');
      return;
    }
    if (results.length === 0) {
      res.json({ success: false, message: '(!) РќРµРІС–СЂРЅР° РїРѕС€С‚Р°' });
      return;
    }
    const isPasswordValid = await bcrypt.compare(password, results[0].password);
    if (isPasswordValid) {
      res.json({
        success: true,
        message: 'РЈСЃРїС–С€РЅРёР№ Р»РѕРіС–РЅ',
        username: results[0].username,
      });
    } else {
      res.json({ success: false, message: '(!) РќРµРІС–СЂРЅРёР№ РїР°СЂРѕР»СЊ' });
    }
  });
};
