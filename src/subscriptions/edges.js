// Subset of Cloudflare's published IPv4 ranges, https://www.cloudflare.com/ips-v4/.
// A candidate is not necessarily reachable or routed to the same colo on every network.
const blocks = [
  [104, 16, 8],
  [172, 64, 8],
  [104, 24, 8],
  [162, 158, 2],
  [198, 41, 1, 128, 128],
  [188, 114, 1, 96, 16],
  [108, 162, 1, 192, 64],
  [141, 101, 1, 64, 64],
];
export const MAX_EDGES = 12;

export function isEdgeAddress(ip) {
  if (typeof ip !== 'string') return false;
  const parts = ip.split('.');
  if (parts.length !== 4 || !parts.every((v) => /^(0|[1-9]\d{0,2})$/.test(v) && Number(v) <= 255))
    return false;
  const [a, b, c] = parts.map(Number);
  return blocks.some(
    ([first, base, width, offset = 0, size = 256]) =>
      a === first && b >= base && b < base + width && c >= offset && c < offset + size,
  );
}

export function parseEdges(value) {
  if (value == null) return [];
  if (typeof value !== 'string' || value.length > MAX_EDGES * 16) throw Error('Invalid IP list');
  const ips = value.split(',');
  if (ips.length > MAX_EDGES || !ips.every(isEdgeAddress)) throw Error('Invalid Cloudflare IP');
  return [...new Set(ips)];
}

export function sampleEdges(count = 6) {
  if (!Number.isInteger(count) || count < 1 || count > 200) throw RangeError('Invalid candidate count');
  const result = [];
  const seen = new Set();
  const pick = (n) => Math.floor(Math.random() * n);
  for (let i = 0; i < count; i++) {
    const [first, base, width, offset = 0, size = 256] = blocks[i % blocks.length];
    const prefix = [first, base + pick(width), offset + pick(size)].join('.');
    let last = 1 + pick(254);
    while (seen.has(prefix + '.' + last)) last = (last % 254) + 1;
    const ip = prefix + '.' + last;
    seen.add(ip);
    result.push(ip);
  }
  return result;
}

export function uniqueAddresses(values) {
  const seen = new Set();
  return values.filter((raw) => {
    const endpoint = raw.split('#', 1)[0].trim().toLowerCase().replace(/:443$/, '');
    // Legacy subscriptions can select different upstream routes in the label.
    const route = raw.match(/\$(?:socks5|http|https|turn|sstp):\/\/[^#\s]+/i)?.[0] ?? '';
    const key = endpoint + '#' + route;
    if (!endpoint || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
