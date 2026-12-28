// Adapted from cmliu/edgetunnel on 2026-12-28. See LICENSE and README.upstream.md.

function 获取本机标识(yourUUID) {
  return [yourUUID.slice(1, 7), '_' + yourUUID.slice(25, 31)];
}

export { 获取本机标识 };
