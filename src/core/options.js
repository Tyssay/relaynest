// Adapted from cmliu/edgetunnel on 2026-12-28. See LICENSE and README.upstream.md.
import { 整理成数组 } from './encoding.js';
import { detectCarrier } from './carrier.js';

const 默认白名单 = [
  '*tapecontent.net',
  '*cloudatacdn.com',
  '*loadshare.org',
  '*cdn-centaurus.com',
  'scholar.google.com',
];
async function dialOptions(env, request) {
  const extra = env.GO2SOCKS5 ? await 整理成数组(env.GO2SOCKS5) : [];
  return {
    SOCKS5白名单: [...new Set([...默认白名单, ...extra])],
    TCP并发拨号数: Math.max(
      1,
      Number(env.TCP_CONCURRENT_DIAL) || (detectCarrier(request) === 'cmcc' ? 1 : 2),
    ),
    反代并发拨号数: Math.max(1, Number(env.PROXY_CONCURRENT_DIAL) || 1),
    预加载竞速拨号: ['1', 'true'].includes(env.PRELOAD_RACE_DIAL),
  };
}

export { dialOptions };
