# OpsPulse

Incident management and service monitoring for operations teams. Milestone 2 adds registration and persistent sign-in to the React console. The health endpoint remains public. Services, incidents, logs and alert rules are navigation placeholders.

## Local setup

Use Node.js 22.13+ on the 22.x line, npm and either a running local MongoDB instance or MongoDB Atlas.

In a PowerShell terminal from the repository root, run the following once on a fresh checkout.

```powershell
cd server
npm ci
Copy-Item .env.example .env
node -e "const fs=require('node:fs');fs.writeFileSync('.env',fs.readFileSync('.env','utf8').replace('JWT_SECRET=', 'JWT_SECRET='+require('node:crypto').randomBytes(48).toString('hex')))"
npm run dev
```

The default URI targets the local opspulse database on port 27017. For Atlas, set MONGODB_URI in server/.env and allow your development machine to connect. Keep credentials out of Git. If you change PORT from 5000, update the Vite proxy target as well.

In another terminal from the root, start the console.

```powershell
cd client
npm ci
npm run dev
```

Open the local URL printed by Vite. The development proxy forwards /api to Express. For a production deployment, serve client/dist with an index.html fallback for browser routes and proxy /api to the server.

## Authentication

Open http://localhost:5173 and register a user. CLIENT_ORIGIN must match the browser origin exactly, including the port and without a trailing slash. Restart the API after editing its environment. Use a unique random JWT_SECRET per environment. Never put it in client configuration.

| Method | Path | Result |
| --- | --- | --- |
| POST | /api/auth/register | Accepts fullName, email and password. Returns 201 and signs in. |
| POST | /api/auth/login | Accepts email and password. Returns 200 and signs in. |
| GET | /api/auth/me | Returns the current profile or 401. |
| POST | /api/auth/logout | Revokes the current session and clears its cookie. Returns 204. |

Write requests require the configured Origin and the X-OpsPulse header set to 1. The frontend supplies the header through Axios. Passwords must contain at least eight characters and fit within bcrypt's 72-byte limit. Sessions expire after eight hours. The browser stores only an HTTP-only, SameSite=Lax cookie scoped to /api. MongoDB stores session IDs for logout revocation and removes expired records using a TTL index.

For production use NODE_ENV=production, an HTTPS CLIENT_ORIGIN and same-site HTTPS hosting with /api forwarded to Express. Production cookies require HTTPS. The in-process IP limiter allows 15 credential attempts and 300 total authentication requests per 15 minutes. Configure trusted proxy hops for your actual network before deploying behind a reverse proxy. Multiple API replicas need a shared limiter store.

## Health and verification

GET http://localhost:5000/api/health returns 200 when Mongoose is connected and 503 while disconnected. The console checks every 30 seconds and on manual refresh. If the initial database connection fails, correct the connection settings or start MongoDB and restart Express. Missing or malformed configuration stops startup.

- Run `npm test` in server for Jest and Supertest coverage of health and error responses. Authentication tests start an isolated MongoDB process using mongodb-memory-server-core. The first run downloads and caches MongoDB 8.0.12 unless MONGOMS_SYSTEM_BINARY points to a local executable. No application data is used.
- Run `npm test` in client for Vitest and React Testing Library checks with mocked API responses.
- Run `npm start` in server to launch without watch mode.
- Run `npm run build` in client to generate the production bundle.

## Structure

- client/src contains the React Router shell, Axios health hook and Tailwind styles.
- server/src/app.js assembles Express without opening a socket. server.js owns startup and shutdown.
- Routes dispatch to controllers. Services handle domain logic. Configuration isolates environment validation and Mongoose access.
- Middleware normalizes errors. Models persist users and sessions. Zod validators check authentication requests.
