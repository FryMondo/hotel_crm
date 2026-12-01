const bcrypt = require('bcrypt');
const { loadEnv } = require('../config/env');
const { createDbPool } = require('./pool');

const BCRYPT_SALT_ROUNDS = 10;

function assertSeedAllowed(nodeEnv, rawEnv = process.env) {
  if (nodeEnv === 'production' && rawEnv.ALLOW_DEMO_SEED !== 'true') {
    throw new Error(
      'Refusing to run demo seed in production. Set ALLOW_DEMO_SEED=true to explicitly allow it.'
    );
  }
}

function getTodayDatePartsInTimeZone(timeZone, now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(now);
  const byType = {};
  for (const part of parts) {
    if (part.type === 'year' || part.type === 'month' || part.type === 'day') {
      byType[part.type] = Number(part.value);
    }
  }

  if (!byType.year || !byType.month || !byType.day) {
    throw new Error(`Failed to resolve date parts in time zone: ${timeZone}`);
  }

  return byType;
}

function formatDateOffset(baseDateParts, offsetDays) {
  const utcDate = new Date(
    Date.UTC(
      baseDateParts.year,
      baseDateParts.month - 1,
      baseDateParts.day + offsetDays
    )
  );
  return utcDate.toISOString().slice(0, 10);
}

function buildDemoData({
  timeZone = 'Europe/Kyiv',
  now = new Date(),
  rawEnv = process.env,
} = {}) {
  const baseDateParts = getTodayDatePartsInTimeZone(timeZone, now);
  const baseDate = formatDateOffset(baseDateParts, 0);

  const users = [
    {
      username: 'demo_guest',
      email: 'guest@hotel-demo.example.test',
      password: rawEnv.DEMO_GUEST_PASSWORD || 'DemoGuest123!',
      role: 'BASE',
      profile: {
        firstName: 'Олена',
        surname: 'Коваленко',
        phone: '+38(050) 000-01-01',
      },
    },
    {
      username: 'demo_guest2',
      email: 'guest2@hotel-demo.example.test',
      password: rawEnv.DEMO_GUEST2_PASSWORD || 'DemoGuest234!',
      role: 'BASE',
      profile: {
        firstName: 'Андрій',
        surname: 'Мельник',
        phone: '+38(050) 000-01-02',
      },
    },
    {
      username: 'demo_admin',
      email: 'admin@hotel-demo.example.test',
      password: rawEnv.DEMO_ADMIN_PASSWORD || 'DemoAdmin123!',
      role: 'ADMIN',
      profile: {
        firstName: 'Ірина',
        surname: 'Шевченко',
        phone: '+38(050) 000-01-03',
      },
    },
  ];

  const rooms = [
    {
      roomNumber: 101,
      numberOfRooms: 1,
      roomArea: 25,
      placesInRoom: 1,
      roomType: 'Стандарт',
      roomCost: 1200,
      description:
        'Затишний одномісний номер із робочим місцем і видом у тихий внутрішній двір.',
    },
    {
      roomNumber: 102,
      numberOfRooms: 1,
      roomArea: 28,
      placesInRoom: 2,
      roomType: 'Стандарт',
      roomCost: 1650,
      description:
        'Світлий стандартний номер із двоспальним ліжком та сучасною душовою кімнатою.',
    },
    {
      roomNumber: 201,
      numberOfRooms: 1,
      roomArea: 30,
      placesInRoom: 2,
      roomType: 'Стандарт',
      roomCost: 1800,
      description:
        'Двомісний номер із роздільними ліжками, балконом та швидкісним Wi-Fi.',
    },
    {
      roomNumber: 202,
      numberOfRooms: 1,
      roomArea: 38,
      placesInRoom: 2,
      roomType: 'Напівлюкс',
      roomCost: 2400,
      description:
        'Просторий напівлюкс із зоною відпочинку, кавоваркою та панорамним вікном.',
    },
    {
      roomNumber: 203,
      numberOfRooms: 2,
      roomArea: 42,
      placesInRoom: 3,
      roomType: 'Напівлюкс',
      roomCost: 2750,
      description:
        'Двокімнатний напівлюкс із вітальнею, диваном та окремою спальнею.',
    },
    {
      roomNumber: 301,
      numberOfRooms: 2,
      roomArea: 52,
      placesInRoom: 4,
      roomType: 'Сімейний',
      roomCost: 3400,
      description:
        'Сімейний номер із двома спальнями, мінікухнею та просторим балконом.',
    },
    {
      roomNumber: 302,
      numberOfRooms: 2,
      roomArea: 58,
      placesInRoom: 3,
      roomType: 'Люкс',
      roomCost: 4200,
      description:
        'Представницький люкс із вітальнею, ванною кімнатою та видом на місто.',
    },
    {
      roomNumber: 401,
      numberOfRooms: 3,
      roomArea: 68,
      placesInRoom: 5,
      roomType: 'Сімейний',
      roomCost: 4800,
      description:
        'Трикімнатний сімейний номер підвищеного комфорту з обідньою зоною і терасою.',
    },
  ];

  const reservationOffsets = [
    {
      usernameID: 'demo_guest',
      roomNumberID: 101,
      startOffset: -10,
      endOffset: -7,
      numberOfPeople: 1,
    },
    {
      usernameID: 'demo_guest',
      roomNumberID: 102,
      startOffset: 2,
      endOffset: 5,
      numberOfPeople: 2,
    },
    {
      usernameID: 'demo_guest2',
      roomNumberID: 202,
      startOffset: 6,
      endOffset: 9,
      numberOfPeople: 2,
    },
    {
      usernameID: 'demo_guest',
      roomNumberID: 301,
      startOffset: 12,
      endOffset: 15,
      numberOfPeople: 4,
    },
    {
      usernameID: 'demo_guest2',
      roomNumberID: 302,
      startOffset: 3,
      endOffset: 7,
      numberOfPeople: 3,
    },
  ];

  const reservations = reservationOffsets.map((item) => ({
    usernameID: item.usernameID,
    roomNumberID: item.roomNumberID,
    startDate: formatDateOffset(baseDateParts, item.startOffset),
    endDate: formatDateOffset(baseDateParts, item.endOffset),
    numberOfPeople: item.numberOfPeople,
  }));

  return {
    baseDate,
    timeZone,
    users,
    rooms,
    reservations,
  };
}

async function upsertUser(connection, user, passwordHash) {
  await connection.execute(
    `INSERT INTO users (username, email, password)
     VALUES (?, ?, ?) AS new_row
     ON DUPLICATE KEY UPDATE
       email = new_row.email,
       password = new_row.password`,
    [user.username, user.email, passwordHash]
  );

  await connection.execute(
    `INSERT INTO roles (username, role)
     VALUES (?, ?) AS new_row
     ON DUPLICATE KEY UPDATE
       role = new_row.role`,
    [user.username, user.role]
  );

  await connection.execute(
    `INSERT INTO userinfo (username, phone, surname, firstName)
     VALUES (?, ?, ?, ?) AS new_row
     ON DUPLICATE KEY UPDATE
       phone = new_row.phone,
       surname = new_row.surname,
       firstName = new_row.firstName`,
    [
      user.username,
      user.profile.phone,
      user.profile.surname,
      user.profile.firstName,
    ]
  );
}

async function upsertRoom(connection, room) {
  const [existingRows] = await connection.execute(
    'SELECT roomInformationID FROM rooms WHERE roomNumber = ? FOR UPDATE',
    [room.roomNumber]
  );

  if (existingRows.length > 0) {
    const { roomInformationID } = existingRows[0];
    await connection.execute(
      `UPDATE roominformation
       SET placesInRoom = ?, roomType = ?, roomCost = ?
       WHERE ID = ?`,
      [room.placesInRoom, room.roomType, room.roomCost, roomInformationID]
    );
    await connection.execute(
      `UPDATE rooms
       SET numberOfRooms = ?, roomArea = ?, description = ?
       WHERE roomNumber = ?`,
      [room.numberOfRooms, room.roomArea, room.description, room.roomNumber]
    );
    return;
  }

  const [infoResult] = await connection.execute(
    `INSERT INTO roominformation (placesInRoom, roomType, roomCost)
     VALUES (?, ?, ?)`,
    [room.placesInRoom, room.roomType, room.roomCost]
  );

  await connection.execute(
    `INSERT INTO rooms (roomNumber, numberOfRooms, roomArea, description, roomInformationID)
     VALUES (?, ?, ?, ?, ?)`,
    [
      room.roomNumber,
      room.numberOfRooms,
      room.roomArea,
      room.description,
      infoResult.insertId,
    ]
  );
}

async function upsertReservation(connection, reservation) {
  const [existingRows] = await connection.execute(
    `SELECT ID
     FROM roomreservation
     WHERE usernameID = ?
       AND roomNumberID = ?
       AND startDate = ?
       AND endDate = ?
     LIMIT 1`,
    [
      reservation.usernameID,
      reservation.roomNumberID,
      reservation.startDate,
      reservation.endDate,
    ]
  );

  if (existingRows.length > 0) {
    await connection.execute(
      `UPDATE roomreservation
       SET numberOfPeople = ?
       WHERE ID = ?`,
      [reservation.numberOfPeople, existingRows[0].ID]
    );
    return;
  }

  await connection.execute(
    `INSERT INTO roomreservation (usernameID, roomNumberID, startDate, endDate, numberOfPeople)
     VALUES (?, ?, ?, ?, ?)`,
    [
      reservation.usernameID,
      reservation.roomNumberID,
      reservation.startDate,
      reservation.endDate,
      reservation.numberOfPeople,
    ]
  );
}

async function seedDemo({
  config,
  rawEnv = process.env,
  now = new Date(),
} = {}) {
  const resolvedConfig = config || loadEnv({ env: rawEnv });
  assertSeedAllowed(resolvedConfig.nodeEnv, rawEnv);

  const demoData = buildDemoData({
    timeZone: resolvedConfig.hotelTimeZone,
    now,
    rawEnv,
  });

  const hashedUsers = await Promise.all(
    demoData.users.map(async (user) => ({
      user,
      passwordHash: await bcrypt.hash(user.password, BCRYPT_SALT_ROUNDS),
    }))
  );

  const pool = createDbPool(resolvedConfig);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    for (const { user, passwordHash } of hashedUsers) {
      await upsertUser(connection, user, passwordHash);
    }

    for (const room of demoData.rooms) {
      await upsertRoom(connection, room);
    }

    for (const reservation of demoData.reservations) {
      await upsertReservation(connection, reservation);
    }

    await connection.commit();

    return {
      baseDate: demoData.baseDate,
      timeZone: demoData.timeZone,
      usersCount: demoData.users.length,
      roomsCount: demoData.rooms.length,
      reservationsCount: demoData.reservations.length,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    await pool.end();
  }
}

if (require.main === module) {
  seedDemo()
    .then((summary) => {
      console.log(
        `Demo seed completed for ${summary.baseDate} (${summary.timeZone}): ` +
          `${summary.usersCount} users, ${summary.roomsCount} rooms, ${summary.reservationsCount} reservations.`
      );
      process.exit(0);
    })
    .catch((error) => {
      console.error('Demo seed failed:', error.message);
      process.exit(1);
    });
}

module.exports = {
  assertSeedAllowed,
  getTodayDatePartsInTimeZone,
  formatDateOffset,
  buildDemoData,
  seedDemo,
};
