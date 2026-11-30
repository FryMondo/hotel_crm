const express = require('express');
const cors = require('cors');
const { pingDb } = require('./db/pool');

const postLogin = require('./legacyHandlers/Post_login');
const postRegistration = require('./legacyHandlers/Post_registration');
const postAddRoomInfo = require('./legacyHandlers/Post_roomInfo');
const postAddUserInfo = require('./legacyHandlers/Post_userInfo');
const postReservation = require('./legacyHandlers/Post_reservation');

const getRoomInfo = require('./legacyHandlers/Get_roomInfo');
const getAvailableRoom = require('./legacyHandlers/Get_avalableRoom');
const getUserRole = require('./legacyHandlers/Get_userRole');
const getReserved = require('./legacyHandlers/Get_reserved');
const getAllUsers = require('./legacyHandlers/Get_allUsers');
const getReservedInfo = require('./legacyHandlers/Get_reservedInfo');
const getExisting = require('./legacyHandlers/Get_ifInfoExist');
const getRoomNumber = require('./legacyHandlers/Get_roomNumber');

const updateRoles = require('./legacyHandlers/Update_roles');
const updateReservation = require('./legacyHandlers/Update_reservedRooms');
const updateUserInfo = require('./legacyHandlers/Update_userInfo');
const updateRoomInfo = require('./legacyHandlers/Update_roomInfo');

const deleteUser = require('./legacyHandlers/Delete_user');
const deleteRoom = require('./legacyHandlers/Delete_rooms');

const app = express();

app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

app.get('/health/live', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.get('/health/ready', async (_req, res) => {
  try {
    await pingDb();
    res.status(200).json({ status: 'ready' });
  } catch (error) {
    console.error('Database readiness check failed:', error.message);
    res.status(503).json({ status: 'not_ready' });
  }
});

app.post('/register', postRegistration);
app.post('/login', postLogin);
app.post('/reservation', postAddRoomInfo);
app.get('/getRooms', getRoomInfo);
app.post('/addInfo', postAddUserInfo);
app.post('/reserveRoom', postReservation);
app.get('/getAvailableRooms', getAvailableRoom);
app.get('/getUserRole', getUserRole);
app.get('/getReserved', getReserved);
app.get('/getAllUsers', getAllUsers);
app.post('/updateRoles', updateRoles);
app.get('/getReservedInfo', getReservedInfo);
app.post('/updateReservation', updateReservation);
app.get('/checkUserInfo', getExisting);
app.post('/updateUserInfo', updateUserInfo);
app.get('/checkRoomNumber', getRoomNumber);
app.post('/updateRoomInfo', updateRoomInfo);
app.post('/deleteUsers', deleteUser);
app.post('/deleteRooms', deleteRoom);

module.exports = app;
