import { Client } from '@colyseus/sdk';
import type { HealthCheckResponse } from '../packages/shared/src/index.ts';

const BASE_HTTP = process.env.VERIFY_URL || 'http://127.0.0.1:3000';
const BASE_WS = BASE_HTTP.replace(/^http/, 'ws');

async function main(): Promise<void> {
  const htmlRes = await fetch(BASE_HTTP);
  if (!htmlRes.ok) {
    throw new Error(`Frontend root returned HTTP ${htmlRes.status}`);
  }
  const html = await htmlRes.text();
  if (!html.includes('Kota: Maut Ka Khel')) {
    throw new Error('Frontend HTML missing expected title');
  }

  const healthRes = await fetch(`${BASE_HTTP}/api/health`);
  if (!healthRes.ok) {
    throw new Error(`Health endpoint returned HTTP ${healthRes.status}`);
  }
  const health = (await healthRes.json()) as HealthCheckResponse;
  if (health.status !== 'ok' || !health.database.configured) {
    throw new Error(`Unexpected health payload: ${JSON.stringify(health)}`);
  }

  const client = new Client(BASE_WS);
  const room = await client.joinOrCreate('kota_health');
  await new Promise((resolve) => setTimeout(resolve, 150));
  const connectedCount = (room.state as { connectedClients?: number }).connectedClients;
  if (connectedCount !== 1) {
    throw new Error(`Expected connectedClients=1, got ${connectedCount}`);
  }
  await room.leave(true);

  console.info('Phase 1 verification passed:', {
    frontend: 'ok',
    health: health.status,
    databaseConfigured: health.database.configured,
    colyseusTransport: health.colyseus.transport,
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Phase 1 verification failed:', err);
    process.exit(1);
  });
