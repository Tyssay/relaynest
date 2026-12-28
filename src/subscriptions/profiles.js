import { parseEdges } from './edges.js';
import { mihomoProfile } from './mihomo.js';
export function dnsName(input) {
  if (
    typeof input !== 'string' ||
    input.length > 253 ||
    !input.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
  ) {
    throw new Error('Expected a DNS hostname');
  }
  return input.toLowerCase();
}

export function profileLink(host, uuid, edge = null) {
  const domain = dnsName(host);
  const query = new URLSearchParams({
    security: 'tls',
    encryption: 'none',
    type: 'ws',
    host: domain,
    sni: domain,
    path: '/',
  });
  return `vless://${uuid}@${edge ?? domain}:443?${query}#VLESS-WS${edge ? '-' + edge : ''}`;
}

export function serveProfiles({ request, url, env, host, userID }) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'Content-Type': 'text/plain; charset=utf-8',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  };
  const reply = (body, status) => new Response(body, { status, headers });
  const token = env.PROFILE_TOKEN;
  if (
    request.method !== 'GET' ||
    url.protocol !== 'https:' ||
    !env.ADMIN ||
    !token ||
    token.length < 32 ||
    url.searchParams.get('token') !== token
  ) {
    return reply('Not found', 404);
  }
  const format = url.searchParams.get('format') ?? 'base64';
  if (!['uri', 'base64', 'mihomo'].includes(format)) return reply('Unknown format', 400);

  let ips;
  try {
    ips = parseEdges(url.searchParams.get('ips'));
  } catch {
    return reply('Invalid Cloudflare addresses', 400);
  }
  try {
    const domain = dnsName(host);
    if (format === 'mihomo') {
      headers['Content-Type'] = 'application/x-yaml; charset=utf-8';
      headers['Content-Disposition'] = 'attachment; filename="RelayNest.yaml"';
      return reply(mihomoProfile(domain, userID, ips), 200);
    }
    const text = [profileLink(domain, userID), ...ips.map((ip) => profileLink(domain, userID, ip))].join(
      '\n',
    );
    return reply(format === 'uri' ? text : btoa(text), 200);
  } catch {
    return reply('Invalid profile configuration', 503);
  }
}
