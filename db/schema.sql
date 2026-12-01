SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  username VARCHAR(64) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password VARCHAR(255) NOT NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (username),
  CONSTRAINT uq_users_email UNIQUE (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roles (
  username VARCHAR(64) NOT NULL,
  role VARCHAR(16) NOT NULL,
  PRIMARY KEY (username),
  CONSTRAINT chk_roles_role CHECK (role IN ('BASE', 'ADMIN')),
  CONSTRAINT fk_roles_user FOREIGN KEY (username) REFERENCES users (username) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS userinfo (
  username VARCHAR(64) NOT NULL,
  phone VARCHAR(32) NULL,
  surname VARCHAR(100) NULL,
  firstName VARCHAR(100) NULL,
  PRIMARY KEY (username),
  CONSTRAINT fk_userinfo_user FOREIGN KEY (username) REFERENCES users (username) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roominformation (
  ID INT NOT NULL AUTO_INCREMENT,
  placesInRoom INT NOT NULL,
  roomType VARCHAR(64) NOT NULL,
  roomCost INT NOT NULL,
  PRIMARY KEY (ID),
  CONSTRAINT chk_roominformation_places CHECK (placesInRoom > 0),
  CONSTRAINT chk_roominformation_cost CHECK (roomCost > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rooms (
  roomNumber INT NOT NULL,
  numberOfRooms INT NOT NULL,
  roomArea INT NOT NULL,
  description VARCHAR(500) NOT NULL,
  roomInformationID INT NOT NULL,
  PRIMARY KEY (roomNumber),
  CONSTRAINT uq_rooms_room_information_id UNIQUE (roomInformationID),
  CONSTRAINT chk_rooms_number CHECK (roomNumber > 0),
  CONSTRAINT chk_rooms_count CHECK (numberOfRooms > 0),
  CONSTRAINT chk_rooms_area CHECK (roomArea > 0),
  CONSTRAINT fk_rooms_room_information FOREIGN KEY (roomInformationID) REFERENCES roominformation (ID) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roomreservation (
  ID INT NOT NULL AUTO_INCREMENT,
  usernameID VARCHAR(64) NOT NULL,
  roomNumberID INT NOT NULL,
  startDate DATE NOT NULL,
  endDate DATE NOT NULL,
  numberOfPeople INT NOT NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ID),
  CONSTRAINT chk_roomreservation_people CHECK (numberOfPeople > 0),
  CONSTRAINT chk_roomreservation_dates CHECK (endDate > startDate),
  CONSTRAINT fk_roomreservation_user FOREIGN KEY (usernameID) REFERENCES users (username) ON DELETE RESTRICT,
  CONSTRAINT fk_roomreservation_room FOREIGN KEY (roomNumberID) REFERENCES rooms (roomNumber) ON DELETE RESTRICT,
  KEY idx_res_room_dates (roomNumberID, startDate, endDate),
  KEY idx_res_user (usernameID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  tokenHash CHAR(64) NOT NULL,
  username VARCHAR(64) NOT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  lastActivityAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expiresAt DATETIME NOT NULL,
  PRIMARY KEY (tokenHash),
  CONSTRAINT chk_sessions_expires CHECK (expiresAt > createdAt),
  CONSTRAINT fk_sessions_user FOREIGN KEY (username) REFERENCES users (username) ON DELETE CASCADE,
  KEY idx_sessions_username (username),
  KEY idx_sessions_expires (expiresAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
