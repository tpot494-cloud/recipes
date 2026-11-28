/* views-cook.js — cook mode: one big step at a time, screen kept awake, tap-to-start timers. */
(function (g) {
  const { esc, I, toast } = g.RAUI, S = g.RAStore, U = g.RAUnits;
  const pos = {};                          // current step per recipe
  const timers = {};                       // stepId → {end, total, label, done}
  let tick = null, wake = null, audio = null;

  const GENERIC = new Set(['powder', 'sauce', 'juice', 'extract', 'seasoning', 'mix', 'flake', 'leaves', 'chip', 'paste', 'water', 'oil']);
  /** Which ingredients a step mentions: the full name, or its last word when that word is specific. */
  function usesFor(step, r) {
    const t = ' ' + step.text.toLowerCase().replace(/[^a-z\s'-]/g, ' ') + ' ';
    return r.ingredients.filter((i) => {
      if (!i.amount) return false;
      const key = U.itemKey(i.item); if (!key) return false;
      const words = key.split(' '), last = words[words.length - 1];
      if (t.includes(' ' + key)) return true;
      return last.length >= 4 && !GENERIC.has(last) && t.includes(' ' + last);
    });
  }

  async function keepAwake() {
    try { if ('wakeLock' in navigator && document.visibilityState === 'visible') wake = await navigator.wakeLock.request('screen'); }
    catch (e) { wake = null; }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && location.hash.startsWith('#/cook/')) keepAwake(); });
  function release() { try { wake && wake.release(); } catch (e) { } wake = null; }

  function beep() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.35, 0.7].forEach((d) => {
        const o = audio.createOscillator(), gn = audio.createGain();
        o.frequency.value = 880; gn.gain.setValueAtTime(0.0001, audio.currentTime + d);
        gn.gain.exponentialRampToValueAtTime(0.3, audio.currentTime + d + 0.02);
        gn.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + d + 0.28);
        o.connect(gn).connect(audio.destination); o.start(audio.currentTime + d); o.stop(audio.currentTime + d + 0.3);
      });
    } catch (e) { }
    if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]);
  }
  const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

  function startTicking() {
    if (tick) return;
    tick = setInterval(() => {
      let any = false;
      for (const [id, tm] of Object.entries(timers)) {
        if (tm.done) { any = true; continue; }
        any = true;
        if (Date.now() >= tm.end) {
          tm.done = true; beep(); tm.n = 0;
          tm.beeps = setInterval(() => { beep(); if (++tm.n >= 30) clearInterval(tm.beeps); }, 4000);   // stops by itself after ~2 min
          if (!location.hash.startsWith('#/cook/')) toast(tm.label + ' timer is done', { action: { label: 'Stop', fn: () => { stopTimer(id); } } });
        }
      }
      paintTimers();
      if (!any) { clearInterval(tick); tick = null; }
    }, 500);
  }
  function stopTimer(id) { const tm = timers[id]; if (tm && tm.beeps) clearInterval(tm.beeps); delete timers[id]; }

  function timerLabel(step) {
    const tm = timers[step.id];
    if (!tm) return { cls: '', text: 'Start ' + U.fmtMinutes(step.timer) + ' timer' };
    if (tm.done) return { cls: 'done', text: 'Time’s up! Tap to stop' };
    return { cls: 'running', text: clock(tm.end - Date.now()) + ' left · tap to cancel' };
  }
  function paintTimers() {
    const btn = document.querySelector('#timerBtn');
    if (btn) { const st = cur(); if (st) { const l = timerLabel(st); btn.className = 'timer-btn ' + l.cls; btn.querySelector('span').textContent = l.text; } }
    const other = document.querySelector('#otherTimers');
    if (other) other.innerHTML = otherTimersHtml();
  }
  let curStep = null; const cur = () => curStep;
  function otherTimersHtml() {
    const list = Object.entries(timers).filter(([id]) => !curStep || id !== curStep.id);
    return list.map(([id, tm]) => `<button class="tag" data-jump="${id}" style="border:0;${tm.done ? 'background:var(--accent);color:#fff' : ''}">${esc(tm.label)}: ${tm.done ? 'done!' : clock(tm.end - Date.now())}</button>`).join(' ');
  }

  g.RAViews.cook = {
    tab: null, noTabs: true,
    render(p) {
      const r = S.get(p.id);
      if (!r || !r.steps.length) return `<div class="empty"><h2>No steps to cook</h2><a class="btn" href="#/">Back</a></div>`;
      const i = Math.min(pos[r.id] || 0, r.steps.length - 1), st = r.steps[i], n = r.steps.length;
      curStep = st;
      const s = g.RAServings(r), f = s / r.serves, mode = S.state.settings.mode;
      const uses = usesFor(st, r);
      const tl = st.timer ? timerLabel(st) : null;
      return `<div class="cook">
        <div class="topbar"><a class="link plain" href="#/r/${r.id}" id="exit">Exit</a>
          <span class="small" style="color:var(--herb-ink);font-weight:600;display:flex;align-items:center;gap:6px;padding-right:10px">${'wakeLock' in navigator ? I.sun + ' Screen stays on' : ''}</span></div>
        <div class="pad stack" style="gap:8px">
          <span class="small muted">${esc(r.name)} · cooking for ${s}</span>
          <div class="bars">${r.steps.map((_, k) => `<div class="${k <= i ? 'on' : ''}"></div>`).join('')}</div>
          <span class="label" style="color:var(--accent)">Step ${i + 1} of ${n}</span>
          <div id="otherTimers">${otherTimersHtml()}</div>
        </div>
        <div class="pad stack" style="gap:22px;padding-top:16px">
          <p class="cook-text">${esc(st.text)}</p>
          ${uses.length ? `<div class="card" style="padding:14px 16px;display:flex;flex-direction:column;gap:8px"><span class="label">For this step</span>
            ${uses.map((u) => { const x = U.formatIngredient(u, f, mode); return `<span style="font-size:18px"><b style="color:var(--accent)">${esc([x.amt, x.unit].filter(Boolean).join(' '))}</b> ${esc(x.item)}</span>`; }).join('')}</div>` : ''}
          ${tl ? `<button class="timer-btn ${tl.cls}" id="timerBtn">${I.timer}<span>${esc(tl.text)}</span></button>` : ''}
        </div>
        <div class="cook-nav"><button class="btn" style="flex:1" id="prev" ${i === 0 ? 'disabled' : ''}>Back</button>
          <button class="btn primary" style="flex:2" id="next">${i === n - 1 ? 'Done' : 'Next step'}</button></div>
      </div>`;
    },
    mount(root, p) {
      const r = S.get(p.id); if (!r || !r.steps.length) return;
      keepAwake();
      const i = Math.min(pos[r.id] || 0, r.steps.length - 1), st = r.steps[i];
      root.querySelector('#prev').onclick = () => { pos[r.id] = Math.max(0, i - 1); g.RAApp.render(); };
      root.querySelector('#next').onclick = () => {
        if (i === r.steps.length - 1) {
          if (Object.values(timers).some((t) => !t.done) && !confirm('A timer is still running. Finish anyway?')) return;
          Object.keys(timers).forEach(stopTimer); pos[r.id] = 0; release(); location.hash = '#/r/' + r.id; toast('Enjoy!'); return;
        }
        pos[r.id] = i + 1; g.RAApp.render();
      };
      const tb = root.querySelector('#timerBtn');
      if (tb) tb.onclick = () => {
        const tm = timers[st.id];
        if (tm) { if (tm.done || confirm('Cancel this timer?')) stopTimer(st.id); }
        else {
          try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) { }
          timers[st.id] = { end: Date.now() + st.timer * 60000, total: st.timer, label: 'Step ' + (i + 1) };
          startTicking();
        }
        paintTimers();
      };
      root.querySelector('#otherTimers').addEventListener('click', (e) => {
        const b = e.target.closest('[data-jump]'); if (!b) return;
        const k = r.steps.findIndex((x) => x.id === b.dataset.jump);
        if (k >= 0) { pos[r.id] = k; g.RAApp.render(); }
      });
    },
    leave() { if (!Object.keys(timers).length) release(); }
  };
})(window);
