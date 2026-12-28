import { notify } from './ui.js';
export async function api(path, data) {
  const init = { headers: { 'X-Console': '1' }, cache: 'no-store' };
  if (data !== undefined) {
    init.method = 'POST';
    init.body = typeof data === 'string' ? data : JSON.stringify(data);
    init.headers['Content-Type'] = typeof data === 'string' ? 'text/plain' : 'application/json';
  }
  const res = await fetch('/admin/' + path, init);
  if (res.redirected) {
    location.replace('/login');
    throw Error('请重新登录');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) throw Error(json?.error || '请求失败，请检查配置和网络');
  return json;
}
export async function copy(id, cfg) {
  let text;
  if (id === 'private' || id === 'uri') {
    const { url } = await api('profile-url', {});
    text = url + (id === 'uri' ? '&format=uri' : '');
  } else if (id === 'node') text = cfg.LINK;
  else text = location.origin + '/sub?target=' + id + '&token=' + encodeURIComponent(cfg.优选订阅生成.TOKEN);
  return copyText(text);
}
export async function copyText(text) {
  if (!text) throw Error('当前没有可用的链接');
  try {
    await navigator.clipboard.writeText(text);
    notify('已复制到剪贴板');
  } catch {
    prompt('浏览器禁止自动复制，请手动复制', text);
  }
}

export async function submit(form, cfg) {
  const v = Object.fromEntries(new FormData(form));
  const next = structuredClone(cfg);
  const s = next.优选订阅生成;
  if (form.id === 'settings') {
    next.协议类型 = v.protocol;
    next.传输协议 = v.transport || 'ws';
    next.PATH = v.path.trim();
    s.SUBNAME = v.name.trim();
    s.SUBUpdateTime = Number(v.hours);
    if (!s.SUBNAME) throw Error('请填写订阅名称');
    next.反代.PROXYIP = v.proxy.trim() || 'auto';
    next.随机路径 = !!v.random;
    next.启用0RTT = !!v.early;
    next.ECH = !!v.ech;
    next.连接复用.启用 = !!v.mux;
    next.订阅转换配置.SUBAPI = v.converter.trim();
    next.订阅转换配置.SUBCONFIG = v.template.trim();
  } else if (form.id === 'addresses') {
    s.local = v.source !== 'remote';
    s.本地IP库.随机IP = v.source === 'random';
    if (v.source === 'manual') {
      if (form.elements.entries.readOnly || !v.entries.trim()) throw Error('请先加载并填写地址列表');
      await api('ADD.txt', v.entries.trim());
    } else if (v.source === 'remote') {
      s.SUB = v.remote.trim();
      if (!s.SUB) throw Error('请填写生成器域名');
    } else {
      s.本地IP库.随机数量 = Number(v.count);
      s.本地IP库.指定端口 = Number(v.port) || -1;
    }
  } else if (form.id === 'cf') {
    await api('cf.json', v);
    return;
  } else if (form.id === 'tg') {
    if (v.BotToken) {
      if (!v.ChatID) throw Error('请填写会话 ID');
      await api('tg.json', { BotToken: v.BotToken, ChatID: v.ChatID });
    } else if (v.enabled && (!cfg.TG.BotToken || v.ChatID !== cfg.TG.ChatID))
      throw Error('请填写机器人令牌和会话 ID');
    next.TG.启用 = !!v.enabled;
  }
  delete next.LINK;
  delete next.完整节点路径;
  delete next.加载时间;
  delete s.TOKEN;
  next.CF = {};
  next.TG = { 启用: next.TG.启用 };
  await api('config.json', next);
}
