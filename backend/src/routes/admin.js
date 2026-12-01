const express = require('express');
const { AppError } = require('../utils/errors');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { createDemoModeGuard, noStoreCache } = require('../middleware/security');
const {
  getHotelToday,
  parsePositiveInteger,
} = require('../services/stayDates');

const ALLOWED_ROLES = new Set(['BASE', 'ADMIN']);
const MAX_BATCH_SIZE = 100;

function buildPlaceholders(count) {
  return Array.from({ length: count }, () => '?').join(', ');
}

function validateRoleUpdatesInput(body) {
  const payload = body || {};
  let rawItems;

  if (Array.isArray(payload.updates)) {
    rawItems = payload.updates;
  } else if (payload.username !== undefined || payload.role !== undefined) {
    rawItems = [{ username: payload.username, role: payload.role }];
  } else {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Provide { username, role } or { updates: [{ username, role }] }.'
    );
  }

  if (rawItems.length === 0 || rawItems.length > MAX_BATCH_SIZE) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `updates must contain between 1 and ${MAX_BATCH_SIZE} items.`
    );
  }

  const seen = new Set();
  const normalized = [];

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Each role update must be an object with username and role.'
      );
    }

    if (
      typeof item.username !== 'string' ||
      item.username.trim().length === 0
    ) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'username must be a non-empty string.',
        {
          field: 'username',
        }
      );
    }

    const username = item.username.trim();
    const canonicalKey = username.toLowerCase();
    if (seen.has(canonicalKey)) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `Duplicate username in updates: ${username}.`
      );
    }
    seen.add(canonicalKey);

    if (typeof item.role !== 'string' || !ALLOWED_ROLES.has(item.role)) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'role must be either "BASE" or "ADMIN".',
        { field: 'role' }
      );
    }

    normalized.push({ username, role: item.role });
  }

  return normalized.sort((a, b) => a.username.localeCompare(b.username));
}

function validateDeleteUsersInput(body) {
  const { usernames } = body || {};
  if (
    !Array.isArray(usernames) ||
    usernames.length === 0 ||
    usernames.length > MAX_BATCH_SIZE
  ) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `usernames must be a non-empty array of at most ${MAX_BATCH_SIZE} usernames.`,
      { field: 'usernames' }
    );
  }

  const seenLower = new Set();
  const unique = [];
  for (const raw of usernames) {
    if (typeof raw !== 'string' || raw.trim().length === 0) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Each username must be a non-empty string.',
        { field: 'usernames' }
      );
    }
    const trimmed = raw.trim();
    const lower = trimmed.toLowerCase();
    if (!seenLower.has(lower)) {
      seenLower.add(lower);
      unique.push(trimmed);
    }
  }

  return unique.sort((a, b) => a.localeCompare(b));
}

function validateDeleteRoomsInput(body) {
  const { roomNumbers } = body || {};
  if (
    !Array.isArray(roomNumbers) ||
    roomNumbers.length === 0 ||
    roomNumbers.length > MAX_BATCH_SIZE
  ) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `roomNumbers must be a non-empty array of at most ${MAX_BATCH_SIZE} room numbers.`,
      { field: 'roomNumbers' }
    );
  }

  const unique = new Set();
  for (const raw of roomNumbers) {
    const parsed = parsePositiveInteger(raw, {
      field: 'roomNumbers',
      min: 1,
      max: 99999,
    });
    unique.add(parsed);
  }

  return Array.from(unique).sort((a, b) => a - b);
}

function createAdminRouter({ getDb, getConfig, getNow }) {
  const router = express.Router();
  const requireNotDemoMode = createDemoModeGuard(getConfig);

  router.use(requireAuth, requireAdmin, noStoreCache);

  router.get('/users', async (_req, res, next) => {
    try {
      const [rows] = await getDb().execute(
        `SELECT
           u.username,
           u.email,
           r.role,
           ui.firstName,
           ui.surname,
           ui.phone,
           u.createdAt
         FROM users u
         INNER JOIN roles r ON r.username = u.username
         LEFT JOIN userinfo ui ON ui.username = u.username
         ORDER BY u.username ASC`
      );

      res.status(200).json({ users: rows });
    } catch (error) {
      next(error);
    }
  });

  router.post('/roles', requireNotDemoMode, async (req, res, next) => {
    try {
      const updates = validateRoleUpdatesInput(req.body);
      const actorLower = req.auth.username.toLowerCase();

      if (updates.some((u) => u.username.toLowerCase() === actorLower)) {
        throw new AppError(
          409,
          'SELF_ROLE_CHANGE_FORBIDDEN',
          'You cannot change your own role.'
        );
      }

      const targetUsernames = updates.map((u) => u.username);
      const lockUsernames = [...targetUsernames, req.auth.username];
      const lockPlaceholders = buildPlaceholders(lockUsernames.length);
      const connection = await getDb().getConnection();

      try {
        await connection.beginTransaction();

        const [lockedRoles] = await connection.execute(
          `SELECT username, role
           FROM roles
           WHERE role = 'ADMIN' OR username IN (${lockPlaceholders})
           ORDER BY username ASC
           FOR UPDATE`,
          lockUsernames
        );

        const roleByUsername = new Map();
        for (const row of lockedRoles) {
          roleByUsername.set(row.username, row.role);
        }

        if (roleByUsername.get(req.auth.username) !== 'ADMIN') {
          throw new AppError(
            403,
            'FORBIDDEN',
            'Administrator access is required.'
          );
        }

        const missing = targetUsernames.filter(
          (username) => !roleByUsername.has(username)
        );
        if (missing.length > 0) {
          throw new AppError(
            404,
            'USER_NOT_FOUND',
            'One or more specified users do not exist.',
            { missing }
          );
        }

        for (const update of updates) {
          roleByUsername.set(update.username, update.role);
        }

        let remainingAdmins = 0;
        for (const role of roleByUsername.values()) {
          if (role === 'ADMIN') {
            remainingAdmins += 1;
          }
        }

        if (remainingAdmins < 1) {
          throw new AppError(
            409,
            'LAST_ADMIN_REQUIRED',
            'Cannot demote the last remaining administrator.'
          );
        }

        for (const update of updates) {
          await connection.execute(
            'UPDATE roles SET role = ? WHERE username = ?',
            [update.role, update.username]
          );
        }

        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }

      res.status(200).json({ updated: updates });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/users', requireNotDemoMode, async (req, res, next) => {
    try {
      const usernames = validateDeleteUsersInput(req.body);
      const actorLower = req.auth.username.toLowerCase();

      if (usernames.some((u) => u.toLowerCase() === actorLower)) {
        throw new AppError(
          409,
          'SELF_DELETE_FORBIDDEN',
          'You cannot delete your own account.'
        );
      }

      const placeholders = buildPlaceholders(usernames.length);
      const lockRoleUsernames = [...usernames, req.auth.username];
      const lockRolePlaceholders = buildPlaceholders(lockRoleUsernames.length);
      const deleteSet = new Set(usernames);
      const connection = await getDb().getConnection();

      try {
        await connection.beginTransaction();

        const [lockedRoles] = await connection.execute(
          `SELECT username, role
           FROM roles
           WHERE role = 'ADMIN' OR username IN (${lockRolePlaceholders})
           ORDER BY username ASC
           FOR UPDATE`,
          lockRoleUsernames
        );

        const actorRoleRow = lockedRoles.find(
          (row) => row.username === req.auth.username
        );
        if (!actorRoleRow || actorRoleRow.role !== 'ADMIN') {
          throw new AppError(
            403,
            'FORBIDDEN',
            'Administrator access is required.'
          );
        }

        const [existingUsers] = await connection.execute(
          `SELECT username
           FROM users
           WHERE username IN (${placeholders})
           ORDER BY username ASC
           FOR UPDATE`,
          usernames
        );

        const existingSet = new Set(existingUsers.map((row) => row.username));
        const missing = usernames.filter(
          (username) => !existingSet.has(username)
        );
        if (missing.length > 0) {
          throw new AppError(
            404,
            'USER_NOT_FOUND',
            'One or more specified users do not exist.',
            { missing }
          );
        }

        const remainingAdmins = lockedRoles.filter(
          (row) => row.role === 'ADMIN' && !deleteSet.has(row.username)
        ).length;

        if (remainingAdmins < 1) {
          throw new AppError(
            409,
            'LAST_ADMIN_REQUIRED',
            'Cannot delete the last remaining administrator.'
          );
        }

        await connection.execute(
          `DELETE FROM sessions WHERE username IN (${placeholders})`,
          usernames
        );
        await connection.execute(
          `DELETE FROM roomreservation WHERE usernameID IN (${placeholders})`,
          usernames
        );
        await connection.execute(
          `DELETE FROM userinfo WHERE username IN (${placeholders})`,
          usernames
        );
        await connection.execute(
          `DELETE FROM roles WHERE username IN (${placeholders})`,
          usernames
        );
        await connection.execute(
          `DELETE FROM users WHERE username IN (${placeholders})`,
          usernames
        );

        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }

      res.status(200).json({ deletedUsernames: usernames });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/rooms', requireNotDemoMode, async (req, res, next) => {
    try {
      const roomNumbers = validateDeleteRoomsInput(req.body);
      const placeholders = buildPlaceholders(roomNumbers.length);
      const config = getConfig();
      const hotelToday = getHotelToday(config.hotelTimeZone, getNow());
      const connection = await getDb().getConnection();

      try {
        await connection.beginTransaction();

        const [roomRows] = await connection.execute(
          `SELECT roomNumber, roomInformationID
           FROM rooms
           WHERE roomNumber IN (${placeholders})
           ORDER BY roomNumber ASC
           FOR UPDATE`,
          roomNumbers
        );

        if (roomRows.length !== roomNumbers.length) {
          const existingSet = new Set(roomRows.map((row) => row.roomNumber));
          const missing = roomNumbers.filter((num) => !existingSet.has(num));
          throw new AppError(
            404,
            'ROOM_NOT_FOUND',
            'One or more specified rooms do not exist.',
            { missing }
          );
        }

        const [activeReservations] = await connection.execute(
          `SELECT roomNumberID
           FROM roomreservation
           WHERE roomNumberID IN (${placeholders})
             AND endDate > ?
           LIMIT 1
           FOR UPDATE`,
          [...roomNumbers, hotelToday]
        );

        if (activeReservations.length > 0) {
          throw new AppError(
            409,
            'ROOM_HAS_ACTIVE_RESERVATIONS',
            'Cannot delete rooms with active or upcoming reservations.'
          );
        }

        const roomInfoIds = roomRows.map((row) => row.roomInformationID);
        const infoPlaceholders = buildPlaceholders(roomInfoIds.length);

        await connection.execute(
          `DELETE FROM roomreservation WHERE roomNumberID IN (${placeholders})`,
          roomNumbers
        );
        await connection.execute(
          `DELETE FROM rooms WHERE roomNumber IN (${placeholders})`,
          roomNumbers
        );
        await connection.execute(
          `DELETE FROM roominformation WHERE ID IN (${infoPlaceholders})`,
          roomInfoIds
        );

        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }

      res.status(200).json({ deletedRoomNumbers: roomNumbers });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = {
  createAdminRouter,
};
