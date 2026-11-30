const db = require('./legacyDb');

module.exports = async (req, res) => {
  const { usernames } = req.body;

  try {
    const deleteUserInfoQuery = 'DELETE FROM userinfo WHERE username IN (?)';
    await db.query(deleteUserInfoQuery, [usernames]);

    const deleteRoomReservationQuery =
      'DELETE FROM roomreservation WHERE usernameID IN (?)';
    await db.query(deleteRoomReservationQuery, [usernames]);

    const deleteRolesQuery = 'DELETE FROM roles WHERE username IN (?)';
    await db.query(deleteRolesQuery, [usernames]);

    const deleteUsersQuery = 'DELETE FROM users WHERE username IN (?)';
    await db.query(deleteUsersQuery, [usernames]);

    res.status(200).send('РљРѕСЂРёСЃС‚СѓРІР°С‡С– РІРёРґР°Р»РµРЅС– СѓСЃРїС–С€РЅРѕ');
  } catch (error) {
    console.error('РџРѕРјРёР»РєР° РІРёРґР°Р»РµРЅРЅСЏ РєРѕСЂРёСЃС‚СѓРІР°С‡С–РІ:', error);
    res.status(500).send('РџРѕРјРёР»РєР° РІРёРґР°Р»РµРЅРЅСЏ РєРѕСЂРёСЃС‚СѓРІР°С‡С–РІ');
  }
};
