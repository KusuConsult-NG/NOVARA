import http from 'node:http';
import { createApp } from './app.js';
import { initRealtime } from './realtime/socket.js';
import { sweepStaleDrivers } from './modules/dispatch/dispatch.service.js';

const PORT = Number(process.env.PORT || 4000);

const app = createApp();
const server = http.createServer(app);
initRealtime(server);

// Background heartbeat & stale-location monitor (every 30s)
setInterval(() => {
  try {
    sweepStaleDrivers();
  } catch (err) {
    console.error('[stale-driver-sweep]', err);
  }
}, 30_000);

server.listen(PORT, () => {
  console.log(`Novara Transport Backend running on http://localhost:${PORT}`);
});
