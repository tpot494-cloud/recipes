/* views-edit.js — add / edit a recipe by hand. */
(function (g) {
  const { esc, I, toast, go } = g.RAUI, S = g.RAStore, U = g.RAUnits;
  let draft = null, dirty = false, errors = {};

  function amountText(a) {
    if (!a) return '';
    const one = (n) => {
      const f = U.frac(n, 'fine');
      let back; try { back = U.parseNumber(f); } catch (e) { back = NaN; }
      return Math.abs(back - n) < 0.002 ? f : String(+n.toFixed(3));
    };
    return a.min === a.max ? one(a.min) : one(a.min) + '-' + one(a.max);
  }
  function toDraft(r) {
    const rows = []; let sec = '';
    for (const i of r.ingredients) {
      if ((i.section || '') !== sec) { sec = i.section || ''; rows.push({ id: S.uid(), type: 'h', text: sec }); }
      rows.push({ id: i.id, type: 'i', amt: amountText(i.amount), unit: i.unit, item: i.item, grams: i.grams, check: i.check });
    }
    return { id: r.id, name: r.name, serves: String(r.serves || ''), time: r.time || '', yield: r.yield || '', source: r.source || '',
      notes: r.notes || '', tags: [...(r.tags || [])], check: !!r.check, rows,
      steps: r.steps.map((s) => ({ id: s.id, text: s.text, timer: s.timer ? U.fmtMinutes(s.timer) : '', check: s.check })),
      createdAt: r.createdAt };
  }
  const newIng = () => ({ id: S.uid(), type: 'i', amt: '', unit: '', item: '', grams: null, check: false });
  const newStep = () => ({ id: S.uid(), text: '', timer: '', check: false });
  function blankDraft() {
    return { id: null, name: '', serves: '4', time: '', yield: '', source: '', notes: '', tags: [], check: false,
      rows: [newIng(), newIng(), newIng()], steps: [newStep(), newStep()] };
  }

  function weightMeta(row) {
    if (!row.item) return '';
    let amount = null; try { amount = U.parseAmount(row.amt); } catch (e) { return ''; }
    if (!amount) return 'No amount · shown as written, never scaled';
    const ing = { amount, unit: U.normUnit(row.unit), item: row.item, grams: row.grams };
    const w = U.weightOf(ing);
    if (row.grams) return `Grams view: ${Math.round(row.grams)} ${w && w.ml ? 'ml' : 'g'} (you set)`;
    if (w) return `Grams view: ${Math.round(w.v)} ${w.ml ? 'ml' : 'g'} (auto)`;
    const k = U.kind(ing.unit);
    return k === 'count' ? 'No weight · stays as a count' : 'No weight known · stays in ' + (U.LABEL[ing.unit] ?? ing.unit);
  }
  function unitOptions(cur) {
    const list = [...U.UNIT_CHOICES];
    if (cur && !list.includes(cur)) list.push(cur);
    return list.map((u) => `<option value="${esc(u)}" ${u === (cur || '') ? 'selected' : ''}>${esc(u === '' ? '—' : (U.LABEL[u] ?? u))}</option>`).join('');
  }

  function rowsHtml() {
    return draft.rows.map((r, k) => {
      const tools = `<button class="mini" data-act="up" data-k="${k}" aria-label="Move up">${I.up}</button><button class="mini" data-act="down" data-k="${k}" aria-label="Move down">${I.down}</button><button class="mini" data-act="del" data-k="${k}" aria-label="Remove">${I.x}</button>`;
      if (r.type === 'h') return `<div class="ed-block"><div class="ed-row"><input class="input item sec-input" data-row="${k}" data-f="text" value="${esc(r.text)}" placeholder="Section heading, e.g. Filling" aria-label="Section heading">${tools}</div></div>`;
      const bad = errors['r' + k] ? 'style="border-color:var(--danger)"' : '';
      return `<div class="ed-block" ${r.check ? 'style="background:var(--warn-soft);border-radius:8px;padding:8px 6px"' : ''}>
        <div class="ed-row"><input class="input amt" ${bad} data-row="${k}" data-f="amt" value="${esc(r.amt)}" placeholder="Amt" aria-label="Amount" inputmode="text">
        <select class="input" data-row="${k}" data-f="unit" aria-label="Unit">${unitOptions(r.unit)}</select>
        <input class="input item" data-row="${k}" data-f="item" value="${esc(r.item)}" placeholder="Ingredient" aria-label="Ingredient"></div>
        <div class="ed-meta"><span data-meta="${k}">${esc(weightMeta(r))}</span>${r.item ? `<button data-act="grams" data-k="${k}">${r.grams ? 'Change weight' : 'Set weight'}</button>` : ''}${r.check ? '<span class="check-note">Marked to check</span>' : ''}<span style="margin-left:auto;display:flex;gap:4px">${tools}</span></div></div>`;
    }).join('');
  }
  function stepsHtml() {
    return draft.steps.map((s, k) => `<div class="ed-block" ${s.check ? 'style="background:var(--warn-soft);border-radius:8px;padding:8px 6px"' : ''}><div class="row" style="align-items:flex-start;gap:8px">
      <span class="step" style="padding:6px 0"><span class="n">${k + 1}</span></span>
      <div class="stack" style="flex:1;gap:6px"><textarea class="input" rows="2" data-step="${k}" data-f="text" placeholder="What to do" aria-label="Step ${k + 1}">${esc(s.text)}</textarea>
      <div class="row" style="gap:6px"><input class="input" style="height:38px;font-size:14px;flex:1" data-step="${k}" data-f="timer" value="${esc(s.timer)}" placeholder="Timer, e.g. 10 min (optional)" aria-label="Timer for step ${k + 1}">
      <button class="mini" data-sact="up" data-k="${k}" aria-label="Move up">${I.up}</button><button class="mini" data-sact="down" data-k="${k}" aria-label="Move down">${I.down}</button><button class="mini" data-sact="del" data-k="${k}" aria-label="Remove step">${I.x}</button></div></div></div></div>`).join('');
  }

  g.RAViews.edit = {
    tab: null,
    render(p) {
      if (!draft || draft._for !== p.id) {
        const r = p.id === 'new' ? null : S.get(p.id);
        if (p.id !== 'new' && !r) return `<div class="empty"><h2>Recipe not found</h2><a class="btn" href="#/">Back</a></div>`;
        draft = r ? toDraft(r) : blankDraft(); draft._for = p.id; dirty = false; errors = {};
      }
      const d = draft, tagsAll = S.allTags();
      return `<div class="topbar" style="border-bottom:1px solid var(--line);padding:8px 14px"><button class="link plain" id="cancel">Cancel</button><b>${d.id ? 'Edit recipe' : 'New recipe'}</b><button class="link" id="save" style="font-weight:700">Save</button></div>
      <div class="pad stack" style="gap:12px;padding-top:14px">
        <div id="errs"></div>
        <label class="field">Recipe name<input data-f="name" value="${esc(d.name)}" style="font-weight:600" placeholder="e.g. Sunday Chili"></label>
        <div class="row" style="align-items:flex-start"><label class="field" style="flex:1">Recipe makes (servings)<input data-f="serves" value="${esc(d.serves)}" inputmode="numeric" ${errors.serves ? 'style="border-color:var(--danger)"' : ''}></label>
          <label class="field" style="flex:1">Total time<input data-f="time" value="${esc(d.time)}" placeholder="1 hr 15 min"></label></div>
        <label class="field">Yield (optional)<input data-f="yield" value="${esc(d.yield)}" placeholder="e.g. One 9-inch pie"></label>
        <div class="field">Tags<div class="row" style="flex-wrap:wrap;gap:6px" id="tagWrap">${d.tags.map((t, k) => `<span class="tag">${esc(t)}<button data-untag="${k}" aria-label="Remove tag ${esc(t)}">×</button></span>`).join('')}</div>
          <div class="row" style="gap:6px"><input class="input" id="tagIn" list="tagList" placeholder="Add a tag, e.g. Dinner" style="flex:1"><button class="btn small" id="tagAdd">Add</button></div>
          <datalist id="tagList">${tagsAll.map((t) => `<option value="${esc(t)}">`).join('')}</datalist></div>
        <div class="row" style="justify-content:space-between;padding-top:6px"><h2 style="font-size:17px">Ingredients</h2><span class="tiny muted">Amount · unit · item</span></div>
        <div id="rows">${rowsHtml()}</div>
        <div class="row"><button class="dashed" id="addIng">+ Add ingredient</button><button class="dashed" id="addSec" style="flex:0 0 40%;color:var(--muted)">+ Section</button></div>
        <h2 style="font-size:17px;padding-top:8px">Steps</h2>
        <p class="tiny muted" style="margin:-6px 0 0">Keep amounts out of step text. Steps don’t scale; the ingredient list does.</p>
        <div id="steps">${stepsHtml()}</div>
        <button class="dashed" id="addStep">+ Add step</button>
        <label class="field" style="padding-top:8px">Notes (optional)<textarea data-f="notes" rows="3">${esc(d.notes)}</textarea></label>
        <label class="field">Source (optional)<input data-f="source" value="${esc(d.source)}" placeholder="e.g. Grandma’s recipe card"></label>
        <button class="btn primary block" id="save2" style="margin-top:8px">Save recipe</button>
        ${d.id ? '<button class="btn danger block" id="delete">Delete recipe</button>' : ''}
      </div>`;
    },
    mount(root, p) {
      const d = draft; if (!d) return;
      const $ = (s) => root.querySelector(s);
      const rerender = () => { $('#rows').innerHTML = rowsHtml(); $('#steps').innerHTML = stepsHtml(); };
      root.addEventListener('input', (e) => {
        const t = e.target, f = t.dataset.f; if (!f) return; dirty = true;
        if (t.dataset.row !== undefined) {
          const row = d.rows[+t.dataset.row]; row[f] = t.value;
          if (row.type === 'i' && f !== 'text') { row.check = false; if (f === 'item' || f === 'unit') row.grams = row.grams; }
          const m = root.querySelector(`[data-meta="${t.dataset.row}"]`); if (m) m.textContent = weightMeta(row);
        } else if (t.dataset.step !== undefined) { const s = d.steps[+t.dataset.step]; s[f] = t.value; s.check = false; }
        else d[f] = t.value;
      });
      root.addEventListener('change', (e) => { if (e.target.dataset.f === 'unit' && e.target.dataset.row !== undefined) { const k = +e.target.dataset.row; d.rows[k].unit = e.target.value; d.rows[k].check = false; dirty = true; rerender(); } });
      root.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const k = +b.dataset.k;
        if (b.dataset.act) {
          const a = b.dataset.act, rows = d.rows; dirty = true;
          if (a === 'up' && k > 0) [rows[k - 1], rows[k]] = [rows[k], rows[k - 1]];
          if (a === 'down' && k < rows.length - 1) [rows[k + 1], rows[k]] = [rows[k], rows[k + 1]];
          if (a === 'del') rows.splice(k, 1);
          if (a === 'grams') {
            const row = rows[k];
            const v = prompt('Weight in grams for the ORIGINAL amount (' + [row.amt, row.unit, row.item].filter(Boolean).join(' ') + '). Leave blank to use the automatic weight.', row.grams ? Math.round(row.grams) : '');
            if (v === null) return;
            const n = parseFloat(v); row.grams = n > 0 ? n : null;
          }
          rerender();
        }
        if (b.dataset.sact) {
          const a = b.dataset.sact, st = d.steps; dirty = true;
          if (a === 'up' && k > 0) [st[k - 1], st[k]] = [st[k], st[k - 1]];
          if (a === 'down' && k < st.length - 1) [st[k + 1], st[k]] = [st[k], st[k + 1]];
          if (a === 'del') st.splice(k, 1);
          rerender();
        }
        if (b.dataset.untag !== undefined) { d.tags.splice(+b.dataset.untag, 1); dirty = true; g.RAApp.render(true); }
      });
      const addTag = () => { const v = $('#tagIn').value.trim(); if (v && !d.tags.some((t) => t.toLowerCase() === v.toLowerCase())) { d.tags.push(v); dirty = true; } g.RAApp.render(true); setTimeout(() => { const i = document.querySelector('#tagIn'); if (i) i.focus(); }, 0); };
      $('#tagAdd').onclick = addTag;
      $('#tagIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } });
      $('#addIng').onclick = () => { d.rows.push(newIng()); dirty = true; rerender(); const ins = root.querySelectorAll('[data-f="amt"]'); ins[ins.length - 1].focus(); };
      $('#addSec').onclick = () => { d.rows.push({ id: S.uid(), type: 'h', text: '' }, newIng()); dirty = true; rerender(); const ins = root.querySelectorAll('.sec-input'); ins[ins.length - 1].focus(); };
      $('#addStep').onclick = () => { d.steps.push(newStep()); dirty = true; rerender(); const ins = root.querySelectorAll('textarea[data-step]'); ins[ins.length - 1].focus(); };
      $('#cancel').onclick = () => { if (dirty && !confirm('Discard your changes?')) return; const back = d.id ? '#/r/' + d.id : '#/'; draft = null; go(back); };
      const save = () => {
        errors = {}; const msgs = [];
        const name = d.name.trim(); if (!name) msgs.push('Give the recipe a name.');
        const serves = parseInt(d.serves, 10); if (!(serves > 0) || String(serves) !== d.serves.trim()) { errors.serves = 1; msgs.push('“Recipe makes” needs a whole number of servings.'); }
        const ingredients = []; let sec = '';
        d.rows.forEach((r, k) => {
          if (r.type === 'h') { sec = r.text.trim(); return; }
          if (!r.item.trim()) { if (r.amt.trim()) { errors['r' + k] = 1; msgs.push('An amount has no ingredient next to it.'); } return; }
          let amount = null;
          try { amount = U.parseAmount(r.amt); } catch (e) { errors['r' + k] = 1; msgs.push('Can’t read the amount “' + r.amt + '” for ' + r.item + '. Use numbers like 1, 1 1/2, ½ or 2-3.'); }
          ingredients.push({ id: r.id, section: sec, amount, unit: U.normUnit(r.unit), item: r.item.trim(), grams: r.grams || null, check: !!r.check });
        });
        if (!ingredients.length) msgs.push('Add at least one ingredient.');
        if (msgs.length) {
          g.RAApp.render(true);
          const box = document.querySelector('#errs'); box.innerHTML = `<div class="problem">${msgs.map(esc).join('<br>')}</div>`; box.scrollIntoView({ block: 'center' });
          return;
        }
        const steps = d.steps.filter((s) => s.text.trim()).map((s) => ({ id: s.id, text: s.text.trim(), timer: U.parseTimer(s.timer), check: !!s.check }));
        const r = { id: d.id || S.uid(), name, serves, time: d.time.trim(), yield: d.yield.trim(), source: d.source.trim(), notes: d.notes.trim(),
          tags: d.tags, ingredients, steps, check: d.check, createdAt: d.createdAt };
        S.upsert(r); draft = null; dirty = false; toast('Recipe saved'); go('#/r/' + r.id);
      };
      $('#save').onclick = save; $('#save2').onclick = save;
      if ($('#delete')) $('#delete').onclick = () => {
        if (!confirm('Delete “' + d.name + '”?')) return;
        S.remove(d.id); draft = null; go('#/');
        setTimeout(() => toast('Recipe deleted', { undo: () => { S.undo(); g.RAApp.render(); } }), 50);
      };
    },
    leave() { /* draft survives re-renders; cleared on save/cancel */ }
  };
  g.RAEditReset = () => { draft = null; };
})(window);
