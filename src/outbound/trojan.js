// Adapted from cmliu/edgetunnel on 2026-12-28. See LICENSE and README.upstream.md.
import { stripIPv6Brackets } from '../net/host.js';
import { 有效数据长度, getTcpConnector, closeSocketQuietly } from '../net/sockets.js';
import { asBytes, concatChunks } from '../core/bytes.js';
import { connectStreams } from '../net/streams.js';
import { forwardDns } from '../net/dns-forward.js';

function 解析木马反代地址(address) {
  const raw = String(address || '').trim();
  if (!raw || raw.includes('/') || raw.includes('@') || raw.includes('://'))
    throw new Error('木马反代仅支持 host:port');
  let hostname = '',
    portText = '';
  if (raw.startsWith('[')) {
    const 匹配 = raw.match(/^(\[[^\]]+\]):(\d+)$/);
    if (!匹配) throw new Error('无效的 IPv6 木马反代地址');
    hostname = 匹配[1];
    portText = 匹配[2];
  } else {
    const parts = raw.split(':');
    if (parts.length !== 2) throw new Error('木马反代仅支持 host:port');
    hostname = parts[0];
    portText = parts[1];
  }
  const port = Number(portText);
  if (!hostname || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('无效的木马反代端口');
  return { hostname, port };
}

async function 连接木马反代(首包数据, TCP连接, 木马反代目标) {
  if (!木马反代目标) throw new Error('trojan fallback is not configured');
  const socket = TCP连接({ hostname: stripIPv6Brackets(木马反代目标.hostname), port: 木马反代目标.port });
  let writer = null;
  try {
    if (socket.opened) await socket.opened;
    if (有效数据长度(首包数据) > 0) {
      writer = socket.writable.getWriter();
      await writer.write(asBytes(首包数据));
    }
    return socket;
  } catch (error) {
    try {
      socket?.close?.();
    } catch (e) {}
    throw error;
  } finally {
    try {
      writer?.releaseLock();
    } catch (e) {}
  }
}

function 提取木马反代握手数据(首包数据, rawData) {
  const 首包 = asBytes(首包数据);
  const payload = asBytes(rawData);
  if (!payload.byteLength) return 首包;
  const 握手长度 = 首包.byteLength - payload.byteLength;
  if (握手长度 <= 0) return 首包;
  for (let i = 0; i < payload.byteLength; i++) {
    if (首包[握手长度 + i] !== payload[i]) return 首包;
  }
  return 首包.subarray(0, 握手长度);
}

async function 转发木马UDP反代数据(chunk, webSocket, 上下文, request) {
  const data = asBytes(chunk);
  if (!上下文.反代Socket) {
    const TCP连接 = getTcpConnector();
    const socket = await 连接木马反代(data, TCP连接, 上下文.反代地址);
    上下文.反代Socket = socket;
    socket.closed.catch(() => {}).finally(() => closeSocketQuietly(webSocket));
    connectStreams(socket, webSocket, null, null);
    return;
  }
  if (!data.byteLength) return;
  const writer = 上下文.反代Socket.writable.getWriter();
  try {
    await writer.write(data);
  } finally {
    try {
      writer.releaseLock();
    } catch (e) {}
  }
}

async function 转发木马UDP数据(chunk, webSocket, 上下文, request) {
  const 当前块 = asBytes(chunk);
  if (上下文?.反代地址) return 转发木马UDP反代数据(当前块, webSocket, 上下文, request);
  const 缓存块 = 上下文?.缓存 instanceof Uint8Array ? 上下文.缓存 : new Uint8Array(0);
  const input = 缓存块.byteLength ? concatChunks(缓存块, 当前块) : 当前块;
  let cursor = 0;

  while (cursor < input.byteLength) {
    const packetStart = cursor;
    const atype = input[cursor];
    let addrCursor = cursor + 1;
    let addrLen = 0;
    if (atype === 1) addrLen = 4;
    else if (atype === 4) addrLen = 16;
    else if (atype === 3) {
      if (input.byteLength < addrCursor + 1) break;
      addrLen = 1 + input[addrCursor];
    } else throw new Error(`invalid trojan udp addressType: ${atype}`);

    const portCursor = addrCursor + addrLen;
    if (input.byteLength < portCursor + 6) break;

    const port = (input[portCursor] << 8) | input[portCursor + 1];
    const payloadLength = (input[portCursor + 2] << 8) | input[portCursor + 3];
    if (input[portCursor + 4] !== 0x0d || input[portCursor + 5] !== 0x0a)
      throw new Error('invalid trojan udp delimiter');

    const payloadStart = portCursor + 6;
    const payloadEnd = payloadStart + payloadLength;
    if (input.byteLength < payloadEnd) break;

    const 地址端口头 = input.slice(packetStart, portCursor + 2);
    const payload = input.slice(payloadStart, payloadEnd);
    cursor = payloadEnd;

    if (port !== 53) throw new Error('UDP is not supported');
    if (!payload.byteLength) continue;

    let tcpDNS查询 = payload;
    if (payload.byteLength < 2 || ((payload[0] << 8) | payload[1]) !== payload.byteLength - 2) {
      tcpDNS查询 = new Uint8Array(payload.byteLength + 2);
      tcpDNS查询[0] = (payload.byteLength >>> 8) & 0xff;
      tcpDNS查询[1] = payload.byteLength & 0xff;
      tcpDNS查询.set(payload, 2);
    }

    const dns响应上下文 = { 缓存: new Uint8Array(0) };
    await forwardDns(tcpDNS查询, webSocket, null, request, (dnsRespChunk) => {
      const 当前响应块 = asBytes(dnsRespChunk);
      const 响应输入 = dns响应上下文.缓存.byteLength
        ? concatChunks(dns响应上下文.缓存, 当前响应块)
        : 当前响应块;
      const 响应帧列表 = [];
      let responseCursor = 0;
      while (responseCursor + 2 <= 响应输入.byteLength) {
        const dnsLen = (响应输入[responseCursor] << 8) | 响应输入[responseCursor + 1];
        const dnsStart = responseCursor + 2;
        const dnsEnd = dnsStart + dnsLen;
        if (dnsEnd > 响应输入.byteLength) break;
        const dnsPayload = 响应输入.slice(dnsStart, dnsEnd);
        const frame = new Uint8Array(地址端口头.byteLength + 4 + dnsPayload.byteLength);
        frame.set(地址端口头, 0);
        frame[地址端口头.byteLength] = (dnsPayload.byteLength >>> 8) & 0xff;
        frame[地址端口头.byteLength + 1] = dnsPayload.byteLength & 0xff;
        frame[地址端口头.byteLength + 2] = 0x0d;
        frame[地址端口头.byteLength + 3] = 0x0a;
        frame.set(dnsPayload, 地址端口头.byteLength + 4);
        响应帧列表.push(frame);
        responseCursor = dnsEnd;
      }
      dns响应上下文.缓存 = 响应输入.slice(responseCursor);
      return 响应帧列表.length ? 响应帧列表 : new Uint8Array(0);
    });
  }

  if (上下文) 上下文.缓存 = input.slice(cursor);
}

export { 转发木马UDP数据, 提取木马反代握手数据, 连接木马反代, 解析木马反代地址 };
