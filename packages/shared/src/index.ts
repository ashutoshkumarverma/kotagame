export { createLogger, type LogLevel, type Logger } from './logger.ts';

export type MatchPhase = 'waiting' | 'countdown' | 'active' | 'finished';

export interface MatchListingInfo {
  roomId: string;
  matchId: string;
  phase: MatchPhase;
  clients: number;
  maxClients: number;
  minPlayers: number;
  allowSmallLobby: boolean;
  matchTimeRemaining: number;
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  uptimeSeconds: number;
  colyseus: {
    transport: 'ws';
    activeRooms: number;
    activePlayers: number;
  };
  database: {
    provider: 'firestore';
    configured: boolean;
  };
  timestamp: string;
}

export interface NoteCollectionEvent {
  noteId: string;
  collectorSessionId: string;
  collectorName: string;
  title: string;
  rarity: 'normal' | 'rare' | 'golden' | 'legendary';
  points: number;
  districtId: string;
  isFixed: boolean;
  newRank: number;
  newNoteCount: number;
  newNoteScore: number;
  x: number;
  y: number;
  z: number;
  collectedAt: number;
}

export interface NoteHistoryEntry {
  id: string;
  noteId: string;
  title: string;
  rarity: 'normal' | 'rare' | 'golden' | 'legendary';
  points: number;
  districtId: string;
  isFixed: boolean;
  collectedAt: number;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}
