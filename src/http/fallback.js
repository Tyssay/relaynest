// Adapted from cmliu/edgetunnel on 2026-12-28. See LICENSE and README.upstream.md.
import { nginx } from './home.js';

async function fallback({ env, request, UA, url }) {
  let 伪装页URL = env.URL || 'nginx',
    伪装页基础路径 = '';
  if (伪装页URL && 伪装页URL !== 'nginx') {
    伪装页URL = 伪装页URL.trim().replace(/\/$/, '');
    if (/^\d+$/.test(伪装页URL)) {
      伪装页基础路径 = '/cdn-cgi/error/' + 伪装页URL;
      伪装页URL = 'https://challenges.cloudflare.com';
    } else {
      if (!伪装页URL.match(/^https?:\/\//i)) 伪装页URL = 'https://' + 伪装页URL;
      if (伪装页URL.toLowerCase().startsWith('http://')) 伪装页URL = 'https://' + 伪装页URL.substring(7);
      try {
        const u = new URL(伪装页URL);
        伪装页URL = u.protocol + '//' + u.host;
      } catch (e) {
        伪装页URL = 'nginx';
      }
    }
  }

  try {
    const 反代URL = new URL(伪装页URL),
      新请求头 = new Headers(request.headers);
    新请求头.delete('Cookie');
    新请求头.delete('Authorization');
    新请求头.set('Host', 反代URL.host);
    新请求头.set('Referer', 反代URL.origin);
    新请求头.set('Origin', 反代URL.origin);
    if (!新请求头.has('User-Agent') && UA && UA !== 'null') 新请求头.set('User-Agent', UA);
    const 反代路径 = 伪装页基础路径 && url.pathname === '/' ? 伪装页基础路径 : url.pathname;
    const 反代响应 = await fetch(反代URL.origin + 反代路径 + url.search, {
      method: request.method,
      headers: 新请求头,
      body: request.body,
      cf: request.cf,
    });
    const 内容类型 = 反代响应.headers.get('content-type') || '';
    // 只处理文本类型的响应
    if (/text|javascript|json|xml/.test(内容类型)) {
      const 响应内容 = (await 反代响应.text()).replaceAll(反代URL.host, url.host);
      const 响应头 = new Headers(反代响应.headers);
      响应头.set('Cache-Control', 'no-store');
      响应头.delete('content-encoding');
      响应头.delete('content-length');
      响应头.delete('transfer-encoding');
      return new Response(响应内容, { status: 反代响应.status, headers: 响应头 });
    }
    return 反代响应;
  } catch (error) {}
  return new Response(await nginx(), {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=UTF-8' },
  });
}

export { fallback };
