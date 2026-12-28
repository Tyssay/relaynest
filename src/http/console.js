import client from '../../web/app.js';
import styles from '../../web/styles.css';

const baseHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

export function consoleAsset(path) {
  if (path === '/ui/app.js')
    return new Response(client, {
      headers: { ...baseHeaders, 'Content-Type': 'text/javascript; charset=utf-8' },
    });
  if (path === '/ui/styles.css')
    return new Response(styles, { headers: { ...baseHeaders, 'Content-Type': 'text/css; charset=utf-8' } });
  return new Response(null, { status: 404 });
}

export function consolePage(view, status = 200) {
  const title = { admin: '控制台', login: '管理员登录', noADMIN: '服务配置' }[view];
  return new Response(
    `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#101412">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23c2f776'/%3E%3Cpath d='M6 22L16 6l10 16H14l4-6' stroke='%230f1711' fill='none' stroke-width='3'/%3E%3C/svg%3E">
<title>${title} · RelayNest</title><link rel="stylesheet" href="/ui/styles.css">
<script type="module" src="/ui/app.js"></script></head>
<body data-view="${view}"><div id="app"><noscript>请启用 JavaScript 以使用控制台。</noscript></div>
<div id="toast" role="status" aria-live="polite" hidden></div></body></html>`,
    { status, headers: { ...baseHeaders, 'Content-Type': 'text/html; charset=utf-8' } },
  );
}
