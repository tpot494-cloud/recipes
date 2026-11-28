/* ui.js — small shared screen helpers: escaping, icons, toast, bottom sheet, sharing. */
(function (g) {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const svg = (d, size, extra) => `<svg width="${size || 22}" height="${size || 22}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra || ''}>${d}</svg>`;
  const I = {
    back: svg('<path d="M15 6l-6 6 6 6"/>'), chev: svg('<path d="M9 6l6 6-6 6"/>', 18),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', 18), plus: svg('<path d="M12 5v14M5 12h14"/>', 18),
    book: svg('<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M9 9h6M9 13h6"/>'),
    cart: svg('<path d="M4 6h16l-2 9H6z"/><circle cx="9" cy="19" r="1.5"/><circle cx="16" cy="19" r="1.5"/>'),
    box: svg('<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 14v6h14v-6"/>'),
    timer: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>', 20), sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>', 16),
    file: svg('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>', 26), chat: svg('<path d="M4 5h16v11H9l-5 4z"/>', 26),
    copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>', 26),
    up: svg('<path d="M6 15l6-6 6 6"/>', 16), down: svg('<path d="M6 9l6 6 6-6"/>', 16), x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 16)
  };

  let toastTimer = null;
  function toast(msg, opts) {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    clearTimeout(toastTimer);
    const t = document.createElement('div');
    t.dataset.t = Date.now();
    t.className = 'toast' + (document.querySelector('.tabs:not(.hidden)') ? '' : ' low');
    t.setAttribute('role', 'status');
    const act = opts && (opts.undo ? { label: 'Undo', fn: opts.undo } : opts.action);
    t.innerHTML = `<span>${esc(msg)}</span>` + (act ? `<button type="button">${esc(act.label)}</button>` : '');
    document.body.appendChild(t);
    if (act) t.querySelector('button').onclick = () => { t.remove(); act.fn(); };
    toastTimer = setTimeout(() => t.remove(), act ? 7000 : 3200);
  }

  function sheet(html, mount) {
    const s = document.createElement('div');
    s.className = 'scrim';
    s.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
    const close = () => { s.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    s.addEventListener('click', (e) => { if (e.target === s) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(s);
    if (mount) mount(s.querySelector('.sheet'), close);
    return close;
  }

  const go = (hash) => { if (location.hash === hash) g.RAApp.render(); else location.hash = hash; };
  const safeName = (s) => String(s).replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 60) || 'recipes';

  /** Opens the phone's share menu with a file; falls back to a download. */
  async function shareFile(name, obj) {
    const text = JSON.stringify(obj, null, 2);
    const file = new File([text], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return 'shared'; }
      catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return 'downloaded';
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    }
  }
  async function shareText(title, text) {
    if (navigator.share) {
      try { await navigator.share({ title, text }); return 'shared'; }
      catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
    }
    return (await copy(text)) ? 'copied' : 'failed';
  }

  g.RAUI = { esc, I, toast, sheet, go, shareFile, shareText, copy, safeName };
})(window);
