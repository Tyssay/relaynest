import { consoleAsset, consolePage } from './http/console.js';
import { resolveIdentity } from './config/identity.js';
import { serveProfiles } from './subscriptions/profiles.js';
// Adapted from cmliu/edgetunnel on 2026-12-28. See LICENSE and README.upstream.md.
import { MD5MD5, 整理成数组 } from './core/encoding.js';
import { setDebug, log } from './core/log.js';
import { dialOptions } from './core/options.js';
import { EDT_版本号 } from './core/constants.js';
import { 获取本机标识 } from './transports/identity.js';
import { handleTelegram } from './integrations/telegram.js';
import { parseRouting } from './outbound/routing.js';
import { handleWebSocket } from './transports/websocket.js';
import { handleGrpc } from './transports/grpc.js';
import { handleXHttp } from './transports/xhttp.js';
import { handleAdmin } from './admin/handler.js';
import { handleSubscription } from './subscriptions/handler.js';
import { fallback } from './http/fallback.js';

export default {
  async fetch(request, env, ctx) {
    let 请求URL文本 = request.url.replace(/%5[Cc]/g, '').replace(/\\/g, '');
    const 请求URL锚点索引 = 请求URL文本.indexOf('#');
    const 请求URL主体部分 = 请求URL锚点索引 === -1 ? 请求URL文本 : 请求URL文本.slice(0, 请求URL锚点索引);
    if (!请求URL主体部分.includes('?') && /%3f/i.test(请求URL主体部分)) {
      const 请求URL锚点部分 = 请求URL锚点索引 === -1 ? '' : 请求URL文本.slice(请求URL锚点索引);
      请求URL文本 = 请求URL主体部分.replace(/%3f/i, '?') + 请求URL锚点部分;
    }
    const url = new URL(请求URL文本);
    if (url.pathname === '/ui/rtt') {
      const nonce = url.searchParams.get('id');
      if (request.method !== 'GET' || !/^[a-f0-9-]{36}$/.test(nonce || ''))
        return new Response(null, { status: 400 });
      return Response.json(
        { nonce, colo: request.cf?.colo ?? '' },
        { headers: { 'Cache-Control': 'no-store, no-transform' } },
      );
    }
    if (url.pathname.startsWith('/ui/')) return consoleAsset(url.pathname);
    const UA = request.headers.get('User-Agent') || 'null';
    const upgradeHeader = (request.headers.get('Upgrade') || '').toLowerCase(),
      contentType = (request.headers.get('content-type') || '').toLowerCase();
    const { 管理员密码, 加密秘钥, userID, host, uuidRegex } = await resolveIdentity(env, url);
    const 访问路径 = url.pathname.slice(1).toLowerCase();
    if (访问路径 === 'profiles') return serveProfiles({ request, url, env, host, userID });
    setDebug(['1', 'true'].includes(env.DEBUG));
    const options = await dialOptions(env, request);
    let 默认反代IP = '';
    if (env.PROXYIP) {
      const proxyIPs = await 整理成数组(env.PROXYIP);
      默认反代IP = proxyIPs[Math.floor(Math.random() * proxyIPs.length)];
    }
    const 访问IP =
      request.headers.get('CF-Connecting-IP') ||
      request.headers.get('True-Client-IP') ||
      request.headers.get('X-Real-IP') ||
      request.headers.get('X-Forwarded-For') ||
      request.headers.get('Fly-Client-IP') ||
      request.headers.get('X-Appengine-Remote-Addr') ||
      request.headers.get('X-Cluster-Client-IP') ||
      '未知IP';
    const [本机标识头, 本机标识键] = 获取本机标识(userID);

    if (
      访问路径 === 'api/v1/session' ||
      访问路径 === 'api/v1/ws' ||
      (url.pathname === '/' &&
        url.searchParams.has('bridge') &&
        (request.method === 'GET' || request.method === 'HEAD'))
    ) {
      const SECRET = 'dd' + userID.replace(/-/g, ''),
        BOOT = await MD5MD5(userID + url.hostname + 加密秘钥);
      return handleTelegram(request, SECRET, BOOT);
    } else if (访问路径 === 'version') {
      // 版本信息接口
      const 请求UUID = (url.searchParams.get('uuid') || '').toLowerCase();
      if (请求UUID === userID) return Response.json({ Version: EDT_版本号 });
    } else if (管理员密码 && upgradeHeader === 'websocket') {
      // WebSocket代理
      const 反代上下文 = { ...(await parseRouting(url, userID, 默认反代IP)), options };
      log(`[WebSocket] 命中请求`);
      return await handleWebSocket(request, userID, url, 反代上下文);
    } else if (
      管理员密码 &&
      !访问路径.startsWith('admin/') &&
      访问路径 !== 'login' &&
      request.method === 'POST'
    ) {
      // gRPC/埃克斯HTTP代理
      const 反代上下文 = { ...(await parseRouting(url, userID, 默认反代IP)), options };
      const 命中埃克斯HTTP特征 = !!request.headers.get(本机标识头) || !!url.searchParams.get(本机标识键);
      if (!命中埃克斯HTTP特征 && contentType.startsWith('application/grpc')) {
        log(`[gRPC] 命中请求`);
        return await handleGrpc(request, userID, 反代上下文);
      }
      log(`[埃克斯HTTP] 命中请求`);
      return await handleXHttp(request, userID, 反代上下文);
    } else {
      if (url.protocol === 'http:')
        return Response.redirect(url.href.replace(`http://${url.hostname}`, `https://${url.hostname}`), 301);
      if (!env.ADMIN) return consolePage('noADMIN', 404);
      const hasKV = typeof env.KV?.get === 'function';
      const 区分大小写访问路径 = url.pathname.slice(1);
      if (
        hasKV &&
        区分大小写访问路径 === 加密秘钥 &&
        加密秘钥 !== '勿动此默认密钥，有需求请自行通过添加变量KEY进行修改'
      ) {
        //快速订阅
        const params = new URLSearchParams(url.search);
        params.set('token', await MD5MD5(host + userID));
        return new Response('重定向中...', {
          status: 302,
          headers: { Location: `/sub?${params.toString()}` },
        });
      } else if (访问路径 === 'login') {
        //处理登录页面和登录请求
        const cookies = request.headers.get('Cookie') || '';
        const authCookie = cookies
          .split(';')
          .find((c) => c.trim().startsWith('auth='))
          ?.split('=')[1];
        if (authCookie == (await MD5MD5(UA + 加密秘钥 + 管理员密码)))
          return new Response('重定向中...', { status: 302, headers: { Location: '/admin' } });
        if (request.method === 'POST') {
          const formData = await request.text();
          const params = new URLSearchParams(formData);
          const 输入密码 = params.get('password');
          if (
            输入密码 === (typeof 管理员密码 === 'string' ? 管理员密码.replace(/[\r\n]/g, '') : 管理员密码)
          ) {
            // 密码正确，设置cookie并返回成功标记
            const 响应 = new Response(JSON.stringify({ success: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json;charset=utf-8' },
            });
            响应.headers.set(
              'Set-Cookie',
              `auth=${await MD5MD5(UA + 加密秘钥 + 管理员密码)}; Path=/; Max-Age=86400; HttpOnly; Secure; SameSite=Lax`,
            );
            return 响应;
          }
        }
        if (request.method === 'POST') return Response.json({ error: '密码不正确' }, { status: 401 });
        return consolePage('login');
      } else if (访问路径 === 'admin' || 访问路径.startsWith('admin/')) {
        //验证cookie后响应管理页面
        if (
          request.method === 'POST' &&
          request.headers.has('Origin') &&
          request.headers.get('Origin') !== url.origin
        )
          return new Response(null, { status: 403 });
        const result = await handleAdmin({
          request,
          UA,
          加密秘钥,
          管理员密码,
          访问路径,
          env,
          区分大小写访问路径,
          url,
          本机标识头,
          host,
          userID,
          options,
          ctx,
          访问IP,
        });
        result.headers.set('Cache-Control', 'private, no-store');
        return result;
      } else if (访问路径 === 'logout' || uuidRegex.test(访问路径)) {
        //清除cookie并跳转到登录页面
        const 响应 = new Response('重定向中...', { status: 302, headers: { Location: '/login' } });
        响应.headers.set('Set-Cookie', 'auth=; Path=/; Max-Age=0; HttpOnly');
        return 响应;
      } else if (访问路径 === 'sub') {
        if (!hasKV) return new Response(null, { status: 404 });
        const response = await handleSubscription({
          host,
          userID,
          env,
          url,
          UA,
          options,
          ctx,
          request,
          访问IP,
          本机标识头,
        });
        return response ?? new Response(null, { status: 404 });
      } else if (访问路径 === 'locations') {
        //反代locations列表
        const cookies = request.headers.get('Cookie') || '';
        const authCookie = cookies
          .split(';')
          .find((c) => c.trim().startsWith('auth='))
          ?.split('=')[1];
        if (authCookie && authCookie == (await MD5MD5(UA + 加密秘钥 + 管理员密码)))
          return fetch(
            new Request('https://speed.cloudflare.com/locations', {
              headers: { Referer: 'https://speed.cloudflare.com/' },
            }),
          );
      } else if (访问路径 === 'robots.txt')
        return new Response('User-agent: *\nDisallow: /', {
          status: 200,
          headers: { 'Content-Type': 'text/plain; charset=UTF-8' },
        });
    }

    if (!env.URL && url.pathname === '/')
      return new Response(null, { status: 302, headers: { Location: '/login' } });
    return fallback({ env, request, UA, url });
  },
};
