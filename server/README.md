# Medic Backend Server

Spring Boot 4.1 (Java 21 target, Maven) API server for **Medic**, an offline-first medicine reminder and health tracking app.

## What the Server Does

- **Accounts & Auth:** Sign up (`POST /api/auth/register`), sign in (`POST /api/auth/login`), and fetch current user (`GET /api/me`) using BCrypt password hashing and 30-day HS256 JWTs.
- **Offline-First Sync:** Push changes (`POST /api/sync`) and pull incremental updates (`GET /api/sync?since=`) across profiles, medicines, dose logs, vitals, and appointments, so multiple phones signed into the same account stay in sync.
- **Read-Only Views:** Query live profiles (`GET /api/profiles`), medicines (`GET /api/profiles/{id}/medicines`), dose logs (`GET /api/profiles/{id}/dose-logs?from=&to=`), and adherence summaries (`GET /api/profiles/{id}/adherence?days=30`).

## Prerequisites

- **Java 21** (or newer JDK, e.g. JDK 26)
- **MySQL 8.x**

## Running MySQL on Windows

### Option 1: Local MySQL Service
1. Install MySQL Server (e.g., via the [MySQL Installer](https://dev.mysql.com/downloads/installer/)).
2. Ensure the Windows service is running (in an elevated PowerShell/Command Prompt):
   ```powershell
   net start MySQL80
   ```
   *(Service name may vary depending on your installed version, e.g., `MySQL84`.)*
3. By default, `DB_URL` includes `createDatabaseIfNotExist=true`, so the `medic` database is created automatically if the configured user has privileges.

### Option 2: Docker
```powershell
docker run --name medic-mysql `
  -e MYSQL_ROOT_PASSWORD=your_password `
  -e MYSQL_DATABASE=medic `
  -p 3306:3306 `
  -d mysql:8
```

## Environment Variables

Copy `.env.example` to `.env` for reference (do not commit `.env`). `JWT_SECRET` should be at least 32 characters for HS256.

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DB_URL` | No | `jdbc:mysql://localhost:3306/medic?createDatabaseIfNotExist=true` | JDBC connection URL for MySQL |
| `DB_USER` | No | `root` | MySQL username |
| `DB_PASSWORD` | **Yes** | *(none)* | MySQL password |
| `JWT_SECRET` | **Yes** | *(none)* | Secret key used for signing JWTs (min 32 bytes) |
| `PORT` | No | `8080` | HTTP port the server listens on |

## Running the Server on Windows

In PowerShell from the `server/` directory:

```powershell
$env:DB_PASSWORD="your_mysql_password"
$env:JWT_SECRET="your-secret-key-at-least-32-characters-long"
.\mvnw.cmd spring-boot:run
```

## Running Tests

In PowerShell from the `server/` directory:

```powershell
.\mvnw.cmd test
```

The test suite includes unit tests, `@WebMvcTest` controller/security tests, and an end-to-end `SyncFlowIntegrationTest` running against an embedded H2 database in MySQL mode with Flyway migrations.

## How Sync Works

1. **Phone-generated UUIDs:** Because Medic works offline, the phone creates UUIDs locally when adding profiles, medicines, dose logs, vitals, or appointments instead of waiting for the server.
2. **Push (`POST /api/sync`):** The phone sends its changed rows. For each row, the server skips any ID belonging to another user, inserts new rows, and updates existing rows only if the incoming `updatedAt` timestamp is newer (**last write wins**).
3. **Soft deletes:** Deleting something on a phone sets `deletedAt` instead of removing the row from the database, so other phones learn about the deletion on their next sync.
4. **Pull (`GET /api/sync?since=`):** The server records `serverTime` *before* querying and returns all rows for that user with `server_updated_at > since` (including soft-deleted rows). Using the server's clock avoids missing updates if a phone's clock is skewed.

## Endpoints

- **Health Check:** `GET http://localhost:8080/api/health` -> `{"status":"ok"}`
- **Swagger UI:** `http://localhost:8080/swagger-ui/index.html`
- **OpenAPI Spec:** `http://localhost:8080/v3/api-docs`
