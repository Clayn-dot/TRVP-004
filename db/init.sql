-- Create DB (optional)
-- CREATE DATABASE cinema_booking CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- USE cinema_booking;

DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS halls;

CREATE TABLE halls (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  capacity INT NOT NULL CHECK (capacity > 0)
) ENGINE=InnoDB;

CREATE TABLE sessions (
  id VARCHAR(36) PRIMARY KEY,
  movie_name VARCHAR(255) NOT NULL,
  start_time DATETIME NOT NULL,
  duration_minutes INT NOT NULL CHECK (duration_minutes > 0),
  hall_id INT NOT NULL,
  INDEX idx_sessions_hall_time (hall_id, start_time),
  CONSTRAINT fk_sessions_hall FOREIGN KEY (hall_id) REFERENCES halls(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE bookings (
  id VARCHAR(36) PRIMARY KEY,
  session_id VARCHAR(36) NOT NULL,
  customer_name VARCHAR(255) NOT NULL,
  tickets INT NOT NULL CHECK (tickets > 0),
  UNIQUE KEY uniq_session_customer (session_id, customer_name),
  INDEX idx_bookings_session (session_id),
  CONSTRAINT fk_bookings_session FOREIGN KEY (session_id) REFERENCES sessions(id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- Seed halls (initial data)
INSERT INTO halls (name, capacity) VALUES
  ('Зал 1', 120),
  ('Зал 2', 80),
  ('Зал 3', 50);
