import { sampleEdges, parseEdges, MAX_EDGES } from '../src/subscriptions/edges.js';
import { $, icon, esc, notify } from './ui.js';
import { api, copyText } from './api.js';
import { measure, summarize } from './latency.js';

const savedKey = 'relaynest.candidates.v1';
function initial() {
  try {
    const raw = localStorage.getItem(savedKey);
    if (raw) return parseEdges(raw);
  } catch {}
  return sampleEdges();
}
let candidates = initial();
let checked = new Set(candidates);
let samples = [];
let machine = '';
let controller;
const ms = (n) => (Number.isFinite(n) ? n.toFixed(1) + ' ms' : '—');
export function stopMeasurement() {
  controller?.abort();
  controller = null;
}
export function edgePage(status) {
  return `<section class="edge-test">
 <div class="panel-title"><h2>当前入口延迟</h2><button class="primary" id="run">${icon('bolt')}开始测试</button></div>
 <p>本机浏览器 → ${esc(location.hostname)} · HTTPS 往返时间，可能复用已有连接。</p>
 <div id="samples"></div><p id="progress" role="status">预热 1 次，再连续采样 7 次。此项只测当前域名，不代表下方各 IP 的延迟。</p>
 </section>
 <section class="edge-pick">
 <div class="panel-title"><h2>候选入口 <span id="count"></span></h2><button id="shuffle">${icon('reload')}换一组</button></div>
 <p>选中要交给客户端测试的 Cloudflare IPv4 地址。始终保留域名入口，所有节点使用 443 端口。</p>
 <div class="ip-list" id="ip-list"></div>
 <div class="add-ip"><input id="ip" placeholder="添加已有的 Cloudflare IP" aria-label="Cloudflare IPv4 地址" autocomplete="off" maxlength="15"><button id="add">添加</button></div>
 <details class="compare"><summary>在电脑上逐个测 IP</summary>
 <p>在有 Node.js 的电脑上打开 RelayNest 仓库目录，运行以下命令。每个入口测试 3 次新建 HTTPS 连接，包含 TCP 和 TLS 握手。只发送随机校验值，不发送订阅凭证。</p>
 <code id="command"></code>
 <div class="add-ip"><input id="ranking" aria-label="推荐入口" placeholder="粘贴推荐 IP，用逗号分隔" maxlength="192"><button id="apply">替换列表</button></div>
 </details>
 <p class="hint">最多 ${MAX_EDGES} 个 IP。选择保存在此浏览器，已复制的订阅不会跟着改变。</p>
 </section>
 <section class="export">
 <div class="panel-title"><h2>客户端自动优选</h2><span class="badge">Mihomo</span></div>
 <p>导入后，客户端通过每个 VLESS 节点请求同一 HTTPS 测试地址。每 5 分钟复测，切换容差 30 ms。在客户端的 RelayNest 策略组里查看各条线路的真实测试结果。</p>
 <p class="hint">测试目标为 www.gstatic.com/generate_204，超时 5 秒。配置会将匹配的流量交给自动组，请作为独立配置导入。文件与链接都包含凭证。</p>
 <div class="edge-actions"><button id="download" class="primary">下载自动优选配置 ${icon('arrow')}</button>${status.available ? '<button id="auto-sub">复制自动优选订阅</button><button id="multi-sub">复制通用多节点订阅</button>' : ''}</div>
 <p class="hint">${status.available ? '通用订阅仅列出候选节点，需在客户端手动测试或设置策略。' : '无需订阅令牌即可下载。要复制订阅链接，请设置 PROFILE_TOKEN。'}</p>
 </section>`;
}
function chart() {
  const { success, total, median, min, max } = summarize(samples);
  const metrics = [
    ['中位延迟', ms(median)],
    ['最低延迟', ms(min)],
    ['最高延迟', ms(max)],
    ['成功请求', total ? success + ' / ' + total : '—'],
  ];
  const rows = Array.from({ length: 7 }, (_, i) => {
    const s = samples[i];
    const val = s?.ms;
    const height = s && Number.isFinite(val) ? Math.max(2, Math.round((42 * val) / Math.max(1, max))) : 2;
    const color = s?.error ? 'failed' : s ? 'measured' : 'waiting';
    return `<div class="sample ${color}"><svg viewBox="0 0 65 45" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="${45 - height}" width="65" height="${height}" rx="2"/></svg><span>${esc(s?.error ?? (s ? val.toFixed(1) : '—'))}</span></div>`;
  }).join('');
  $('#samples').innerHTML =
    `<div class="metrics">${metrics.map(([k, v]) => '<div><span>' + k + '</span><b>' + v + '</b></div>').join('')}</div><div class="sample-row" aria-label="各次延迟，单位毫秒">${rows}</div>`;
}
function list(reset = true) {
  if (reset) checked = new Set(candidates);
  $('#ip-list').innerHTML = candidates
    .map(
      (ip) =>
        `<label class="check"><input type="checkbox" value="${ip}" ${checked.has(ip) ? 'checked' : ''}> ${ip}</label>`,
    )
    .join('');
  updateCount();
}
const selection = () => Array.from(document.querySelectorAll('#ip-list input:checked'), (item) => item.value);
function updateCount() {
  const selected = selection();
  checked = new Set(selected);
  $('#command').textContent = !selected.length
    ? '请先选择要测试的地址。'
    : location.port || !location.hostname.includes('.') || /^[0-9.]+$/.test(location.hostname)
      ? '本地预览不测试公网入口。部署到 HTTPS 域名后再运行。'
      : 'npm run measure -- https://' + location.hostname + ' ' + selected.join(',');
  $('#count').textContent = selected.length + ' / ' + candidates.length;
  for (const button of document.querySelectorAll('.edge-actions button')) button.disabled = !selected.length;
  try {
    if (selected.length) localStorage.setItem(savedKey, selected.join(','));
    else localStorage.removeItem(savedKey);
  } catch {}
}
export function bindEdges() {
  list(false);
  chart();
  if (machine) $('#progress').textContent = machine;
  $('#ip-list').onchange = updateCount;
  $('#shuffle').onclick = () => {
    candidates = sampleEdges();
    list();
  };
  $('#apply').onclick = () => {
    try {
      const ips = parseEdges(
        $('#ranking')
          .value.trim()
          .replace(/\s*[,，]\s*/g, ','),
      );
      candidates = ips;
      list();
      $('#ranking').value = '';
      notify('已替换候选列表，可重新生成订阅');
    } catch {
      notify('请粘贴最多 12 个受支持的 Cloudflare IP', true);
    }
  };
  $('#ip').onkeydown = (e) => {
    if (e.key === 'Enter') $('#add').click();
  };
  $('#add').onclick = () => {
    try {
      const value = $('#ip').value.trim();
      if (!value || value.includes(',') || parseEdges(value).length !== 1) throw Error();
      if (candidates.includes(value) && !selection().includes(value)) {
        const input = Array.from(document.querySelectorAll('#ip-list input')).find(
          (el) => el.value === value,
        );
        input.checked = true;
        updateCount();
        $('#ip').value = '';
        return;
      }
      if (candidates.includes(value)) {
        notify('该地址已在列表中');
        return;
      }
      const current = selection();
      if (current.length >= MAX_EDGES) {
        notify('请先取消部分选择', true);
        return;
      }
      candidates = [...current, value];
      $('#ip').value = '';
      list();
    } catch {
      notify('请输入内置 Cloudflare 网段中的 IPv4 地址', true);
    }
  };
  const run = $('#run');
  run.onclick = async () => {
    if (controller) {
      controller.abort();
      return;
    }
    const instance = new AbortController();
    controller = instance;
    run.textContent = '停止测试';
    samples = [];
    chart();
    const progress = $('#progress');
    progress.textContent = '正在预热…';
    try {
      await measure(instance.signal, (data, warmup) => {
        samples = data;
        chart();
        const colos = [...new Set(data.map((s) => s.colo).filter(Boolean))];
        machine =
          (data.length === 7 ? '已完成' : '采样中') +
          ' · ' +
          data.length +
          '/7 · 预热 ' +
          (warmup.error ?? ms(warmup.ms)) +
          (colos.length ? ' · ' + colos.join(' / ') : '');
        progress.textContent = machine;
      });
    } catch (err) {
      if (!instance.signal.aborted) progress.textContent = machine = err.message;
    } finally {
      if (instance.signal.aborted)
        progress.textContent = machine = '已停止 · 完成 ' + samples.length + ' 次采样';
      if (controller === instance) controller = null;
      run.textContent = '重新测试';
    }
  };
  for (const button of document.querySelectorAll('.edge-actions button'))
    button.onclick = async () => {
      const ips = selection().join(',');
      if (!ips) return;
      button.disabled = true;
      try {
        if (button.id === 'download') {
          const { config } = await api('mihomo', { ips });
          const blob = URL.createObjectURL(new Blob([config], { type: 'application/x-yaml' }));
          const a = document.createElement('a');
          a.href = blob;
          a.download = 'RelayNest.yaml';
          a.click();
          setTimeout(() => URL.revokeObjectURL(blob), 30000);
        } else {
          const { url } = await api('profile-url', {});
          const link = new URL(url);
          link.searchParams.set('ips', ips);
          if (button.id === 'auto-sub') link.searchParams.set('format', 'mihomo');
          await copyText(link.href);
        }
      } catch (err) {
        notify(err.message, true);
      } finally {
        button.disabled = !selection().length;
      }
    };
}
