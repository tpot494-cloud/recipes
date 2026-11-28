/* store.js — saving, IDs, import/export, backup, undo. No screen code.
   Everything lives in one localStorage key on this phone. */
(function (g) {
  const KEY = 'recipe-app-v1';
  const SCHEMA = 1;              // bump + add a step in migrate() whenever the saved shape changes
  const FILE_FORMAT = 'recipe-app', FILE_VERSION = 1;
  const U = () => g.RAUnits;

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const blank = () => ({ schema: SCHEMA, recipes: [], shopping: { entries: [], checked: {}, aisles: {} },
    settings: { mode: 'us', lastBackup: null, created: new Date().toISOString() } });

  let state = load();
  const listeners = [];

  function load() {
    try {
      const raw = g.localStorage && g.localStorage.getItem(KEY);
      if (!raw) return blank();
      return migrate(JSON.parse(raw));
    } catch (e) { console.error('load failed', e); return blank(); }
  }
  /** Upgrades data saved by older versions. Never remove fields without a step here. */
  function migrate(s) {
    const b = blank();
    s.schema = s.schema || 1;
    // (future) if (s.schema < 2) { ...; s.schema = 2; }
    s.recipes = s.recipes || [];
    s.shopping = Object.assign(b.shopping, s.shopping || {});
    s.settings = Object.assign(b.settings, s.settings || {});
    return s;
  }
  function save() {
    try { g.localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { alert('Could not save — your phone may be out of space.'); throw e; }
    listeners.forEach((fn) => fn());
  }

  // ---- Undo (one step, used by the toast after deletes / replaces) ----------
  let undoSnap = null;
  const snapshot = () => { undoSnap = JSON.stringify(state); };
  function undo() { if (!undoSnap) return false; state = migrate(JSON.parse(undoSnap)); undoSnap = null; save(); return true; }

  // ---- Recipes --------------------------------------------------------------
  const get = (id) => state.recipes.find((r) => r.id === id);
  function upsert(r) {
    r.updatedAt = new Date().toISOString();
    const i = state.recipes.findIndex((x) => x.id === r.id);
    if (i >= 0) state.recipes[i] = r; else { r.createdAt = r.updatedAt; state.recipes.push(r); }
    save(); return r;
  }
  function remove(id) {
    snapshot();
    state.recipes = state.recipes.filter((r) => r.id !== id);
    state.shopping.entries = state.shopping.entries.filter((e) => e.recipeId !== id);
    save();
  }
  const allTags = () => [...new Set(state.recipes.flatMap((r) => r.tags || []))].sort((a, b) => a.localeCompare(b));

  // ---- Normalizing a recipe from a file / paste ------------------------------
  /** Lenient on input, strict when saving. Returns {recipe, problems[], needsServes}. Throws for a hopeless recipe. */
  function normalize(src, idx) {
    const label = (src && src.name) ? '“' + src.name + '”' : 'Recipe ' + (idx + 1);
    if (!src || typeof src !== 'object') throw new Error(label + ' is not a recipe.');
    const name = String(src.name || src.title || '').trim();
    if (!name) throw new Error('Recipe ' + (idx + 1) + ' has no name.');
    const ingSrc = src.ingredients;
    if (!Array.isArray(ingSrc) || !ingSrc.length) throw new Error(label + ' has no ingredients.');
    const problems = [];
    const serves = parseInt(src.serves ?? src.servings, 10);
    const ingredients = ingSrc.map((x, i) => {
      if (typeof x === 'string') x = { item: x };
      const item = String(x.item || x.name || '').trim();
      if (!item) throw new Error(label + ': ingredient ' + (i + 1) + ' has no item.');
      let amount = null;
      try { amount = U().parseAmount(x.amount ?? x.qty ?? x.quantity); }
      catch (e) { problems.push(label + ': couldn’t read the amount “' + x.amount + '” for ' + item + '. It was left blank.'); }
      const grams = parseFloat(x.grams);
      return { id: uid(), section: String(x.section || '').trim(), amount, unit: U().normUnit(x.unit),
        item, grams: grams > 0 ? grams : null, check: !!x.check };
    });
    const steps = (Array.isArray(src.steps) ? src.steps : []).map((s) => {
      if (typeof s === 'string') s = { text: s };
      return { id: uid(), text: String(s.text || '').trim(), timer: U().parseTimer(s.timer), check: !!s.check };
    }).filter((s) => s.text);
    const tags = (Array.isArray(src.tags) ? src.tags : String(src.tags || '').split(','))
      .map((t) => String(t).trim()).filter(Boolean);
    const recipe = { id: uid(), name, serves: serves > 0 ? serves : null, yield: String(src.yield || '').trim(),
      time: String(src.time || '').trim(), tags: [...new Set(tags)], source: String(src.source || '').trim(),
      notes: String(src.notes || '').trim(), ingredients, steps, check: !!src.check };
    return { recipe, problems, needsServes: !recipe.serves };
  }

  /** Finds the JSON inside whatever was pasted: a whole chat reply, a .md doc, or bare JSON.
      Prefers a ```json code block that mentions "recipe-app"; otherwise takes the first { or [ to its matching end. */
  function extractJson(text) {
    let s = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!s) return '';
    const blocks = [...s.matchAll(/```[a-zA-Z]*\s*\n([\s\S]*?)```/g)].map((m) => m[1].trim());
    const block = blocks.find((b) => b.includes('recipe-app')) || blocks.find((b) => /^[\[{]/.test(b));
    if (block) return block;
    const start = s.search(/[\[{]/);
    if (start < 0) return s;
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < s.length; i++) {
      const c = s[i];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{' || c === '[') depth++;
      else if (c === '}' || c === ']') { depth--; if (depth === 0) return s.slice(start, i + 1); }
    }
    return s.slice(start);
  }

  /** Reads pasted text or file text. Returns {kind, items:[{recipe, problems, needsServes, dupOf}], problems[], backup?} */
  function parseImport(text) {
    let data;
    const t = extractJson(text);
    if (!t) throw new Error('Nothing to import — the paste was empty.');
    try { data = JSON.parse(t); }
    catch (e) {
      // Notes apps sometimes turn straight quotes into curly ones; try once with them straightened.
      try { data = JSON.parse(t.replace(/[\u201C\u201D]/g, '"')); } catch (e2) { data = undefined; }
    }
    if (data === undefined) { throw new Error('That isn’t valid JSON, so nothing was imported. Make sure you copied the whole code block.'); }
    if (Array.isArray(data)) data = { format: FILE_FORMAT, version: 1, kind: 'recipes', recipes: data };
    if (data && !data.format && (data.ingredients || data.name)) data = { format: FILE_FORMAT, version: 1, kind: 'recipes', recipes: [data] };
    if (!data || data.format !== FILE_FORMAT) throw new Error('This file isn’t from the Recipe app (it has no "format": "recipe-app").');
    if ((data.version || 1) > FILE_VERSION) throw new Error('This file is from a newer version of the app. Open the app with internet once to update, then try again.');
    if (data.kind === 'backup') {
      if (!data.data || !Array.isArray(data.data.recipes)) throw new Error('This backup file looks damaged.');
      return { kind: 'backup', backup: data, count: data.data.recipes.length, exported: data.exported };
    }
    const list = Array.isArray(data.recipes) ? data.recipes : [];
    if (!list.length) throw new Error('No recipes found in this file.');
    const items = list.map((r, i) => normalize(r, i));   // throws whole: nothing saved from a bad file
    for (const it of items) {
      const d = state.recipes.find((x) => x.name.trim().toLowerCase() === it.recipe.name.toLowerCase());
      it.dupOf = d ? d.id : null;
    }
    return { kind: 'recipes', items };
  }

  /** choices: per item {include, dup: 'both'|'replace'|'skip', serves} */
  function applyImport(items, choices) {
    snapshot();
    let added = 0;
    items.forEach((it, i) => {
      const c = choices[i];
      if (!c.include) return;
      const r = it.recipe;
      if (!r.serves) r.serves = c.serves;
      if (it.dupOf) {
        if (c.dup === 'skip') return;
        if (c.dup === 'replace') { const old = get(it.dupOf); r.id = old.id; r.createdAt = old.createdAt; }
        else r.name = uniqueName(r.name);
      }
      upsertNoSave(r); added++;
    });
    save();
    return added;
  }
  function upsertNoSave(r) {
    r.updatedAt = new Date().toISOString();
    const i = state.recipes.findIndex((x) => x.id === r.id);
    if (i >= 0) state.recipes[i] = r; else { r.createdAt = r.createdAt || r.updatedAt; state.recipes.push(r); }
  }
  function uniqueName(n) {
    const names = new Set(state.recipes.map((r) => r.name.toLowerCase()));
    if (!names.has(n.toLowerCase())) return n;
    for (let k = 2; ; k++) { const c = n + ' (' + k + ')'; if (!names.has(c.toLowerCase())) return c; }
  }
  function restoreBackup(file) {
    snapshot();
    state = migrate(JSON.parse(JSON.stringify(file.data)));
    save();
  }

  // ---- Export ------------------------------------------------------------------
  /** The shareable file: original amounts, in the same friendly shape people paste in. */
  function exportRecipes(ids) {
    const rs = ids.map(get).filter(Boolean);
    const amt = (a) => !a ? undefined : a.min === a.max ? +a.min.toFixed(4) : a.min + '-' + a.max;
    return {
      format: FILE_FORMAT, version: FILE_VERSION, kind: 'recipes', exported: new Date().toISOString(),
      recipes: rs.map((r) => ({
        name: r.name, serves: r.serves, yield: r.yield || undefined, time: r.time || undefined,
        tags: r.tags, source: r.source || undefined, notes: r.notes || undefined,
        ingredients: r.ingredients.map((i) => ({ section: i.section || undefined, amount: amt(i.amount),
          unit: i.unit || undefined, item: i.item, grams: i.grams || undefined, check: i.check || undefined })),
        steps: r.steps.map((s) => ({ text: s.text, timer: s.timer ? U().fmtMinutes(s.timer) : undefined, check: s.check || undefined }))
      }))
    };
  }
  function exportBackup() {
    return { format: FILE_FORMAT, version: FILE_VERSION, kind: 'backup', exported: new Date().toISOString(), data: state };
  }
  function markBackedUp() { state.settings.lastBackup = new Date().toISOString(); save(); }
  function eraseAll() { snapshot(); state = blank(); save(); }

  // ---- Shopping list ----------------------------------------------------------
  function addToList(recipeId, servings) {
    const e = state.shopping.entries.find((x) => x.recipeId === recipeId);
    if (e) e.servings = servings; else state.shopping.entries.push({ recipeId, servings });
    save();
  }
  function removeFromList(recipeId) { state.shopping.entries = state.shopping.entries.filter((e) => e.recipeId !== recipeId); save(); }
  function shoppingItems() {
    const entries = state.shopping.entries.map((e) => ({ recipe: get(e.recipeId), servings: e.servings })).filter((e) => e.recipe);
    return U().buildShopping(entries, state.shopping.aisles);
  }
  function toggleChecked(key) { const c = state.shopping.checked; if (c[key]) delete c[key]; else c[key] = true; save(); }
  function clearChecked() { state.shopping.checked = {}; save(); }
  function clearList() { snapshot(); state.shopping = { entries: [], checked: {}, aisles: state.shopping.aisles }; save(); }
  function setAisle(base, aisle) { state.shopping.aisles[base] = aisle; save(); }

  g.RAStore = {
    get state() { return state; }, onChange: (fn) => listeners.push(fn), save, uid,
    get, upsert, remove, allTags, undo, snapshot,
    parseImport, applyImport, restoreBackup, normalize,
    exportRecipes, exportBackup, markBackedUp, eraseAll,
    addToList, removeFromList, shoppingItems, toggleChecked, clearChecked, clearList, setAisle,
    setMode: (m) => { state.settings.mode = m; save(); },
    _reset: () => { state = load(); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
