/* app.js — picks the screen from the address (#/...), draws the tab bar, registers offline support. */
(function (g) {
  g.RA_VERSION = '1.0.1';
  const S = g.RAStore, { I } = g.RAUI;
  let current = null;

  function parse() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    const parts = path.split('/').filter(Boolean);
    const query = Object.fromEntries(new URLSearchParams(qs || ''));
    if (parts[0] === 'r' && parts[1]) return { view: 'recipe', id: parts[1], query };
    if (parts[0] === 'edit' && parts[1]) return { view: 'edit', id: parts[1], query };
    if (parts[0] === 'cook' && parts[1]) return { view: 'cook', id: parts[1], query };
    if (parts[0] === 'shop') return { view: 'shop', query };
    if (parts[0] === 'backup') return { view: 'backup', query };
    return { view: 'list', query };
  }

  function tabs(active) {
    const left = g.RAShopLeft ? g.RAShopLeft() : 0;
    const t = (id, href, icon, label) => `<a href="${href}" class="${active === id ? 'on' : ''}" ${active === id ? 'aria-current="page"' : ''}>${icon}${label}</a>`;
    return t('recipes', '#/', I.book, 'Recipes') + t('shop', '#/shop', I.cart, 'Shopping list' + (left ? ' · ' + left : '')) + t('backup', '#/backup', I.box, 'Share &amp; backup');
  }

  function render(keepScroll) {
    const p = parse(), v = g.RAViews[p.view], app = document.getElementById('app'), tb = document.getElementById('tabs');
    const y = window.scrollY;
    if (!keepScroll) document.querySelectorAll('.toast').forEach((t) => { if (Date.now() - t.dataset.t > 600) t.remove(); });
    if (current && current.v !== v && current.v.leave) current.v.leave();
    if (current && current.v !== v && current.p.view === 'edit' && g.RAEditReset) g.RAEditReset();
    current = { v, p };
    // a fresh container each time, so event listeners from the last screen can't pile up
    const view = document.createElement('div');
    view.innerHTML = v.render(p);
    app.replaceChildren(view);
    app.className = v.tab ? '' : 'no-tabs';
    tb.classList.toggle('hidden', !v.tab);
    if (v.tab) tb.innerHTML = tabs(v.tab);
    v.mount && v.mount(view, p);
    window.scrollTo(0, keepScroll ? y : 0);
    const h1 = app.querySelector('h1'); if (h1 && !keepScroll) document.title = h1.textContent + ' · Recipes';
  }

  g.RAApp = { render };
  window.addEventListener('hashchange', () => render());
  S.onChange(() => { const tb = document.getElementById('tabs'); if (current && current.v.tab && tb) tb.innerHTML = tabs(current.v.tab); });
  render();

  // Ask the phone to keep our storage, so it isn't cleared when space runs low.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then((ok) => { if (!ok) navigator.storage.persist(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch((e) => console.warn('offline setup failed', e));
    // When an update finishes installing, switch to it right away — unless you're mid-edit or cooking.
    let refreshed = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshed) return;
      const busy = current && (current.p.view === 'edit' || current.p.view === 'cook');
      if (busy) { g.RAUI.toast('Update ready. It applies next time you open the app.'); return; }
      refreshed = true; location.reload();
    });
  }
})(window);
