import { asBytes, concatChunks } from '../core/bytes.js';
import { WebSocket发送并等待 } from './streams.js';

const streams = new WeakMap();
const wireType = 'application/dns-message';

// A length-prefixed query may span multiple transport frames.
export async function forwardDns(chunk, socket, header, _request, wrap = null) {
  const state = streams.get(socket) ?? { pending: new Uint8Array(0), header };
  streams.set(socket, state);
  const bytes = state.pending.length ? concatChunks(state.pending, chunk) : asBytes(chunk);
  let cursor = 0;
  while (cursor + 2 <= bytes.length) {
    const size = (bytes[cursor] << 8) | bytes[cursor + 1];
    if (size < 12) throw new Error('Invalid DNS message size');
    const end = cursor + 2 + size;
    if (end > bytes.length) break;
    const res = await fetch('https://cloudflare-dns.com/dns-query', {
      method: 'POST',
      headers: { accept: wireType, 'content-type': wireType },
      body: bytes.subarray(cursor + 2, end),
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok || res.headers.get('content-type')?.split(';')[0] !== wireType) {
      await res.body?.cancel();
      throw new Error('DNS request failed');
    }
    const body = new Uint8Array(await res.arrayBuffer());
    if (body.length < 12 || body.length > 65535) throw new Error('Invalid DNS reply');
    const frame = concatChunks(Uint8Array.of(body.length >>> 8, body.length & 255), body);
    const result = wrap ? await wrap(frame) : frame;
    for (const part of Array.isArray(result) ? result : [result]) {
      if (socket.readyState !== WebSocket.OPEN) return;
      const payload = asBytes(part);
      if (!payload.length) continue;
      await WebSocket发送并等待(socket, state.header ? concatChunks(state.header, payload) : payload);
      state.header = null;
    }
    cursor = end;
  }
  if (cursor === bytes.length && !state.header) streams.delete(socket);
  else state.pending = bytes.slice(cursor);
}
