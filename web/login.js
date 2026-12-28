import { $, app, view, brand, icon, draw, esc } from './ui.js';
export function landing() {
  const login = view === 'login';
  app.innerHTML = `<div class="landing"><div class="visual">${brand}<canvas aria-hidden="true"></canvas>
 <div class="visual-copy"><small>EDGE NETWORK &nbsp; / &nbsp; 01</small><h1>Relay<em>Nest</em></h1><p>跨设备管理你的边缘代理与订阅。</p></div>
 <div class="visual-meta">VLESS &nbsp; &nbsp; / &nbsp; &nbsp; WEBSOCKET + TLS</div></div>
 <main class="auth"><div>${brand}<span class="symbol">${icon(login ? 'key' : 'server')}</span>
 <h1>${login ? '登录控制台' : '完成服务配置'}</h1><p>${login ? esc(location.hostname) : '请为 Worker 添加 ADMIN Secret 并重新部署。'}</p>
 ${
   login
     ? `<form id="login"><label>管理员密码<div class="secret"><input name="password" required autocomplete="current-password" autofocus type="password" placeholder="输入管理员密码"><button type="button" aria-label="显示密码" id="reveal">${icon('eye')}</button></div></label>
 <p id="error" role="alert"></p><button class="primary">登录 ${icon('arrow')}</button></form>`
     : '<button id="retry" class="primary">重新检查</button>'
 }
 </div></main></div>`;
  draw();
  if (!login) {
    $('#retry').onclick = () => location.reload();
    return;
  }
  $('#reveal').onclick = (event) => {
    const input = $('input');
    input.type = input.type === 'password' ? 'text' : 'password';
    event.currentTarget.setAttribute('aria-label', input.type === 'password' ? '显示密码' : '隐藏密码');
  };
  $('#login').onsubmit = async (event) => {
    event.preventDefault();
    const button = $('#login .primary');
    button.disabled = true;
    try {
      const res = await fetch('/login', {
        method: 'POST',
        body: new URLSearchParams(new FormData(event.target)),
      });
      if (!res.ok || !(await res.json()).success) throw Error('登录失败，请检查密码');
      location.replace('/admin');
    } catch (err) {
      $('#error').textContent = err.message;
      button.disabled = false;
    }
  };
}
