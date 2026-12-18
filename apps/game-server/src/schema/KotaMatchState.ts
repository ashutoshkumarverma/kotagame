import { schema, t } from '@colyseus/schema';
import {
  MATCH_DURATION_SECONDS,
  MAX_PLAYERS_PER_MATCH,
  TARGET_MIN_PLAYERS,
} from '../../../../packages/game-config/src/index.ts';

export const PlayerSchema = schema(
  {
    sessionId: t.string().default(''),
    uid: t.string().default(''),
    name: t.string().default('Student'),
    gender: t.string().default('male'),
    skinColor: t.string().default('#D49E7A'),
    shirtColor: t.string().default('#F59E0B'),
    hairColor: t.string().default('#1F1B18'),
    backpackColor: t.string().default('#1E293B'),
    hostelId: t.string().default(''),
    hostelName: t.string().default(''),
    x: t.float32().default(0),
    y: t.float32().default(0),
    z: t.float32().default(0),
    rotY: t.float32().default(0),
    vy: t.float32().default(0),
    isMoving: t.boolean().default(false),
    isSprinting: t.boolean().default(false),
    isGrounded: t.boolean().default(true),
    animState: t.string().default('idle'),
    health: t.float32().default(100),
    hunger: t.float32().default(100),
    stamina: t.float32().default(100),
    vehicleId: t.string().default(''),
    vehicleType: t.string().default('none'),
    interactionState: t.string().default('none'),
    interactingPropId: t.string().default(''),
    noteCount: t.uint16().default(0),
    noteScore: t.uint32().default(0),
    normalNotes: t.uint16().default(0),
    rareNotes: t.uint16().default(0),
    goldenNotes: t.uint16().default(0),
    legendaryNotes: t.uint16().default(0),
    rank: t.uint16().default(1),
    alive: t.boolean().default(true),
    connected: t.boolean().default(true),
    lastAckSeq: t.uint32().default(0),
    joinedAt: t.float64().default(0),
    lastCollectedAt: t.float64().default(0),
  },
  'PlayerSchema',
);

export const StudyNoteSchema = schema(
  {
    id: t.string().default(''),
    rarity: t.string().default('normal'),
    points: t.uint16().default(1),
    title: t.string().default('Study Note'),
    districtId: t.string().default('rajiv-gandhi-nagar'),
    x: t.float32().default(0),
    y: t.float32().default(0.85),
    z: t.float32().default(0),
    isFixed: t.boolean().default(false),
    spawnedAt: t.float64().default(0),
  },
  'StudyNoteSchema',
);

export const KotaMatchState = schema(
  {
    matchId: t.string().default(''),
    phase: t.string().default('waiting'),
    minPlayers: t.uint16().default(TARGET_MIN_PLAYERS),
    maxPlayers: t.uint16().default(MAX_PLAYERS_PER_MATCH),
    countdownRemaining: t.float32().default(0),
    matchTimeRemaining: t.float32().default(MATCH_DURATION_SECONDS),
    totalNotesRemaining: t.uint16().default(0),
    allowSmallLobby: t.boolean().default(false),
    winnerName: t.string().default(''),
    winnerScore: t.uint32().default(0),
    players: t.map(PlayerSchema),
    notes: t.map(StudyNoteSchema),
  },
  'KotaMatchState',
);

export type PlayerSchemaInstance = InstanceType<typeof PlayerSchema>;
export type StudyNoteSchemaInstance = InstanceType<typeof StudyNoteSchema>;
export type KotaMatchStateInstance = InstanceType<typeof KotaMatchState>;
