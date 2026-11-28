/* views-shop.js — combined shopping list, grouped by aisle. */
(function (g) {
  const { esc, I, toast, sheet } = g.RAUI, S = g.RAStore, F = g.RAFoods;

  function grouped() {
    const items = S.shoppingItems(), by = {};
    for (const it of items) (by[it.aisle] = by[it.aisle] || []).push(it);
    for (const k in by) by[k].sort((a, b) => a.item.localeCompare(b.item));
    return F.AISLES.filter((a) => by[a]).map((a) => ({ aisle: a, items: by[a] }));
  }
  g.RAShopLeft = () => S.shoppingItems().filter((i) => !S.state.shopping.checked[i.key]).length;

  function listText() {
    const c = S.state.shopping.checked, lines = ['Shopping list'];
    for (const gr of grouped()) {
      const left = gr.items.filter((i) => !c[i.key]); if (!left.length) continue;
      lines.push('', gr.aisle.toUpperCase());
      left.forEach((i) => lines.push('☐ ' + [i.amt, i.unit, i.item].filter(Boolean).join(' ')));
    }
    return lines.join('\n');
  }

  g.RAViews.shop = {
    tab: 'shop',
    render() {
      const st = S.state.shopping, entries = st.entries.map((e) => ({ ...e, r: S.get(e.recipeId) })).filter((e) => e.r);
      if (!entries.length) return `<div class="page-head"><h1>Shopping list</h1></div>
        <div class="empty"><h2>Nothing on the list</h2><p>Open a recipe, set how many people you’re feeding, and tap <b>Add to list</b>. Ingredients from several recipes are added together.</p><a class="btn" href="#/">Go to recipes</a></div>`;
      const c = st.checked;
      return `<div class="page-head"><h1>Shopping list</h1><button class="link" id="shareList">Share</button></div>
      <div class="pad stack" style="gap:12px">
        <div class="row" style="flex-wrap:wrap;gap:8px">${entries.map((e) => `<span class="card row" style="height:34px;padding:0 4px 0 10px;border-radius:8px;gap:4px;font-size:13px">
          <button style="border:0;background:none;padding:6px 0;font-size:13px;cursor:pointer" data-serv="${e.recipeId}">${esc(e.r.name)} · <b>${e.servings} ${e.servings === 1 ? 'person' : 'people'}</b></button>
          <button class="icon-btn" style="width:30px;height:30px" data-rm="${e.recipeId}" aria-label="Remove ${esc(e.r.name)} from the list">${I.x}</button></span>`).join('')}</div>
        <div>${grouped().map((gr) => `<div><div class="label" style="padding:14px 0 4px">${esc(gr.aisle)}</div>
          ${gr.items.map((it) => `<label class="shop-item ${c[it.key] ? 'done' : ''}"><input type="checkbox" data-key="${esc(it.key)}" ${c[it.key] ? 'checked' : ''}>
            <span class="txt"><span style="font-size:15px"><b>${esc([it.amt, it.unit].filter(Boolean).join(' '))}</b> ${esc(it.item)}</span><span class="tiny muted">${esc(it.note)}</span></span>
            <button class="aisle-btn" data-aisle="${esc(it.base)}" aria-label="Change aisle for ${esc(it.item)}">Aisle</button></label>`).join('')}</div>`).join('')}</div>
        <div class="row" style="padding-top:12px"><button class="btn" style="flex:1" id="clearChecked">Uncheck all</button><button class="btn danger" style="flex:1" id="clearAll">Clear list</button></div>
      </div>`;
    },
    mount(root) {
      root.querySelectorAll('[data-key]').forEach((cb) => cb.addEventListener('change', () => { S.toggleChecked(cb.dataset.key); g.RAApp.render(true); }));
      root.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { S.removeFromList(b.dataset.rm); g.RAApp.render(true); }));
      root.querySelectorAll('[data-serv]').forEach((b) => (b.onclick = () => {
        const e = S.state.shopping.entries.find((x) => x.recipeId === b.dataset.serv);
        const v = prompt('How many people for ' + S.get(e.recipeId).name + '?', e.servings);
        const n = parseInt(v, 10); if (n > 0) { S.addToList(e.recipeId, n); g.RAApp.render(true); }
      }));
      root.querySelectorAll('[data-aisle]').forEach((b) => b.addEventListener('click', (ev) => {
        ev.preventDefault();
        const base = b.dataset.aisle;
        sheet(`<h2>Which aisle?</h2><p class="small muted" style="margin:-8px 0 0">Remembered for “${esc(base)}” from now on.</p>
          <div class="stack">${F.AISLES.map((a) => `<button class="btn block" data-pick="${esc(a)}">${esc(a)}</button>`).join('')}</div>`, (el, close) => {
          el.querySelectorAll('[data-pick]').forEach((p) => (p.onclick = () => { S.setAisle(base, p.dataset.pick); close(); g.RAApp.render(true); }));
        });
      }));
      const $ = (s) => root.querySelector(s);
      if ($('#clearChecked')) $('#clearChecked').onclick = () => { S.clearChecked(); g.RAApp.render(true); };
      if ($('#clearAll')) $('#clearAll').onclick = () => { S.clearList(); g.RAApp.render(); toast('List cleared', { undo: () => { S.undo(); g.RAApp.render(); } }); };
      if ($('#shareList')) $('#shareList').onclick = async () => { const r = await g.RAUI.shareText('Shopping list', listText()); if (r === 'copied') toast('List copied'); };
    }
  };
})(window);
