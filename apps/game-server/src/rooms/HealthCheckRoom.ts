import { Room, type Client } from 'colyseus';
import { schema, t } from '@colyseus/schema';
import { MAX_PLAYERS_PER_MATCH } from '../../../../packages/game-config/src/index.ts';
import { createLogger } from '../../../../packages/shared/src/index.ts';

const log = createLogger('colyseus-room');

export const HealthRoomState = schema(
  {
    status: t.string().default('ready'),
    connectedClients: t.uint16().default(0),
    maxClients: t.uint16().default(MAX_PLAYERS_PER_MATCH),
  },
  'HealthRoomState',
);

export type HealthRoomStateInstance = InstanceType<typeof HealthRoomState>;

export class HealthCheckRoom extends Room {
  declare state: HealthRoomStateInstance;
  override maxClients = MAX_PLAYERS_PER_MATCH;

  onCreate(): void {
    this.setState(new HealthRoomState());
    this.state.status = 'ready';
    this.state.connectedClients = 0;
    this.state.maxClients = MAX_PLAYERS_PER_MATCH;
    log.info('Diagnostic Colyseus room initialized', { roomId: this.roomId });
  }

  onJoin(client: Client): void {
    this.state.connectedClients = this.clients.length;
    log.debug('Client connected to diagnostic room', {
      roomId: this.roomId,
      sessionId: client.sessionId,
      connectedClients: this.state.connectedClients,
    });
  }

  onLeave(client: Client): void {
    this.state.connectedClients = this.clients.length;
    log.debug('Client left diagnostic room', {
      roomId: this.roomId,
      sessionId: client.sessionId,
      connectedClients: this.state.connectedClients,
    });
  }

  onDispose(): void {
    log.info('Diagnostic Colyseus room disposed', { roomId: this.roomId });
  }
}
