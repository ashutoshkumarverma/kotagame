# Development Guide — Kota: Maut Ka Khel

## Prerequisites
- Node.js `>= 22.x`
- npm `>= 10.x`

## Common Commands

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Express + Colyseus WebSocket + Vite dev server on `http://localhost:3000` |
| `npm run build` | Build production frontend bundle into `dist/` |
| `npm start` | Start production Express + Colyseus server serving `dist/` |
| `npm run lint` | Run TypeScript strict type-checking (`tsc --noEmit`) and ESLint across all packages and `firestore.rules` |
| `npm run format` | Format codebase with Prettier |
| `npm run format:check` | Verify formatting with Prettier |
| `npm run verify:phase1` | Run automated Phase 1 HTTP + Health + Colyseus WebSocket verification |

## Coding Standards
- **TypeScript Strict Mode**: Enabled globally (`strict: true`, `noUnusedLocals`, `noUnusedParameters`).
- **Explicit ESM Extensions**: Backend/shared imports use explicit `.ts` file extensions so both `tsx` and Node 22 run cleanly.
- **No Client-Authoritative Gameplay**: All match timers, note counts, survival stats, and rankings must be validated server-side.
- **Phase-by-Phase Delivery**: Complete acceptance verification and update `PROJECT_STATUS.md` before starting the next phase.
