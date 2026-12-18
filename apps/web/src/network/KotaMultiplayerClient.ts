import { Client, type Room } from '@colyseus/sdk';
import type { NoteRarity } from '@kota/game-config';
import type { MatchListingInfo, MatchPhase, NoteCollectionEvent } from '@kota/shared';
import type { AnimationState, CharacterCustomization } from '../game/types.ts';

export interface SyncedPlayer {
  sessionId: string;
  uid: string;
  name: string;
  gender: 'male' | 'female';
  skinColor: string;
  shirtColor: string;
  hairColor: string;
  backpackColor: string;
  hostelId: string;
  hostelName: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vy: number;
  isMoving: boolean;
  isSprinting: boolean;
  isGrounded: boolean;
  animState: AnimationState;
  health: number;
  hunger: number;
  stamina: number;
  vehicleId: string;
  vehicleType: string;
  interactionState: string;
  interactingPropId: string;
  noteCount: number;
  noteScore: number;
  normalNotes: number;
  rareNotes: number;
  goldenNotes: number;
  legendaryNotes: number;
  rank: number;
  alive: boolean;
  connected: boolean;
  lastAckSeq: number;
}

export interface SyncedNote {
  id: string;
  rarity: NoteRarity;
  points: number;
  title: string;
  districtId: string;
  x: number;
  y: number;
  z: number;
  isFixed: boolean;
}

export interface SyncedMatchState {
  matchId: string;
  phase: MatchPhase;
  minPlayers: number;
  maxPlayers: number;
  countdownRemaining: number;
  matchTimeRemaining: number;
  totalNotesRemaining: number;
  allowSmallLobby: boolean;
  winnerName: string;
  winnerScore: number;
  players: Map<string, SyncedPlayer>;
  notes: Map<string, SyncedNote>;
}

export interface MatchEndedSummary {
  matchId: string;
  winnerName: string;
  winnerScore: number;
  standings: Array<{
    rank: number;
    sessionId: string;
    name: string;
    hostelName: string;
    noteCount: number;
    noteScore: number;
    normalNotes?: number;
    rareNotes?: number;
    goldenNotes?: number;
    legendaryNotes?: number;
    alive: boolean;
  }>;
}

export interface MatchClientEvents {
  onState: (state: SyncedMatchState) => void;
  onNoteCollected?: (event: NoteCollectionEvent) => void;
  onActionRejected?: (reason: string, code?: string) => void;
  onNotice: (message: string) => void;
  onMatchEnded: (summary: MatchEndedSummary) => void;
  onDropped: () => void;
  onReconnected: () => void;
  onLeft: (code: number) => void;
}

const RECONNECT_TOKEN_KEY = 'kota_reconnection_token';

function buildWsEndpoint(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}`;
}

function snapshotRoomState(raw: Record<string, unknown>): SyncedMatchState {
  const players = new Map<string, SyncedPlayer>();
  const rawPlayers = raw.players as
    { forEach?: (cb: (val: Record<string, unknown>, key: string) => void) => void } | undefined;
  if (rawPlayers && typeof rawPlayers.forEach === 'function') {
    rawPlayers.forEach((p, key) => {
      players.set(key, {
        sessionId: String(p.sessionId ?? key),
        uid: String(p.uid ?? ''),
        name: String(p.name ?? 'Student'),
        gender: p.gender === 'female' ? 'female' : 'male',
        skinColor: String(p.skinColor ?? '#D49E7A'),
        shirtColor: String(p.shirtColor ?? '#F59E0B'),
        hairColor: String(p.hairColor ?? '#1F1B18'),
        backpackColor: String(p.backpackColor ?? '#1E293B'),
        hostelId: String(p.hostelId ?? ''),
        hostelName: String(p.hostelName ?? ''),
        x: Number(p.x ?? 0),
        y: Number(p.y ?? 0),
        z: Number(p.z ?? 0),
        rotY: Number(p.rotY ?? 0),
        vy: Number(p.vy ?? 0),
        isMoving: Boolean(p.isMoving),
        isSprinting: Boolean(p.isSprinting),
        isGrounded: Boolean(p.isGrounded ?? true),
        animState: String(p.animState ?? 'idle') as AnimationState,
        health: Number(p.health ?? 100),
        hunger: Number(p.hunger ?? 100),
        stamina: Number(p.stamina ?? 100),
        vehicleId: String(p.vehicleId ?? ''),
        vehicleType: String(p.vehicleType ?? 'none'),
        interactionState: String(p.interactionState ?? 'none'),
        interactingPropId: String(p.interactingPropId ?? ''),
        noteCount: Number(p.noteCount ?? 0),
        noteScore: Number(p.noteScore ?? 0),
        normalNotes: Number(p.normalNotes ?? 0),
        rareNotes: Number(p.rareNotes ?? 0),
        goldenNotes: Number(p.goldenNotes ?? 0),
        legendaryNotes: Number(p.legendaryNotes ?? 0),
        rank: Number(p.rank ?? 1),
        alive: Boolean(p.alive ?? true),
        connected: Boolean(p.connected ?? true),
        lastAckSeq: Number(p.lastAckSeq ?? 0),
      });
    });
  }

  const notes = new Map<string, SyncedNote>();
  const rawNotes = raw.notes as
    { forEach?: (cb: (val: Record<string, unknown>, key: string) => void) => void } | undefined;
  if (rawNotes && typeof rawNotes.forEach === 'function') {
    rawNotes.forEach((n, key) => {
      notes.set(key, {
        id: String(n.id ?? key),
        rarity: String(n.rarity ?? 'normal') as NoteRarity,
        points: Number(n.points ?? 1),
        title: String(n.title ?? 'Study Note'),
        districtId: String(n.districtId ?? 'rajiv-gandhi-nagar'),
        x: Number(n.x ?? 0),
        y: Number(n.y ?? 0.85),
        z: Number(n.z ?? 0),
        isFixed: Boolean(n.isFixed),
      });
    });
  }

  return {
    matchId: String(raw.matchId ?? ''),
    phase: String(raw.phase ?? 'waiting') as MatchPhase,
    minPlayers: Number(raw.minPlayers ?? 30),
    maxPlayers: Number(raw.maxPlayers ?? 50),
    countdownRemaining: Number(raw.countdownRemaining ?? 0),
    matchTimeRemaining: Number(raw.matchTimeRemaining ?? 1800),
    totalNotesRemaining: Number(raw.totalNotesRemaining ?? notes.size),
    allowSmallLobby: Boolean(raw.allowSmallLobby),
    winnerName: String(raw.winnerName ?? ''),
    winnerScore: Number(raw.winnerScore ?? 0),
    players,
    notes,
  };
}

export async function fetchAvailableMatches(): Promise<MatchListingInfo[]> {
  const res = await fetch('/api/matches');
  if (!res.ok) {
    throw new Error(`Match list error (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { matches: MatchListingInfo[] };
  return data.matches ?? [];
}

export class KotaMultiplayerSession {
  private readonly sdk: Client;
  private room: Room | null = null;
  private events: MatchClientEvents | null = null;
  private intentionalLeave = false;

  constructor() {
    this.sdk = new Client(buildWsEndpoint());
  }

  public get sessionId(): string {
    return this.room?.sessionId ?? '';
  }

  public get roomId(): string {
    return this.room?.roomId ?? '';
  }

  public async joinPublicMatch(
    profile: CharacterCustomization,
    uid: string,
    events: MatchClientEvents,
  ): Promise<void> {
    this.events = events;
    this.intentionalLeave = false;
    const room = await this.sdk.joinOrCreate('kota_match', {
      uid,
      ...profile,
    });
    this.bindRoom(room);
  }

  public async createCustomLobby(
    profile: CharacterCustomization,
    uid: string,
    minPlayers: number,
    events: MatchClientEvents,
  ): Promise<void> {
    this.events = events;
    this.intentionalLeave = false;
    const room = await this.sdk.create('kota_match', {
      uid,
      ...profile,
      allowSmallLobby: true,
      minPlayers,
    });
    this.bindRoom(room);
  }

  public async joinMatchById(
    roomId: string,
    profile: CharacterCustomization,
    uid: string,
    events: MatchClientEvents,
  ): Promise<void> {
    this.events = events;
    this.intentionalLeave = false;
    const room = await this.sdk.joinById(roomId, {
      uid,
      ...profile,
    });
    this.bindRoom(room);
  }

  public async tryReconnect(events: MatchClientEvents): Promise<boolean> {
    const token = sessionStorage.getItem(RECONNECT_TOKEN_KEY);
    if (!token) return false;
    this.events = events;
    this.intentionalLeave = false;
    try {
      const room = await this.sdk.reconnect(token);
      this.bindRoom(room);
      this.events?.onReconnected();
      return true;
    } catch {
      sessionStorage.removeItem(RECONNECT_TOKEN_KEY);
      return false;
    }
  }

  private bindRoom(room: Room): void {
    this.room = room;
    sessionStorage.setItem(RECONNECT_TOKEN_KEY, room.reconnectionToken);

    if (room.state && Object.keys(room.state).length > 0) {
      this.events?.onState(snapshotRoomState(room.state as Record<string, unknown>));
    }

    room.onStateChange((state) => {
      this.events?.onState(snapshotRoomState(state as Record<string, unknown>));
    });

    room.onMessage('welcome', (payload: { hostelName?: string }) => {
      if (payload?.hostelName) {
        this.events?.onNotice(`Assigned to ${payload.hostelName}. Collect notes to reach AIR 1!`);
      }
    });

    room.onMessage('note_collected', (payload: NoteCollectionEvent) => {
      if (payload && payload.noteId) {
        this.events?.onNoteCollected?.(payload);
      }
    });

    room.onMessage('action_rejected', (payload: { code?: string; reason?: string }) => {
      if (payload?.reason) {
        this.events?.onActionRejected?.(payload.reason, payload.code);
        this.events?.onNotice(payload.reason);
      }
    });

    room.onMessage('player_eliminated', (payload: { sessionId?: string; name?: string }) => {
      if (payload.sessionId === room.sessionId) {
        this.events?.onNotice('Your health reached zero. Entering Spectator Mode.');
      } else if (payload.name) {
        this.events?.onNotice(`${payload.name} was eliminated due to exhaustion.`);
      }
    });

    room.onMessage('match_ended', (summary: MatchEndedSummary) => {
      sessionStorage.removeItem(RECONNECT_TOKEN_KEY);
      this.events?.onMatchEnded(summary);
    });

    room.onDrop(() => {
      this.events?.onDropped();
    });

    room.onReconnect(() => {
      this.events?.onReconnected();
    });

    room.onLeave((code) => {
      if (this.intentionalLeave || code === 1000) {
        sessionStorage.removeItem(RECONNECT_TOKEN_KEY);
      }
      this.events?.onLeft(code);
    });
  }

  public sendMove(input: {
    seq: number;
    moveX: number;
    moveZ: number;
    sprint: boolean;
    jump: boolean;
    rotY: number;
  }): void {
    this.room?.send('move', input);
  }

  public sendCollectNote(noteId: string): void {
    this.room?.send('collect_note', { noteId });
  }

  public sendInteract(): void {
    this.room?.send('interact', {});
  }

  public sendSocialEmote(emote: 'wave' | 'dance' | 'none'): void {
    this.room?.send('social_emote', { emote });
  }

  public async leave(): Promise<void> {
    this.intentionalLeave = true;
    sessionStorage.removeItem(RECONNECT_TOKEN_KEY);
    if (this.room) {
      const r = this.room;
      this.room = null;
      await r.leave(true);
    }
  }
}
