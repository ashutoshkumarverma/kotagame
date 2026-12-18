import { Room, type Client } from 'colyseus';
import {
  FIXED_NOTE_ANCHORS,
  HOSTEL_SPAWNS,
  KOTA_DISTRICTS,
  LOBBY_COUNTDOWN_SECONDS,
  MATCH_DURATION_SECONDS,
  MAX_PLAYERS_PER_MATCH,
  NOTE_PICKUP_RADIUS,
  NOTE_RARITIES,
  NOTE_SPAWN_CONFIG,
  PLAYER_SPEEDS,
  RECONNECT_GRACE_SECONDS,
  SURVIVAL_RATES,
  TARGET_MIN_PLAYERS,
  WORLD_BENCHES,
  WORLD_HALF_EXTENT,
  getSolidObstacleBoxes,
  isPointInsideObstacle,
  type NoteRarity,
} from '../../../../packages/game-config/src/index.ts';
import {
  createLogger,
  type MatchListingInfo,
  type MatchPhase,
  type NoteCollectionEvent,
} from '../../../../packages/shared/src/index.ts';
import {
  KotaMatchState,
  PlayerSchema,
  StudyNoteSchema,
  type KotaMatchStateInstance,
  type PlayerSchemaInstance,
} from '../schema/KotaMatchState.ts';

const log = createLogger('kota-match-room');
const SOLID_OBSTACLES = getSolidObstacleBoxes();

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

interface QueuedMoveInput {
  seq: number;
  moveX: number;
  moveZ: number;
  sprint: boolean;
  jumpRequested: boolean;
  rotY: number;
}

interface RateCounter {
  windowStartMs: number;
  count: number;
}

interface RoomCreateOptions {
  minPlayers?: number;
  allowSmallLobby?: boolean;
  matchDurationSeconds?: number;
}

interface PlayerJoinOptions {
  uid?: string;
  name?: string;
  gender?: string;
  skinColor?: string;
  shirtColor?: string;
  hairColor?: string;
  backpackColor?: string;
}

const PROCEDURAL_NOTE_TITLES: Record<NoteRarity, string[]> = {
  normal: [
    'HCV Kinematics Sheet',
    'Mole Concept DPP #4',
    'Quadratic Shortcut Page',
    'Electrochemistry Summary',
    'Trigonometry Formula Strip',
  ],
  rare: [
    'Irodov Solved Problem Set',
    'Organic Named Reactions Pack',
    'Reso Ranker Module Ch. 3',
    'Conic Sections Cheat Sheet',
  ],
  golden: [
    'AIR Top-10 Mock Key',
    'Inorganic Exception Compendium',
    'Rotational Dynamics Golden Notes',
  ],
  legendary: ['Kota Secret Vault Master Notes', 'Sealed Olympiad Problem Vault'],
};

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function sanitizePlayerName(raw: unknown, fallbackIndex: number): string {
  if (typeof raw !== 'string') {
    return `Student-${fallbackIndex}`;
  }
  const cleaned = raw
    .replace(/[^a-zA-Z0-9 _.-]/g, '')
    .trim()
    .slice(0, 20);
  return cleaned.length >= 2 ? cleaned : `Student-${fallbackIndex}`;
}

function pickWeightedRarity(): NoteRarity {
  const roll = Math.random() * 100;
  let cumulative = 0;
  const order: NoteRarity[] = ['normal', 'rare', 'golden', 'legendary'];
  for (const rarity of order) {
    cumulative += NOTE_RARITIES[rarity].spawnWeight;
    if (roll <= cumulative) {
      return rarity;
    }
  }
  return 'normal';
}

export class KotaMatchRoom extends Room {
  declare state: KotaMatchStateInstance;
  override maxClients = MAX_PLAYERS_PER_MATCH;

  private configuredDurationSeconds = MATCH_DURATION_SECONDS;
  private spawnSequence = 0;
  private noteSequence = 0;
  private metadataSyncAccum = 0;
  private landTimers = new Map<string, number>();
  private latestInputs = new Map<string, QueuedMoveInput>();
  private rateBuckets = new Map<string, Map<string, RateCounter>>();

  onCreate(options?: RoomCreateOptions): void {
    const allowSmallLobby = Boolean(options?.allowSmallLobby);
    const requestedMin = Number(options?.minPlayers);
    const minPlayers = allowSmallLobby
      ? Math.max(
          1,
          Math.min(
            MAX_PLAYERS_PER_MATCH,
            Number.isFinite(requestedMin) ? Math.floor(requestedMin) : 2,
          ),
        )
      : TARGET_MIN_PLAYERS;

    const requestedDuration = Number(options?.matchDurationSeconds);
    this.configuredDurationSeconds =
      allowSmallLobby && Number.isFinite(requestedDuration)
        ? Math.max(60, Math.min(MATCH_DURATION_SECONDS, Math.floor(requestedDuration)))
        : MATCH_DURATION_SECONDS;

    const matchState = new KotaMatchState();
    matchState.matchId = `KOTA-${this.roomId.toUpperCase()}`;
    matchState.phase = 'waiting';
    matchState.minPlayers = minPlayers;
    matchState.maxPlayers = MAX_PLAYERS_PER_MATCH;
    matchState.countdownRemaining = 0;
    matchState.matchTimeRemaining = this.configuredDurationSeconds;
    matchState.totalNotesRemaining = 0;
    matchState.allowSmallLobby = allowSmallLobby;
    this.setState(matchState);

    this.registerMessageHandlers();
    this.setSimulationInterval((deltaMs) => this.simulationTick(deltaMs), 50);
    this.syncRoomMetadata();

    log.info('KotaMatchRoom created', {
      roomId: this.roomId,
      matchId: matchState.matchId,
      minPlayers,
      allowSmallLobby,
      durationSeconds: this.configuredDurationSeconds,
    });
  }

  onAuth(_client: Client, _options: PlayerJoinOptions): boolean {
    if (this.state.phase === 'finished') {
      throw new Error('Match has already finished');
    }
    return true;
  }

  onJoin(client: Client, options?: PlayerJoinOptions): void {
    const hostel = this.pickBalancedHostel();
    const spawnPos = this.computeHostelSpawnPosition(hostel.x, hostel.z);

    const player = new PlayerSchema();
    player.sessionId = client.sessionId;
    player.uid =
      typeof options?.uid === 'string' && options.uid.trim().length > 0
        ? options.uid.trim().slice(0, 64)
        : client.sessionId;
    player.name = sanitizePlayerName(options?.name, this.state.players.size + 1);
    player.gender = options?.gender === 'female' ? 'female' : 'male';
    player.skinColor = sanitizeHexColor(options?.skinColor, '#D49E7A');
    player.shirtColor = sanitizeHexColor(options?.shirtColor, hostel.uniformColor);
    player.hairColor = sanitizeHexColor(options?.hairColor, '#1F1B18');
    player.backpackColor = sanitizeHexColor(options?.backpackColor, '#1E293B');
    player.hostelId = hostel.id;
    player.hostelName = hostel.name;
    player.x = spawnPos.x;
    player.y = 0;
    player.z = spawnPos.z;
    player.rotY = Math.PI;
    player.vy = 0;
    player.isMoving = false;
    player.isSprinting = false;
    player.isGrounded = true;
    player.animState = 'idle';
    player.health = SURVIVAL_RATES.maxHealth;
    player.hunger = SURVIVAL_RATES.maxHunger;
    player.stamina = SURVIVAL_RATES.maxStamina;
    player.vehicleId = '';
    player.vehicleType = 'none';
    player.interactionState = 'none';
    player.interactingPropId = '';
    player.alive = true;
    player.connected = true;
    player.joinedAt = Date.now();

    this.state.players.set(client.sessionId, player);
    this.recalculateRanks();
    this.evaluateLobbyTransition();
    this.syncRoomMetadata();

    client.send('welcome', {
      sessionId: client.sessionId,
      matchId: this.state.matchId,
      hostelId: hostel.id,
      hostelName: hostel.name,
      spawn: spawnPos,
    });

    log.info('Player joined match', {
      roomId: this.roomId,
      sessionId: client.sessionId,
      hostelId: hostel.id,
      playerCount: this.state.players.size,
      phase: this.state.phase,
    });
  }

  onDrop(client: Client, code?: number): void {
    const player = this.state.players.get(client.sessionId);
    if (player) {
      player.connected = false;
      player.isMoving = false;
      player.isSprinting = false;
    }
    this.latestInputs.delete(client.sessionId);
    this.syncRoomMetadata();

    log.info('Player dropped connection, holding slot for reconnect', {
      roomId: this.roomId,
      sessionId: client.sessionId,
      code: code ?? 0,
      graceSeconds: RECONNECT_GRACE_SECONDS,
    });

    this.allowReconnection(client, RECONNECT_GRACE_SECONDS);
  }

  onReconnect(client: Client): void {
    const player = this.state.players.get(client.sessionId);
    if (player) {
      player.connected = true;
    }
    this.syncRoomMetadata();
    log.info('Player reconnected to match', {
      roomId: this.roomId,
      sessionId: client.sessionId,
    });
  }

  onLeave(client: Client, code?: number): void {
    this.state.players.delete(client.sessionId);
    this.latestInputs.delete(client.sessionId);
    this.landTimers.delete(client.sessionId);
    this.rateBuckets.delete(client.sessionId);

    this.recalculateRanks();
    this.evaluateLobbyTransition();
    this.syncRoomMetadata();

    log.info('Player left match', {
      roomId: this.roomId,
      sessionId: client.sessionId,
      code: code ?? 0,
      remainingPlayers: this.state.players.size,
      phase: this.state.phase,
    });
  }

  onDispose(): void {
    this.latestInputs.clear();
    this.landTimers.clear();
    this.rateBuckets.clear();
    log.info('KotaMatchRoom disposed', { roomId: this.roomId });
  }

  private registerMessageHandlers(): void {
    this.onMessage('move', (client, payload: Record<string, unknown>) => {
      if (!this.allowAction(client.sessionId, 'move', 45)) {
        return;
      }
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.alive || this.state.phase === 'finished') {
        return;
      }

      const rawMoveX = Number(payload?.moveX);
      const rawMoveZ = Number(payload?.moveZ);
      const rawRotY = Number(payload?.rotY);
      const rawSeq = Number(payload?.seq);

      if (!Number.isFinite(rawMoveX) || !Number.isFinite(rawMoveZ) || !Number.isFinite(rawRotY)) {
        return;
      }

      let moveX = rawMoveX;
      let moveZ = rawMoveZ;
      const mag = Math.hypot(moveX, moveZ);
      if (mag > 1) {
        moveX /= mag;
        moveZ /= mag;
      }

      const prev = this.latestInputs.get(client.sessionId);
      this.latestInputs.set(client.sessionId, {
        seq: Number.isFinite(rawSeq) ? Math.max(0, Math.floor(rawSeq)) : 0,
        moveX,
        moveZ,
        sprint: Boolean(payload?.sprint),
        jumpRequested: Boolean(payload?.jump) || Boolean(prev?.jumpRequested),
        rotY: rawRotY,
      });
    });

    this.onMessage('collect_note', (client, payload: Record<string, unknown>) => {
      if (!this.allowAction(client.sessionId, 'collect_note', 8)) {
        client.send('action_rejected', {
          code: 'RATE_LIMITED',
          reason: 'Collecting too quickly — slow down.',
        });
        return;
      }

      const player = this.state.players.get(client.sessionId);
      if (!player || !player.alive) {
        return;
      }
      if (this.state.phase !== 'active') {
        client.send('action_rejected', {
          code: 'MATCH_NOT_ACTIVE',
          reason: 'Notes can only be collected once the match starts.',
        });
        return;
      }

      const noteId = typeof payload?.noteId === 'string' ? payload.noteId : '';
      if (!noteId) {
        return;
      }

      const note = this.state.notes.get(noteId);
      if (!note) {
        client.send('action_rejected', {
          code: 'NOTE_UNAVAILABLE',
          reason: 'This study note was already collected.',
        });
        return;
      }

      const distXZ = Math.hypot(player.x - note.x, player.z - note.z);
      const distY = Math.abs(player.y - note.y);
      if (distXZ > NOTE_PICKUP_RADIUS + 0.9 || distY > 3.2) {
        log.warn('Rejected out-of-range note collection attempt', {
          roomId: this.roomId,
          sessionId: client.sessionId,
          noteId,
          distXZ: Number(distXZ.toFixed(2)),
        });
        client.send('action_rejected', {
          code: 'OUT_OF_RANGE',
          reason: 'Move closer to collect that study note.',
        });
        return;
      }

      // Delete note atomically before updating inventory to prevent duplicate collection
      const collectedRarity = note.rarity as NoteRarity;
      const collectedPoints = note.points;
      const collectedTitle = note.title;
      const wasFixed = note.isFixed;
      const noteX = note.x;
      const noteY = note.y;
      const noteZ = note.z;
      const noteDistrict = note.districtId;
      const collectedAt = Date.now();

      this.state.notes.delete(noteId);
      this.state.totalNotesRemaining = this.state.notes.size;

      player.noteCount += 1;
      player.noteScore += collectedPoints;
      player.lastCollectedAt = collectedAt;
      if (collectedRarity === 'normal') player.normalNotes += 1;
      else if (collectedRarity === 'rare') player.rareNotes += 1;
      else if (collectedRarity === 'golden') player.goldenNotes += 1;
      else if (collectedRarity === 'legendary') player.legendaryNotes += 1;

      this.recalculateRanks();

      const collectionEvent: NoteCollectionEvent = {
        noteId,
        collectorSessionId: client.sessionId,
        collectorName: player.name,
        title: collectedTitle,
        rarity: collectedRarity,
        points: collectedPoints,
        districtId: noteDistrict,
        isFixed: wasFixed,
        newRank: player.rank,
        newNoteCount: player.noteCount,
        newNoteScore: player.noteScore,
        x: noteX,
        y: noteY,
        z: noteZ,
        collectedAt,
      };
      this.broadcast('note_collected', collectionEvent);

      // Schedule fresh respawn so 30-50 players retain active map competition
      const respawnDelayMs = wasFixed
        ? NOTE_SPAWN_CONFIG.fixedRespawnMs
        : NOTE_SPAWN_CONFIG.randomRespawnMs;
      this.clock.setTimeout(() => {
        if (this.state.phase !== 'active') return;
        if (wasFixed) {
          this.spawnFixedNote(collectedTitle, collectedRarity, noteDistrict, noteX, noteZ);
        } else {
          this.spawnRandomDistrictNote(noteDistrict);
        }
      }, respawnDelayMs);
    });

    this.onMessage('interact', (client) => {
      if (!this.allowAction(client.sessionId, 'interact', 6)) {
        return;
      }
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.alive || this.state.phase === 'finished') {
        return;
      }

      if (player.interactionState === 'sitting') {
        player.interactionState = 'none';
        player.interactingPropId = '';
        player.animState = 'idle';
        return;
      }

      let nearestBench = null;
      let nearestDist = Infinity;
      for (const bench of WORLD_BENCHES) {
        const d = Math.hypot(player.x - bench.x, player.z - bench.z);
        if (d <= 3.4 && d < nearestDist) {
          nearestDist = d;
          nearestBench = bench;
        }
      }

      if (!nearestBench) {
        client.send('action_rejected', {
          code: 'NO_INTERACTABLE',
          reason: 'No bench or interactable prop nearby.',
        });
        return;
      }

      player.x = nearestBench.x;
      player.z = nearestBench.z;
      player.rotY = nearestBench.heading;
      player.isMoving = false;
      player.isSprinting = false;
      player.interactionState = 'sitting';
      player.interactingPropId = nearestBench.id;
      player.animState = 'sit';
    });

    this.onMessage('social_emote', (client, payload: Record<string, unknown>) => {
      if (!this.allowAction(client.sessionId, 'social_emote', 6)) {
        return;
      }
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.alive) return;
      const emote = payload?.emote;
      if (emote === 'wave' || emote === 'dance' || emote === 'none') {
        player.interactionState = emote === 'none' ? 'none' : emote;
      }
    });

    const forbiddenNoteEvents = [
      'steal_note',
      'transfer_note',
      'drop_note',
      'update_score',
      'set_inventory',
    ];
    for (const evt of forbiddenNoteEvents) {
      this.onMessage(evt, (client) => {
        log.warn('Blocked forbidden note rule violation', {
          roomId: this.roomId,
          sessionId: client.sessionId,
          type: evt,
        });
        client.send('action_rejected', {
          code: 'FORBIDDEN_MUTATION',
          reason: 'Stealing, transferring, or client-side note changes are strictly disabled.',
        });
      });
    }

    this.onMessage('*', (client, type) => {
      log.warn('Blocked unknown or unauthorized client message', {
        roomId: this.roomId,
        sessionId: client.sessionId,
        type: String(type),
      });
      client.send('action_rejected', {
        code: 'FORBIDDEN_MUTATION',
        reason: 'Server-authoritative gameplay ignores client score or state overrides.',
      });
    });
  }

  private allowAction(sessionId: string, action: string, maxPerSecond: number): boolean {
    const now = Date.now();
    let perAction = this.rateBuckets.get(sessionId);
    if (!perAction) {
      perAction = new Map<string, RateCounter>();
      this.rateBuckets.set(sessionId, perAction);
    }
    let counter = perAction.get(action);
    if (!counter || now - counter.windowStartMs >= 1000) {
      counter = { windowStartMs: now, count: 1 };
      perAction.set(action, counter);
      return true;
    }
    counter.count += 1;
    if (counter.count > maxPerSecond) {
      if (counter.count === maxPerSecond + 1) {
        log.warn('Client rate limit triggered', {
          roomId: this.roomId,
          sessionId,
          action,
          limit: maxPerSecond,
        });
      }
      return false;
    }
    return true;
  }

  private pickBalancedHostel() {
    const counts = new Map<string, number>();
    for (const h of HOSTEL_SPAWNS) {
      counts.set(h.id, 0);
    }
    this.state.players.forEach((p) => {
      counts.set(p.hostelId, (counts.get(p.hostelId) ?? 0) + 1);
    });

    let minCount = Infinity;
    for (const c of counts.values()) {
      if (c < minCount) minCount = c;
    }
    const candidates = HOSTEL_SPAWNS.filter((h) => (counts.get(h.id) ?? 0) === minCount);
    const chosen = candidates[this.spawnSequence % candidates.length];
    this.spawnSequence += 1;
    return chosen;
  }

  private computeHostelSpawnPosition(centerX: number, centerZ: number): { x: number; z: number } {
    for (let attempt = 0; attempt < 12; attempt++) {
      const idx = this.spawnSequence + attempt;
      const angle = (idx * 2.399963) % (Math.PI * 2);
      const radius = 3.2 + (idx % 5) * 0.9;
      const x = Number((centerX + Math.cos(angle) * radius).toFixed(2));
      const z = Number((centerZ + Math.sin(angle) * radius).toFixed(2));
      if (!isPointInsideObstacle(x, z, 1.0)) {
        return { x, z };
      }
    }
    return { x: centerX, z: centerZ };
  }

  private evaluateLobbyTransition(): void {
    const playerCount = this.state.players.size;
    if (this.state.phase === 'waiting' && playerCount >= this.state.minPlayers) {
      this.state.phase = 'countdown';
      this.state.countdownRemaining = LOBBY_COUNTDOWN_SECONDS;
      log.info('Match countdown started', {
        roomId: this.roomId,
        playerCount,
        minPlayers: this.state.minPlayers,
      });
    } else if (this.state.phase === 'countdown' && playerCount < this.state.minPlayers) {
      this.state.phase = 'waiting';
      this.state.countdownRemaining = 0;
      log.info('Match countdown aborted — waiting for minimum players', {
        roomId: this.roomId,
        playerCount,
        minPlayers: this.state.minPlayers,
      });
    }
  }

  private beginActiveMatch(): void {
    this.state.phase = 'active';
    this.state.countdownRemaining = 0;
    this.state.matchTimeRemaining = this.configuredDurationSeconds;
    this.state.winnerName = '';
    this.state.winnerScore = 0;

    this.state.players.forEach((p) => {
      p.health = SURVIVAL_RATES.maxHealth;
      p.hunger = SURVIVAL_RATES.maxHunger;
      p.stamina = SURVIVAL_RATES.maxStamina;
      p.alive = true;
      p.noteCount = 0;
      p.noteScore = 0;
      p.normalNotes = 0;
      p.rareNotes = 0;
      p.goldenNotes = 0;
      p.legendaryNotes = 0;
      p.lastCollectedAt = 0;
    });

    this.seedMatchNotes();
    this.recalculateRanks();
    this.syncRoomMetadata();

    this.broadcast('match_started', {
      matchId: this.state.matchId,
      durationSeconds: this.state.matchTimeRemaining,
      playerCount: this.state.players.size,
      totalNotes: this.state.notes.size,
    });

    log.info('Kota match is now ACTIVE', {
      roomId: this.roomId,
      playerCount: this.state.players.size,
      notesSeeded: this.state.notes.size,
      durationSeconds: this.state.matchTimeRemaining,
    });
  }

  private seedMatchNotes(): void {
    this.state.notes.clear();

    // Shuffle fixed anchors each match and pick a randomized subset while covering all districts
    const shuffled = [...FIXED_NOTE_ANCHORS];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;
    }

    const selected = new Map<string, (typeof FIXED_NOTE_ANCHORS)[number]>();
    for (const district of KOTA_DISTRICTS) {
      const matchAnchor = shuffled.find((a) => a.districtId === district.id && !selected.has(a.id));
      if (matchAnchor) {
        selected.set(matchAnchor.id, matchAnchor);
      }
    }
    for (const anchor of shuffled) {
      if (selected.size >= NOTE_SPAWN_CONFIG.fixedAnchorsPerMatch) break;
      if (!selected.has(anchor.id)) {
        selected.set(anchor.id, anchor);
      }
    }

    selected.forEach((anchor) => {
      this.spawnFixedNote(anchor.title, anchor.rarity, anchor.districtId, anchor.x, anchor.z);
    });

    for (const district of KOTA_DISTRICTS) {
      for (let i = 0; i < NOTE_SPAWN_CONFIG.randomNotesPerDistrict; i++) {
        this.spawnRandomDistrictNote(district.id);
      }
    }
    this.state.totalNotesRemaining = this.state.notes.size;
  }

  private spawnFixedNote(
    title: string,
    rarity: NoteRarity,
    districtId: string,
    x: number,
    z: number,
  ): void {
    this.noteSequence += 1;
    const id = `fixed-${this.noteSequence}`;
    const note = new StudyNoteSchema();
    note.id = id;
    note.title = title;
    note.rarity = rarity;
    note.points = NOTE_RARITIES[rarity].points;
    note.districtId = districtId;
    note.x = x;
    note.y = 0.85;
    note.z = z;
    note.isFixed = true;
    note.spawnedAt = Date.now();
    this.state.notes.set(id, note);
    this.state.totalNotesRemaining = this.state.notes.size;
  }

  private spawnRandomDistrictNote(districtId: string): void {
    const district = KOTA_DISTRICTS.find((d) => d.id === districtId) ?? KOTA_DISTRICTS[2];
    const rarity = pickWeightedRarity();
    const titles = PROCEDURAL_NOTE_TITLES[rarity];
    const title = titles[this.noteSequence % titles.length];

    const isHighRarity = rarity === 'rare' || rarity === 'golden' || rarity === 'legendary';
    const minHostelDist =
      rarity === 'legendary'
        ? NOTE_SPAWN_CONFIG.minDistanceFromHostelForHighRarity + 20
        : isHighRarity
          ? NOTE_SPAWN_CONFIG.minDistanceFromHostelForHighRarity
          : 12;

    let x = (district.minX + district.maxX) / 2;
    let z = (district.minZ + district.maxZ) / 2;
    let bestScore = -1;

    for (let attempt = 0; attempt < 28; attempt++) {
      const candidateX =
        district.minX + 10 + Math.random() * Math.max(10, district.maxX - district.minX - 20);
      const candidateZ =
        district.minZ + 10 + Math.random() * Math.max(10, district.maxZ - district.minZ - 20);
      if (isPointInsideObstacle(candidateX, candidateZ, 2.2)) {
        continue;
      }
      let nearestHostel = Infinity;
      for (const h of HOSTEL_SPAWNS) {
        const d = Math.hypot(candidateX - h.x, candidateZ - h.z);
        if (d < nearestHostel) nearestHostel = d;
      }
      if (nearestHostel >= minHostelDist) {
        x = Number(candidateX.toFixed(2));
        z = Number(candidateZ.toFixed(2));
        break;
      }
      if (nearestHostel > bestScore) {
        bestScore = nearestHostel;
        x = Number(candidateX.toFixed(2));
        z = Number(candidateZ.toFixed(2));
      }
    }

    this.noteSequence += 1;
    const id = `note-${this.noteSequence}`;
    const note = new StudyNoteSchema();
    note.id = id;
    note.title = title;
    note.rarity = rarity;
    note.points = NOTE_RARITIES[rarity].points;
    note.districtId = district.id;
    note.x = x;
    note.y = 0.85;
    note.z = z;
    note.isFixed = false;
    note.spawnedAt = Date.now();
    this.state.notes.set(id, note);
    this.state.totalNotesRemaining = this.state.notes.size;
  }

  private finishMatch(): void {
    if (this.state.phase === 'finished') return;
    this.state.phase = 'finished';
    this.state.matchTimeRemaining = 0;
    this.recalculateRanks();

    const standings: Array<{
      rank: number;
      sessionId: string;
      name: string;
      hostelName: string;
      noteCount: number;
      noteScore: number;
      normalNotes: number;
      rareNotes: number;
      goldenNotes: number;
      legendaryNotes: number;
      alive: boolean;
    }> = [];

    this.state.players.forEach((p) => {
      standings.push({
        rank: p.rank,
        sessionId: p.sessionId,
        name: p.name,
        hostelName: p.hostelName,
        noteCount: p.noteCount,
        noteScore: p.noteScore,
        normalNotes: p.normalNotes,
        rareNotes: p.rareNotes,
        goldenNotes: p.goldenNotes,
        legendaryNotes: p.legendaryNotes,
        alive: p.alive,
      });
    });
    standings.sort((a, b) => a.rank - b.rank);

    const winner = standings[0];
    if (winner) {
      this.state.winnerName = winner.name;
      this.state.winnerScore = winner.noteScore;
    }

    void this.lock();
    this.syncRoomMetadata();
    this.broadcast('match_ended', {
      matchId: this.state.matchId,
      winnerName: this.state.winnerName,
      winnerScore: this.state.winnerScore,
      standings: standings.slice(0, 15),
    });

    log.info('Match finished', {
      roomId: this.roomId,
      winnerName: this.state.winnerName,
      winnerScore: this.state.winnerScore,
      playerCount: standings.length,
    });

    this.clock.setTimeout(() => {
      void this.disconnect();
    }, 20_000);
  }

  private simulationTick(deltaMs: number): void {
    const dt = Math.min(0.1, Math.max(0.001, deltaMs / 1000));

    if (this.state.phase === 'countdown') {
      this.state.countdownRemaining = Math.max(0, this.state.countdownRemaining - dt);
      if (this.state.countdownRemaining <= 0) {
        this.beginActiveMatch();
      }
    } else if (this.state.phase === 'active') {
      this.state.matchTimeRemaining = Math.max(0, this.state.matchTimeRemaining - dt);
      if (this.state.matchTimeRemaining <= 0) {
        this.finishMatch();
        return;
      }
    }

    if (this.state.phase !== 'finished') {
      this.state.players.forEach((player, sessionId) => {
        this.stepPlayer(player, sessionId, dt);
      });
    }

    this.metadataSyncAccum += dt;
    if (this.metadataSyncAccum >= 1.0) {
      this.metadataSyncAccum = 0;
      this.syncRoomMetadata();
    }
  }

  private stepPlayer(player: PlayerSchemaInstance, sessionId: string, dt: number): void {
    if (!player.alive) {
      player.isMoving = false;
      player.isSprinting = false;
      return;
    }

    // Active survival metabolism
    if (this.state.phase === 'active') {
      player.hunger = Math.max(0, player.hunger - SURVIVAL_RATES.hungerDrainPerSecond * dt);
      if (player.hunger <= 0) {
        player.health = Math.max(0, player.health - SURVIVAL_RATES.starvationDamagePerSecond * dt);
        if (player.health <= 0) {
          player.alive = false;
          player.isMoving = false;
          player.isSprinting = false;
          player.interactionState = 'spectator';
          player.animState = 'sit';
          this.broadcast('player_eliminated', {
            sessionId,
            name: player.name,
            reason: 'Exhaustion & hunger',
          });
          return;
        }
      }
    }

    const input = this.latestInputs.get(sessionId);
    const moveMag = input ? Math.hypot(input.moveX, input.moveZ) : 0;
    const hasMove = moveMag > 0.05;

    if (player.interactionState === 'sitting') {
      if (input && (hasMove || input.jumpRequested)) {
        player.interactionState = 'none';
        player.interactingPropId = '';
      } else {
        player.stamina = Math.min(
          SURVIVAL_RATES.maxStamina,
          player.stamina + SURVIVAL_RATES.staminaRegenIdlePerSecond * 1.8 * dt,
        );
        player.animState = 'sit';
        player.isMoving = false;
        player.isSprinting = false;
        if (input) player.lastAckSeq = input.seq;
        return;
      }
    }

    let isSprinting = false;
    if (input) {
      player.lastAckSeq = input.seq;
      player.rotY = input.rotY;
      isSprinting = hasMove && input.sprint && player.stamina > 2;
    }

    // Stamina drain / regeneration
    if (isSprinting) {
      player.stamina = Math.max(
        0,
        player.stamina - SURVIVAL_RATES.sprintStaminaDrainPerSecond * dt,
      );
    } else if (hasMove) {
      player.stamina = Math.min(
        SURVIVAL_RATES.maxStamina,
        player.stamina + SURVIVAL_RATES.staminaRegenWalkPerSecond * dt,
      );
    } else {
      player.stamina = Math.min(
        SURVIVAL_RATES.maxStamina,
        player.stamina + SURVIVAL_RATES.staminaRegenIdlePerSecond * dt,
      );
    }

    // Horizontal motion + AABB solid obstacle resolution
    if (input && hasMove) {
      if (player.interactionState === 'wave' || player.interactionState === 'dance') {
        player.interactionState = 'none';
      }
      const speed = isSprinting ? PLAYER_SPEEDS.run : PLAYER_SPEEDS.walk;
      const scale = Math.min(1, moveMag);
      player.x += input.moveX * speed * scale * dt;
      player.z += input.moveZ * speed * scale * dt;
    }

    // Jump & gravity
    const wasGrounded = player.isGrounded;
    if (
      input?.jumpRequested &&
      player.isGrounded &&
      player.stamina >= SURVIVAL_RATES.jumpStaminaCost
    ) {
      player.vy = PLAYER_SPEEDS.jumpVelocity;
      player.isGrounded = false;
      player.stamina = Math.max(0, player.stamina - SURVIVAL_RATES.jumpStaminaCost);
    }
    if (input) {
      input.jumpRequested = false;
    }

    player.vy -= PLAYER_SPEEDS.gravity * dt;
    player.y += player.vy * dt;
    if (player.y <= 0) {
      player.y = 0;
      player.vy = 0;
      player.isGrounded = true;
    } else {
      player.isGrounded = false;
    }

    // World bounds & obstacle AABB clamping
    const maxCoord = WORLD_HALF_EXTENT - 2;
    player.x = Math.max(-maxCoord, Math.min(maxCoord, player.x));
    player.z = Math.max(-maxCoord, Math.min(maxCoord, player.z));
    this.resolveObstacles(player);

    player.isMoving = hasMove;
    player.isSprinting = isSprinting;

    let landTimer = this.landTimers.get(sessionId) ?? 0;
    if (!wasGrounded && player.isGrounded) {
      landTimer = 0.22;
    } else if (landTimer > 0) {
      landTimer = Math.max(0, landTimer - dt);
    }
    this.landTimers.set(sessionId, landTimer);

    if (!player.isGrounded) {
      player.animState = 'jump';
    } else if (landTimer > 0) {
      player.animState = 'land';
    } else if (isSprinting) {
      player.animState = 'run';
    } else if (hasMove) {
      player.animState = 'walk';
    } else {
      player.animState = 'idle';
    }
  }

  private resolveObstacles(player: PlayerSchemaInstance): void {
    const r = PLAYER_SPEEDS.playerRadius;
    for (const box of SOLID_OBSTACLES) {
      const halfW = box.width / 2 + r;
      const halfD = box.depth / 2 + r;
      const dx = player.x - box.x;
      const dz = player.z - box.z;
      if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
        const overlapX = halfW - Math.abs(dx);
        const overlapZ = halfD - Math.abs(dz);
        if (overlapX < overlapZ) {
          player.x += dx >= 0 ? overlapX : -overlapX;
        } else {
          player.z += dz >= 0 ? overlapZ : -overlapZ;
        }
      }
    }
  }

  private recalculateRanks(): void {
    const list: PlayerSchemaInstance[] = [];
    this.state.players.forEach((p) => list.push(p));
    list.sort((a, b) => {
      if (b.noteScore !== a.noteScore) return b.noteScore - a.noteScore;
      if (b.noteCount !== a.noteCount) return b.noteCount - a.noteCount;
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      return a.joinedAt - b.joinedAt;
    });
    list.forEach((p, idx) => {
      p.rank = idx + 1;
    });
  }

  private syncRoomMetadata(): void {
    const metadata: Omit<MatchListingInfo, 'roomId'> = {
      matchId: this.state.matchId,
      phase: this.state.phase as MatchPhase,
      clients: this.state.players.size,
      maxClients: this.state.maxPlayers,
      minPlayers: this.state.minPlayers,
      allowSmallLobby: this.state.allowSmallLobby,
      matchTimeRemaining: Math.ceil(this.state.matchTimeRemaining),
    };
    void this.setMetadata(metadata);
  }
}
