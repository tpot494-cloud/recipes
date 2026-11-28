/* units.js — all the kitchen math. No screen code.
   Amounts are stored exactly as the original recipe says (numbers, in the
   original unit). Scaling only happens when something is displayed, so going
   4 → 6 → 4 servings can never drift. */
(function (g) {
  // ---- Units ---------------------------------------------------------------
  const VOL = { tsp: 1, tbsp: 3, floz: 6, cup: 48, pint: 96, quart: 192, gallon: 768 }; // in tsp
  const WT = { oz: 28.3495, lb: 453.592, g: 1, kg: 1000 };                              // in grams
  const ML = { ml: 1, l: 1000 };
  const ALIASES = {
    tsp: ['tsp', 't', 'teaspoon', 'teaspoons', 'tsps', 'tsp.'],
    tbsp: ['tbsp', 'tbs', 'tbl', 'tbsp.', 'tablespoon', 'tablespoons', 'tbsps', 'T'],
    cup: ['cup', 'cups', 'c', 'c.'], floz: ['fl oz', 'floz', 'fluid ounce', 'fluid ounces', 'fl. oz.', 'fl oz.'],
    pint: ['pint', 'pints', 'pt'], quart: ['quart', 'quarts', 'qt'], gallon: ['gallon', 'gallons', 'gal'],
    oz: ['oz', 'ounce', 'ounces', 'oz.'], lb: ['lb', 'lbs', 'pound', 'pounds', 'lb.', 'lbs.'],
    g: ['g', 'gram', 'grams', 'gr'], kg: ['kg', 'kilogram', 'kilograms'],
    ml: ['ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres'], l: ['l', 'liter', 'liters', 'litre', 'litres'],
    stick: ['stick', 'sticks'], pinch: ['pinch', 'pinches'], dash: ['dash', 'dashes'],
    can: ['can', 'cans'], package: ['package', 'packages', 'pkg', 'pkgs', 'packet', 'packets', 'box', 'boxes', 'envelope', 'envelopes'],
    clove: ['clove', 'cloves'], each: ['each', 'ea', 'whole']
  };
  const UNIT_OF = {};
  for (const [u, list] of Object.entries(ALIASES)) for (const a of list) UNIT_OF[a] = u;
  const LABEL = { tsp: 'tsp', tbsp: 'tbsp', floz: 'fl oz', cup: 'cup', pint: 'pint', quart: 'quart', gallon: 'gallon',
    oz: 'oz', lb: 'lb', g: 'g', kg: 'kg', ml: 'ml', l: 'l', stick: 'stick', pinch: 'pinch', dash: 'dash',
    can: 'can', package: 'package', clove: 'clove', each: '' };
  const PLURAL = { cup: 'cups', pint: 'pints', quart: 'quarts', gallon: 'gallons', stick: 'sticks', pinch: 'pinches',
    dash: 'dashes', can: 'cans', package: 'packages', clove: 'cloves' };
  const UNIT_CHOICES = ['', 'tsp', 'tbsp', 'cup', 'floz', 'pint', 'quart', 'oz', 'lb', 'g', 'kg', 'ml', 'l',
    'stick', 'pinch', 'dash', 'can', 'package', 'clove'];

  /** "Tbsp" → "tbsp"; unknown words are kept as typed (they scale like counts). */
  function normUnit(u) {
    if (u == null) return '';
    const raw = String(u).trim();
    if (!raw) return '';
    if (raw === 'T') return 'tbsp';            // capital T is the old-recipe tablespoon
    if (raw === 't') return 'tsp';
    const k = raw.toLowerCase();
    return UNIT_OF[k] || UNIT_OF[k.replace(/\.$/, '')] || raw;
  }
  const kind = (u) => VOL[u] ? 'vol' : WT[u] ? 'wt' : ML[u] ? 'ml' : 'count';
  function unitLabel(u, n) {
    if (LABEL[u] === undefined) return u;    // custom word
    return n > 1.001 && PLURAL[u] ? PLURAL[u] : LABEL[u];
  }

  // ---- Parsing amounts -----------------------------------------------------
  const VULGAR = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875,
    '⅕': 0.2, '⅖': 0.4, '⅗': 0.6, '⅘': 0.8, '⅙': 1 / 6, '⅚': 5 / 6 };
  function parseNumber(s) {
    s = String(s).trim().replace(/(\d)([¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚])/g, '$1 $2').replace(/⁄/g, '/');
    if (!s) return NaN;
    let total = 0;
    for (const part of s.split(/\s+/)) {
      if (VULGAR[part] !== undefined) total += VULGAR[part];
      else if (/^\d+\/\d+$/.test(part)) { const [a, b] = part.split('/').map(Number); if (!b) return NaN; total += a / b; }
      else if (/^\d*\.?\d+$/.test(part)) total += parseFloat(part);
      else return NaN;
    }
    return total;
  }
  /** Returns {min, max} (max === min for a single amount) or null for "no amount". Throws on junk. */
  function parseAmount(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') { if (!(v > 0) || !isFinite(v)) throw new Error('bad'); return { min: v, max: v }; }
    const s = String(v).trim().toLowerCase();
    if (!s) return null;
    const m = s.split(/\s*(?:-|–|—|\bto\b)\s*/).filter(Boolean);
    if (m.length > 2) throw new Error('bad');
    const nums = m.map(parseNumber);
    if (nums.some((n) => !(n > 0))) throw new Error('bad');
    return { min: nums[0], max: nums[nums.length - 1] };
  }

  // ---- Fractions -----------------------------------------------------------
  const GLYPH = { 0.125: '⅛', 0.25: '¼', 0.333: '⅓', 0.375: '⅜', 0.5: '½', 0.625: '⅝', 0.667: '⅔', 0.75: '¾', 0.875: '⅞' };
  const SETS = {
    fine: [0, 0.125, 0.25, 0.333, 0.375, 0.5, 0.625, 0.667, 0.75, 0.875, 1],
    cup: [0, 0.125, 0.25, 0.333, 0.5, 0.667, 0.75, 1],
    tsp: [0, 0.125, 0.25, 0.5, 0.75, 1],
    quarter: [0, 0.25, 0.333, 0.5, 0.667, 0.75, 1],
    half: [0, 0.5, 1]
  };
  /** 1.333 → "1⅓". Never shows 0: anything tiny becomes the smallest step. */
  function frac(x, set) {
    const S = SETS[set || 'fine'];
    let w = Math.floor(x + 1e-9), r = x - w, best = 0, d = 9;
    for (const f of S) { const dd = Math.abs(r - f); if (dd < d - 1e-9) { d = dd; best = f; } }
    if (best === 1) { w += 1; best = 0; }
    if (w === 0 && best === 0) best = S[1];
    return (w ? String(w) : '') + (best ? GLYPH[best] : '');
  }
  function roundMetric(v) {
    if (v >= 1000) return { n: +(v / 1000).toFixed(v >= 10000 ? 1 : 2), big: true };
    if (v >= 50) return { n: Math.round(v / 5) * 5 };
    if (v >= 10) return { n: Math.round(v) };
    return { n: Math.max(0.5, Math.round(v * 2) / 2) };
  }

  // ---- Formatting one scaled amount ----------------------------------------
  /** Volume in tsp → {amt, unit}. Cups only at clean amounts; tablespoons may carry teaspoons. */
  function fmtVolume(t, orig) {
    const near = (a, tol) => Math.abs(t - a) < (tol || 0.01);
    if ((orig === 'quart' || orig === 'gallon') && t >= VOL[orig] - 0.01) {
      const n = t / VOL[orig]; return { amt: frac(n, 'quarter'), unit: unitLabel(orig, n) };
    }
    if (orig === 'pint' && t >= 96 - 0.01 && t < 192) { const n = t / 96; return { amt: frac(n, 'quarter'), unit: unitLabel('pint', n) }; }
    const c = t / 48, cleanCup = SETS.cup.some((f) => Math.abs((c - Math.floor(c)) - f) < 0.02);
    if (t >= 24 || ((near(12, 0.2) || near(16, 0.2)) && cleanCup)) {
      // Under 2 cups, an amount that's more than 4% off a measuring cup becomes "cups + tbsp" (0.625 cup → ½ cup + 2 tbsp).
      const shown = parseNumber(frac(c, 'cup'));
      if (c < 2 && Math.abs(shown - c) / c > 0.04) {
        const base = Math.floor(c) + Math.max(...SETS.cup.filter((f) => f < 1 && f !== 0.125 && Math.floor(c) + f <= c + 1e-9));
        const rTbsp = Math.round(((c - base) * 48 / 3) * 2) / 2;
        if (rTbsp >= 0.5) return { amt: frac(base, 'cup') + ' ' + unitLabel('cup', base) + ' + ' + String(rTbsp).replace('.5', '½'), unit: 'tbsp' };
      }
      return { amt: frac(c, 'cup'), unit: unitLabel('cup', c) };
    }
    if (t >= 3 - 0.01) {
      const w = Math.floor(t / 3 + 1e-9), r = t - w * 3;          // whole tbsp + leftover tsp
      if (r < 0.2) return { amt: String(w), unit: 'tbsp' };
      if (Math.abs(r - 1.5) < 0.3) return { amt: w + '½', unit: 'tbsp' };
      if (r > 2.8) return { amt: String(w + 1), unit: 'tbsp' };
      return { amt: w + ' tbsp + ' + frac(r, 'tsp'), unit: 'tsp' };
    }
    return { amt: frac(t, 'tsp'), unit: 'tsp' };
  }
  function fmtWeightUS(grams) {
    const oz = grams / WT.oz;
    if (oz >= 16 - 0.01) { const lb = oz / 16; return { amt: frac(lb, 'quarter'), unit: 'lb' }; }
    return { amt: oz >= 4 ? String(Math.round(oz)) : frac(oz, 'half'), unit: 'oz' };
  }
  function fmtMetric(v, isMl) {
    const r = roundMetric(v);
    return { amt: String(r.n), unit: isMl ? (r.big ? 'l' : 'ml') : (r.big ? 'kg' : 'g') };
  }

  /** Grams (or ml) for the ORIGINAL amount, or null when we can't know. */
  function weightOf(ing) {
    if (!ing.amount) return null;
    if (ing.grams) return { v: ing.grams, ml: !!ing.gramsMl };
    const q = ing.amount.min, u = ing.unit;
    if (WT[u]) return { v: q * WT[u], ml: false };
    if (ML[u]) return { v: q * ML[u], ml: true };
    const f = g.RAFoods && g.RAFoods.lookup(ing.item);
    if (u === 'stick' && f && /butter|margarine/i.test(ing.item)) return { v: q * 113, ml: false };
    if (VOL[u] && f && f.gpc) return { v: (q * VOL[u] / 48) * f.gpc, ml: f.liquid };
    return null;
  }

  /** One ingredient at factor f. mode: 'us' | 'metric'. Returns {amt, unit, item, scaled}. */
  function formatIngredient(ing, f, mode) {
    if (!ing.amount) return { amt: '', unit: '', item: ing.item, scaled: false };
    const one = (q) => {
      const u = ing.unit, k = kind(u);
      if (mode === 'metric') {
        const w = weightOf(ing);
        if (w) return fmtMetric(w.v * (q / ing.amount.min) * f, w.ml);
      }
      if (k === 'vol') return fmtVolume(q * VOL[u] * f, u);
      if (k === 'wt') return (u === 'g' || u === 'kg') ? fmtMetric(q * WT[u] * f, false) : fmtWeightUS(q * WT[u] * f);
      if (k === 'ml') return fmtMetric(q * ML[u] * f, true);
      const n = q * f;
      return { amt: frac(n, 'quarter'), unit: unitLabel(u, n), n };
    };
    const a = one(ing.amount.min), b = ing.amount.max !== ing.amount.min ? one(ing.amount.max) : null;
    let amt = a.amt, unit = a.unit;
    if (b) { if (a.unit === b.unit) { amt = a.amt + '–' + b.amt; unit = b.unit; } else amt = a.amt + ' ' + a.unit + ' – ' + b.amt; if (a.unit !== b.unit) unit = b.unit; }
    // counts with no unit: pluralization belongs to the item text, we leave it as written
    return { amt, unit, item: ing.item, scaled: true };
  }
  const text = (r) => [r.amt, r.unit, r.item].filter(Boolean).join(' ').replace(/\s+/g, ' ');

  // ---- Shopping list -------------------------------------------------------
  const PREP = /\b(chopped|diced|minced|sliced|grated|shredded|melted|softened|cubed|peeled|fresh|large|medium|small|finely|roughly|thinly|cold|warm|room temperature|divided|packed|sifted|beaten|optional|to taste|plus more)\b/g;
  /** "Onions, diced" and "onion" → "onion" so they combine. */
  function itemKey(item) {
    let s = String(item || '').toLowerCase().split(',')[0].replace(/\(.*?\)/g, ' ').replace(PREP, ' ');
    s = s.replace(/[^a-z\s'-]/g, ' ').replace(/\s+/g, ' ').trim();
    return s.split(' ').map((w) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w.replace(/oes$/, 'o'))).join(' ');
  }
  /** entries: [{recipe, servings}] → [{key, aisle, amt, unit, item, note, sources}] */
  function buildShopping(entries, aisleOverrides) {
    const groups = new Map();
    for (const { recipe, servings } of entries) {
      const f = servings / recipe.serves;
      for (const ing of recipe.ingredients) {
        const base = itemKey(ing.item) || ing.item.toLowerCase();
        const k = ing.amount ? kind(ing.unit) : 'none';
        const dimKey = k === 'count' ? 'count:' + ing.unit : k;
        const key = base + '|' + dimKey;
        let gr = groups.get(key);
        if (!gr) { gr = { key, base, k, unit: ing.unit, item: ing.item, min: 0, max: 0, sources: [] }; groups.set(key, gr); }
        if (!gr.sources.includes(recipe.name)) gr.sources.push(recipe.name);
        if (!ing.amount) continue;
        const toBase = k === 'vol' ? VOL[ing.unit] : k === 'wt' ? WT[ing.unit] : k === 'ml' ? ML[ing.unit] : 1;
        gr.min += ing.amount.min * toBase * f; gr.max += ing.amount.max * toBase * f;
      }
    }
    const out = [];
    for (const gr of groups.values()) {
      let amt = '', unit = '', note = '';
      if (gr.k === 'none') { note = 'As needed'; }
      else if (gr.k === 'vol') { const r = fmtVolume(gr.max, gr.unit); amt = r.amt; unit = r.unit; }
      else if (gr.k === 'wt') { const r = (gr.unit === 'g' || gr.unit === 'kg') ? fmtMetric(gr.max, false) : fmtWeightUS(gr.max); amt = r.amt; unit = r.unit; }
      else if (gr.k === 'ml') { const r = fmtMetric(gr.max, true); amt = r.amt; unit = r.unit; }
      else {                                    // counts, cans, sticks: buy whole ones
        const need = gr.max, buy = Math.ceil(need - 1e-9);
        amt = String(buy); unit = unitLabel(gr.unit, buy);
        if (Math.abs(buy - need) > 0.01) note = frac(need, 'quarter') + ' needed';
      }
      if (gr.min !== gr.max && gr.k !== 'none' && !note) note = 'Covers the larger amount in the range';
      const src = gr.sources.length > 1 ? 'Both recipes' : gr.sources[0];
      const aisle = (aisleOverrides && aisleOverrides[gr.base]) || (g.RAFoods ? g.RAFoods.aisleFor(gr.item) : 'Other');
      out.push({ key: gr.key, base: gr.base, aisle, amt, unit, item: gr.item, note: [note, gr.sources.length > 2 ? gr.sources.length + ' recipes' : src].filter(Boolean).join(' · '), sources: gr.sources });
    }
    return out;
  }

  // ---- Timers --------------------------------------------------------------
  /** "1 hr 10 min" / "55 min" / "90" / "1:30" → minutes, or null. */
  function parseTimer(s) {
    if (s == null || s === '') return null;
    if (typeof s === 'number') return s > 0 ? s : null;
    const t = String(s).toLowerCase().trim();
    if (/^\d+:\d{1,2}$/.test(t)) { const [h, m] = t.split(':').map(Number); return h * 60 + m || null; }
    let mins = 0, hit = false;
    const h = t.match(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours)\b/); if (h) { mins += parseFloat(h[1]) * 60; hit = true; }
    const m = t.match(/(\d+)\s*(m|min|mins|minute|minutes)\b/); if (m) { mins += +m[1]; hit = true; }
    const sec = t.match(/(\d+)\s*(s|sec|secs|second|seconds)\b/); if (sec) { mins += +sec[1] / 60; hit = true; }
    if (!hit && /^\d+$/.test(t)) { mins = +t; hit = true; }
    return hit && mins > 0 ? Math.round(mins * 100) / 100 : null;
  }
  function fmtMinutes(m) {
    if (m == null) return '';
    if (m < 1) return Math.round(m * 60) + ' sec';
    const h = Math.floor(m / 60), r = Math.round(m - h * 60);
    return (h ? h + ' hr' : '') + (h && r ? ' ' : '') + (r ? r + ' min' : '');
  }

  g.RAUnits = { normUnit, kind, unitLabel, parseAmount, parseNumber, frac, formatIngredient, text, weightOf,
    itemKey, buildShopping, parseTimer, fmtMinutes, UNIT_CHOICES, LABEL };
})(typeof window !== 'undefined' ? window : globalThis);
