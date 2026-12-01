const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { noStoreCache } = require('../middleware/security');
const {
  findAvailableRooms,
  createReservation,
  listUserReservations,
  updateUserReservation,
} = require('../services/reservationService');

function createReservationsRouter({ getDb, getConfig, getNow }) {
  const router = express.Router();

  router.get('/rooms/available', async (req, res, next) => {
    try {
      const config = getConfig();
      const rooms = await findAvailableRooms({
        db: getDb(),
        startDate: req.query.startDate,
        endDate: req.query.endDate,
        guests: req.query.guests,
        timeZone: config.hotelTimeZone,
        now: getNow(),
      });

      res.status(200).json({ rooms });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/reservations',
    requireAuth,
    noStoreCache,
    async (req, res, next) => {
      try {
        const config = getConfig();
        const { roomNumber, startDate, endDate, numberOfPeople } =
          req.body || {};

        const reservation = await createReservation({
          db: getDb(),
          username: req.auth.username,
          roomNumber,
          startDate,
          endDate,
          numberOfPeople,
          timeZone: config.hotelTimeZone,
          now: getNow(),
        });

        res.status(201).json({ reservation });
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/me/reservations',
    requireAuth,
    noStoreCache,
    async (req, res, next) => {
      try {
        const reservations = await listUserReservations({
          db: getDb(),
          username: req.auth.username,
        });

        res.status(200).json({ reservations });
      } catch (error) {
        next(error);
      }
    }
  );

  router.patch(
    '/reservations/:id',
    requireAuth,
    noStoreCache,
    async (req, res, next) => {
      try {
        const config = getConfig();
        const { startDate, endDate, numberOfPeople } = req.body || {};

        const reservation = await updateUserReservation({
          db: getDb(),
          reservationId: req.params.id,
          username: req.auth.username,
          startDate,
          endDate,
          numberOfPeople,
          timeZone: config.hotelTimeZone,
          now: getNow(),
        });

        res.status(200).json({ reservation });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}

module.exports = {
  createReservationsRouter,
};
