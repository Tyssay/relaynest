export function summarize(samples) {
  const values = samples.map((s) => s.ms).filter(Number.isFinite);
  const sorted = values.slice().sort((a, b) => a - b);
  const n = sorted.length;
  return {
    success: n,
    total: samples.length,
    median: n ? (sorted[(n - 1) >> 1] + sorted[n >> 1]) / 2 : null,
    min: sorted[0] ?? null,
    max: sorted[n - 1] ?? null,
  };
}

async function probe(signal) {
  const id = crypto.randomUUID();
  const ctrl = new AbortController();
  const cancel = () => ctrl.abort();
  const timer = setTimeout(cancel, 3500);
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const start = performance.now();
    const response = await fetch('/ui/rtt?id=' + id, {
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'manual',
      signal: ctrl.signal,
    });
    if (response.type === 'opaqueredirect') return { error: '重定向' };
    if (!response.ok) return { error: 'HTTP ' + response.status };
    const data = await response.json();
    if (data.nonce !== id) return { error: '响应不匹配' };
    return { ms: performance.now() - start, colo: data.colo };
  } catch (e) {
    if (signal.aborted) throw e;
    return { error: ctrl.signal.aborted ? '超时' : '请求失败' };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

export async function measure(signal, update, request = probe) {
  const samples = [];
  const warmup = await request(signal);
  for (let i = 0; i < 7; i++) {
    if (signal.aborted) return;
    const sample = await request(signal);
    if (signal.aborted) return;
    samples.push(sample);
    update(samples.slice(), warmup);
    if (i !== 6) await new Promise((resolve) => setTimeout(resolve, 180));
  }
}
