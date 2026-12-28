import { request } from 'node:https';
import { isIP } from 'node:net';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { parseEdges, sampleEdges } from '../src/subscriptions/edges.js';
import { summarize } from '../web/latency.js';

export function workerHost(raw) {
  const url = new URL(raw);
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    isIP(url.hostname) ||
    !url.hostname.includes('.') ||
    !/^[a-z\d.-]+$/.test(url.hostname)
  )
    throw Error('请输入自己的 Worker HTTPS 域名，不要提供订阅链接或凭证。');
  return url.hostname;
}

// Connect to the chosen edge while validating the actual Worker hostname and certificate.
// No cookie, password or subscription token is sent.
export async function probeEdge(host, ip, send = request) {
  const nonce = randomUUID();
  const start = performance.now();
  return new Promise((resolve, reject) => {
    const req = send(
      {
        hostname: ip || host,
        servername: host,
        headers: { Host: host },
        port: 443,
        path: '/ui/rtt?id=' + nonce,
        method: 'GET',
        agent: false,
        rejectUnauthorized: true,
        signal: AbortSignal.timeout(3500),
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.destroy();
          reject(Error('HTTP ' + res.statusCode));
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('error', reject);
        res.on('data', (chunk) => {
          body += chunk;
          if (body.length > 512) res.destroy(Error('Unexpected response'));
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            if (parsed.nonce !== nonce || typeof parsed.colo !== 'string') throw Error('Probe mismatch');
            resolve({ ms: performance.now() - start, colo: parsed.colo });
          } catch (err) {
            reject(err);
          }
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

export async function compareEdges(host, ips, probe = probeEdge) {
  const samples = new Map(ips.map((ip) => [ip, []]));
  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < ips.length; i += 2) {
      await Promise.all(
        ips.slice(i, i + 2).map(async (ip) => {
          try {
            samples.get(ip).push(await probe(host, ip));
          } catch (err) {
            samples.get(ip).push({ error: err.code || 'failed' });
          }
        }),
      );
    }
  }
  return Array.from(samples, ([ip, list]) => ({
    ip,
    ...summarize(list),
    colo: [...new Set(list.map((s) => s.colo).filter(Boolean))].join('/'),
  })).sort((a, b) => b.success - a.success || a.median - b.median);
}

async function main([raw, values]) {
  if (!raw) throw Error('用法: npm run measure -- https://你的Worker域名 [逗号分隔的候选IP]');
  const host = workerHost(raw);
  const ips = values ? parseEdges(values) : sampleEdges();
  try {
    await probeEdge(host, null);
  } catch {
    throw Error('当前域名未返回有效的 RelayNest 测试响应。请确认部署版本和 HTTPS 证书。');
  }
  console.log('正在测试 ' + ips.length + ' 个入口，每个入口建立 3 次独立 HTTPS 连接…');
  const results = await compareEdges(host, ips);
  console.table(
    results.map(({ ip, success, median, max, colo }) => ({
      IP: ip,
      机房: colo || '—',
      成功: success + '/3',
      中位毫秒: median?.toFixed(1) ?? '—',
      最高毫秒: max?.toFixed(1) ?? '—',
    })),
  );
  const best = results.filter((row) => row.success >= 2).slice(0, 3);
  if (!best.length) throw Error('没有至少成功 2 次的入口，请保留域名节点。');
  console.log('推荐入口（优先成功次数，再比较中位延迟）');
  console.log(best.map((row) => row.ip).join(','));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
