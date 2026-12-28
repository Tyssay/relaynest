// Adapted from cmliu/edgetunnel on 2026-12-28. See LICENSE and README.upstream.md.

function asBytes(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return new Uint8Array(data || 0);
}

function concatChunks(...chunkList) {
  if (!chunkList || chunkList.length === 0) return new Uint8Array(0);
  const chunks = chunkList.map(asBytes);
  const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    result.set(c, offset);
    offset += c.byteLength;
  }
  return result;
}

export { asBytes, concatChunks };
