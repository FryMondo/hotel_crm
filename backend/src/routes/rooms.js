const express = require('express');
const { AppError } = require('../utils/errors');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { createDemoModeGuard, noStoreCache } = require('../middleware/security');
const {
  getHotelToday,
  parsePositiveInteger,
} = require('../services/stayDates');

const ROOM_BOUNDS = {
  roomNumber: { min: 1, max: 99999 },
  numberOfRooms: { min: 1, max: 20 },
  roomArea: { min: 1, max: 1000 },
  placesInRoom: { min: 1, max: 50 },
  roomCost: { min: 1, max: 10000000 },
  roomTypeMaxLen: 64,
  descriptionMaxLen: 500,
};

function validateRequiredString(value, field, maxLen) {
  if (typeof value !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} must be a string.`, {
      field,
    });
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > maxLen) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${field} must be between 1 and ${maxLen} characters.`,
      { field }
    );
  }
  return trimmed;
}

function validateCreateRoomInput(body) {
  const payload = body || {};
  return {
    roomNumber: parsePositiveInteger(payload.roomNumber, {
      field: 'roomNumber',
      ...ROOM_BOUNDS.roomNumber,
    }),
    numberOfRooms: parsePositiveInteger(payload.numberOfRooms, {
      field: 'numberOfRooms',
      ...ROOM_BOUNDS.numberOfRooms,
    }),
    roomArea: parsePositiveInteger(payload.roomArea, {
      field: 'roomArea',
      ...ROOM_BOUNDS.roomArea,
    }),
    placesInRoom: parsePositiveInteger(payload.placesInRoom, {
      field: 'placesInRoom',
      ...ROOM_BOUNDS.placesInRoom,
    }),
    roomCost: parsePositiveInteger(payload.roomCost, {
      field: 'roomCost',
      ...ROOM_BOUNDS.roomCost,
    }),
    roomType: validateRequiredString(
      payload.roomType,
      'roomType',
      ROOM_BOUNDS.roomTypeMaxLen
    ),
    description: validateRequiredString(
      payload.description,
      'description',
      ROOM_BOUNDS.descriptionMaxLen
    ),
  };
}

function validatePatchRoomInput(body) {
  const payload = body || {};
  const updates = {};

  if (payload.numberOfRooms !== undefined) {
    updates.numberOfRooms = parsePositiveInteger(payload.numberOfRooms, {
      field: 'numberOfRooms',
      ...ROOM_BOUNDS.numberOfRooms,
    });
  }
  if (payload.roomArea !== undefined) {
    updates.roomArea = parsePositiveInteger(payload.roomArea, {
      field: 'roomArea',
      ...ROOM_BOUNDS.roomArea,
    });
  }
  if (payload.placesInRoom !== undefined) {
    updates.placesInRoom = parsePositiveInteger(payload.placesInRoom, {
      field: 'placesInRoom',
      ...ROOM_BOUNDS.placesInRoom,
    });
  }
  if (payload.roomCost !== undefined) {
    updates.roomCost = parsePositiveInteger(payload.roomCost, {
      field: 'roomCost',
      ...ROOM_BOUNDS.roomCost,
    });
  }
  if (payload.roomType !== undefined) {
    updates.roomType = validateRequiredString(
      payload.roomType,
      'roomType',
      ROOM_BOUNDS.roomTypeMaxLen
    );
  }
  if (payload.description !== undefined) {
    updates.description = validateRequiredString(
      payload.description,
      'description',
      ROOM_BOUNDS.descriptionMaxLen
    );
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'At least one updatable room field must be provided.'
    );
  }

  return updates;
}

function createRoomsRouter({ getDb, getConfig, getNow }) {
  const router = express.Router();
  const requireNotDemoMode = createDemoModeGuard(getConfig);

  router.get('/rooms', async (_req, res, next) => {
    try {
      const [rows] = await getDb().execute(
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
         ORDER BY r.roomNumber ASC`
      );

      res.status(200).json({ rooms: rows });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/rooms',
    requireAuth,
    requireAdmin,
    noStoreCache,
    requireNotDemoMode,
    async (req, res, next) => {
      try {
        const input = validateCreateRoomInput(req.body);
        const connection = await getDb().getConnection();

        try {
          await connection.beginTransaction();

          const [infoResult] = await connection.execute(
            `INSERT INTO roominformation (placesInRoom, roomType, roomCost)
             VALUES (?, ?, ?)`,
            [input.placesInRoom, input.roomType, input.roomCost]
          );

          await connection.execute(
            `INSERT INTO rooms
               (roomNumber, numberOfRooms, roomArea, description, roomInformationID)
             VALUES (?, ?, ?, ?, ?)`,
            [
              input.roomNumber,
              input.numberOfRooms,
              input.roomArea,
              input.description,
              infoResult.insertId,
            ]
          );

          await connection.commit();
        } catch (error) {
          await connection.rollback();
          if (error && error.code === 'ER_DUP_ENTRY') {
            throw new AppError(
              409,
              'ROOM_ALREADY_EXISTS',
              `Room ${input.roomNumber} already exists.`
            );
          }
          throw error;
        } finally {
          connection.release();
        }

        res.status(201).json({ room: input });
      } catch (error) {
        next(error);
      }
    }
  );

  router.patch(
    '/rooms/:roomNumber',
    requireAuth,
    requireAdmin,
    noStoreCache,
    requireNotDemoMode,
    async (req, res, next) => {
      try {
        const roomNumber = parsePositiveInteger(req.params.roomNumber, {
          field: 'roomNumber',
          ...ROOM_BOUNDS.roomNumber,
          allowNumericString: true,
        });
        const updates = validatePatchRoomInput(req.body);
        const config = getConfig();
        const connection = await getDb().getConnection();

        let updatedRoom;
        try {
          await connection.beginTransaction();

          const [rows] = await connection.execute(
            `SELECT
               r.roomNumber,
               r.numberOfRooms,
               r.roomArea,
               r.description,
               r.roomInformationID,
               ri.placesInRoom,
               ri.roomType,
               ri.roomCost
             FROM rooms r
             INNER JOIN roominformation ri ON r.roomInformationID = ri.ID
             WHERE r.roomNumber = ?
             FOR UPDATE`,
            [roomNumber]
          );

          if (rows.length === 0) {
            throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found.');
          }

          const existing = rows[0];
          const nextRoom = {
            roomNumber: existing.roomNumber,
            numberOfRooms: updates.numberOfRooms ?? existing.numberOfRooms,
            roomArea: updates.roomArea ?? existing.roomArea,
            description: updates.description ?? existing.description,
            placesInRoom: updates.placesInRoom ?? existing.placesInRoom,
            roomType: updates.roomType ?? existing.roomType,
            roomCost: updates.roomCost ?? existing.roomCost,
          };

          if (nextRoom.placesInRoom < existing.placesInRoom) {
            const hotelToday = getHotelToday(config.hotelTimeZone, getNow());
            const [conflicts] = await connection.execute(
              `SELECT ID
               FROM roomreservation
               WHERE roomNumberID = ?
                 AND endDate > ?
                 AND numberOfPeople > ?
               LIMIT 1
               FOR UPDATE`,
              [roomNumber, hotelToday, nextRoom.placesInRoom]
            );

            if (conflicts.length > 0) {
              throw new AppError(
                409,
                'ROOM_CAPACITY_CONFLICT',
                'Cannot reduce room capacity below active or upcoming reservation guest count.'
              );
            }
          }

          await connection.execute(
            `UPDATE roominformation
             SET placesInRoom = ?, roomType = ?, roomCost = ?
             WHERE ID = ?`,
            [
              nextRoom.placesInRoom,
              nextRoom.roomType,
              nextRoom.roomCost,
              existing.roomInformationID,
            ]
          );

          await connection.execute(
            `UPDATE rooms
             SET numberOfRooms = ?, roomArea = ?, description = ?
             WHERE roomNumber = ?`,
            [
              nextRoom.numberOfRooms,
              nextRoom.roomArea,
              nextRoom.description,
              roomNumber,
            ]
          );

          await connection.commit();
          updatedRoom = nextRoom;
        } catch (error) {
          await connection.rollback();
          throw error;
        } finally {
          connection.release();
        }

        res.status(200).json({ room: updatedRoom });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}

module.exports = {
  createRoomsRouter,
};
