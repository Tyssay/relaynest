import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parseVlessRequest } from '../src/protocols/vless.js';
import { parseTrojanRequest } from '../src/protocols/trojan.js';
import { dialOptions } from '../src/core/options.js';
import { profileLink } from '../src/subscriptions/profiles.js';

const uuid = '12345678-1234-4321-8123-123456789abc';
const prefix = Buffer.concat([Buffer.of(0), Buffer.from(uuid.replaceAll('-', ''), 'hex')]);
const domain = Buffer.from('example.org');
const packet = Buffer.concat([
  prefix,
  Buffer.of(2, 0, 0, 1, 1, 187, 2, domain.length),
  domain,
  Buffer.from('hello'),
]);
test('VLESS domain, options and payload within a sliced buffer', () => {
  const raw = Buffer.concat([Buffer.of(1, 2), packet]);
  const parsed = parseVlessRequest(raw.subarray(2), uuid);
  assert.equal(parsed.hostname, 'example.org');
  assert.equal(parsed.port, 443);
  assert.equal(parsed.isUDP, false);
  assert.equal(Buffer.from(parsed.rawClientData).toString(), 'hello');
});
test('VLESS rejects truncated headers and wrong credentials', () => {
  for (let i = 0; i < packet.length - 5; i++)
    assert.equal(parseVlessRequest(packet.subarray(0, i), uuid).hasError, true);
  assert.equal(parseVlessRequest(packet, '00000000-0000-4000-8000-000000000000').hasError, true);
});
test('VLESS IPv6 DNS datagram header', () => {
  const message = Buffer.concat([prefix, Buffer.of(0, 2, 0, 53, 3), Buffer.alloc(15), Buffer.of(1)]);
  const parsed = parseVlessRequest(message, uuid);
  assert.equal(parsed.isUDP, true);
  assert.equal(parsed.port, 53);
  assert.equal(parsed.hostname, '0:0:0:0:0:0:0:1');
});
test('Trojan still parses standard IPv4 requests', () => {
  const password = 'unit-test';
  const auth = createHash('sha224').update(password).digest('hex');
  const data = Buffer.concat([Buffer.from(auth + '\r\n'), Buffer.of(1, 1, 192, 0, 2, 1, 0, 80, 13, 10)]);
  assert.equal(parseTrojanRequest(data, password).hostname, '192.0.2.1');
  assert.equal(parseTrojanRequest(data, 'wrong').hasError, true);
});
test('dial settings are isolated per request', async () => {
  const [first, next] = await Promise.all([
    dialOptions(
      { GO2SOCKS5: 'test.example.org', PRELOAD_RACE_DIAL: '1' },
      { cf: { country: 'CN', asn: 9808 } },
    ),
    dialOptions({}, {}),
  ]);
  assert.equal(first.TCP并发拨号数, 1);
  assert.equal(next.TCP并发拨号数, 2);
  assert.ok(!next.SOCKS5白名单.includes('test.example.org'));
  assert.equal(next.预加载竞速拨号, false);
});
test('the Worker generates a single local VLESS link and validates hostnames', () => {
  const url = new URL(profileLink('edge.example.org', uuid));
  assert.equal(url.protocol, 'vless:');
  assert.equal(url.port, '443');
  assert.equal(url.hostname, url.searchParams.get('sni'));
  assert.throws(() => profileLink('other.example/#', uuid));
});
