import { edgePage, bindEdges, stopMeasurement } from './edges.js';
import { $, app, view, brand, icon, draw, notify } from './ui.js';
import { landing } from './login.js';
import { pages, labels } from './pages.js';
import { api, submit, copy } from './api.js';
const optionalPages = ['settings', 'addresses', 'logs', 'integrations'];
let cfg,
  status,
  logs = [],
  dirty = false,
  loading = false;
const nav = {
  overview: ['grid', '概览'],
  edges: ['bolt', 'IP 优选'],
  subscriptions: ['link', '订阅管理'],
  settings: ['node', '节点配置'],
  addresses: ['ip', '优选地址'],
  logs: ['log', '操作日志'],
  integrations: ['plug', '服务集成'],
  guide: ['book', '使用指南'],
};
function shell() {
  app.innerHTML = `<div class="shell">
 <button id="veil" aria-label="关闭导航"></button>
 <aside>${brand}<nav>${Object.entries(nav)
   .map(
     ([id, [i, name]], n) =>
       `${n === 0 ? '<small>工作区</small>' : n === 5 ? '<small>系统</small>' : ''}<a href="#${id}" id="go-${id}">${icon(i)}${name}</a>`,
   )
   .join('')}</nav>
 <div class="account"><b> A </b><div>管理员<span>Administrator</span></div><a href="/logout" title="退出登录" aria-label="退出登录">${icon('exit')}</a></div></aside>
 <div class="workspace"><header><button id="menu" aria-label="打开导航">${icon('menu')}</button><span>控制台</span> <i>/</i> <strong id="crumb"></strong><div class="tools"><span id="sync"></span>
 <button title="刷新数据" aria-label="刷新数据" id="refresh">${icon('reload')}</button><button title="切换主题" aria-label="切换主题" id="theme">${icon('sun')}</button></div></header>
 <main id="main" aria-live="polite">正在加载配置…</main></div></div>`;
  $('#theme').onclick = () => {
    document.body.classList.toggle('light');
    localStorage.setItem('theme', document.body.classList.contains('light') ? 'light' : 'dark');
    draw();
  };
  if (localStorage.getItem('theme') === 'light') document.body.classList.add('light');
  $('#menu').onclick = () => document.body.classList.add('open');
  $('#veil').onclick = () => document.body.classList.remove('open');
  $('#refresh').onclick = () => {
    if (allowLeave()) load();
  };
  window.addEventListener('hashchange', () => {
    if (cfg) render();
  });
  window.addEventListener('beforeunload', (event) => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  $('nav').onclick = (e) => {
    if (e.target.closest('a')) {
      document.body.classList.remove('open');
      if (!allowLeave()) e.preventDefault();
    }
  };
}
function allowLeave() {
  if (dirty && !confirm('离开后会丢失未保存的修改，确定继续？')) return false;
  return true;
}
async function load() {
  if (loading) return;
  loading = true;
  $('#refresh').disabled = true;
  try {
    const data = await Promise.all([api('config.json'), api('status.json'), api('log.json')]);
    [cfg, status, logs] = data;
    for (const id of optionalPages) $('#go-' + id).hidden = !status.hasKV;
    $('nav small:nth-of-type(2)').hidden = !status.hasKV;
    logs = logs.slice().sort((a, b) => b.TIME - a.TIME);
    $('#sync').textContent = '更新于 ' + new Date().toLocaleTimeString('zh-CN', { hour12: false });
    render();
  } catch (err) {
    notify(err.message, true);
    if (!cfg) $('#main').textContent = '加载失败，请点击右上角刷新。';
  } finally {
    loading = false;
    $('#refresh').disabled = false;
  }
}
function showSource() {
  const f = $('#addresses');
  for (const el of f.querySelectorAll('[data-source]')) {
    el.hidden = f.elements.source.value !== el.dataset.source;
    $('input,textarea', el).disabled = el.hidden;
  }
}
function render() {
  stopMeasurement();
  dirty = false;
  const requested = location.hash.slice(1);
  const id =
    Object.hasOwn(nav, requested) && (status.hasKV || !optionalPages.includes(requested))
      ? requested
      : 'overview';
  const name = nav[id][1];
  $('#crumb').textContent = name;
  document.title = name + ' · RelayNest';
  for (const el of document.querySelectorAll('nav a')) {
    if (el.id === 'go-' + id) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  }
  const screens = pages(cfg, status, logs);
  const page = id === 'edges' ? () => edgePage(status) : screens[id];
  $('#main').innerHTML = page();
  window.scrollTo(0, 0);
  draw();
  if (id === 'edges') bindEdges();
  if (id === 'logs') {
    let count = 40;
    const filter = () => {
      const query = $('#filter').value.trim().toLowerCase();
      const results = logs.filter((l) =>
        [labels[l.TYPE], l.TYPE, l.IP, l.CC, l.ASN].join(' ').toLowerCase().includes(query),
      );
      $('#events').innerHTML =
        query && !results.length
          ? '<p class="empty">没有匹配的记录</p>'
          : screens.logRows(results.slice(0, count), true);
      $('#more').hidden = count >= results.length;
    };
    $('#filter').oninput = () => {
      count = 40;
      filter();
    };
    $('#more').onclick = () => {
      count += 40;
      filter();
    };
    filter();
  }
  if (id === 'addresses') {
    const form = $('#addresses');
    form.elements.source.onchange = showSource;
    showSource();
    const entries = form.elements.entries;
    entries.readOnly = true;
    api('addresses')
      .then(({ text }) => {
        entries.value = text;
        entries.readOnly = false;
      })
      .catch((err) => notify(err.message, true));
  }
  if (id === 'settings') {
    const f = $('#settings').elements;
    const update = () => {
      if (f.protocol.value === 'ss') f.transport.value = 'ws';
      f.transport.disabled = f.protocol.value === 'ss';
    };
    f.protocol.onchange = update;
    update();
  }
}
if (view === 'admin') {
  shell();
  $('#main').addEventListener('input', (e) => {
    if (e.target.closest('form')) dirty = true;
  });
  $('#main').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    b.disabled = true;
    try {
      await copy(b.dataset.copy, cfg);
    } catch (err) {
      notify(err.message, true);
    } finally {
      b.disabled = false;
    }
  });
  $('#main').addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = $('button.primary', e.target);
    b.disabled = true;
    try {
      await submit(e.target, cfg);
      dirty = false;
      notify('已保存，配置同步可能需要片刻');
      await load();
    } catch (err) {
      notify(err.message, true);
    } finally {
      b.disabled = false;
    }
  });
  await load();
} else landing();
