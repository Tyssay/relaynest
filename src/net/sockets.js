import { connect } from 'cloudflare:sockets';
// Adapted from cmliu/edgetunnel on 2026-12-28. See LICENSE and README.upstream.md.

function 有效数据长度(data) {
  if (!data) return 0;
  if (typeof data.byteLength === 'number') return data.byteLength;
  if (typeof data.length === 'number') return data.length;
  return 0;
}

function 失效TCP连接世代(remoteConnWrapper) {
  if (!remoteConnWrapper) return;
  remoteConnWrapper.generation =
    (Number.isInteger(remoteConnWrapper.generation) ? remoteConnWrapper.generation : 0) + 1;
  const socket = remoteConnWrapper.socket;
  remoteConnWrapper.socket = null;
  remoteConnWrapper.downlinkController = null;
  remoteConnWrapper.downlinkDrain = Promise.resolve();
  try {
    socket?.close?.();
  } catch (e) {}
}

function 开始TCP连接世代(remoteConnWrapper) {
  if (!Number.isInteger(remoteConnWrapper.generation)) remoteConnWrapper.generation = 0;
  const generation = ++remoteConnWrapper.generation;
  const previousSocket = remoteConnWrapper.socket;
  remoteConnWrapper.socket = null;
  const previousDownlink = remoteConnWrapper.downlinkController;
  remoteConnWrapper.downlinkController = null;
  const previousDrain = remoteConnWrapper.downlinkDrain || Promise.resolve();
  let currentDrain;
  try {
    currentDrain = previousDownlink?.停止并刷新?.() || Promise.resolve();
  } catch (error) {
    currentDrain = Promise.reject(error);
  }
  const downlinkDrain = Promise.all([previousDrain, currentDrain]);
  // Installation awaits this promise; attach a handler immediately in case draining fails before dialing completes.
  downlinkDrain.catch(() => {});
  remoteConnWrapper.downlinkDrain = downlinkDrain;
  try {
    previousSocket?.close?.();
  } catch (e) {}
  return { generation, downlinkDrain };
}

function closeSocketQuietly(socket) {
  try {
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CLOSING) {
      socket.close();
    }
  } catch (error) {}
}

function getTcpConnector() {
  return connect;
}

export { 失效TCP连接世代, 有效数据长度, closeSocketQuietly, getTcpConnector, 开始TCP连接世代 };
