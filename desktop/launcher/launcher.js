// The launcher: pick Full, Light or Mini; remembers the choice (in the app's settings file,
// through the main process) and can go straight into it next time after a short countdown.
'use strict';
(async () => {
  const api = window.sbsLauncher;
  const $ = (id) => document.getElementById(id);
  const info = api ? await api.info() : null;
  if (!info) return;
  const manual = new URLSearchParams(location.search).has('manual');
  let selected = info.available[info.edition] ? info.edition : (['light', 'mini', 'full'].find((e) => info.available[e]) || 'light');
  const cards = [...document.querySelectorAll('.ed')];
  const auto = $('auto');
  auto.checked = info.autoStart;
  $('ver').textContent = `Version ${info.version}`;

  const mb = (n) => (n / 1048576).toFixed(n > 100 * 1048576 ? 0 : 1) + ' MB';
  for (const c of cards) {
    const ed = c.dataset.ed;
    const size = c.querySelector('.size');
    if (!info.available[ed]) { c.disabled = true; size.textContent = 'Not included in this download'; }
    else size.textContent = mb(info.sizes[ed]);
  }
  const select = (ed) => {
    if (!info.available[ed]) return;
    selected = ed;
    for (const c of cards) c.classList.toggle('sel', c.dataset.ed === ed);
  };
  select(selected);

  let timer = 0;
  const stopCountdown = () => { clearInterval(timer); timer = 0; $('countdown').hidden = true; };
  const start = async (ed) => {
    stopCountdown();
    $('play').disabled = true;
    for (const c of cards) c.disabled = true;
    $('play').textContent = 'Loading…';
    const ok = await api.start(ed, auto.checked);
    if (!ok) { $('play').disabled = false; $('play').textContent = 'Play'; for (const c of cards) c.disabled = !info.available[c.dataset.ed]; }
  };

  for (const c of cards) {
    c.addEventListener('click', () => { stopCountdown(); select(c.dataset.ed); });
    c.addEventListener('dblclick', () => start(c.dataset.ed));
  }
  $('play').addEventListener('click', () => start(selected));
  auto.addEventListener('change', () => { stopCountdown(); api.setAutoStart(auto.checked); });
  $('stay').addEventListener('click', stopCountdown);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && document.activeElement && document.activeElement.tagName !== 'BUTTON') start(selected);
    if (e.key === 'Escape') stopCountdown();
    const order = ['full', 'light', 'mini'];
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      stopCountdown();
      let i = order.indexOf(selected);
      for (let k = 0; k < 3; k++) { i = (i + (e.key === 'ArrowRight' ? 1 : 2)) % 3; if (info.available[order[i]]) break; }
      select(order[i]);
      document.querySelector(`.ed[data-ed="${order[i]}"]`).focus();
    }
  });
  $('play').focus();

  // Straight into the last edition, unless the player came back here on purpose.
  if (info.autoStart && !manual && info.available[selected]) {
    let n = info.test ? 1 : 3;
    const name = { full: 'Full', light: 'Light', mini: 'Mini' }[selected];
    $('cdText').textContent = `Starting the ${name} edition in ${n}…`;
    $('countdown').hidden = false;
    timer = setInterval(() => {
      n -= 1;
      if (n <= 0) { start(selected); return; }
      $('cdText').textContent = `Starting the ${name} edition in ${n}…`;
    }, 1000);
  }
})();
