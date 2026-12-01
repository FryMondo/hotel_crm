const express = require('express');
const { AppError } = require('../utils/errors');
const { requireAuth } = require('../middleware/auth');
const { noStoreCache } = require('../middleware/security');

const PHONE_RE = /^[+\d()\-\s]{5,32}$/;

function validateProfileInput(body) {
  const { firstName, surname, phone } = body || {};

  if (typeof firstName !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'firstName is required.', {
      field: 'firstName',
    });
  }
  const cleanFirstName = firstName.trim();
  if (cleanFirstName.length === 0 || cleanFirstName.length > 100) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'firstName must be between 1 and 100 characters.',
      { field: 'firstName' }
    );
  }

  if (typeof surname !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'surname is required.', {
      field: 'surname',
    });
  }
  const cleanSurname = surname.trim();
  if (cleanSurname.length === 0 || cleanSurname.length > 100) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'surname must be between 1 and 100 characters.',
      { field: 'surname' }
    );
  }

  if (typeof phone !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'phone is required.', {
      field: 'phone',
    });
  }
  const cleanPhone = phone.trim();
  const digitCount = cleanPhone.replace(/\D/g, '').length;
  if (!PHONE_RE.test(cleanPhone) || digitCount < 5) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'phone must be a valid phone number between 5 and 32 characters.',
      { field: 'phone' }
    );
  }

  return {
    firstName: cleanFirstName,
    surname: cleanSurname,
    phone: cleanPhone,
  };
}

function createProfileRouter({ getDb }) {
  const router = express.Router();

  router.get(
    '/me/profile',
    requireAuth,
    noStoreCache,
    async (req, res, next) => {
      try {
        const [rows] = await getDb().execute(
          `SELECT firstName, surname, phone
         FROM userinfo
         WHERE username = ?
         LIMIT 1`,
          [req.auth.username]
        );

        const row = rows[0];
        res.status(200).json({
          profile: {
            firstName: row ? row.firstName : null,
            surname: row ? row.surname : null,
            phone: row ? row.phone : null,
          },
        });
      } catch (error) {
        next(error);
      }
    }
  );

  router.put(
    '/me/profile',
    requireAuth,
    noStoreCache,
    async (req, res, next) => {
      try {
        const { firstName, surname, phone } = validateProfileInput(req.body);

        await getDb().execute(
          `INSERT INTO userinfo (username, firstName, surname, phone)
         VALUES (?, ?, ?, ?) AS new_row
         ON DUPLICATE KEY UPDATE
           firstName = new_row.firstName,
           surname = new_row.surname,
           phone = new_row.phone`,
          [req.auth.username, firstName, surname, phone]
        );

        res.status(200).json({
          profile: {
            firstName,
            surname,
            phone,
          },
        });
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}

module.exports = {
  createProfileRouter,
};
