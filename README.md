# OpsPulse

Incident management and service monitoring for operations teams. Milestone 1 provides a responsive React console and a database-aware Express health endpoint. Services, incidents, logs and alert rules are navigation placeholders. Authentication and analytics are planned.

## Local setup

Use Node.js 22.13+ on the 22.x line, npm and either a running local MongoDB instance or MongoDB Atlas.

In a PowerShell terminal from the repository root, run the following once on a fresh checkout.

```powershell
cd server
npm ci
Copy-Item .env.example .env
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

## Health and verification

GET http://localhost:5000/api/health returns 200 when Mongoose is connected and 503 while disconnected. The console checks every 30 seconds and on manual refresh. If the initial database connection fails, correct the connection settings or start MongoDB and restart Express. Missing or malformed configuration stops startup.

- Run `npm test` in server for Jest and Supertest coverage of health and error responses. Tests mock connection state and require no database.
- Run `npm start` in server to launch without watch mode.
- Run `npm run build` in client to generate the production bundle.

## Structure

- client/src contains the React Router shell, Axios health hook and Tailwind styles.
- server/src/app.js assembles Express without opening a socket. server.js owns startup and shutdown.
- Routes dispatch to controllers. Services handle domain logic. Configuration isolates environment validation and Mongoose access.
- Middleware normalizes errors. The models and validators directories are reserved for domain schemas and request validation.

