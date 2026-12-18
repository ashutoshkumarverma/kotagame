# Architecture — Kota: Maut Ka Khel

## 1. High-Level Topology

The project uses a single-repository monorepo layout with shared workspace packages and a unified HTTP/WebSocket host on port `3000`:

1. **`apps/web` (Browser Client)**
   - Built with React 19, TypeScript (strict mode), Tailwind CSS v4, and Babylon.js (`@babylonjs/core`).
   - Connects to the game server via HTTPS/REST (`/api/health`) and Colyseus WebSockets (`@colyseus/sdk`).
   - Authenticates players via Firebase Authentication and persists career profiles/results in Firestore.

2. **`apps/game-server` (Authoritative Multiplayer Server)**
   - Node.js + Express + Colyseus (`@colyseus/ws-transport`) attached to a shared `http.Server`.
   - In development (`NODE_ENV !== 'production'`), mounts Vite middleware for instant TypeScript/React serving.
   - In production (`npm run build && npm start`), serves the compiled `dist/` bundle alongside `/api/*` and Colyseus WebSocket upgrades.
   - Exposes `GET /api/health` for uptime, transport, room count, and database configuration verification.

3. **`packages/game-config` & `packages/shared`**
   - `@kota/game-config`: Canonical match constants (1800s timer, 30–50 player capacity, 6 Kota districts, 5 balanced hostel spawns, note rarity weights/points).
   - `@kota/shared`: Shared API response contracts (`HealthCheckResponse`), structured logger (`createLogger`), and `AppError`.

4. **Database & Persistence**
   - **Ephemeral Match State**: Managed strictly in-memory inside Colyseus rooms (`KotaMatchRoom` in future phases) and reset at the end of every 30-minute session.
   - **Persistent Account & Result History**: Managed in Firebase Auth & Cloud Firestore (`player_profiles`, `match_results`), governed by `firebase-blueprint.json` and `firestore.rules`.

## 2. Security & Authority Boundaries
- Client code never calculates or persists authoritative match scores, health, timers, or AIR rankings.
- Firestore rules enforce email verification, owner-only document reads/writes, strict field allowlists (`hasOnly`), and server-validated timestamps (`request.time`).
- Global Express error middleware and React `ErrorBoundary` prevent unhandled crashes or stack-trace leaks in production.
