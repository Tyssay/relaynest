import { probeEdge, compareEdges, workerHost } from '../scripts/measure.mjs';
import { Miniflare } from 'miniflare';
import { connect } from 'node:tls';
import { once } from 'node:events';
import { X509Certificate } from 'node:crypto';
import { request } from 'node:https';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEdgeAddress, sampleEdges, parseEdges, uniqueAddresses } from '../src/subscriptions/edges.js';
import { serveProfiles } from '../src/subscriptions/profiles.js';
import { measure, summarize } from '../web/latency.js';

test('candidate sampler diversifies prefixes and only emits supported addresses', () => {
  const list = sampleEdges(200);
  assert.equal(list.length, new Set(list).size);
  assert.ok(list.every(isEdgeAddress));
  assert.equal(new Set(list.slice(0, 6).map((ip) => ip.split('.').slice(0, 2).join('.'))).size, 6);
  assert.throws(() => sampleEdges(201));
  for (const bad of [
    '127.0.0.1',
    '::1',
    '172.16.1.1',
    '104.24.1.256',
    '104.16.1.01',
    '104.16.1.1:80',
    '104.16.1.1#name',
    '',
    '198.41.127.255',
  ])
    assert.throws(() => parseEdges(bad));
  assert.throws(() => parseEdges(list.slice(0, 13).join(',')));
  const routes = ['a.example#direct', 'a.example#via$socks5://proxy.example:9000'];
  assert.deepEqual(uniqueAddresses(routes), routes);
  assert.deepEqual(uniqueAddresses(['a.example#first', 'A.EXAMPLE:443#second', 'a.example:8443', '']), [
    'a.example#first',
    'a.example:8443',
  ]);
});
const host = 'edge.example.org',
  userID = '12345678-1234-4321-8123-123456789abc';
const env = { ADMIN: 'test', PROFILE_TOKEN: 'x'.repeat(32) };
function subscribe(format, ips) {
  const url = new URL('https://' + host + '/profiles');
  url.searchParams.set('token', env.PROFILE_TOKEN);
  url.searchParams.set('ips', ips);
  url.searchParams.set('format', format);
  return serveProfiles({ request: new Request(url), env, url, host, userID });
}
test('subscription keeps Host and SNI and preserves selected addresses across refreshes', async () => {
  const ips = '104.16.8.1,104.16.8.1,172.64.2.1';
  const text = await subscribe('uri', ips).text();
  assert.equal(text, atob(await subscribe('base64', ips).text()));
  const links = text.split('\n').map((s) => new URL(s));
  assert.deepEqual(
    links.map((l) => l.hostname),
    [host, '104.16.8.1', '172.64.2.1'],
  );
  for (const link of links) {
    assert.equal(link.searchParams.get('sni'), host);
    assert.equal(link.searchParams.get('host'), host);
    assert.equal(link.port, '443');
  }
  const profile = await subscribe('mihomo', ips).json();
  const group = profile['proxy-groups'][0];
  assert.equal(group.type, 'url-test');
  assert.equal(group['expected-status'], 204);
  assert.equal(group.lazy, false);
  assert.equal(group.proxies.length, 3);
  assert.deepEqual(
    profile.proxies.map((p) => p.server),
    links.map((l) => l.hostname),
  );
  for (const node of profile.proxies) {
    assert.equal(node['ws-opts'].headers.Host, host);
    assert.equal(node.servername, host);
    assert.equal(node.tls, true);
  }
  assert.equal(subscribe('mihomo', 'not.an.ip').status, 400);
});
test('failures are not zeroes, warmup does not affect the median, and cancellation stops sampling', async () => {
  assert.deepEqual(summarize([{ ms: 8 }, { ms: 9 }, { error: 'timeout' }, { ms: 21 }, { ms: 100 }]), {
    success: 4,
    total: 5,
    min: 8,
    max: 100,
    median: 15,
  });
  assert.equal(summarize([{ error: 'timeout' }]).median, null);
  const controller = new AbortController();
  let calls = 0;
  await measure(
    controller.signal,
    (samples) => {
      assert.deepEqual(samples, [{ ms: 7 }]);
      controller.abort();
    },
    async () => ({ ms: ++calls === 1 ? 500 : 7 }),
  );
  assert.equal(calls, 2);
});

test('ranking favors successful handshakes before latency and excludes failed samples', async () => {
  assert.throws(() => workerHost('https://edge.example.org/profiles?token=secret'));
  assert.throws(() => workerHost('http://edge.example.org'));
  assert.equal(workerHost('https://edge.example.org'), 'edge.example.org');
  const data = { a: [2, null, 4], b: [35, 100, 40], c: [null, null, null], d: [31, 38, 34] };
  const rows = await compareEdges(host, Object.keys(data), async (_, key) => {
    const ms = data[key].shift();
    if (ms === null) throw Error('timeout');
    return { ms, colo: 'DEV' };
  });
  assert.deepEqual(
    rows.map((r) => [r.ip, r.success, r.median]),
    [
      ['d', 3, 34],
      ['b', 3, 40],
      ['a', 2, 3],
      ['c', 0, null],
    ],
  );
});

test('CLI validates HTTPS and the response nonce on a real loopback Worker', async (t) => {
  const mf = new Miniflare({
    https: true,
    host: '127.0.0.1',
    port: 0,
    modules: true,
    scriptPath: 'dist/_worker.js',
    compatibilityDate: '2025-11-04',
    cf: { colo: 'DEV' },
  });
  t.after(() => mf.dispose());
  const { port } = await mf.ready;
  // Obtain the ephemeral local test certificate, then pin it for the actual measurement.
  const socket = connect({ host: '127.0.0.1', port, rejectUnauthorized: false });
  await once(socket, 'secureConnect');
  const ca = new X509Certificate(socket.getPeerCertificate().raw).toString();
  socket.destroy();
  const local = (options, cb) => {
    assert.equal(options.agent, false);
    assert.equal(options.rejectUnauthorized, true);
    assert.equal(options.servername, options.headers.Host);
    return request({ ...options, ca, port }, cb);
  };
  const result = await probeEdge('localhost', '127.0.0.1', local);
  assert.equal(result.colo, 'DEV');
  assert.ok(result.ms > 0);
  const stale = (opts, cb) => local({ ...opts, path: '/ui/rtt?id=' + crypto.randomUUID() }, cb);
  await assert.rejects(probeEdge('localhost', '127.0.0.1', stale), /mismatch/);
});
