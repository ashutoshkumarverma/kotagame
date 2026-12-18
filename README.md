# Kota: Maut Ka Khel

A session-based, third-person 3D multiplayer Kota student-life survival and study note collection game running directly in the browser.

- **Match Duration:** 30 minutes (server-authoritative)
- **Player Capacity:** 30–50 concurrent players per match instance
- **Objective:** Collect and retain the highest valid study-note score to earn **AIR 1** (non-combat, non-stealable)
- **Tech Stack:** React + TypeScript + Vite + Babylon.js + Node.js + Express + Colyseus + Firebase Auth & Firestore

## Monorepo Structure

```text
kota-maut-ka-khel/
├── apps/
│   ├── web/                # React + Vite + Babylon.js browser client
│   └── game-server/        # Node.js + Express + Colyseus WebSocket server
├── packages/
│   ├── game-config/        # Kota districts, hostels, match rules, note rarities
│   └── shared/             # Shared TypeScript contracts, logger, AppError
├── assets/                 # 3D models, vehicles, buildings, audio, animations
├── docs/                   # Architecture, dev guide, environment setup docs
├── scripts/                # Verification & tooling scripts
├── server.ts               # Unified Express + Colyseus + Vite entrypoint (port 3000)
├── firebase-blueprint.json # Firestore data model IR
└── firestore.rules         # Hardened Firestore security rules
```

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. See `DEVELOPMENT_GUIDE.md` and `ENVIRONMENT_SETUP.md` for full local commands and verification steps.
