import dgram from 'node:dgram';
import os from 'node:os';
import { config } from './config.js';

let socket = null;

/**
 * Lets the Android app find this bridge on the same Wi-Fi without typing an IP.
 * The phone broadcasts NEBULA_DISCOVER; we answer with our HTTP port, and the
 * phone uses the packet's source address as the host.
 */
export function startDiscovery() {
  if (!config.DISCOVERY_ENABLED) return;
  if (socket) return;

  socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  socket.on('error', (e) => {
    console.warn('discovery error:', e?.message || e);
    try { socket?.close(); } catch { /* ignore */ }
    socket = null;
  });
  socket.on('message', (msg, rinfo) => {
    const text = msg.toString('utf8').trim();
    if (!text.startsWith('NEBULA_DISCOVER')) return;
    const reply = JSON.stringify({ app: 'Nebula', port: config.PORT, name: os.hostname() });
    try { socket.send(reply, rinfo.port, rinfo.address); } catch { /* ignore */ }
  });
  socket.bind(config.DISCOVERY_PORT, () => {
    try { socket.setBroadcast(true); } catch { /* ignore */ }
    console.log(`🔎 UDP discovery listening on :${config.DISCOVERY_PORT}`);
  });
}

export function stopDiscovery() {
  try { socket?.close(); } catch { /* ignore */ }
  socket = null;
}
