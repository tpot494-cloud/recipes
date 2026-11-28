/* views-recipe.js — one recipe with the servings scaler, plus the share sheet. */
(function (g) {
  const { esc, I, toast, sheet, go } = g.RAUI, S = g.RAStore, U = g.RAUnits;
  const servingsFor = {};                 // remembered per recipe while the app is open
  g.RAServings = (r) => servingsFor[r.id] || r.serves;

  function grouped(r) {                   // [{section, items:[ing]}] keeping the written order
    const out = [];
    for (const i of r.ingredients) {
      const last = out[out.length - 1];
      if (!last || last.section !== (i.section || '')) out.push({ section: i.section || '', items: [i] });
      else last.items.push(i);
    }
    return out;
  }
  g.RAGrouped = grouped;

  function recipeText(r, servings, mode) {
    const f = servings / r.serves, lines = [r.name.toUpperCase()];
    lines.push(servings === r.serves ? 'Serves ' + r.serves : 'For ' + servings + ' people (original serves ' + r.serves + ')');
    if (r.yield) lines.push(r.yield); if (r.time) lines.push('Time: ' + r.time);
    lines.push('', 'INGREDIENTS');
    for (const gr of grouped(r)) {
      if (gr.section) lines.push('', gr.section + ':');
      for (const i of gr.items) lines.push('• ' + U.text(U.formatIngredient(i, f, mode)));
    }
    if (r.steps.length) { lines.push('', 'STEPS'); r.steps.forEach((s, k) => lines.push((k + 1) + '. ' + s.text + (s.timer ? ' (' + U.fmtMinutes(s.timer) + ')' : ''))); }
    if (r.notes) lines.push('', 'Notes: ' + r.notes);
    if (r.source) lines.push('From: ' + r.source);
    return lines.join('\n');
  }

  function ingHtml(r, f, mode) {
    return grouped(r).map((gr) => (gr.section ? `<div class="section-h">${esc(gr.section)}</div>` : '') + gr.items.map((i) => {
      const x = U.formatIngredient(i, f, mode);
      return `<div class="ing ${i.check ? 'check' : ''}">
        <span class="amt">${esc(x.amt)} <span>${esc(x.unit)}</span></span>
        <span class="item">${esc(x.item)}${i.check ? `<br><span class="check-note">Check against the card</span> <button class="link" style="font-size:12px;min-height:30px;padding:4px" data-ok-ing="${i.id}">Looks right</button>` : ''}</span></div>`;
    }).join('')).join('');
  }

  g.RAViews.recipe = {
    tab: null,
    render(p) {
      const r = S.get(p.id);
      if (!r) return `<div class="empty"><h2>Recipe not found</h2><a class="btn" href="#/">Back to recipes</a></div>`;
      const s = g.RAServings(r), f = s / r.serves, mode = S.state.settings.mode;
      const pills = [...new Set([2, 4, 6, 8, 12, r.serves])].sort((a, b) => a - b).slice(0, 6);
      const nChecks = r.ingredients.filter((i) => i.check).length + r.steps.filter((x) => x.check).length + (r.check ? 1 : 0);
      const ratio = f === 1 ? 'Original amounts' : '×' + (Math.round(f * 100) / 100) + ' of the original ' + r.serves;
      return `<div class="topbar"><a class="icon-btn" href="#/" aria-label="Back to recipes">${I.back}</a>
        <div class="actions"><button class="link" id="share">Share</button><a class="link" href="#/edit/${r.id}">Edit</a></div></div>
      <div class="pad stack" style="gap:4px;padding-bottom:12px">
        <h1 class="serif" style="font-size:28px;line-height:1.15">${esc(r.name)}</h1>
        <span class="small muted">${esc([r.time, 'Saved for ' + r.serves, r.yield].filter(Boolean).join(' · '))}${(r.tags || []).length ? ` · <span style="color:var(--herb-ink);font-weight:600">${esc(r.tags.join(' · '))}</span>` : ''}</span>
      </div>
      ${nChecks ? `<div class="banner"><span style="flex:1">${nChecks} ${nChecks === 1 ? 'line is' : 'lines are'} marked to check against the original card.${r.check ? ' The serving count was estimated.' : ''}</span>${r.check ? '<button class="btn small" id="okServes">Servings OK</button>' : ''}</div>` : ''}
      <div class="card scaler">
        <div class="row" style="justify-content:space-between">
          <div class="stack" style="gap:2px"><span class="label">Feeding</span><span class="small muted">${ratio}</span></div>
          <div class="stepper"><button class="round" id="dec" aria-label="Fewer people">−</button><span class="num" aria-live="polite">${s}</span><button class="round go" id="inc" aria-label="More people">+</button></div>
        </div>
        <div class="pills">${pills.map((n) => `<button data-s="${n}" class="${n === s ? 'on' : ''}">${n}</button>`).join('')}</div>
      </div>
      <div class="pad">
        <div class="row" style="justify-content:space-between;padding:18px 0 4px"><h2 style="font-size:17px">Ingredients</h2>
          <div class="seg" role="group" aria-label="Units"><button data-mode="us" class="${mode === 'us' ? 'on' : ''}">Cups &amp; spoons</button><button data-mode="metric" class="${mode === 'metric' ? 'on' : ''}">Grams</button></div></div>
        <div id="ings">${ingHtml(r, f, mode)}</div>
        <p class="tiny muted" style="margin:8px 0 0">${mode === 'metric' ? 'Weights are estimates from a built-in table. Items without a known weight stay in their usual units.' : 'Rounded to kitchen measures.'}</p>
        ${r.steps.length ? `<h2 style="font-size:17px;padding:20px 0 4px">Steps</h2>${r.steps.map((x, k) => `<div class="step ${x.check ? 'check' : ''}"><span class="n">${k + 1}</span><div style="flex:1"><div>${esc(x.text)}</div>${x.timer ? `<span class="timer-tag">Timer: ${esc(U.fmtMinutes(x.timer))}</span>` : ''}${x.check ? `<div><span class="check-note">Check against the card</span> <button class="link" style="font-size:12px;min-height:30px;padding:4px" data-ok-step="${x.id}">Looks right</button></div>` : ''}</div></div>`).join('')}` : ''}
        ${r.notes ? `<h2 style="font-size:17px;padding:16px 0 4px">Notes</h2><p style="margin:0;white-space:pre-line">${esc(r.notes)}</p>` : ''}
        ${r.source ? `<p class="small muted">From: ${esc(r.source)}</p>` : ''}
      </div>
      <div class="bottom-bar"><button class="btn" style="flex:1" id="addList">Add to list</button>
        ${r.steps.length ? `<a class="btn primary" style="flex:1.3" href="#/cook/${r.id}">Start cooking</a>` : ''}</div>`;
    },
    mount(root, p) {
      const r = S.get(p.id); if (!r) return;
      const set = (n) => { servingsFor[r.id] = Math.max(1, Math.min(99, n)); g.RAApp.render(true); };
      const $ = (sel) => root.querySelector(sel);
      $('#dec').onclick = () => set(g.RAServings(r) - 1);
      $('#inc').onclick = () => set(g.RAServings(r) + 1);
      root.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => set(+b.dataset.s)));
      root.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { S.setMode(b.dataset.mode); g.RAApp.render(true); }));
      root.querySelectorAll('[data-ok-ing]').forEach((b) => (b.onclick = () => { r.ingredients.find((i) => i.id === b.dataset.okIng).check = false; S.upsert(r); g.RAApp.render(true); }));
      root.querySelectorAll('[data-ok-step]').forEach((b) => (b.onclick = () => { r.steps.find((i) => i.id === b.dataset.okStep).check = false; S.upsert(r); g.RAApp.render(true); }));
      if ($('#okServes')) $('#okServes').onclick = () => { r.check = false; S.upsert(r); g.RAApp.render(true); };
      $('#addList').onclick = () => {
        const n = g.RAServings(r); S.addToList(r.id, n);
        toast('Added for ' + n + (n === 1 ? ' person' : ' people'), { action: { label: 'View list', fn: () => go('#/shop') } });
      };
      $('#share').onclick = () => openShare(r);
    }
  };

  function openShare(r) {
    const now = g.RAServings(r);
    let textFor = now;
    sheet(`<div class="stack" style="gap:2px"><h2>Share ${esc(r.name)}</h2><span class="small muted">Opens your phone’s share menu: text, email, Messenger…</span></div>
      <button class="card opt main" id="sFile"><span style="color:var(--accent)">${I.file}</span><span class="stack" style="gap:3px"><b>Recipe file</b><span class="small muted">For friends with the app. They tap Import and get the full recipe, ready to scale.</span></span></button>
      <button class="card opt" id="sJson"><span>${I.copy}</span><span class="stack" style="gap:3px"><b>Copy as JSON</b><span class="small muted">Paste it into a message or a chat. Friends can paste it into Import.</span></span></button>
      <div class="card opt" style="cursor:default"><span>${I.chat}</span><span class="stack" style="gap:8px;flex:1">
        <span class="stack" style="gap:3px"><b>Plain text</b><span class="small muted">For anyone. Reads fine in a text or email; it can’t be imported back.</span></span>
        ${now !== r.serves ? `<span class="seg" role="group" aria-label="Amounts for"><button data-tf="${now}" class="on">${now} people (now)</button><button data-tf="${r.serves}">${r.serves} (original)</button></span>` : ''}
        <button class="btn small" id="sText">Share as text</button></span></div>
      <a class="link" style="text-align:center" href="#/backup?pick=1" id="sMany">Share several recipes at once</a>`, (el, close) => {
      el.querySelectorAll('[data-tf]').forEach((b) => (b.onclick = () => { textFor = +b.dataset.tf; el.querySelectorAll('[data-tf]').forEach((x) => x.classList.toggle('on', x === b)); }));
      el.querySelector('#sFile').onclick = async () => { const res = await g.RAUI.shareFile(g.RAUI.safeName(r.name) + '.json', S.exportRecipes([r.id])); close(); if (res === 'downloaded') toast('Saved to Downloads'); };
      el.querySelector('#sJson').onclick = async () => { const ok = await g.RAUI.copy(JSON.stringify(S.exportRecipes([r.id]), null, 2)); close(); toast(ok ? 'Recipe JSON copied' : 'Couldn’t copy'); };
      el.querySelector('#sText').onclick = async () => { const res = await g.RAUI.shareText(r.name, recipeText(r, textFor, S.state.settings.mode)); close(); if (res === 'copied') toast('Recipe text copied'); };
      el.querySelector('#sMany').onclick = () => close();
    });
  }
  g.RARecipeText = recipeText;
})(window);
