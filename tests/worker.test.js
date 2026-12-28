import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { Miniflare } from 'miniflare';
import { createHash } from 'node:crypto';

const uuid = '12345678-1234-4321-8123-123456789abc';
const token = 'local-test-token-abcdefghijklmnopqrstuvwxyz';
const origin = 'https://edge.example.org';
const bindings = {
  UUID: uuid,
  ADMIN: 'test-only',
  PROFILE_TOKEN: token,
  TCP_CONCURRENT_DIAL: '1',
  OFF_LOG: '1',
};
const md5 = (x) => createHash('md5').update(x).digest('hex');
const legacyToken = md5(md5('edge.example.org' + uuid).slice(7, 27));
function worker(t, { kv = false, secrets = bindings } = {}) {
  const requests = [];
  t.after(() => assert.deepEqual(requests, []));
  const mf = new Miniflare({
    modules: true,
    scriptPath: 'dist/_worker.js',
    compatibilityDate: '2025-11-04',
    bindings: secrets,
    kvNamespaces: kv ? ['KV'] : [],
    cf: { colo: 'LAX', asn: 1 },
    outboundService: (r) => {
      requests.push(new URL(r.url).origin);
      return new Response(null, { status: 502 });
    },
  });
  t.after(() => mf.dispose());
  return mf;
}

test('private feed rejects unknown tokens and returns the Worker link without caching', async (t) => {
  const mf = worker(t);
  const path = origin + '/profiles?token=';
  for (const key of ['', 'invalid', legacyToken]) {
    const r = await mf.dispatchFetch(path + key);
    assert.equal(r.status, 404);
    await r.text();
  }
  const response = await mf.dispatchFetch(path + token);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const text = atob(await response.text());
  const plain = await mf.dispatchFetch(path + token + '&format=uri');
  assert.equal(await plain.text(), text);
  assert.equal(text.split('\n').length, 1);
  const v = new URL(text);
  assert.equal(v.username, uuid);
  assert.equal(v.hostname, 'edge.example.org');
  assert.equal(v.searchParams.get('type'), 'ws');
  assert.equal(v.protocol, 'vless:');
});

test('KV subscriptions and admin authentication remain available', async (t) => {
  const mf = worker(t, { kv: true });
  const response = await mf.dispatchFetch(origin + '/sub?target=mixed&token=' + legacyToken, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  const text = await response.text();
  assert.equal(response.status, 200, text.slice(0, 100));
  assert.equal(text.split('\n').length, 16);
  assert.ok(text.split('\n').every((link) => link.startsWith('vless://' + uuid + '@')));

  const r = await mf.dispatchFetch(origin + '/admin', { redirect: 'manual' });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/login');
  await r.text();
});

test('VLESS WebSocket forwards a request to an actual loopback TCP server', { timeout: 15000 }, async (t) => {
  const mf = worker(t);
  const server = createServer((socket) => {
    socket.on('error', () => {});
    socket.once('data', (data) => socket.write(Buffer.concat([Buffer.from('echo:'), data])));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const { port } = server.address();
  const r = await mf.dispatchFetch(origin + '/', { headers: { Upgrade: 'websocket' } });
  assert.equal(r.status, 101);
  const ws = r.webSocket;
  ws.accept();
  t.after(() => ws.close());
  const received = new Promise((resolve, reject) => {
    let bytes = Buffer.alloc(0);
    ws.addEventListener('message', ({ data }) => {
      bytes = Buffer.concat([bytes, Buffer.from(data)]);
      if (bytes.length >= 11) resolve(bytes);
    });
    ws.addEventListener('close', () => reject(Error('socket closed early')));
  });
  ws.send(
    Buffer.concat([
      Buffer.of(0),
      Buffer.from(uuid.replaceAll('-', ''), 'hex'),
      Buffer.of(0, 1, port >> 8, port & 255, 1, 127, 0, 0, 1),
      Buffer.from('ping'),
    ]),
  );
  const bytes = await received;
  assert.deepEqual(bytes, Buffer.concat([Buffer.of(0, 0), Buffer.from('echo:ping')]));
});

test('console only reveals the private URL on an authorized explicit request', async (t) => {
  const mf = worker(t);
  const get = (path, init = {}) => mf.dispatchFetch(origin + path, { redirect: 'manual', ...init });
  for (const path of ['/login', '/ui/styles.css', '/ui/app.js']) {
    const r = await get(path);
    assert.equal(r.status, 200);
    const body = await r.text();
    assert.ok(!body.includes('edt-pages.github.io') && !body.includes(token));
  }
  const login = await get('/login', {
    method: 'POST',
    body: new URLSearchParams({ password: bindings.ADMIN }).toString(),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const status = await get('/admin/status.json', { headers: { cookie } });
  assert.match(status.headers.get('cache-control'), /no-store/);
  const info = await status.text();
  assert.equal(JSON.parse(info).hasKV, false);
  assert.ok(!info.includes(token));
  const path = '/admin/profile-url';
  assert.equal((await get(path, { method: 'POST' })).status, 302);
  assert.equal((await get(path, { method: 'POST', headers: { cookie } })).status, 403);
  const headers = { cookie, 'X-Console': '1' };
  assert.equal(
    (await get(path, { method: 'POST', headers: { ...headers, Origin: 'https://invalid.example' } })).status,
    403,
  );
  const result = await get(path, { method: 'POST', headers });
  assert.equal((await result.json()).url, origin + '/profiles?token=' + token);
});

test('ADMIN alone allows a single-node link and refuses writes without storage', async (t) => {
  const mf = worker(t, { secrets: { ADMIN: 'local-only' } });
  const r = await mf.dispatchFetch(origin + '/login', { method: 'POST', body: 'password=local-only' });
  assert.equal(r.status, 200);
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const get = (path, method = 'GET') =>
    mf.dispatchFetch(origin + '/admin/' + path, { method, headers: { cookie } });
  const info = await (await get('status.json')).json();
  assert.equal(info.hasKV, false);
  assert.equal(info.logging, false);
  assert.equal(info.available, false);
  const config = await (await get('config.json')).json();
  assert.equal(new URL(config.LINK).hostname, 'edge.example.org');
  assert.equal(new URL(config.LINK).protocol, 'vless:');
  assert.equal((await get('config.json', 'POST')).status, 409);
  assert.equal((await get('profile-url', 'POST')).status, 403);
  assert.equal((await mf.dispatchFetch(origin + '/sub')).status, 404);
});

test(
  'Worker DNS uses Cloudflare DoH and preserves split and consecutive VLESS datagrams',
  { timeout: 10000 },
  async (t) => {
    const query = Buffer.from('012001000001000000000000076578616d706c65036f72670000010001', 'hex');
    const answer = Buffer.from(query);
    answer[2] = 0x81;
    answer[3] = 0x83;
    const sent = [];
    const mf = new Miniflare({
      modules: true,
      scriptPath: 'dist/_worker.js',
      compatibilityDate: '2025-11-04',
      bindings: { ADMIN: bindings.ADMIN, UUID: uuid },
      cf: { colo: 'AAA' },
      outboundService: async (req) => {
        sent.push([
          req.method,
          req.url,
          req.headers.get('content-type'),
          Buffer.from(await req.arrayBuffer()).toString('hex'),
        ]);
        return new Response(answer, { headers: { 'content-type': 'application/dns-message' } });
      },
    });
    t.after(() => mf.dispose());
    const { webSocket: ws } = await mf.dispatchFetch(origin + '/', { headers: { Upgrade: 'websocket' } });
    ws.accept();
    t.after(() => ws.close());
    const messages = [];
    const result = new Promise((resolve, reject) => {
      ws.addEventListener('message', (ev) => {
        messages.push(Buffer.from(ev.data));
        if (messages.length === 2) resolve();
      });
      ws.addEventListener('close', () => reject(Error('Unexpected close ' + JSON.stringify(sent))));
    });
    const frame = Buffer.concat([Buffer.of(0, query.length), query]);
    ws.send(
      Buffer.concat([
        Buffer.of(0),
        Buffer.from(uuid.replaceAll('-', ''), 'hex'),
        Buffer.of(0, 2, 0, 53, 1, 1, 1, 1, 1),
        frame.subarray(0, 5),
      ]),
    );
    ws.send(Buffer.concat([frame.subarray(5), frame]));
    await result;
    const expected = Buffer.concat([Buffer.of(0, answer.length), answer]);
    assert.deepEqual(messages, [Buffer.concat([Buffer.of(0, 0), expected]), expected]);
    assert.deepEqual(
      sent,
      Array(2).fill([
        'POST',
        'https://cloudflare-dns.com/dns-query',
        'application/dns-message',
        query.toString('hex'),
      ]),
    );
  },
);
