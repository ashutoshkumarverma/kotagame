import assert from 'node:assert/strict';
import { Client, type Room } from '@colyseus/sdk';
import {
  HOSTEL_SPAWNS,
  NOTE_PICKUP_RADIUS,
  NOTE_RARITIES,
  NOTE_SPAWN_CONFIG,
  type NoteRarity,
} from '../packages/game-config/src/index.ts';
import type { NoteCollectionEvent } from '../packages/shared/src/index.ts';

const WS_BASE = process.env.TEST_WS_URL ?? 'ws://127.0.0.1:3000';

interface NoteView {
  id: string;
  rarity: NoteRarity;
  points: number;
  title: string;
  districtId: string;
  x: number;
  z: number;
  isFixed: boolean;
}

interface PlayerView {
  sessionId: string;
  name: string;
  x: number;
  z: number;
  noteCount: number;
  noteScore: number;
  normalNotes: number;
  rareNotes: number;
  goldenNotes: number;
  legendaryNotes: number;
  rank: number;
}

function readNotes(room: Room): Map<string, NoteView> {
  const out = new Map<string, NoteView>();
  const raw = room.state?.notes;
  if (raw && typeof raw.forEach === 'function') {
    raw.forEach((n: Record<string, unknown>, key: string) => {
      out.set(key, {
        id: String(n.id ?? key),
        rarity: String(n.rarity ?? 'normal') as NoteRarity,
        points: Number(n.points ?? 1),
        title: String(n.title ?? ''),
        districtId: String(n.districtId ?? ''),
        x: Number(n.x ?? 0),
        z: Number(n.z ?? 0),
        isFixed: Boolean(n.isFixed),
      });
    });
  }
  return out;
}

function readPlayers(room: Room): Map<string, PlayerView> {
  const out = new Map<string, PlayerView>();
  const raw = room.state?.players;
  if (raw && typeof raw.forEach === 'function') {
    raw.forEach((p: Record<string, unknown>, key: string) => {
      out.set(key, {
        sessionId: String(p.sessionId ?? key),
        name: String(p.name ?? ''),
        x: Number(p.x ?? 0),
        z: Number(p.z ?? 0),
        noteCount: Number(p.noteCount ?? 0),
        noteScore: Number(p.noteScore ?? 0),
        normalNotes: Number(p.normalNotes ?? 0),
        rareNotes: Number(p.rareNotes ?? 0),
        goldenNotes: Number(p.goldenNotes ?? 0),
        legendaryNotes: Number(p.legendaryNotes ?? 0),
        rank: Number(p.rank ?? 1),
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
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error(`Timed out waiting for: ${label}`);
}

async function walkRoomToPoint(
  room: Room,
  targetX: number,
  targetZ: number,
  seqStart: number,
): Promise<{ seq: number; dist: number }> {
  let seq = seqStart;
  let prevX = Infinity;
  let prevZ = Infinity;
  let stuckTicks = 0;
  let evadeTicks = 0;
  let evadeSign = 1;

  for (let step = 0; step < 320; step++) {
    const me = readPlayers(room).get(room.sessionId);
    if (!me) break;
    const dx = targetX - me.x;
    const dz = targetZ - me.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= NOTE_PICKUP_RADIUS - 1.0) {
      seq += 1;
      room.send('move', { seq, moveX: 0, moveZ: 0, sprint: false, jump: false, rotY: 0 });
      await new Promise((r) => setTimeout(r, 120));
      return { seq, dist };
    }

    const stepMoved = Math.hypot(me.x - prevX, me.z - prevZ);
    if (step > 2 && stepMoved < 0.08) {
      stuckTicks += 1;
      if (stuckTicks >= 4) {
        evadeTicks = 14;
        evadeSign = evadeSign * -1;
        stuckTicks = 0;
      }
    } else {
      stuckTicks = 0;
    }
    prevX = me.x;
    prevZ = me.z;

    let moveX = dx / dist;
    let moveZ = dz / dist;
    if (evadeTicks > 0) {
      evadeTicks -= 1;
      moveX = (-dz / dist) * evadeSign;
      moveZ = (dx / dist) * evadeSign;
    }

    seq += 1;
    room.send('move', {
      seq,
      moveX,
      moveZ,
      sprint: true,
      jump: false,
      rotY: Math.atan2(moveX, moveZ),
    });
    await new Promise((r) => setTimeout(r, 55));
  }

  seq += 1;
  room.send('move', { seq, moveX: 0, moveZ: 0, sprint: false, jump: false, rotY: 0 });
  await new Promise((r) => setTimeout(r, 120));
  const finalMe = readPlayers(room).get(room.sessionId);
  const finalDist = finalMe ? Math.hypot(targetX - finalMe.x, targetZ - finalMe.z) : Infinity;
  return { seq, dist: finalDist };
}

async function run(): Promise<void> {
  console.log('\n=== Kota: Maut Ka Khel — Phase 5 Notes Collection Verification ===');
  const activeRooms: Room[] = [];

  try {
    // 1. Verify randomized fixed + random spawns across two independent matches
    const sdkA1 = new Client(WS_BASE);
    const sdkA2 = new Client(WS_BASE);
    const roomA1 = await sdkA1.create('kota_match', {
      uid: 'p5-a1',
      name: 'RankerA1',
      allowSmallLobby: true,
      minPlayers: 2,
    });
    const roomA2 = await sdkA2.joinById(roomA1.roomId, { uid: 'p5-a2', name: 'RankerA2' });
    activeRooms.push(roomA1, roomA2);
    [roomA1, roomA2].forEach((r) => {
      r.onMessage('welcome', () => {});
      r.onMessage('match_started', () => {});
    });
    await waitUntil(() => roomA1.state.phase === 'active', 8000, 'Match A active');

    const sdkB1 = new Client(WS_BASE);
    const sdkB2 = new Client(WS_BASE);
    const roomB1 = await sdkB1.create('kota_match', {
      uid: 'p5-b1',
      name: 'RankerB1',
      allowSmallLobby: true,
      minPlayers: 2,
    });
    const roomB2 = await sdkB2.joinById(roomB1.roomId, { uid: 'p5-b2', name: 'RankerB2' });
    activeRooms.push(roomB1, roomB2);
    [roomB1, roomB2].forEach((r) => {
      r.onMessage('welcome', () => {});
      r.onMessage('match_started', () => {});
    });
    await waitUntil(() => roomB1.state.phase === 'active', 8000, 'Match B active');

    const notesA = Array.from(readNotes(roomA1).values());
    const notesB = Array.from(readNotes(roomB1).values());
    const fixedA = notesA.filter((n) => n.isFixed);
    const fixedB = notesB.filter((n) => n.isFixed);
    const randomA = notesA.filter((n) => !n.isFixed);

    assert.equal(fixedA.length, NOTE_SPAWN_CONFIG.fixedAnchorsPerMatch);
    assert.equal(randomA.length, 6 * NOTE_SPAWN_CONFIG.randomNotesPerDistrict);

    const sigA = fixedA
      .map((n) => `${n.title}@${n.x},${n.z}`)
      .sort()
      .join('|');
    const sigB = fixedB
      .map((n) => `${n.title}@${n.x},${n.z}`)
      .sort()
      .join('|');
    assert.notEqual(sigA, sigB, 'Fixed note spawns must randomize per match');

    // Verify high-rarity random notes respect distance difficulty from hostel spawns
    const highRarityRandom = randomA.filter((n) => n.rarity !== 'normal');
    for (const n of highRarityRandom) {
      let minHostel = Infinity;
      for (const h of HOSTEL_SPAWNS) {
        const d = Math.hypot(n.x - h.x, n.z - h.z);
        if (d < minHostel) minHostel = d;
      }
      assert.ok(
        minHostel >= 25,
        `High rarity note ${n.title} spawned too close to hostel (${minHostel.toFixed(1)}m)`,
      );
    }
    console.log(
      `[PASS] Per-match spawn randomization verified (${fixedA.length} fixed + ${randomA.length} random notes).`,
    );

    // 2. Simultaneous race condition + duplicate block + anti-tamper on a 4-player match
    const raceRooms: Room[] = [];
    const raceRejects = new Map<string, Array<{ code?: string }>>();
    const collectedEvents: NoteCollectionEvent[] = [];

    const hostSdk = new Client(WS_BASE);
    const hostRoom = await hostSdk.create('kota_match', {
      uid: 'p5-race-0',
      name: 'Racer0',
      allowSmallLobby: true,
      minPlayers: 4,
    });
    raceRooms.push(hostRoom);
    activeRooms.push(hostRoom);

    for (let i = 1; i < 4; i++) {
      const sdk = new Client(WS_BASE);
      const r = await sdk.joinById(hostRoom.roomId, {
        uid: `p5-race-${i}`,
        name: `Racer${i}`,
      });
      raceRooms.push(r);
      activeRooms.push(r);
    }

    raceRooms.forEach((r, idx) => {
      r.onMessage('welcome', () => {});
      r.onMessage('match_started', () => {});
      r.onMessage('note_collected', (evt: NoteCollectionEvent) => {
        if (idx === 0) collectedEvents.push(evt);
      });
      r.onMessage('action_rejected', (msg: { code?: string }) => {
        const arr = raceRejects.get(r.sessionId) ?? [];
        arr.push(msg);
        raceRejects.set(r.sessionId, arr);
      });
    });

    await waitUntil(() => hostRoom.state.phase === 'active', 8000, 'Race room active');

    // Find closest note across all racers and walk the 2 closest racers into pickup range simultaneously
    const racePlayers = readPlayers(hostRoom);
    const allRaceNotes = Array.from(readNotes(hostRoom).values());
    let sharedNote = allRaceNotes[0];
    let bestPairSum = Infinity;
    let firstRacerIdx = 0;
    let secondRacerIdx = 1;

    for (const n of allRaceNotes) {
      const dists = raceRooms.map((r, idx) => {
        const p = racePlayers.get(r.sessionId)!;
        return { idx, d: Math.hypot(n.x - p.x, n.z - p.z) };
      });
      dists.sort((a, b) => a.d - b.d);
      const sum = dists[0].d + dists[1].d;
      if (sum < bestPairSum) {
        bestPairSum = sum;
        sharedNote = n;
        firstRacerIdx = dists[0].idx;
        secondRacerIdx = dists[1].idx;
      }
    }

    await Promise.all([
      walkRoomToPoint(raceRooms[firstRacerIdx], sharedNote.x, sharedNote.z, 10),
      walkRoomToPoint(raceRooms[secondRacerIdx], sharedNote.x, sharedNote.z, 10),
    ]);

    // Fire simultaneous collect_note from all 4 players
    raceRooms.forEach((r) => r.send('collect_note', { noteId: sharedNote.id }));

    await waitUntil(
      () => collectedEvents.some((e) => e.noteId === sharedNote.id),
      4000,
      'shared note collected once',
    );
    await new Promise((r) => setTimeout(r, 250));

    const matchingEvents = collectedEvents.filter((e) => e.noteId === sharedNote.id);
    assert.equal(matchingEvents.length, 1, 'Only one player may collect a unique spawned note');
    const winnerSid = matchingEvents[0].collectorSessionId;
    const winnerRoom = raceRooms.find((r) => r.sessionId === winnerSid)!;

    // Confirm note disappeared for everyone
    for (const r of raceRooms) {
      assert.equal(
        readNotes(r).has(sharedNote.id),
        false,
        'Collected note must vanish from state for every player',
      );
    }

    // Attempt duplicate collection by winner + forbidden steal/transfer/score tampering
    winnerRoom.send('collect_note', { noteId: sharedNote.id });
    raceRooms[2].send('steal_note', { targetSessionId: winnerSid });
    raceRooms[2].send('transfer_note', { targetSessionId: winnerSid });
    raceRooms[2].send('update_score', { noteScore: 5000 });

    await waitUntil(
      () =>
        (raceRejects.get(winnerSid) ?? []).some((x) => x.code === 'NOTE_UNAVAILABLE') &&
        (raceRejects.get(raceRooms[2].sessionId) ?? []).filter(
          (x) => x.code === 'FORBIDDEN_MUTATION',
        ).length >= 3,
      4000,
      'duplicate & anti-steal rejections',
    );

    const pWinner = readPlayers(hostRoom).get(winnerSid)!;
    assert.equal(pWinner.noteCount, 1);
    assert.equal(pWinner.noteScore, NOTE_RARITIES[sharedNote.rarity].points);
    assert.equal(pWinner.rank, 1);
    console.log(
      `[PASS] Simultaneous race resolved cleanly: 1 winner (${pWinner.name}), 0 duplicates, steal/transfer/tamper blocked.`,
    );

    // 3. Second player collects two notes -> verify leaderboard rank updates
    const runnerRoom = raceRooms.find((r) => r.sessionId !== winnerSid)!;
    for (let k = 0; k < 2; k++) {
      const rp = readPlayers(runnerRoom).get(runnerRoom.sessionId)!;
      const available = Array.from(readNotes(runnerRoom).values());
      available.sort(
        (a, b) => Math.hypot(a.x - rp.x, a.z - rp.z) - Math.hypot(b.x - rp.x, b.z - rp.z),
      );
      const nextNote = available[0];
      await walkRoomToPoint(runnerRoom, nextNote.x, nextNote.z, 200 + k * 200);
      runnerRoom.send('collect_note', { noteId: nextNote.id });
      await waitUntil(
        () => !readNotes(runnerRoom).has(nextNote.id),
        4000,
        `runner collected note ${k + 1}`,
      );
    }

    await waitUntil(
      () => {
        const players = readPlayers(hostRoom);
        const runner = players.get(runnerRoom.sessionId);
        const first = players.get(winnerSid);
        return Boolean(
          runner &&
          first &&
          runner.noteCount === 2 &&
          (runner.noteScore > first.noteScore
            ? runner.rank === 1 && first.rank === 2
            : runner.rank >= 1),
        );
      },
      4000,
      'leaderboard rank recalculated after second player collections',
    );
    console.log('[PASS] Live leaderboard rankings recalculated accurately across clients.');
    console.log('\nALL PHASE 5 NOTES COLLECTION CHECKS PASSED.\n');
  } finally {
    await Promise.allSettled(activeRooms.map((r) => r.leave(true)));
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Phase 5 verification failed:', err);
    process.exit(1);
  });
