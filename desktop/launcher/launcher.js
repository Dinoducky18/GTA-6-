// The launcher: pick HD, Full, Light or Mini; remembers the choice (in the app's settings file,
// through the main process) and can go straight into it next time after a short countdown.
'use strict';
(async () => {
  const api = window.sbsLauncher;
  const $ = (id) => document.getElementById(id);
  const info = api ? await api.info() : null;
  if (!info) return;
  const manual = new URLSearchParams(location.search).has('manual');
  let selected = info.available[info.edition] ? info.edition : (['light', 'mini', 'full', 'hd'].find((e) => info.available[e]) || 'light');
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
  // (round 21) A download with one edition in it is one game: no choice to make, a Play button.
  const have = cards.filter((c) => info.available[c.dataset.ed]);
  if (have.length === 1) {
    document.body.classList.add('one');
    $('sub').textContent = 'It opens in this window.';
    $('autoText').textContent = 'Start straight into the game next time';
    $('savesNote').textContent = 'Saves are kept on this computer.';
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
    const order = ['hd', 'full', 'light', 'mini'];
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      stopCountdown();
      let i = order.indexOf(selected);
      for (let k = 0; k < order.length; k++) { i = (i + (e.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length; if (info.available[order[i]]) break; }
      select(order[i]);
      document.querySelector(`.ed[data-ed="${order[i]}"]`).focus();
    }
  });
  $('play').focus();

  // Performance (desktop only)
  const perfBox = $('perf');
  let restartNeeded = false;
  const showRestart = () => { $('restart').hidden = !restartNeeded; };
  const fillPerf = async () => {
    const p = await api.perf();
    if (!p) { perfBox.hidden = true; return; }
    const g = p.gpu || {};
    const name = g.renderer || (g.devices && g.devices.find((d) => d.active) || {}).name || 'not reported';
    const gpuEl = $('gpu');
    gpuEl.textContent = '';
    const b = document.createElement('b'); b.textContent = name;
    gpuEl.append('Graphics card in use: ', b, g.hardware === false ? ' (software drawing: no graphics card is being used)' : '', g.driver ? ` · driver ${g.driver}` : '');
    for (const box of document.querySelectorAll('[data-perf]')) {
      const key = box.dataset.perf;
      box.checked = !!p.perf[key];
      const winOnly = key === 'dedicatedGpu' || key === 'angleD3d11';
      if (winOnly && p.platform !== 'win32') { box.disabled = true; box.closest('label').title = 'Windows only'; }
      if (key === 'angleD3d11' && p.perf.angleFailed) box.closest('label').title = 'Direct3D 11 failed on this computer and was switched off';
      box.onchange = async () => {
        await api.setPerf(key, box.checked);
        if (box.dataset.restart) { restartNeeded = true; showRestart(); }
      };
    }
    $('cacheInfo').textContent = p.cacheBytes ? `Cache: ${(p.cacheBytes / 1048576).toFixed(1)} MB (makes the next start faster)` : '';
  };
  $('resetCache').addEventListener('click', async () => {
    $('resetCache').disabled = true;
    await api.resetCaches();
    $('cacheInfo').textContent = 'The shader and code caches will be cleared at the next start.';
    restartNeeded = true; showRestart();
  });
  $('restart').addEventListener('click', () => api.relaunch());
  fillPerf();

  // (round 26) HD textures built on this PC (desktop/hdtex.js): on / paused / off, what is built, delete
  const hd = api.hdTex;
  const gb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e6)} MB`);
  const showHd = (st) => {
    if (!st) { $('hdtex').hidden = true; return; }
    for (const r of document.querySelectorAll('input[name="hdtex"]')) r.checked = r.value === st.mode;
    const est = st.edition && st.estimate[st.edition] ? st.estimate[st.edition] : st.estimate.hd;
    const left = st.total > st.done ? st.total - st.done : 0;
    const time = left && st.perMapSec ? ` About ${Math.max(1, Math.round(left * st.perMapSec / 60))} minutes of building left at the speed measured on this computer (game time while idle or paused).` : left ? ' The time depends on the computer: from under an hour with an NPU to several hours on the processor alone, spread over the times the game is idle.' : '';
    $('hdtexInfo').textContent = `Built: ${gb(st.bytes)} in ${st.files} files${st.total ? ` (${Math.min(st.done, st.total)} of ${st.total} surfaces)` : ''}. A full set takes about ${gb(est)} of disk space.${time}${st.mode === 'off' ? ' Now off: the game looks as the game file ships it.' : st.mode === 'paused' ? ' Now paused.' : ''}`;
    $('hdtexDelete').disabled = !st.files;
  };
  if (hd) {
    hd.status().then(showHd).catch(() => showHd(null));
    for (const r of document.querySelectorAll('input[name="hdtex"]')) r.addEventListener('change', async () => { if (r.checked) showHd(await hd.set(r.value)); });
    $('hdtexDelete').addEventListener('click', async () => {
      $('hdtexDelete').disabled = true;
      const st = await hd.remove();
      showHd(st);
      $('hdtexFreed').textContent = st ? `Deleted: ${gb(st.freed)} freed.${st.mode === 'on' ? ' They are built again while you play; choose Paused or Off to stop that.' : ''}` : '';
    });
  } else $('hdtex').hidden = true;

  // Straight into the last edition, unless the player came back here on purpose.
  if (info.autoStart && !manual && info.available[selected]) {
    let n = info.test ? 1 : 3;
    const name = { hd: 'HD', full: 'Full', light: 'Light', mini: 'Mini' }[selected];
    $('cdText').textContent = have.length === 1 ? `Starting in ${n}…` : `Starting the ${name} edition in ${n}…`;
    $('countdown').hidden = false;
    timer = setInterval(() => {
      n -= 1;
      if (n <= 0) { start(selected); return; }
      $('cdText').textContent = have.length === 1 ? `Starting in ${n}…` : `Starting the ${name} edition in ${n}…`;
    }, 1000);
  }
})();
