# Medic backend: spec for Tasneem

The Medic app already works offline on the phone. This backend adds three things:

1. **Accounts**: sign up and sign in.
2. **Backup and sync**: the phone sends its changes and gets changes from other phones.
3. **Family sharing**: a carer and a patient sign in to the same account and both see the medicines and doses.

Each person (profile) also has a **health card**: birth date, blood group, allergies, conditions, doctor, emergency contact and notes. This is the old CareHub idea, now part of Medic. It's sensitive health data: never log it, and never return it to another user.

The app side is finished (`src/sync/api.ts`, `src/sync/sync.ts`, the "Account and sync" screen). Your job is the server. The exact request and response shapes are in **`docs/openapi.yaml`**. If the server matches that file, the app works with it.

## Stack

| Part | Choice |
|---|---|
| Language | Java 21 or newer (Java 26 works) |
| Framework | Spring Boot 4.1: Web MVC, Data JPA, Validation, Security |
| Database | MySQL 8.4 (LTS) |
| Auth | JWT (`io.jsonwebtoken:jjwt`), passwords hashed with BCrypt |
| Migrations | Flyway (`src/main/resources/db/migration/V1__init.sql`) |
| API docs | springdoc-openapi (Swagger UI at `/swagger-ui.html`) |
| Tests | JUnit 5 + Spring Boot Test + Testcontainers MySQL (or H2 in MySQL mode) |

Put it in the **`server/`** folder of the MediPulse repo and commit it from your own GitHub account, so the commits are yours. Step-by-step prompts for Antigravity are in **`docs/BACKEND-PROMPTS.md`**.

## Tables (MySQL)

```sql
CREATE TABLE users (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  created_at DATETIME(3) NOT NULL
);

CREATE TABLE profiles (
  id CHAR(36) PRIMARY KEY,           -- made by the app
  user_id CHAR(36) NOT NULL,
  name VARCHAR(80) NOT NULL,
  relation VARCHAR(40) NOT NULL DEFAULT '',
  color VARCHAR(9) NOT NULL,
  -- health card (from the old CareHub idea); all optional
  birth_date DATE NULL,
  blood_group VARCHAR(3) NOT NULL DEFAULT '',
  allergies JSON NOT NULL,            -- ["Penicillin"]
  conditions JSON NOT NULL,           -- ["Asthma"]
  doctor_name VARCHAR(80) NOT NULL DEFAULT '',
  doctor_phone VARCHAR(20) NOT NULL DEFAULT '',
  emergency_name VARCHAR(80) NOT NULL DEFAULT '',
  emergency_phone VARCHAR(20) NOT NULL DEFAULT '',
  health_notes TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted_at DATETIME(3) NULL,
  server_updated_at DATETIME(3) NOT NULL,   -- when the server last stored it (used by GET /api/sync)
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
  times JSON NOT NULL,                -- ["08:00","20:00"]
  weekdays JSON NOT NULL,             -- [1,2,3]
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
  scheduled_for CHAR(16) NULL,        -- local "YYYY-MM-DDTHH:MM", NULL for as-needed
  status VARCHAR(10) NOT NULL,        -- taken | skipped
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
  kind VARCHAR(10) NOT NULL,          -- bp | sugar | weight | pulse | spo2 | temp
  value1 DECIMAL(7,2) NOT NULL,
  value2 DECIMAL(7,2) NULL,           -- diastolic for bp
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
  at CHAR(16) NOT NULL,               -- local "YYYY-MM-DDTHH:MM"
  notes TEXT NOT NULL,
  done BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  deleted_at DATETIME(3) NULL,
  server_updated_at DATETIME(3) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX (user_id, server_updated_at)
);
```

Every row has `user_id`. **Every query filters by the signed-in user's id.** A user must never see or change another user's rows. Return 404 (not 403) for an id that isn't theirs.

## Endpoints

The full shapes are in `openapi.yaml`.

| Method | Path | Auth | What it does |
|---|---|---|---|
| GET | `/api/health` | no | `{"status":"ok"}` |
| POST | `/api/auth/register` | no | Creates a user. 409 if the email exists. Returns `{token, user}` with status 201. |
| POST | `/api/auth/login` | no | Checks the BCrypt hash. 401 `{"message":"Wrong email or password"}`. Returns `{token, user}`. |
| GET | `/api/me` | yes | The current user. |
| POST | `/api/sync` | yes | Upserts the rows the phone sent (rules below). |
| GET | `/api/sync?since=` | yes | Every row of this user with `server_updated_at > since`, including soft-deleted ones, plus `serverTime`. |
| GET | `/api/profiles` | yes | People, not deleted. |
| GET | `/api/profiles/{id}/medicines` | yes | That person's medicines, not deleted. |
| GET | `/api/profiles/{id}/dose-logs?from=&to=` | yes | That person's logs in a date range. |
| GET | `/api/profiles/{id}/adherence?days=30` | yes | Taken and skipped counts per medicine. |

The last four aren't needed by the app yet. They make the API useful on its own and look good in a portfolio: a doctor's web page could use them later.

### Sync rules (the important part)

POST `/api/sync` gets `{profiles:[], medicines:[], doseLogs:[], vitals:[], appointments:[]}` (the last two can be missing from older app versions). For each row:

1. If the id exists **and belongs to another user**, skip it and don't count it.
2. If the id doesn't exist, insert it with `user_id` = the current user and `server_updated_at` = now.
3. If it exists, update it **only when the incoming `updatedAt` is newer** than the stored `updated_at`. That's "last write wins". Then set `server_updated_at` = now.
4. A row with `deletedAt` set is a delete. Store it like any update. Never hard-delete, or other phones won't learn about the delete.
5. **dose_logs:** if a live log already exists for the same `medicine_id` + `scheduled_for` with a different id, keep the one with the newer `updatedAt` and soft-delete the other. This is two phones marking the same dose.
6. Do it all in **one transaction**. Respond with `{serverTime, accepted:{profiles, medicines, doseLogs, vitals, appointments}}`.

GET `/api/sync?since=T` returns rows with `server_updated_at > T`. `serverTime` is the server's current time **taken before the query runs**, so nothing is missed. The app saves `serverTime` and sends it as `since` next time.

Validate the input: `@Valid` on DTOs, max lengths as in the tables, `status` only `taken`/`skipped`, `frequency` only the 4 values, `times` matching `^\d{2}:\d{2}$`. Answer 400 with `{"message": "...", "fields": {"name": "must not be blank"}}`.

### Errors

Always JSON `{"message": "..."}`. The app shows `message` to the user, so write it in plain words. Use one `@RestControllerAdvice` for all exceptions.

### Security

- `JWT_SECRET` comes from an environment variable, never from the code. Tokens are valid for 30 days.
- CORS can stay open (the app isn't a browser), but don't use `*` with credentials.
- Passwords: BCrypt, minimum 6 characters. Never log them.
- Rate-limit `/api/auth/login`, for example 10 attempts a minute per IP. Nice to have.

## Running it with the phone

1. Run MySQL and the server on the laptop: `./mvnw spring-boot:run`, port 8080.
2. Phone and laptop on the same Wi-Fi. Find the laptop's IP with `ipconfig`, for example `192.168.1.5`.
3. In Medic: Settings → Account and sync → server `http://192.168.1.5:8080` → Create account.
4. Allow port 8080 in the Windows firewall if the phone can't connect.

(The app allows plain `http` for this. Use `https` if you ever deploy it.)

## Build order (about 3–4 days)

1. **Day 1:** Spring Initializr project, MySQL with Flyway `V1__init.sql`, `/api/health`, user entity, register/login with BCrypt + JWT, a security filter, `/api/me`. Test with Postman or Swagger.
2. **Day 2:** Entities and repositories for profiles, medicines and dose_logs. `POST /api/sync` and `GET /api/sync` with the rules above. Unit tests for last-write-wins and "other user's id is skipped".
3. **Day 3:** The 4 read endpoints, validation, the error handler, Swagger. Connect the real app on the phone and sync.
4. **Day 4:** Integration tests (Testcontainers), README with the setup steps and a screenshot of Swagger, then deploy (optional).

## What to be ready to explain in interviews

- Why the phone makes the ids (UUIDs): it works offline, and rows created offline can't wait for the server to give them an id.
- Why soft deletes: other phones have to find out that something was deleted.
- Why `server_updated_at` exists alongside `updated_at`: phone clocks can be wrong, but the server's clock decides what "changed since your last sync" means.
- Last-write-wins and its weakness: two phones editing the same medicine at once means one edit is lost. That's fine for this app, and the alternative is conflict resolution or CRDTs.
- How the JWT filter works and where the user id comes from in each request.
