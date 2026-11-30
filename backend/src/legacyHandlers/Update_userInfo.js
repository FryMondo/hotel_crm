const db = require('./legacyDb');

module.exports = async (req, res) => {
  const { username, firstName, surname, phone } = req.body;
  const sql =
    'UPDATE userinfo SET firstName = ?, surname = ?, phone = ? WHERE username = ?';
  db.query(sql, [firstName, surname, phone, username], (err) => {
    if (err) {
      console.log('РџРѕРјРёР»РєР° РїСЂРё РІРёРєРѕРЅР°РЅРЅС– Р·Р°РїРёС‚Сѓ:', err);
      res.status(500).send('РџРѕРјРёР»РєР° РїСЂРё РѕРЅРѕРІР»РµРЅРЅС– С–РЅС„РѕСЂРјР°С†С–С— РєРѕСЂРёСЃС‚СѓРІР°С‡Р°');
      return;
    }
    res.status(200).send('Р†РЅС„РѕСЂРјР°С†С–СЋ РєРѕСЂРёСЃС‚СѓРІР°С‡Р° РѕРЅРѕРІР»РµРЅРѕ СѓСЃРїС–С€РЅРѕ');
  });
};
