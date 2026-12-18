import assert from 'node:assert/strict';
import { Client, type Room } from '@colyseus/sdk';
import {
  HOSTEL_SPAWNS,
  MATCH_DURATION_SECONDS,
  NOTE_PICKUP_RADIUS,
  TARGET_MIN_PLAYERS,
} from '../packages/game-config/src/index.ts';
import type { MatchListingInfo } from '../packages/shared/src/index.ts';

const HTTP_BASE = process.env.TEST_HTTP_URL ?? 'http://127.0.0.1:3000';
const WS_BASE = process.env.TEST_WS_URL ?? 'ws://127.0.0.1:3000';
const CLIENT_COUNT = 35;

interface SimplePlayerView {
  sessionId: string;
  name: string;
  hostelId: string;
  x: number;
  y: number;
  z: number;
  animState: string;
  noteCount: number;
  noteScore: number;
  rank: number;
  connected: boolean;
}

interface SimpleNoteView {
  id: string;
  x: number;
  y: number;
  z: number;
  points: number;
}

function readPlayers(room: Room): Map<string, SimplePlayerView> {
  const out = new Map<string, SimplePlayerView>();
  const raw = room.state?.players;
  if (raw && typeof raw.forEach === 'function') {
    raw.forEach((p: Record<string, unknown>, key: string) => {
      out.set(key, {
        sessionId: String(p.sessionId ?? key),
        name: String(p.name ?? ''),
        hostelId: String(p.hostelId ?? ''),
        x: Number(p.x ?? 0),
        y: Number(p.y ?? 0),
        z: Number(p.z ?? 0),
        animState: String(p.animState ?? 'idle'),
        noteCount: Number(p.noteCount ?? 0),
        noteScore: Number(p.noteScore ?? 0),
        rank: Number(p.rank ?? 1),
        connected: Boolean(p.connected ?? true),
      });
    });
  }
  return out;
}

function readNotes(room: Room): Map<string, SimpleNoteView> {
  const out = new Map<string, SimpleNoteView>();
  const raw = room.state?.notes;
  if (raw && typeof raw.forEach === 'function') {
    raw.forEach((n: Record<string, unknown>, key: string) => {
      out.set(key, {
        id: String(n.id ?? key),
        x: Number(n.x ?? 0),
        y: Number(n.y ?? 0.85),
        z: Number(n.z ?? 0),
        points: Number(n.points ?? 1),
      });
    });
  }
  return out;
}

async function waitUntil(
  predicate: () => boolean,
  timeoutMs: number,
  label: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for: ${label}`);
}

async function run(): Promise<void> {
  console.log(`\n=== Kota: Maut Ka Khel — Phase 3 (${CLIENT_COUNT}-Client Multiplayer Test) ===`);
  const clients: Client[] = [];
  const rooms: Room[] = [];
  const rejections = new Map<string, Array<{ code?: string; reason?: string }>>();

  try {
    // 1. Join 29 clients first and confirm match does NOT start with insufficient players
    for (let i = 0; i < TARGET_MIN_PLAYERS - 1; i++) {
      const sdk = new Client(WS_BASE);
      const room = await sdk.joinOrCreate('kota_match', {
        uid: `sim-user-${i + 1}`,
        name: `SimStudent${i + 1}`,
        gender: i % 2 === 0 ? 'male' : 'female',
      });
      room.onMessage('welcome', () => {});
      room.onMessage('match_started', () => {});
      room.onMessage('note_collected', () => {});
      room.onMessage('action_rejected', (msg: { code?: string; reason?: string }) => {
        const list = rejections.get(room.sessionId) ?? [];
        list.push(msg);
        rejections.set(room.sessionId, list);
      });
      clients.push(sdk);
      rooms.push(room);
    }

    await waitUntil(
      () => readPlayers(rooms[0]).size === TARGET_MIN_PLAYERS - 1,
      5000,
      '29 players synced',
    );
    assert.equal(
      rooms[0].state.phase,
      'waiting',
      'Room must stay in waiting phase below 30 players',
    );
    console.log(
      `[PASS] Insufficient player guard verified: 29/${TARGET_MIN_PLAYERS} kept room in "waiting".`,
    );

    // 2. Join remaining clients up to 35 to trigger countdown -> active
    for (let i = TARGET_MIN_PLAYERS - 1; i < CLIENT_COUNT; i++) {
      const sdk = new Client(WS_BASE);
      const room = await sdk.joinOrCreate('kota_match', {
        uid: `sim-user-${i + 1}`,
        name: `SimStudent${i + 1}`,
        gender: i % 2 === 0 ? 'male' : 'female',
      });
      room.onMessage('welcome', () => {});
      room.onMessage('match_started', () => {});
      room.onMessage('note_collected', () => {});
      room.onMessage('action_rejected', (msg: { code?: string; reason?: string }) => {
        const list = rejections.get(room.sessionId) ?? [];
        list.push(msg);
        rejections.set(room.sessionId, list);
      });
      clients.push(sdk);
      rooms.push(room);
    }

    await waitUntil(
      () => rooms[0].state.phase === 'countdown' || rooms[0].state.phase === 'active',
      5000,
      'countdown start at >=30 players',
    );
    console.log(
      `[PASS] Lobby reached ${CLIENT_COUNT} players and entered "${rooms[0].state.phase}".`,
    );

    await waitUntil(() => rooms[0].state.phase === 'active', 9000, 'match phase active');
    const timerT1 = Number(rooms[0].state.matchTimeRemaining);
    await new Promise((r) => setTimeout(r, 1500));
    const timerT2 = Number(rooms[0].state.matchTimeRemaining);
    assert.ok(
      timerT1 <= MATCH_DURATION_SECONDS && timerT2 < timerT1,
      'Server match timer must tick down',
    );
    console.log(
      `[PASS] Server match timer active & ticking: ${timerT1.toFixed(2)}s -> ${timerT2.toFixed(2)}s.`,
    );

    // 3. Verify mutual visibility & /api/matches metadata
    await waitUntil(
      () =>
        readPlayers(rooms[0]).size === CLIENT_COUNT &&
        readPlayers(rooms[17]).size === CLIENT_COUNT &&
        readPlayers(rooms[CLIENT_COUNT - 1]).size === CLIENT_COUNT,
      5000,
      'all 35 players mutually visible',
    );

    const matchesRes = await fetch(`${HTTP_BASE}/api/matches`);
    assert.equal(matchesRes.status, 200);
    const matchesData = (await matchesRes.json()) as { matches: MatchListingInfo[] };
    const listed = matchesData.matches.find((m) => m.roomId === rooms[0].roomId);
    assert.ok(listed, 'Active room must appear in /api/matches');
    assert.equal(listed.clients, CLIENT_COUNT);
    console.log(
      `[PASS] Mutual visibility verified (${CLIENT_COUNT} players seen by clients & /api/matches).`,
    );

    // 4. Verify balanced hostel spawning across all 5 hostels
    const hostelCounts = new Map<string, number>();
    HOSTEL_SPAWNS.forEach((h) => hostelCounts.set(h.id, 0));
    readPlayers(rooms[0]).forEach((p) => {
      hostelCounts.set(p.hostelId, (hostelCounts.get(p.hostelId) ?? 0) + 1);
    });
    const countsArr = Array.from(hostelCounts.values());
    const minH = Math.min(...countsArr);
    const maxH = Math.max(...countsArr);
    assert.equal(minH, 7, 'Each hostel should have 7 players for 35 total');
    assert.equal(maxH, 7, 'Hostel imbalance detected');
    console.log(
      `[PASS] Balanced hostel spawn verified: ${HOSTEL_SPAWNS.map((h) => `${h.id}=${hostelCounts.get(h.id)}`).join(', ')}.`,
    );

    // 5. Verify movement & animation sync across clients
    const moverRoom = rooms[0];
    const observerRoom = rooms[20];
    const beforeMover = readPlayers(observerRoom).get(moverRoom.sessionId)!;
    for (let step = 1; step <= 14; step++) {
      moverRoom.send('move', {
        seq: step,
        moveX: 1,
        moveZ: 0,
        sprint: true,
        jump: step === 4,
        rotY: Math.PI / 2,
      });
      await new Promise((r) => setTimeout(r, 55));
    }
    moverRoom.send('move', {
      seq: 15,
      moveX: 0,
      moveZ: 0,
      sprint: false,
      jump: false,
      rotY: Math.PI / 2,
    });

    await waitUntil(
      () => {
        const afterMover = readPlayers(observerRoom).get(moverRoom.sessionId);
        return Boolean(
          afterMover &&
          Math.hypot(afterMover.x - beforeMover.x, afterMover.z - beforeMover.z) > 2.5,
        );
      },
      4000,
      'observer sees mover displacement',
    );

    const syncedAfter = readPlayers(observerRoom).get(moverRoom.sessionId)!;
    console.log(
      `[PASS] Movement & animation synced to other clients: moved ${Math.hypot(
        syncedAfter.x - beforeMover.x,
        syncedAfter.z - beforeMover.z,
      ).toFixed(2)}m (anim=${syncedAfter.animState}).`,
    );

    // 6. Anti-cheat checks: out-of-range note, client tamper message, real collection + duplicate block, rate limit
    const notes = readNotes(rooms[0]);
    assert.ok(notes.size > 0, 'Match must have spawned study notes');
    const allPlayers = Array.from(readPlayers(rooms[0]).values());

    // Find a note farthest from moverRoom for out-of-range test
    const moverPos = readPlayers(rooms[0]).get(rooms[0].sessionId)!;
    let farNote: SimpleNoteView | null = null;
    let farDist = -1;
    for (const n of notes.values()) {
      const d = Math.hypot(n.x - moverPos.x, n.z - moverPos.z);
      if (d > farDist) {
        farDist = d;
        farNote = n;
      }
    }
    assert.ok(farNote && farDist > 20, 'Expected far note >20m away');
    rooms[0].send('collect_note', { noteId: farNote.id });
    rooms[0].send('update_score', { noteScore: 99999 });

    await waitUntil(
      () => {
        const list = rejections.get(rooms[0].sessionId) ?? [];
        return (
          list.some((m) => m.code === 'OUT_OF_RANGE') &&
          list.some((m) => m.code === 'FORBIDDEN_MUTATION')
        );
      },
      4000,
      'anti-cheat rejection messages',
    );
    assert.equal(readPlayers(rooms[0]).get(rooms[0].sessionId)?.noteScore, 0);
    console.log('[PASS] Anti-cheat blocked out-of-range collection and score tampering.');

    // Find closest (player, note) pair, walk that player within pickup radius, collect, and test duplicate block
    let bestRoomIdx = 0;
    let targetNote: SimpleNoteView | null = null;
    let bestDist = Infinity;
    for (const p of allPlayers) {
      const rIdx = rooms.findIndex((r) => r.sessionId === p.sessionId);
      if (rIdx < 0) continue;
      for (const n of notes.values()) {
        const d = Math.hypot(n.x - p.x, n.z - p.z);
        if (d < bestDist) {
          bestDist = d;
          bestRoomIdx = rIdx;
          targetNote = n;
        }
      }
    }
    assert.ok(targetNote, 'Expected nearest note');
    const collectorRoom = rooms[bestRoomIdx];
    const pickedNote = targetNote;

    for (let step = 1; step <= 90; step++) {
      const cur = readPlayers(collectorRoom).get(collectorRoom.sessionId)!;
      const dx = pickedNote.x - cur.x;
      const dz = pickedNote.z - cur.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= NOTE_PICKUP_RADIUS - 0.8) break;
      collectorRoom.send('move', {
        seq: 100 + step,
        moveX: dx / dist,
        moveZ: dz / dist,
        sprint: true,
        jump: false,
        rotY: Math.atan2(dx, dz),
      });
      await new Promise((r) => setTimeout(r, 60));
    }
    collectorRoom.send('move', {
      seq: 300,
      moveX: 0,
      moveZ: 0,
      sprint: false,
      jump: false,
      rotY: 0,
    });
    await new Promise((r) => setTimeout(r, 120));

    // Collector collects note, then immediately attempts duplicate + another player tries too
    collectorRoom.send('collect_note', { noteId: pickedNote.id });
    collectorRoom.send('collect_note', { noteId: pickedNote.id });
    rooms[(bestRoomIdx + 1) % rooms.length].send('collect_note', { noteId: pickedNote.id });

    await waitUntil(
      () => (readPlayers(collectorRoom).get(collectorRoom.sessionId)?.noteCount ?? 0) === 1,
      4000,
      'authoritative note collection',
    );
    const collectorState = readPlayers(collectorRoom).get(collectorRoom.sessionId)!;
    assert.equal(collectorState.noteCount, 1, 'Duplicate collection must be prevented');
    assert.equal(collectorState.rank, 1, 'Collector should hold AIR 1');
    console.log(
      `[PASS] Valid note pickup succeeded once (score=${collectorState.noteScore}, rank=AIR ${collectorState.rank}); duplicate blocked.`,
    );

    // 7. Disconnect drop + reconnection + clean leave handling
    const dropIdx = CLIENT_COUNT - 1;
    const dropSdk = clients[dropIdx];
    const dropRoom = rooms[dropIdx];
    const dropSid = dropRoom.sessionId;
    const token = dropRoom.reconnectionToken;

    dropRoom.reconnection.enabled = false;
    await dropRoom.leave(false);
    await waitUntil(
      () => readPlayers(rooms[0]).get(dropSid)?.connected === false,
      4000,
      'server detects unconsented drop',
    );
    assert.equal(
      readPlayers(rooms[0]).size,
      CLIENT_COUNT,
      'Slot held during reconnect grace window',
    );

    const reconnectedRoom = await dropSdk.reconnect(token);
    reconnectedRoom.onMessage('welcome', () => {});
    reconnectedRoom.onMessage('match_started', () => {});
    reconnectedRoom.onMessage('note_collected', () => {});
    rooms[dropIdx] = reconnectedRoom;
    await waitUntil(
      () => readPlayers(rooms[0]).get(dropSid)?.connected === true,
      4000,
      'server restores connected=true on reconnect',
    );
    console.log('[PASS] Abrupt disconnect held slot and restored client via reconnectionToken.');

    await reconnectedRoom.leave(true);
    await waitUntil(
      () => !readPlayers(rooms[0]).has(dropSid) && readPlayers(rooms[0]).size === CLIENT_COUNT - 1,
      4000,
      'clean leave removes player',
    );
    console.log(`[PASS] Consented leave cleanly removed player (${CLIENT_COUNT - 1} remaining).`);

    // 8. Verify custom lobby rule explicitly permits starting with fewer players (minPlayers=2)
    const customSdk1 = new Client(WS_BASE);
    const customSdk2 = new Client(WS_BASE);
    const customRoom1 = await customSdk1.create('kota_match', {
      uid: 'custom-1',
      name: 'CustomHost',
      allowSmallLobby: true,
      minPlayers: 2,
    });
    customRoom1.onMessage('welcome', () => {});
    customRoom1.onMessage('match_started', () => {});
    const customRoom2 = await customSdk2.joinById(customRoom1.roomId, {
      uid: 'custom-2',
      name: 'CustomGuest',
    });
    customRoom2.onMessage('welcome', () => {});
    customRoom2.onMessage('match_started', () => {});
    await waitUntil(
      () => customRoom1.state.phase === 'countdown' || customRoom1.state.phase === 'active',
      4000,
      'custom small lobby starts countdown with 2 players',
    );
    console.log('[PASS] Custom lobby rule (minPlayers=2) triggered countdown with 2 players.');
    await Promise.allSettled([customRoom1.leave(true), customRoom2.leave(true)]);

    console.log('\nALL PHASE 3 MULTIPLAYER ACCEPTANCE CHECKS PASSED.\n');
  } finally {
    await Promise.allSettled(rooms.map((r) => r.leave(true)));
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Phase 3 multiplayer test failed:', err);
    process.exit(1);
  });
