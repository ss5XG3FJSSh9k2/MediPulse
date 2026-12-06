CREATE TABLE users (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  created_at DATETIME(3) NOT NULL
);

CREATE TABLE profiles (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  name VARCHAR(80) NOT NULL,
  relation VARCHAR(40) NOT NULL DEFAULT '',
  color VARCHAR(9) NOT NULL,
  birth_date DATE NULL,
  blood_group VARCHAR(3) NOT NULL DEFAULT '',
  allergies JSON NOT NULL,
  conditions JSON NOT NULL,
  doctor_name VARCHAR(80) NOT NULL DEFAULT '',
  doctor_phone VARCHAR(20) NOT NULL DEFAULT '',
  emergency_name VARCHAR(80) NOT NULL DEFAULT '',
  emergency_phone VARCHAR(20) NOT NULL DEFAULT '',
  health_notes TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted_at DATETIME(3) NULL,
  server_updated_at DATETIME(3) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX (user_id, server_updated_at)
);

CREATE TABLE medicines (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  profile_id CHAR(36) NOT NULL,
  name VARCHAR(60) NOT NULL,
  form VARCHAR(20) NOT NULL,
  dose_amount DECIMAL(8,2) NOT NULL,
  dose_unit VARCHAR(20) NOT NULL,
  strength VARCHAR(40) NOT NULL DEFAULT '',
  food VARCHAR(20) NOT NULL,
  notes TEXT NOT NULL,
  color VARCHAR(9) NOT NULL,
  frequency VARCHAR(20) NOT NULL,
  times JSON NOT NULL,
  weekdays JSON NOT NULL,
  interval_days INT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NULL,
  stock DECIMAL(10,2) NULL,
  refill_at DECIMAL(10,2) NULL,
  paused BOOLEAN NOT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted_at DATETIME(3) NULL,
  server_updated_at DATETIME(3) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX (user_id, server_updated_at)
);

CREATE TABLE dose_logs (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  profile_id CHAR(36) NOT NULL,
  medicine_id CHAR(36) NOT NULL,
  scheduled_for CHAR(16) NULL,
  status VARCHAR(10) NOT NULL,
  logged_at DATETIME(3) NOT NULL,
  note VARCHAR(500) NOT NULL DEFAULT '',
  updated_at DATETIME(3) NOT NULL,
  deleted_at DATETIME(3) NULL,
  server_updated_at DATETIME(3) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX (user_id, server_updated_at),
  INDEX (profile_id, logged_at)
);

CREATE TABLE vitals (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  profile_id CHAR(36) NOT NULL,
  kind VARCHAR(10) NOT NULL,
  value1 DECIMAL(7,2) NOT NULL,
  value2 DECIMAL(7,2) NULL,
  context VARCHAR(12) NOT NULL DEFAULT '',
  taken_at DATETIME(3) NOT NULL,
  note VARCHAR(200) NOT NULL DEFAULT '',
  updated_at DATETIME(3) NOT NULL,
  deleted_at DATETIME(3) NULL,
  server_updated_at DATETIME(3) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX (user_id, server_updated_at)
);

CREATE TABLE appointments (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  profile_id CHAR(36) NOT NULL,
  title VARCHAR(80) NOT NULL,
  doctor VARCHAR(80) NOT NULL DEFAULT '',
  place VARCHAR(120) NOT NULL DEFAULT '',
  at CHAR(16) NOT NULL,
  notes TEXT NOT NULL,
  done BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted_at DATETIME(3) NULL,
  server_updated_at DATETIME(3) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX (user_id, server_updated_at)
);
