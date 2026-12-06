# Medic backend: step-by-step prompts for Antigravity (for Tasneem)

You build the server in the **`server/`** folder of MediPulse. Each step below is one prompt to paste into Antigravity
and **one commit** from your own GitHub account. Small, steady commits make a good history, and each one is easy to
explain.

## Before you start (once)

1. Accept Saheel's collaborator invite to `ss5XG3FJSSh9k2/MediPulse` (email or GitHub notifications).
2. In **GitHub Desktop, signed in as you** (File → Options → Accounts), clone MediPulse. In File → Options → Git, check
   that your own name and email are set. That is what puts your name on the commits.
3. Install: **Java 21 or newer** (this laptop has Java 26, which works with Spring Boot 4), **MySQL 8.4** (or Docker Desktop to run MySQL in a container), and Postman (optional).
4. Open the MediPulse folder in Antigravity.

## How to use each step

1. Paste the prompt into Antigravity.
2. When it finishes, **read every file it changed** and ask it to explain anything you don't understand. In interviews,
   you explain this code, not Antigravity.
3. Run the check at the end of the step yourself.
4. In GitHub Desktop: pull first, then commit with the suggested message, then push.
   (Antigravity's own terminal can't push to GitHub on this laptop, so always push from GitHub Desktop.)

Rules for every prompt (already written into each one): only touch `server/`, never put passwords or secrets in code,
and don't commit (you do that).

---

## Step 1: Project skeleton and health check

```
Create a Spring Boot 4.1 project (latest stable 4.1.x) in the server/ folder of this repo (do not touch anything outside
server/). The laptop has JDK 26, which Spring Boot 4 supports; set java.version to 21 in the pom.
- Maven with the Maven wrapper (mvnw, mvnw.cmd), groupId com.medic, artifactId server, package com.medic.server.
- Dependencies (use the Spring Boot 4 starters): spring-boot-starter-webmvc, spring-boot-starter-data-jpa,
  spring-boot-starter-validation, spring-boot-starter-security, spring-boot-starter-flyway plus flyway-mysql,
  mysql-connector-j, and the springdoc-openapi version made for Spring Boot 4. Lombok is NOT allowed (plain Java).
  Check each artifact name against the Spring Boot 4.1 docs before adding it.
- src/main/resources/application.yml reads everything from environment variables with safe local defaults:
  DB_URL (default jdbc:mysql://localhost:3306/medic?createDatabaseIfNotExist=true), DB_USER (default root),
  DB_PASSWORD (no default), JWT_SECRET (no default), PORT (default 8080). spring.jpa.hibernate.ddl-auto=validate.
- For now, SecurityConfig permits /api/health and /swagger-ui/** and /v3/api-docs/**, everything else needs auth.
- GET /api/health returns {"status":"ok"}.
- server/.gitignore for Maven and IntelliJ/VS Code files, and server/.env.example listing the variables (no real values).
- server/README.md: how to run MySQL and the server on Windows, and the environment variables.
Explain each file you created in 1 line. Do not run git commit.
```

Check: `cd server`, set `DB_PASSWORD` and `JWT_SECRET` in the terminal, `mvnw.cmd spring-boot:run`, then open
http://localhost:8080/api/health. It shows `{"status":"ok"}`.

Commit: `server: Spring Boot skeleton with health check`

Understand: what `application.yml` does, and why secrets come from environment variables.

---

## Step 2: Database tables (Flyway)

```
Read docs/BACKEND-SPEC.md, section "Tables (MySQL)". Create server/src/main/resources/db/migration/V1__init.sql with
exactly those tables (users, profiles, medicines, dose_logs, vitals, appointments), their columns, types, indexes and
the partial uniqueness rule for dose_logs as described there. Do not add or rename columns.
Only touch server/. Do not run git commit. Afterwards, explain in plain words why each table has updated_at,
deleted_at and server_updated_at.
```

Check: run the server; in MySQL, `SHOW TABLES;` in the `medic` database lists the 6 tables plus `flyway_schema_history`.

Commit: `server: Flyway V1 schema for users, profiles, medicines, dose logs, vitals, appointments`

Understand: what a migration is, and why `ddl-auto=validate` instead of letting Hibernate create tables.

---

## Step 3: Sign up, sign in, JWT

```
In server/ only, add accounts as described in docs/BACKEND-SPEC.md (Endpoints, Security) and docs/openapi.yaml:
- User entity + repository for the users table.
- POST /api/auth/register (201, {token, user}; 409 {"message"} if the email exists; password at least 6 chars),
  POST /api/auth/login (401 {"message":"Wrong email or password"} on any mismatch), GET /api/me.
- BCrypt for passwords. JWT with io.jsonwebtoken (jjwt), HS256, secret from JWT_SECRET, valid 30 days,
  subject = user id.
- A OncePerRequestFilter that reads "Authorization: Bearer <token>", validates it, and puts the user id in the
  security context. Stateless sessions, CSRF off (it's an API).
- Match the JSON field names in docs/openapi.yaml exactly.
- Unit tests: register then login works; wrong password gives 401; duplicate email gives 409; /api/me without a
  token gives 401.
Never log passwords or tokens. Do not run git commit. Then explain step by step what happens to a request to /api/me.
```

Check: `mvnw.cmd test` passes. In Swagger (http://localhost:8080/swagger-ui.html) register, copy the token, call `/api/me`.

Commit: `server: register, login and /api/me with BCrypt and JWT`

Understand: how the JWT filter works and where the user id comes from in each request.

---

## Step 4: Errors and validation

```
In server/ only: one @RestControllerAdvice that turns every error into JSON {"message": "..."} in plain words.
Validation errors (MethodArgumentNotValidException) return 400 {"message":"Please check the fields","fields":{"name":"must not be blank"}}.
Unknown errors return 500 {"message":"Something went wrong"} and log the stack trace (never the request body).
404 for missing ids, 409 for conflicts, 401 for auth. Add tests for a 400 with fields and a 404.
Do not run git commit.
```

Check: register with an empty email in Swagger → 400 with `fields`.

Commit: `server: JSON error handler and validation messages`

---

## Step 5: Entities for the user's data

```
In server/ only: JPA entities and repositories for profiles, medicines, dose_logs, vitals and appointments, matching
V1__init.sql exactly (ids are UUID strings made by the phone, not generated by the server). Every repository method
that reads or writes takes the user id and filters by it, for example findByIdAndUserId. Add DTO records matching the
shapes in docs/openapi.yaml (Profile, Medicine, DoseLog, Vital, Appointment, SyncPayload) with @Valid rules from
BACKEND-SPEC.md (max lengths, status only taken/skipped, frequency only the 4 values, times like 08:00).
No endpoints yet. Do not run git commit.
```

Check: `mvnw.cmd test` still passes and the server starts (Hibernate validates the entities against the tables).

Commit: `server: entities, repositories and DTOs for profiles, medicines, dose logs, vitals, appointments`

Understand: why the phone makes the ids (it works offline).

---

## Step 6: Upload changes (POST /api/sync)

```
In server/ only: POST /api/sync, following docs/BACKEND-SPEC.md "Sync rules" points 1 to 6 exactly:
skip ids that belong to another user, insert new ids with the current user, update only when the incoming updatedAt
is newer (last write wins), keep soft deletes, the dose_logs duplicate rule, all in one transaction, and respond with
{serverTime, accepted:{...}} as in docs/openapi.yaml. vitals and appointments may be missing from older apps.
Put the logic in a SyncService, not in the controller.
Unit tests: new row inserted; older update ignored; newer update applied; deletedAt stored; another user's id skipped
and not counted; two dose logs for the same medicine and time keep the newer one.
Do not run git commit. Then explain last-write-wins and its weakness in 3 sentences.
```

Check: `mvnw.cmd test` passes, including the 6 sync tests.

Commit: `server: POST /api/sync with last-write-wins and tests`

---

## Step 7: Download changes (GET /api/sync?since=)

```
In server/ only: GET /api/sync?since=<ISO time> returns every row of this user (all 5 tables) with
server_updated_at > since, including soft-deleted rows, plus serverTime taken BEFORE the queries run.
No since = everything. Match docs/openapi.yaml. Tests: a row changed after since is returned, one before is not,
soft-deleted rows are returned, another user's rows never are. Do not run git commit.
```

Check: tests pass. In Swagger: POST a profile, then GET `/api/sync` and see it.

Commit: `server: GET /api/sync?since= with tests`

Understand: why `server_updated_at` exists alongside `updated_at` (phone clocks can be wrong).

---

## Step 8: Read-only endpoints

```
In server/ only: GET /api/profiles, GET /api/profiles/{id}/medicines, GET /api/profiles/{id}/dose-logs?from=&to=,
GET /api/profiles/{id}/adherence?days=30 (taken and skipped counts per medicine), as in docs/BACKEND-SPEC.md.
Not-deleted rows only. A profile id that isn't this user's gives 404, not 403. Tests for each, including the 404.
Do not run git commit.
```

Commit: `server: profile, medicine, dose log and adherence endpoints`

---

## Step 9: Connect the real app

No prompt: this one is by hand, with Saheel.

1. Run the server. Find the laptop's IP with `ipconfig` (for example `192.168.1.5`). Allow port 8080 in Windows Firewall.
2. On the phone (same Wi-Fi), in Medic: Settings → Account and sync → server `http://192.168.1.5:8080` → Create account.
3. Add a medicine, tap Sync, and check the row in MySQL. Mark a dose on a second phone and sync both.
4. Write down anything that didn't match `openapi.yaml`, and fix it with a small prompt.

Commit (if you fixed anything): `server: fixes from testing with the phone app`

---

## Step 10: Integration tests and README

```
In server/ only: integration tests with Testcontainers MySQL (or H2 in MySQL mode if Docker isn't available) that
run the real HTTP flow: register, sync up 1 profile + 1 medicine + 1 dose log, sync down from a second "phone",
then a soft delete reaches the second phone. Update server/README.md: what the server does, how to run it,
environment variables, how to run tests, and a short "How sync works" section in plain words.
Do not run git commit.
```

Commit: `server: integration tests and README`

---

## Step 11 (optional): Rate-limit login

```
In server/ only: limit POST /api/auth/login to 10 attempts per minute per IP (simple in-memory bucket is fine),
answer 429 {"message":"Too many attempts. Try again in a minute."}. Test it. Do not run git commit.
```

Commit: `server: rate limit on login`

---

## On your resume

"Medic: offline medicine reminder app (team of 2). Built the Spring Boot + MySQL backend: JWT auth, offline-first
sync with last-write-wins, soft deletes and per-user data isolation, tested with JUnit and Testcontainers."

Interview questions to be ready for are at the end of `docs/BACKEND-SPEC.md`.

## Step 12: Several emergency contacts

```
In server/ only: Flyway V2__emergency_contacts.sql adds to profiles: emergency_contacts JSON NOT NULL DEFAULT (JSON_ARRAY()).
ProfileEntity gets List<EmergencyContact> emergencyContacts (@JdbcTypeCode(SqlTypes.JSON)), EmergencyContact is a record
(name max 80 not blank, phone max 20 not blank, relation max 40). ProfileDto gets @Valid @Size(max = 5) List<EmergencyContactDto>
emergencyContacts (optional). In sync: if the incoming list is null (an older app), keep the stored list and only update
emergency_name / emergency_phone; if present, store it and set emergency_name / emergency_phone from its first item.
Pull and GET /api/profiles return the list. Match docs/openapi.yaml. Tests: a list round-trips; null keeps the stored list;
6 contacts gives 400. Do not run git commit.
```
Commit: `server: several emergency contacts per person`
