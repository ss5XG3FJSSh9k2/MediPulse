# Medic Backend Server

Spring Boot 4.1 (Java 21 target, Maven) API server for Medic.

## Prerequisites

- **Java 21** (or newer JDK)
- **MySQL 8.x**

## Running MySQL on Windows

### Option 1: Local MySQL Service
1. Install MySQL Server (e.g., via the [MySQL Installer](https://dev.mysql.com/downloads/installer/)).
2. Ensure the Windows service is running (in an elevated PowerShell/Command Prompt):
   ```powershell
   net start MySQL80
   ```
   *(Service name may vary depending on your installed version, e.g., `MySQL84`.)*
3. By default, `DB_URL` includes `createDatabaseIfNotExist=true`, so the `medic` database will be created automatically if the configured user has privileges.

### Option 2: Docker
```powershell
docker run --name medic-mysql `
  -e MYSQL_ROOT_PASSWORD=your_password `
  -e MYSQL_DATABASE=medic `
  -p 3306:3306 `
  -d mysql:8
```

## Environment Variables

Copy `.env.example` to `.env` for reference (do not commit `.env`).

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DB_URL` | No | `jdbc:mysql://localhost:3306/medic?createDatabaseIfNotExist=true` | JDBC connection URL for MySQL |
| `DB_USER` | No | `root` | MySQL username |
| `DB_PASSWORD` | **Yes** | *(none)* | MySQL password |
| `JWT_SECRET` | **Yes** | *(none)* | Secret key used for signing JWTs |
| `PORT` | No | `8080` | HTTP port the server listens on |

## Running the Server on Windows

In PowerShell from the `server/` directory:

```powershell
$env:DB_PASSWORD="your_mysql_password"
$env:JWT_SECRET="your_jwt_secret"
.\mvnw.cmd spring-boot:run
```

## Endpoints

- **Health Check:** `GET http://localhost:8080/api/health` -> `{"status":"ok"}`
- **Swagger UI:** `http://localhost:8080/swagger-ui/index.html`
- **OpenAPI Spec:** `http://localhost:8080/v3/api-docs`
