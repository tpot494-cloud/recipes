/* views-list.js — the recipe list (home screen). */
(function (g) {
  const { esc, I } = g.RAUI, S = g.RAStore;
  const ui = { q: '', tag: '' };          // kept while the app is open

  function matches(r, q, tag) {
    if (tag && !(r.tags || []).includes(tag)) return false;
    if (!q) return true;
    const hay = [r.name, ...(r.tags || []), ...r.ingredients.map((i) => i.item)].join(' ').toLowerCase();
    return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
  }
  const checks = (r) => r.ingredients.filter((i) => i.check).length + r.steps.filter((s) => s.check).length + (r.check ? 1 : 0);

  function cards() {
    const rs = S.state.recipes.filter((r) => matches(r, ui.q, ui.tag)).sort((a, b) => a.name.localeCompare(b.name));
    if (!rs.length) return `<p class="empty small">No recipes match${ui.q ? ' “' + esc(ui.q) + '”' : ''}${ui.tag ? ' in ' + esc(ui.tag) : ''}.</p>`;
    return rs.map((r) => {
      const meta = ['Serves ' + r.serves, r.time].filter(Boolean).join(' · ');
      const n = checks(r);
      return `<a class="card list-card" href="#/r/${r.id}">
        <div style="flex:1;display:flex;flex-direction:column;gap:3px;min-width:0">
          <span class="name">${esc(r.name)}</span>
          <span class="small muted">${esc(meta)}</span>
          ${(r.tags || []).length ? `<span class="tags">${esc(r.tags.join(' · '))}</span>` : ''}
        </div>
        ${n ? `<span class="badge">Check ${n}</span>` : ''}
        <span class="muted">${I.chev}</span></a>`;
    }).join('');
  }

  function backupDue() {
    const st = S.state;
    if (!st.recipes.length) return null;
    const since = new Date(st.settings.lastBackup || st.settings.created);
    const days = Math.floor((Date.now() - since) / 864e5);
    return days >= 14 ? (st.settings.lastBackup ? days + ' days since your last backup.' : 'You haven’t backed up yet.') : null;
  }

  g.RAViews.list = {
    tab: 'recipes',
    render() {
      const st = S.state, tags = S.allTags();
      if (ui.tag && !tags.includes(ui.tag)) ui.tag = '';
      if (!st.recipes.length) {
        return `<div class="page-head"><h1>Recipes</h1></div>
        <div class="empty"><h2>No recipes yet</h2><p>Type one in, or paste recipe JSON (for example from a photo of a recipe card).</p>
        <div class="stack" style="max-width:280px;margin:18px auto 0"><a class="btn primary" href="#/edit/new">${I.plus} New recipe</a>
        <a class="btn" href="#/backup?paste=1">Import recipes</a></div></div>`;
      }
      const due = backupDue();
      return `<div class="page-head"><h1>Recipes</h1><span class="small muted">${st.recipes.length} saved</span></div>
      ${due ? `<div class="banner"><span style="flex:1">${esc(due)} <b>Recipes live only on this phone.</b></span><a class="btn small primary" href="#/backup">Back up</a></div>` : ''}
      <div class="pad stack" style="gap:12px">
        <label class="search"><span class="muted">${I.search}</span><input id="q" type="search" placeholder="Search name or ingredient" aria-label="Search recipes" value="${esc(ui.q)}"></label>
        ${tags.length ? `<div class="chips" id="tags"><button class="chip ${ui.tag ? '' : 'on'}" data-tag="">All</button>${tags.map((t) => `<button class="chip ${ui.tag === t ? 'on' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
        <div class="stack" id="cards">${cards()}</div>
      </div>
      <a class="btn primary" href="#/edit/new" style="position:fixed;right:max(20px,calc(50% - 260px));bottom:calc(var(--tab) + var(--safe-b) + 18px);height:52px;border-radius:26px;box-shadow:0 4px 14px rgba(120,48,20,.25);z-index:10">${I.plus} New recipe</a>`;
    },
    mount(root) {
      const q = root.querySelector('#q');
      if (q) q.addEventListener('input', () => { ui.q = q.value.trim(); root.querySelector('#cards').innerHTML = cards(); });
      root.querySelectorAll('[data-tag]').forEach((b) => b.addEventListener('click', () => {
        ui.tag = b.dataset.tag;
        root.querySelectorAll('[data-tag]').forEach((x) => x.classList.toggle('on', x.dataset.tag === ui.tag));
        root.querySelector('#cards').innerHTML = cards();
      }));
    }
  };
})(window);
