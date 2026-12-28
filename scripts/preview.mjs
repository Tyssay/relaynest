import { Miniflare } from 'miniflare';
import { randomBytes } from 'node:crypto';

const ADMIN = randomBytes(12).toString('hex');
const preview = new Miniflare({
  host: '127.0.0.1',
  port: 0,
  https: true,
  modules: true,
  scriptPath: 'dist/_worker.js',
  compatibilityDate: '2025-11-04',
  bindings: {
    ADMIN,
    HOST: 'edge.example.org',
    PROFILE_TOKEN: crypto.randomUUID(),
  },
  kvNamespaces: process.env.PREVIEW_KV === '1' ? ['KV'] : [],
  cf: { colo: 'DEV', asn: 64500, country: 'Local' },
  outboundService: () => new Response('External fetch is disabled in preview', { status: 503 }),
});
const { origin } = await preview.ready;
console.log('本地控制台（临时 HTTPS 证书）', origin + '/admin');
console.log('临时管理员密码', ADMIN);
console.log('仅用于界面预览。按 Ctrl+C 停止，配置不会保存。');
process.once('SIGINT', () => preview.dispose());
