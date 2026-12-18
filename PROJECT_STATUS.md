# Kota: Maut Ka Khel — Project Status

**Current Phase:** Phase 5 — Notes Collection System & Live Competition  
**Status:** Completed & Verified (`vite build`, `tsc --noEmit`, ESLint, Prettier, Phase 1/4/5 checks, and 35-client multiplayer regression test passed)

---

## Completed in Phase 1
- Monorepo structure (`apps/web`, `apps/game-server`, `packages/shared`, `packages/game-config`, `assets`, `docs`, `scripts`).
- Express + Colyseus WebSocket backend (`/api/health`, `/api/matches`, `HealthCheckRoom`, `KotaMatchRoom`), Firestore persistence & rules, TypeScript strict mode, ESLint, and Prettier.

## Completed in Phase 2
- Articulated Male & Female adult student avatars with customization, student backpack, procedural animations (`idle`, `walk`, `run`, `jump`, `land`, `sit`), ellipsoid + raycast ground collisions, anti-clipping third-person camera, and desktop + mobile controls.

## Completed in Phase 3
- Server-authoritative `KotaMatchRoom` (`30`-minute timer, `30–50` player matchmaking with configurable custom lobby rules, balanced 5-hostel spawning, `20 Hz` synced state, anti-cheat movement/distance/duplicate/rate-limit checks, and `25s` reconnection support).
- Verified with `35` concurrent WebSocket clients (`npm run test:multiplayer`).

## Completed in Phase 4
- Connected 480m × 480m Kota Open-World Map with all 6 neighborhoods, all 12 building/zone categories, landmarks, road signs, traffic signals, LOD/instancing/octree optimizations, minimap + GPS waypoint directory (`[M]`), and Web Audio ambient soundscape.

## Completed in Phase 5
- **Four Note Rarities & 3D Models (`packages/game-config/src/index.ts`, `apps/web/src/game/KotaOpenWorldBuilder.ts`)**:
  - Distinct 3D meshes and beacon tiers for **Normal** (`+1 pt`), **Rare** (`+3 pts`), **Golden** (`+7 pts`), and **Legendary** (`+15 pts`) notes.
  - Upward burst shard & shockwave ring 3D collection animation triggered across all clients on server collection broadcasts, paired with rarity-tiered Web Audio collection chimes and rejection audio (`apps/web/src/audio/KotaAudioEngine.ts`).
- **Randomized Fixed + Random Spawning & Server-Authoritative Rules (`apps/game-server/src/rooms/KotaMatchRoom.ts`)**:
  - Every match randomizes selected fixed spawn spots from an 18-anchor Kota pool and seeds weighted random notes across all 6 districts, placing rare/golden/legendary random spawns further from hostel doors.
  - Atomic server collection validation (range check, availability check, rate limit, explicit rejection of duplicate/steal/transfer/tamper attempts, and full session-only inventory reset between matches).
- **Inventory, History, Notifications & Live Leaderboard (`apps/web/src/components/NotesCompetitionHud.tsx`, `apps/web/src/components/MultiplayerGameView.tsx`)**:
  - Live AIR Rank widget (Top 5 + player's relative rank), full 50-player `[Tab]` leaderboard with rarity counts, `[I]` Notes Bag & Recent Collection History drawer, and real-time collection toast notifications.

---

## Unfinished Tasks (Planned Future Phases)
- **Vehicles & Traffic Rules:** Drivable scooties, auto-rickshaw booking/NPC routes, and traffic signal / speed challans.
- **Food Stalls, Messes & Economy:** Purchasable food/chai/water recovery items and Udhari credit system.
- **Voluntary Social Interactions, Smartphone & Match Events:** Handshake requests, hand-holding/pulling with consent/cancel, funny facial expressions, in-game phone UI, surprise coaching tests, and persistent Firestore AIR records.

---

## Known Bugs & Technical Notes
- City buildings, landmarks, and characters use optimized procedural Babylon.js geometry and procedural texture atlases rather than private real-world interiors or copyrighted business branding; dedicated `.glb` assets can replace procedural meshes incrementally in `assets/`.
