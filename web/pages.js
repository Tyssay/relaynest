import { esc, icon } from './ui.js';
const badge = (name, ok = true) => `<span class="badge ${ok ? '' : 'muted'}">${esc(name)}</span>`;
const action = (id, text) => `<a href="#${id}" class="more">${text}${icon('arrow')}</a>`;
function panel(title, body, extra = '') {
  return `<section><div class="panel-title"><h2>${title}</h2>${extra}</div>${body}</section>`;
}
const labels = {
  Admin_Login: '访问控制台',
  Get_SUB: '获取订阅',
  Save_Config: '保存配置',
  Save_Custom_IPs: '更新优选地址',
  Init_Config: '重置配置',
  Get_Best_SUB: '获取优选订阅',
};
export { labels };
export function pages(cfg, status, logs) {
  function logRows(items, full = false) {
    if (!items.length) return `<p class="empty">${status.logging ? '暂无操作记录' : 'KV 日志记录已关闭'}</p>`;
    return items
      .map(
        (
          l,
        ) => `<div class="event"><span class="mini">${icon(l.TYPE === 'Admin_Login' ? 'shield' : l.TYPE === 'Get_SUB' ? 'link' : 'node')}</span><div><b>${esc(labels[l.TYPE] || l.TYPE)}</b>
 <p>${esc(l.IP)} &nbsp; ${esc(l.CC)}${full ? ' &nbsp; ' + esc(l.ASN) : ''}</p></div><time>${esc(new Date(l.TIME).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }))}</time></div>`,
      )
      .join('');
  }
  function overview() {
    const { hasKV } = status;
    const item = (i, title, sub, tag) =>
      `<div class="line"><span class="symbol">${icon(i)}</span><div><h3>${title}</h3><p>${esc(sub)}</p></div>${tag}</div>`;
    return `<div class="hero"><canvas aria-hidden="true"></canvas><div class="hero-text"><small><span class="pulse"></span> CLOUDFLARE WORKERS</small><h1>${esc(cfg.HOST)}</h1>
 <p>当前工作区${status.colo ? ' &nbsp; / &nbsp; ' + esc(status.colo) + ' 边缘机房' : ''}</p><a class="primary" href="#subscriptions">管理订阅 ${icon('arrow')}</a></div></div>
 <div class="cols">${panel('运行环境', item('cloud', 'Cloudflare Worker', '控制台与转发共用一个 Worker', badge('当前服务')) + item('server', 'Cloudflare KV', hasKV ? '配置与日志持久化' : '单 Worker 模式，无需存储', badge(hasKV ? '已绑定' : '可选', hasKV)), action('guide', '部署指南'))}
 ${panel('连接方式', item('shield', 'VLESS', 'WebSocket · TLS · 443/TCP', badge('已配置')) + item('link', '私有订阅', '由当前 Worker 生成', badge(status.available ? '可获取' : '未启用', status.available)), action('edges', 'IP 优选'))}</div>
 ${hasKV ? panel('最近操作', logRows(logs.slice(0, 4)), action('logs', '全部日志')) : panel('连接设备', '<p>在手机或电脑的客户端中导入 VLESS 节点。链接包含访问凭证，请妥善保管。</p><div class="links"><b>VLESS · WebSocket</b>' + copyButton('node', '复制节点') + '</div>', action('guide', '使用指南'))}`;
  }
  function copyButton(id, label = '复制链接', disabled = false) {
    return `<button type="button" data-copy="${id}" ${disabled ? 'disabled' : ''}>${icon('copy')}${label}</button>`;
  }
  function subscriptions() {
    return (
      (!status.hasKV
        ? panel(
            '单节点分享',
            '<div class="links"><b>VLESS · WebSocket · TLS</b>' + copyButton('node', '复制节点') + '</div>',
          )
        : '') +
      panel(
        '私有订阅',
        `<p>默认使用域名入口。如需多个 IP 或自动选线，请打开<a class="more" href="#edges">「IP 优选」</a>。</p>
 <div class="links"><div><b>Base64 订阅</b><p>适合支持分享链接列表的客户端</p></div>${copyButton('private', '复制订阅', !status.available)}</div>
 <div class="links"><div><b>明文订阅</b><p>每个节点一行，便于单独导入</p></div>${copyButton('uri', '复制订阅', !status.available)}</div>
 ${!status.available ? '<p class="notice">请在 Worker 中设置 ADMIN 和至少 32 位的 PROFILE_TOKEN。</p>' : ''}
 <p class="hint">订阅地址包含访问令牌。仅在受信任的客户端中使用。</p>`,
        badge(status.available ? '已启用' : '未启用', status.available),
      ) +
      (status.hasKV
        ? panel(
            '优选订阅',
            `<p>使用当前节点配置及优选地址。Clash、sing-box 格式会调用配置中的外部转换服务。</p>
 ${[
   ['mixed', '通用订阅'],
   ['clash', 'Clash'],
   ['singbox', 'sing-box'],
   ['node', '单节点分享'],
 ]
   .map(([k, n]) => `<div class="links"><b>${n}</b>${copyButton(k)}</div>`)
   .join('')}`,
            action('settings', '节点配置'),
          )
        : '')
    );
  }
  function field(name, label, value = '', attrs = '') {
    return `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
  }
  function select(name, label, value, options) {
    return `<label>${label}<select name="${name}">${options.map(([key, title]) => `<option value="${key}" ${key === value ? 'selected' : ''}>${title}</option>`).join('')}</select></label>`;
  }
  const toggle = (name, title, value) =>
    `<label class="check"><input type="checkbox" name="${name}" ${value ? 'checked' : ''}>${title}</label>`;
  const save = (text = '保存更改') =>
    `<div class="save"><button class="primary">${icon('check')}${text}</button></div>`;
  function settings() {
    const s = cfg.优选订阅生成;
    return `<form id="settings">${panel(
      '节点参数',
      `<p>仅影响优选订阅和单节点分享。私有订阅始终使用 VLESS / WebSocket。</p>
 <div class="fields">
 ${select('protocol', '协议', cfg.协议类型, [
   ['vless', 'VLESS'],
   ['trojan', 'Trojan'],
   ['ss', 'Shadowsocks'],
 ])}
 ${select('transport', '传输方式', cfg.传输协议, [
   ['ws', 'WebSocket'],
   ['grpc', 'gRPC'],
   ['xhttp', 'XHTTP'],
 ])}
 ${field('path', '连接路径' + (status.pathLocked ? ' · 环境变量已锁定' : ''), cfg.PATH, 'required pattern="/.*" ' + (status.pathLocked ? 'readonly' : ''))}
 ${field('name', '订阅名称', s.SUBNAME, 'required maxlength="70"')}
 ${field('hours', '更新间隔（小时）', s.SUBUpdateTime, 'type="number" min="1" max="720" required')}
 ${field('proxy', 'ProxyIP', cfg.反代.PROXYIP, 'placeholder="auto"')}
 </div><div class="toggles">${toggle('random', '随机路径', cfg.随机路径)}${toggle('early', '0-RTT', cfg.启用0RTT)}${toggle('ech', 'ECH', cfg.ECH)}${toggle('mux', 'XHTTP 连接复用', cfg.连接复用.启用)}</div>`,
    )}
 ${panel('订阅转换服务', `<div class="fields">${field('converter', '转换服务地址', cfg.订阅转换配置.SUBAPI, 'type="url" required')}${field('template', '规则模板地址', cfg.订阅转换配置.SUBCONFIG, 'type="url" required')}</div>${save()}`)}
 </form>`;
  }
  function addresses() {
    const s = cfg.优选订阅生成,
      lib = s.本地IP库;
    return panel(
      '地址来源',
      `<form id="addresses"><p>选择优选订阅的入口地址来源。不同入口可能连接到同一出口。</p>
 <div class="fields">${select('source', '来源', !s.local ? 'remote' : lib.随机IP ? 'random' : 'manual', [
   ['random', '随机网段'],
   ['manual', '自定义列表'],
   ['remote', '外部订阅生成器'],
 ])}
 <div data-source="random">${field('count', '随机数量', lib.随机数量, 'type="number" min="1" max="200" required')}</div>
 <div data-source="random">${field('port', '指定端口（默认 443）', lib.指定端口 < 1 ? '' : lib.指定端口, 'type="number" min="1" max="65535"')}</div>
 <div data-source="remote">${field('remote', '生成器域名', s.SUB, 'required placeholder="sub.example.org"')}</div></div>
 <label data-source="manual">地址列表 · 每行一个地址<textarea name="entries" rows="9" required placeholder="edge.example.org:443#入口一" spellcheck="false"></textarea></label>${save()}</form>`,
    );
  }
  function integrations() {
    const c = cfg.CF.Usage;
    return (
      panel(
        'Cloudflare 用量',
        `<form id="cf"><p>${c.success ? 'Workers ' + esc(c.workers) + ' 次 · Pages ' + esc(c.pages) + ' 次' : '尚未获取用量数据。填写账户 ID 和 API 令牌后即可查询。'}</p>
 <div class="fields">${field('AccountID', '账户 ID', '', 'required autocomplete="off"')}${field('APIToken', 'API 令牌', '', 'type="password" required autocomplete="new-password"')}</div>${save('保存 Cloudflare 配置')}</form>`,
        badge(cfg.CF.APIToken || cfg.CF.GlobalAPIKey || cfg.CF.UsageAPI ? '已配置' : '未配置', c.success),
      ) +
      panel(
        'Telegram 通知',
        `<form id="tg"><p>机器人凭证保存在 KV 中。通知包含请求来源和操作信息。</p>
 <div class="fields">${field('BotToken', '机器人令牌', '', 'type="password" autocomplete="new-password"')}${field('ChatID', '会话 ID', cfg.TG.ChatID, 'autocomplete="off"')}</div>
 ${toggle('enabled', '启用通知', cfg.TG.启用)}${save('保存通知设置')}</form>`,
        badge(cfg.TG.启用 ? '已启用' : '已关闭', cfg.TG.启用),
      )
    );
  }
  function guide() {
    return panel(
      '使用指南',
      `<article><h3>01 &nbsp; 部署 Worker</h3><p>上传构建产物并设置 ADMIN。通过 HTTPS 登录控制台，在订阅管理中复制节点链接，导入支持 VLESS 的客户端。</p><h3>02 &nbsp; 开启私有订阅</h3><p>设置至少 32 个字符的随机 PROFILE_TOKEN。重新部署后，手机和电脑都可以使用同一份私有订阅。请勿公开链接。</p><h3>03 &nbsp; 按需保存配置</h3><p>单个 Worker 即可提供基本功能。若需要保存节点配置、自定义地址或查看操作日志，可选绑名为 KV 的 Cloudflare KV 命名空间。</p><h3>04 &nbsp; 验证连接</h3><p>状态标签反映配置是否齐全。请用客户端实际测试线路，域名、端口和网络环境都会影响可用性。</p></article>`,
      action('subscriptions', '管理订阅'),
    );
  }
  function activity() {
    return panel(
      '操作记录',
      `<div class="filter"><input id="filter" type="search" placeholder="搜索操作、IP 或地区" aria-label="搜索日志"></div><div id="events"></div><button id="more" hidden>加载更多</button>`,
      badge(status.logging ? '记录已启用' : '记录已关闭', status.logging),
    );
  }
  return { overview, subscriptions, settings, addresses, logs: activity, integrations, guide, logRows };
}
