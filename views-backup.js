/* views-backup.js — Share & backup tab: backup, share several, import (paste or file), restore, erase. */
(function (g) {
  const { esc, I, toast, sheet } = g.RAUI, S = g.RAStore;
  let pending = null;                     // {kind, items, choices} or {kind:'backup', backup}
  let pendingError = '';

  function ago(iso) {
    if (!iso) return 'Never backed up';
    const d = Math.floor((Date.now() - new Date(iso)) / 864e5);
    return 'Last backup ' + (d === 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago');
  }
  function readText(text) {
    pendingError = '';
    try {
      const p = S.parseImport(text);
      if (p.kind === 'backup') pending = p;
      else pending = { kind: 'recipes', items: p.items, choices: p.items.map((it) => ({ include: true, dup: 'both', serves: it.recipe.serves || '' })) };
    } catch (e) { pending = null; pendingError = e.message; }
    g.RAApp.render();
    setTimeout(() => { const el = document.querySelector('#preview'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
  }

  function previewHtml() {
    if (pendingError) return `<div id="preview" class="problem" style="margin:16px 20px 0">${esc(pendingError)}</div>`;
    if (!pending) return '';
    if (pending.kind === 'backup') {
      const when = pending.backup.exported ? new Date(pending.backup.exported).toLocaleDateString() : 'an unknown date';
      return `<div id="preview" class="card" style="margin:16px 20px 0;padding:14px;border:2px solid var(--danger);display:flex;flex-direction:column;gap:10px">
        <span class="label" style="color:var(--danger)">Full backup</span>
        <span style="font-size:15px">From ${esc(when)} · <b>${pending.count} recipes</b></span>
        <span class="small">Restoring <b>replaces everything</b> on this phone: your ${S.state.recipes.length} current recipes, shopping list and settings. To add recipes instead, ask the sender for a recipe file.</span>
        <button class="btn" id="bkFirst">Back up what’s here first</button>
        <button class="btn primary" style="background:var(--danger);border-color:var(--danger)" id="restore">Replace everything</button>
        <button class="link plain" id="cancelImp">Cancel</button></div>`;
    }
    const its = pending.items, ch = pending.choices;
    const problems = its.flatMap((it) => it.problems);
    const nCheck = its.reduce((n, it) => n + it.recipe.ingredients.filter((i) => i.check).length + it.recipe.steps.filter((s) => s.check).length + (it.recipe.check ? 1 : 0), 0);
    const count = its.filter((it, k) => ch[k].include && !(it.dupOf && ch[k].dup === 'skip')).length;
    const missing = its.some((it, k) => ch[k].include && it.needsServes && !(parseInt(ch[k].serves, 10) > 0) && !(it.dupOf && ch[k].dup === 'skip'));
    const newTags = [...new Set(its.flatMap((it) => it.recipe.tags))].filter((t) => !S.allTags().includes(t));
    return `<div id="preview" class="card" style="margin:16px 20px 0;padding:14px;border:2px solid var(--herb);display:flex;flex-direction:column;gap:10px">
      <span class="label" style="color:var(--herb)">Ready to import</span>
      <span style="font-size:15px;font-weight:600">${its.length} ${its.length === 1 ? 'recipe' : 'recipes'}</span>
      ${its.map((it, k) => `<div class="stack" style="gap:6px;border-top:1px solid var(--line);padding-top:8px">
        <label class="row" style="min-height:40px"><input type="checkbox" data-inc="${k}" ${ch[k].include ? 'checked' : ''}>
          <span style="flex:1;font-size:15px">${esc(it.recipe.name)}<br><span class="tiny muted">${it.recipe.ingredients.length} ingredients · ${it.recipe.steps.length} steps${it.recipe.serves ? ' · serves ' + it.recipe.serves : ''}</span></span>
          ${it.dupOf ? '' : '<span class="tiny" style="color:var(--herb-ink);font-weight:700">New</span>'}</label>
        ${ch[k].include && it.needsServes ? `<label class="field" style="color:var(--warn)">How many people does this feed? (the file doesn’t say)<input data-serves="${k}" inputmode="numeric" value="${esc(ch[k].serves)}" placeholder="e.g. 4"></label>` : ''}
        ${ch[k].include && it.dupOf ? `<div style="background:var(--warn-soft);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:8px">
          <span class="small">You already have a recipe called <b>${esc(it.recipe.name)}</b>.</span>
          <div class="seg" role="group" aria-label="What to do with ${esc(it.recipe.name)}">${[['both', 'Keep both'], ['replace', 'Replace mine'], ['skip', 'Skip']].map(([v, l]) => `<button data-dup="${k}" data-v="${v}" class="${ch[k].dup === v ? 'on' : ''}">${l}</button>`).join('')}</div>
          <span class="tiny muted">${ch[k].dup === 'both' ? 'Saved with “(2)” after the name. Nothing of yours changes.' : ch[k].dup === 'replace' ? 'Your version is overwritten. You can undo right after.' : 'This one is left out; yours stays as is.'}</span></div>` : ''}
      </div>`).join('')}
      ${nCheck ? `<div class="warnbox">${nCheck} ${nCheck === 1 ? 'line is' : 'lines are'} marked “check”. They’ll be highlighted in the recipe so you can compare them with the card.</div>` : ''}
      ${problems.length ? `<div class="problem">${problems.map(esc).join('<br>')}</div>` : ''}
      ${newTags.length ? `<span class="tiny muted">New tags added: ${esc(newTags.join(', '))}</span>` : ''}
      <button class="btn herb" id="doImport" ${count && !missing ? '' : 'disabled'}>${missing ? 'Enter servings to continue' : count ? 'Import ' + count + (count === 1 ? ' recipe' : ' recipes') : 'Nothing selected'}</button>
      <button class="link plain" id="cancelImp">Cancel</button></div>`;
  }

  async function backupNow() {
    const name = 'recipes-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    const r = await g.RAUI.shareFile(name, S.exportBackup());
    if (r === 'cancelled') return false;
    S.markBackedUp(); toast(r === 'downloaded' ? 'Backup saved to Downloads' : 'Backup ready to save'); g.RAApp.render(true);
    return true;
  }

  function openPaste() {
    sheet(`<h2>Paste recipe JSON</h2><p class="small muted" style="margin:-8px 0 0">Copy the whole code block from the chat, then paste it here.</p>
      <textarea class="input" id="pasteBox" rows="10" placeholder='{ "format": "recipe-app", ... }' style="font-family:ui-monospace,monospace;font-size:13px"></textarea>
      <div class="row"><button class="btn" style="flex:1" id="pasteClip">Paste from clipboard</button><button class="btn primary" style="flex:1" id="pasteGo">Check it</button></div>`, (el, close) => {
      const box = el.querySelector('#pasteBox');
      setTimeout(() => box.focus(), 50);
      el.querySelector('#pasteClip').onclick = async () => {
        try { box.value = await navigator.clipboard.readText(); } catch (e) { toast('Long-press the box and choose Paste'); }
      };
      el.querySelector('#pasteGo').onclick = () => { if (!box.value.trim()) { toast('Nothing pasted yet'); return; } close(); readText(box.value); };
    });
  }
  function openPick() {
    const rs = [...S.state.recipes].sort((a, b) => a.name.localeCompare(b.name));
    if (!rs.length) { toast('No recipes to share yet'); return; }
    sheet(`<h2>Share recipes</h2><div class="stack" style="gap:0">${rs.map((r) => `<label class="shop-item"><input type="checkbox" data-pick="${r.id}"><span class="txt">${esc(r.name)}</span></label>`).join('')}</div>
      <div class="row"><button class="btn" style="flex:1" id="pkCopy">Copy as JSON</button><button class="btn primary" style="flex:1" id="pkFile">Share file</button></div>`, (el, close) => {
      const ids = () => [...el.querySelectorAll('[data-pick]:checked')].map((c) => c.dataset.pick);
      el.querySelector('#pkFile').onclick = async () => { const x = ids(); if (!x.length) return toast('Pick at least one'); const res = await g.RAUI.shareFile(x.length === 1 ? g.RAUI.safeName(S.get(x[0]).name) + '.json' : 'recipes-' + x.length + '.json', S.exportRecipes(x)); close(); if (res === 'downloaded') toast('Saved to Downloads'); };
      el.querySelector('#pkCopy').onclick = async () => { const x = ids(); if (!x.length) return toast('Pick at least one'); const ok = await g.RAUI.copy(JSON.stringify(S.exportRecipes(x), null, 2)); close(); toast(ok ? x.length + ' copied as JSON' : 'Couldn’t copy'); };
    });
  }

  g.RAViews.backup = {
    tab: 'backup',
    render() {
      const st = S.state;
      return `<div class="page-head"><h1>Share &amp; backup</h1></div>
      <div class="card" style="margin:0 20px">
        <div class="row" style="padding:12px 14px;border-bottom:1px solid var(--line)"><span class="stack" style="flex:1;gap:2px"><span style="font-size:15px;font-weight:600">Back up everything</span>
          <span class="tiny" style="color:${st.settings.lastBackup ? 'var(--muted)' : 'var(--warn)'};font-weight:600">${ago(st.settings.lastBackup)}</span></span><button class="btn small primary" id="bk">Back up now</button></div>
        <div class="row" style="padding:12px 14px;border-bottom:1px solid var(--line)"><span class="stack" style="flex:1;gap:2px"><span style="font-size:15px;font-weight:600">Share recipes</span><span class="tiny muted">Pick several and send one file</span></span><button class="btn small" id="pick">Choose</button></div>
        <div class="row" style="padding:12px 14px"><span class="stack" style="flex:1;gap:2px"><span style="font-size:15px;font-weight:600">Import recipes</span><span class="tiny muted">Paste JSON, or pick a file or backup</span></span>
          <button class="btn small" id="paste">Paste</button><button class="btn small" id="fileBtn">File</button><input type="file" id="file" accept=".json,application/json,text/plain" class="hidden"></div>
      </div>
      ${previewHtml()}
      <p class="tiny muted" style="margin:12px 20px 0;line-height:1.5">Importing only adds recipes. Restoring a full backup asks first, because it replaces everything on this phone.</p>
      <div class="pad stack" style="padding-top:28px;gap:8px">
        <span class="label">This phone</span>
        <p class="small muted" style="margin:0">${st.recipes.length} recipes saved. Recipes live only on this phone, and the link you share holds the app, not your recipes. A backup file is the only copy if this phone is lost.</p>
        <p class="tiny muted" style="margin:0" id="persist"></p>
        <button class="btn danger" id="erase" style="margin-top:8px">Erase everything</button>
        <p class="tiny muted" style="margin:8px 0 0">Recipe app · v${esc(g.RA_VERSION || '1.0')}</p>
      </div>`;
    },
    mount(root, p) {
      const $ = (s) => root.querySelector(s);
      $('#bk').onclick = backupNow;
      $('#pick').onclick = openPick;
      $('#paste').onclick = openPaste;
      $('#fileBtn').onclick = () => $('#file').click();
      $('#file').onchange = async () => { const f = $('#file').files[0]; if (!f) return; if (f.size > 20e6) { toast('That file is too big to be a recipe file'); return; } readText(await f.text()); };
      root.addEventListener('change', (e) => {
        const t = e.target;
        if (t.dataset.inc !== undefined) { pending.choices[+t.dataset.inc].include = t.checked; g.RAApp.render(true); }
      });
      root.addEventListener('input', (e) => {
        const t = e.target;
        if (t.dataset.serves !== undefined) {
          pending.choices[+t.dataset.serves].serves = t.value.trim();
          const btn = $('#doImport'), html = previewHtml(), tmp = document.createElement('div'); tmp.innerHTML = html;
          const nb = tmp.querySelector('#doImport'); btn.disabled = nb.disabled; btn.textContent = nb.textContent;
        }
      });
      root.querySelectorAll('[data-dup]').forEach((b) => (b.onclick = () => { pending.choices[+b.dataset.dup].dup = b.dataset.v; g.RAApp.render(true); }));
      if ($('#cancelImp')) $('#cancelImp').onclick = () => { pending = null; pendingError = ''; g.RAApp.render(true); };
      if ($('#doImport')) $('#doImport').onclick = () => {
        const choices = pending.choices.map((c) => ({ ...c, serves: parseInt(c.serves, 10) || null }));
        const n = S.applyImport(pending.items, choices); pending = null;
        location.hash = '#/';
        setTimeout(() => toast('Imported ' + n + (n === 1 ? ' recipe' : ' recipes'), { undo: () => { S.undo(); g.RAApp.render(); } }), 50);
      };
      if ($('#bkFirst')) $('#bkFirst').onclick = backupNow;
      if ($('#restore')) $('#restore').onclick = () => {
        if (!confirm('Replace all ' + S.state.recipes.length + ' recipes on this phone with the backup?')) return;
        S.restoreBackup(pending.backup); pending = null; location.hash = '#/';
        setTimeout(() => toast('Backup restored', { undo: () => { S.undo(); g.RAApp.render(); } }), 50);
      };
      $('#erase').onclick = () => {
        if (!S.state.recipes.length && !S.state.shopping.entries.length) return toast('Nothing to erase');
        if (!confirm('Erase all recipes, the shopping list and settings on this phone? Make a backup first if you might want them back.')) return;
        S.eraseAll(); g.RAApp.render(); toast('Everything erased', { undo: () => { S.undo(); g.RAApp.render(); } });
      };
      if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then((ok) => { const el = $('#persist'); if (el) el.textContent = ok ? 'Storage is set to permanent, so the phone won’t clear it to free space.' : ''; });
      if (p.query.paste) { history.replaceState(null, '', '#/backup'); openPaste(); }
      if (p.query.pick) { history.replaceState(null, '', '#/backup'); openPick(); }
    }
  };
})(window);
