const db = require('./legacyDb');

module.exports = (req, res) => {
  const { users } = req.body;
  const sql =
    'UPDATE roles SET role = IF(role = "BASE", "ADMIN", "BASE") WHERE username IN (?)';
  db.query(sql, [users], (err) => {
    if (err) {
      console.log('РџРѕРјРёР»РєР° РїСЂРё РІРёРєРѕРЅР°РЅРЅС– Р·Р°РїРёС‚Сѓ:', err);
      res.status(500).send('РџРѕРјРёР»РєР° РїСЂРё Р·РјС–РЅС– СЂРѕР»РµР№');
      return;
    }

    res.status(200).send('Р РѕР»С– СѓСЃРїС–С€РЅРѕ Р·РјС–РЅРµРЅС–');
  });
};
