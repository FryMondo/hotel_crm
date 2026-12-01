const { AppError } = require('../utils/errors');
const {
  validateStayRange,
  parsePositiveInteger,
  validateGuests,
  toDateString,
} = require('./stayDates');

const MAX_ROOM_NUMBER = 99999;
const MAX_MYSQL_INT = 2147483647;

async function findAvailableRooms({
  db,
  startDate,
  endDate,
  guests,
  timeZone,
  now,
}) {
  const range = validateStayRange({ startDate, endDate, timeZone, now });
  const validatedGuests = validateGuests(guests, {
    field: 'guests',
    allowNumericString: true,
  });

  const [rows] = await db.execute(
    `SELECT
       r.roomNumber,
       r.numberOfRooms,
       r.roomArea,
       r.description,
       ri.placesInRoom,
       ri.roomType,
       ri.roomCost
     FROM rooms r
     INNER JOIN roominformation ri ON r.roomInformationID = ri.ID
     WHERE ri.placesInRoom >= ?
       AND NOT EXISTS (
         SELECT 1
         FROM roomreservation rr
         WHERE rr.roomNumberID = r.roomNumber
           AND rr.startDate < ?
           AND rr.endDate > ?
       )
     ORDER BY r.roomNumber ASC`,
    [validatedGuests, range.endDate, range.startDate]
  );

  return rows;
}

async function createReservation({
  db,
  username,
  roomNumber,
  startDate,
  endDate,
  numberOfPeople,
  timeZone,
  now,
}) {
  const validatedRoomNumber = parsePositiveInteger(roomNumber, {
    field: 'roomNumber',
    min: 1,
    max: MAX_ROOM_NUMBER,
  });
  const range = validateStayRange({ startDate, endDate, timeZone, now });
  const validatedPeople = validateGuests(numberOfPeople, {
    field: 'numberOfPeople',
  });

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [roomRows] = await connection.execute(
      `SELECT
         r.roomNumber,
         ri.placesInRoom,
         ri.roomType,
         ri.roomCost
       FROM rooms r
       INNER JOIN roominformation ri ON r.roomInformationID = ri.ID
       WHERE r.roomNumber = ?
       FOR UPDATE`,
      [validatedRoomNumber]
    );

    if (roomRows.length === 0) {
      throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found.');
    }

    const room = roomRows[0];
    if (validatedPeople > room.placesInRoom) {
      throw new AppError(
        400,
        'CAPACITY_EXCEEDED',
        `Room ${room.roomNumber} supports at most ${room.placesInRoom} guests.`,
        { field: 'numberOfPeople', maxPlaces: room.placesInRoom }
      );
    }

    const [conflicts] = await connection.execute(
      `SELECT ID
       FROM roomreservation
       WHERE roomNumberID = ?
         AND startDate < ?
         AND endDate > ?
       LIMIT 1
       FOR UPDATE`,
      [validatedRoomNumber, range.endDate, range.startDate]
    );

    if (conflicts.length > 0) {
      throw new AppError(
        409,
        'RESERVATION_CONFLICT',
        'Room is already reserved for the selected dates.'
      );
    }

    const [insertResult] = await connection.execute(
      `INSERT INTO roomreservation
         (usernameID, roomNumberID, startDate, endDate, numberOfPeople)
       VALUES (?, ?, ?, ?, ?)`,
      [
        username,
        validatedRoomNumber,
        range.startDate,
        range.endDate,
        validatedPeople,
      ]
    );

    await connection.commit();

    return {
      id: insertResult.insertId,
      roomNumberID: validatedRoomNumber,
      startDate: range.startDate,
      endDate: range.endDate,
      numberOfPeople: validatedPeople,
      placesInRoom: room.placesInRoom,
      roomType: room.roomType,
      roomCost: room.roomCost,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function listUserReservations({ db, username }) {
  const [rows] = await db.execute(
    `SELECT
       rr.ID AS id,
       rr.roomNumberID,
       rr.startDate,
       rr.endDate,
       rr.numberOfPeople,
       ri.placesInRoom,
       ri.roomType,
       ri.roomCost
     FROM roomreservation rr
     INNER JOIN rooms r ON rr.roomNumberID = r.roomNumber
     INNER JOIN roominformation ri ON r.roomInformationID = ri.ID
     WHERE rr.usernameID = ?
     ORDER BY rr.startDate DESC, rr.ID DESC`,
    [username]
  );

  return rows.map((row) => ({
    id: row.id,
    roomNumberID: row.roomNumberID,
    startDate: toDateString(row.startDate),
    endDate: toDateString(row.endDate),
    numberOfPeople: row.numberOfPeople,
    placesInRoom: row.placesInRoom,
    roomType: row.roomType,
    roomCost: row.roomCost,
  }));
}

async function updateUserReservation({
  db,
  reservationId,
  username,
  startDate,
  endDate,
  numberOfPeople,
  timeZone,
  now,
}) {
  const validatedId = parsePositiveInteger(reservationId, {
    field: 'id',
    min: 1,
    max: MAX_MYSQL_INT,
    allowNumericString: true,
  });
  const range = validateStayRange({ startDate, endDate, timeZone, now });
  const validatedPeople = validateGuests(numberOfPeople, {
    field: 'numberOfPeople',
  });

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [lookupRows] = await connection.execute(
      `SELECT ID, roomNumberID
       FROM roomreservation
       WHERE ID = ? AND usernameID = ?
       LIMIT 1`,
      [validatedId, username]
    );

    if (lookupRows.length === 0) {
      throw new AppError(
        404,
        'RESERVATION_NOT_FOUND',
        'Reservation not found.'
      );
    }

    const roomNumber = lookupRows[0].roomNumberID;

    const [roomRows] = await connection.execute(
      `SELECT
         r.roomNumber,
         ri.placesInRoom,
         ri.roomType,
         ri.roomCost
       FROM rooms r
       INNER JOIN roominformation ri ON r.roomInformationID = ri.ID
       WHERE r.roomNumber = ?
       FOR UPDATE`,
      [roomNumber]
    );

    if (roomRows.length === 0) {
      throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found.');
    }

    const room = roomRows[0];

    const [lockedRows] = await connection.execute(
      `SELECT ID, roomNumberID
       FROM roomreservation
       WHERE ID = ? AND usernameID = ?
       LIMIT 1
       FOR UPDATE`,
      [validatedId, username]
    );

    if (lockedRows.length === 0) {
      throw new AppError(
        404,
        'RESERVATION_NOT_FOUND',
        'Reservation not found.'
      );
    }

    if (validatedPeople > room.placesInRoom) {
      throw new AppError(
        400,
        'CAPACITY_EXCEEDED',
        `Room ${room.roomNumber} supports at most ${room.placesInRoom} guests.`,
        { field: 'numberOfPeople', maxPlaces: room.placesInRoom }
      );
    }

    const [conflicts] = await connection.execute(
      `SELECT ID
       FROM roomreservation
       WHERE roomNumberID = ?
         AND ID <> ?
         AND startDate < ?
         AND endDate > ?
       LIMIT 1
       FOR UPDATE`,
      [roomNumber, validatedId, range.endDate, range.startDate]
    );

    if (conflicts.length > 0) {
      throw new AppError(
        409,
        'RESERVATION_CONFLICT',
        'Room is already reserved for the selected dates.'
      );
    }

    const [updateResult] = await connection.execute(
      `UPDATE roomreservation
       SET startDate = ?, endDate = ?, numberOfPeople = ?
       WHERE ID = ? AND usernameID = ?`,
      [range.startDate, range.endDate, validatedPeople, validatedId, username]
    );

    if (updateResult.affectedRows === 0) {
      throw new AppError(
        404,
        'RESERVATION_NOT_FOUND',
        'Reservation not found.'
      );
    }

    await connection.commit();

    return {
      id: validatedId,
      roomNumberID: roomNumber,
      startDate: range.startDate,
      endDate: range.endDate,
      numberOfPeople: validatedPeople,
      placesInRoom: room.placesInRoom,
      roomType: room.roomType,
      roomCost: room.roomCost,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  findAvailableRooms,
  createReservation,
  listUserReservations,
  updateUserReservation,
};
