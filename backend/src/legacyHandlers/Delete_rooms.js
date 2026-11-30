const db = require('./legacyDb');

module.exports = async (req, res) => {
  const { roomNumbers } = req.body;

  if (!roomNumbers || !Array.isArray(roomNumbers) || roomNumbers.length === 0) {
    return res.status(400).send('РќРµРєРѕСЂРµРєС‚РЅС– РґР°РЅС– РґР»СЏ РІРёРґР°Р»РµРЅРЅСЏ');
  }

  try {
    const deleteRoomReservationsQuery =
      'DELETE FROM roomreservation WHERE roomNumberID IN (?)';
    await db.query(deleteRoomReservationsQuery, [roomNumbers]);

    const deleteRoomInformationQuery =
      'DELETE FROM roominformation WHERE ID IN (SELECT roomInformationID FROM rooms WHERE roomNumber IN (?))';
    await db.query(deleteRoomInformationQuery, [roomNumbers]);

    const deleteRoomsQuery = 'DELETE FROM rooms WHERE roomNumber IN (?)';
    await db.query(deleteRoomsQuery, [roomNumbers]);

    res.status(200).send('РљС–РјРЅР°С‚Рё РІРёРґР°Р»РµРЅС– СѓСЃРїС–С€РЅРѕ');
  } catch (error) {
    console.error('РџРѕРјРёР»РєР° РІРёРґР°Р»РµРЅРЅСЏ РєС–РјРЅР°С‚:', error);
    res.status(500).send('РџРѕРјРёР»РєР° РІРёРґР°Р»РµРЅРЅСЏ РєС–РјРЅР°С‚');
  }
};
