const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const view = document.body.dataset.view;
const paths = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  link: 'M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-2 2M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l2-2',
  node: 'M4 7h16M4 17h16M8 4v6M16 14v6',
  ip: 'M3 12h18M12 3a9 9 0 100 18 9 9 0 100-18M12 3a15 15 0 010 18 15 15 0 010-18',
  log: 'M3 12a9 9 0 119 9 9 9 0 01-8-5M3 5v7h6M12 7v5l3 2',
  plug: 'M9 2v5m6-5v5M5 7h14v3a7 7 0 01-14 0zM12 17v5',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  exit: 'M10 3H4v18h6M9 12h12m-5-5 5 5-5 5',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  reload: 'M20 11a8 8 0 10-2 7M20 4v7h-7',
  key: 'M14 15a6 6 0 10-5-5l-7 7v5h5v-3h3v-3zM16 7h.1',
  shield: 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8.5 11.5l2.5 2.5 5-5',
  bolt: 'M13 2L4 14h7l-1 8 10-13h-8z',
  cloud: 'M6 18a5 5 0 110-10 7 7 0 0113 2 4 4 0 010 8z',
  menu: 'M3 5h18M3 12h18M3 19h18',
  eye: 'M2 12q10-16 20 0-10 16-20 0M9 12a3 3 0 106 0 3 3 0 10-6 0',
  check: 'M4 12l5 5L20 6',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M7 12a5 5 0 1010 0 5 5 0 10-10 0',
  server: 'M3 4h18v6H3zM3 14h18v6H3zM7 7h1M7 17h1',
  close: 'M5 5l14 14M19 5 5 19',
};
const icon = (name) => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
const brand = `<div class="brand"><svg viewBox="0 0 36 36" aria-hidden="true"><path d="M3 27 16 5h6L9 27zm11 0 10-17 3 5-4 7h7l3 5z"/></svg>RelayNest</div>`;
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
let timer;
function notify(text, error = false) {
  const t = $('#toast');
  t.hidden = false;
  t.className = error ? 'error' : '';
  t.textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => (t.hidden = true), 3200);
}
function draw() {
  const canvas = $('canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = Math.min(devicePixelRatio, 2);
  canvas.width = w * d;
  canvas.height = h * d;
  ctx.scale(d, d);
  const login = view !== 'admin';
  const a = login ? 1 : 0.75;
  for (let j = 0; j < 51; j++) {
    const z = j / 50;
    ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const x = i / 180;
      const y =
        0.56 +
        (z - 0.5) * 0.56 +
        a * (0.32 * Math.sin(x * 6.4 + z * 2.4 - 1.5) + 0.15 * Math.sin(9 * x - z * 1.7)) +
        0.14 * (1 - x);
      ctx.lineTo(x * w, y * h);
    }
    ctx.lineWidth = j % 6 === 0 ? 1 : 0.65;
    ctx.strokeStyle = 'rgba(175,247,105,' + (0.13 + 0.55 * (1 - z)) + ')';
    ctx.stroke();
  }
}
window.addEventListener('resize', draw);
export { $, app, view, brand, esc, icon, draw, notify };
