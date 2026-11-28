/* foods.js — built-in ingredient table.
   Each row: [keyword(s), grams per US cup (null = no weight), aisle, liquid?, priority]
   Matching: every keyword that starts a word in the item text scores its length
   plus its priority; the highest score wins. "chicken broth" therefore lands in
   Pantry (not Meat), and "garlic powder" in Spices (not Produce). */
(function (g) {
  const P = 'Produce', M = 'Meat & seafood', D = 'Dairy & eggs', B = 'Bakery',
        PA = 'Pantry', S = 'Spices', F = 'Frozen', O = 'Other';
  const ROWS = [
    // Baking & pantry staples (weights per cup)
    ['all-purpose flour|flour', 120, PA], ['bread flour', 127, PA], ['whole wheat flour', 120, PA],
    ['cake flour', 114, PA], ['self-rising flour', 120, PA], ['cornmeal', 138, PA], ['cornstarch', 128, PA],
    ['sugar|granulated sugar|white sugar', 200, PA], ['brown sugar', 213, PA], ['powdered sugar|confectioners', 120, PA],
    ['honey', 340, PA], ['maple syrup', 322, PA], ['corn syrup', 328, PA], ['molasses', 337, PA],
    ['cocoa', 85, PA], ['chocolate chips|chocolate chip', 170, PA], ['oats|rolled oats|oatmeal', 90, PA],
    ['rice', 185, PA], ['breadcrumbs|bread crumbs', 112, PA], ['panko', 60, PA],
    ['baking soda', 230, PA], ['baking powder', 192, PA], ['yeast', 150, PA],
    ['vanilla|vanilla extract', 208, PA, true], ['vegetable oil|canola oil|oil', 218, PA, true],
    ['olive oil', 216, PA, true], ['shortening', 191, PA], ['peanut butter', 258, PA],
    ['mayonnaise|mayo', 220, PA], ['ketchup', 270, PA], ['mustard', 250, PA],
    ['vinegar', 240, PA, true], ['soy sauce', 255, PA, true, 20], ['worcestershire', 275, PA, true, 20],
    ['pecans|pecan', 110, PA], ['walnuts|walnut', 117, PA], ['almonds|almond', 143, PA],
    ['raisins', 150, PA], ['coconut', 85, PA], ['graham cracker', 100, PA],
    ['broth|stock', 240, PA, true, 20], ['chicken broth|beef broth|vegetable broth|chicken stock|beef stock', 240, PA, true, 20],
    ['soup', null, PA, false, 20], ['tomato sauce|tomato paste|marinara|salsa', 250, PA, false, 20],
    ['canned|beans', null, PA, false, 5], ['pasta|noodles|macaroni|spaghetti', null, PA],
    ['pumpkin puree|pumpkin', 245, PA], ['applesauce', 255, PA], ['wine', 235, PA, true],
    ['water', 237, O, true],
    // Spices
    ['salt|table salt', 288, S], ['kosher salt', 240, S], ['black pepper|pepper', 110, S],
    ['chili powder', 128, S, false, 20], ['cumin', 96, S], ['cinnamon', 125, S], ['paprika', 110, S],
    ['garlic powder', 150, S, false, 20], ['onion powder', 115, S, false, 20], ['nutmeg', 110, S],
    ['oregano|thyme|basil, dried|dried basil|italian seasoning|rosemary|sage', 48, S],
    ['bay leaf|bay leaves', null, S], ['cayenne|red pepper flakes|crushed red pepper', 90, S, false, 10],
    ['ginger, ground|ground ginger|cloves, ground|ground cloves|allspice', 90, S, false, 10],
    // Dairy & eggs
    ['butter', 227, D], ['milk|whole milk', 245, D, true], ['buttermilk', 245, D, true],
    ['heavy cream|whipping cream|cream|half-and-half|half and half', 238, D, true],
    ['sour cream', 230, D], ['cream cheese', 232, D, false, 10], ['yogurt', 245, D],
    ['cheese|cheddar|mozzarella|monterey jack|colby', 113, D], ['parmesan', 100, D],
    ['eggs|egg', null, D], ['evaporated milk|condensed milk', 255, PA, true, 20],
    // Meat & seafood
    ['beef|ground beef|steak|roast', null, M], ['chicken|chicken thighs|chicken breast', null, M],
    ['pork|sausage|bacon|ham|ground turkey|turkey', null, M], ['shrimp|fish|salmon|tuna, fresh|cod|tilapia', null, M],
    ['tuna', null, PA],
    // Produce
    ['onion|onions|green onion|scallion|shallot', null, P], ['garlic|clove garlic|cloves garlic', null, P],
    ['potato|potatoes|sweet potato', null, P], ['carrot|carrots', 128, P], ['celery', 101, P],
    ['tomato|tomatoes', 180, P], ['lettuce|spinach|kale|cabbage', null, P], ['lemon|lime|orange', null, P],
    ['lemon juice|lime juice|orange juice', 240, P, true, 10], ['apple|apples|banana|bananas|berries|blueberries|strawberries', null, P],
    ['bell pepper|jalapeño|jalapeno|poblano|green chile', null, P, false, 10], ['mushroom|mushrooms', 70, P],
    ['zucchini|squash|eggplant|broccoli|cauliflower|green beans|corn', null, P], ['avocado', null, P],
    ['cilantro|parsley|fresh basil|basil|mint|dill|chives', 16, P], ['ginger|fresh ginger', null, P],
    // Bakery
    ['bread|buns|rolls|tortillas|tortilla|pie crust|biscuits', null, B],
    // Frozen
    ['frozen', null, F, false, 30], ['ice cream', null, F, false, 10]
  ];
  const ENTRIES = [];
  for (const [kw, gpc, aisle, liquid, pri] of ROWS)
    for (const k of kw.split('|')) ENTRIES.push({ k: k.toLowerCase(), gpc, aisle, liquid: !!liquid, pri: pri || 0 });

  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const RX = ENTRIES.map((e) => new RegExp('(^|[^a-z])' + esc(e.k), 'i'));

  function lookup(item) {
    const t = String(item || '').toLowerCase();
    let best = null, score = -1;
    ENTRIES.forEach((e, i) => { if (RX[i].test(t)) { const s = e.k.length + e.pri; if (s > score) { score = s; best = e; } } });
    return best;
  }
  const AISLES = [P, M, D, B, PA, S, F, O];
  g.RAFoods = { lookup, AISLES, aisleFor: (item) => (lookup(item) || {}).aisle || O };
})(typeof window !== 'undefined' ? window : globalThis);
