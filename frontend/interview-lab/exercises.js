// Interview exercises. Each one: what the interviewer asks, the weak/broken layer(s),
// a model answer, the concept from scratch, a say-it-aloud script, what to be careful
// with, likely follow-ups, and how I'd bring Claude in.
(function () {
  const { T } = window.LAB_STYLE;
  const W = (a, b) => ['interpolate', ['exponential', 1.5], ['zoom'], 12, a, 18, b];
  const cls = ['get', 'class'];
  const notRailPath = ['match', cls, ['rail', 'path'], false, true];
  const byClass = (m, p, s, t, mi, se) => ['match', cls, 'motorway', m, 'primary', p, 'secondary', s, 'tertiary', t, 'minor', mi, se];
  const H = ['coalesce', ['get', 'render_height'], 8];

  const EX = [
    // ───────────────────────────── EXPRESSIONS ─────────────────────────────
    {
      id: 'match', group: 'Expressions', title: 'match: colour roads by class',
      ask: 'This layer colours roads by class with a chain of case/== tests. Secondary roads come out white. Find the bug and improve the line.',
      cam: { at: [0, -300], zoom: 14.6 }, drop: ['roads'], slot: 'buildings',
      before: [{ id: 'roads', type: 'line', source: 'transportation', filter: notRailPath,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-width': W(1, 14), 'line-color': ['case',
          ['==', cls, 'motorway'], '#f2a65a',
          ['==', cls, 'primary'], '#fbd178',
          ['==', cls, 'secundary'], '#fff0b8',
          '#ffffff'] } }],
      after: [{ id: 'roads', type: 'line', source: 'transportation', filter: notRailPath,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-width': W(1, 14), 'line-color': ['match', cls,
          'motorway', '#f2a65a',
          'primary', '#fbd178',
          ['secondary', 'tertiary'], '#fff0b8',
          '#ffffff'] } }],
      explain: `<p><b>match</b> is a lookup table. You give it one input (here the road's <code>class</code>), then pairs of <i>label → output</i>, and a last value used when nothing matches:</p>
<pre>["match", INPUT,
  "motorway", ORANGE,       ← if class is "motorway"
  "primary",  YELLOW,       ← if class is "primary"
  ["secondary","tertiary"], PALE,  ← several labels, one output
  WHITE]                    ← fallback (required)</pre>
<p>Use it when the input is a <b>category</b> (a string or a whole number from a fixed list). Labels must be literal values, not expressions.</p>`,
      spot: `The typo <code>"secundary"</code> never matches, so secondaries fall to the white fallback. The fallback hides the bug because white is also a real road colour. The <code>case</code> chain repeats <code>["get","class"]</code> four times; <code>match</code> reads the property once and is easier to scan.`,
      say: `"This is a category-to-colour lookup, so I'd use match instead of a chain of case and ==. It reads the class once, it's a table I can scan, and I can group labels like secondary and tertiary when they share a colour. The actual bug is the typo 'secundary': it silently falls to the fallback. While I'm developing I set the fallback to a loud magenta so any unmatched class jumps out, then put a sensible value back before it ships."`,
      careful: ['Check the real class values in the tiles (the OpenMapTiles schema says "secondary") before renaming anything.', 'Keep the fallback: match without one is invalid.', 'Grouping secondary and tertiary changes how tertiaries look too. Say that out loud so it is a decision, not a side effect.'],
      followups: [['When would you still use case?', 'When the condition is not a plain lookup: comparisons (>=), several properties at once, has/!has, or feature-state.'], ['How do you find the class values?', 'Inspect the tiles (Maputnik / map.queryRenderedFeatures / the schema docs) rather than guessing.']],
      ai: 'Here is one layer. Rewrite only line-color from case/== to match. Keep every colour. List any label that does not appear in the OpenMapTiles transportation class list.',
      checks: [['line-color uses match', (s, L) => L[0]?.paint?.['line-color']?.[0] === 'match'], ['"secondary" is spelled right', (s) => /"secondary"/.test(s) && !/secundary/.test(s)], ['still has a fallback', (s, L) => { const e = L[0]?.paint?.['line-color']; return Array.isArray(e) && e[0] === 'match' ? e.length % 2 === 1 : false; }]],
    },
    {
      id: 'step-width', group: 'Expressions', title: 'step vs interpolate: widths that jump',
      ask: 'Users say roads "pop" fatter while zooming. Look at line-width and fix it. Zoom in and out across 15 on both maps.',
      cam: { at: [0, -300], zoom: 14.8 }, drop: ['roads'], slot: 'buildings',
      before: [{ id: 'roads', type: 'line', source: 'transportation', filter: notRailPath,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': byClass(T.motorway, T.primary, T.secondary, '#fff', '#fff', '#fff'),
          'line-width': ['step', ['zoom'], 1, 13, 3, 15, 8, 17, 18] } }],
      after: [{ id: 'roads', type: 'line', source: 'transportation', filter: notRailPath,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': byClass(T.motorway, T.primary, T.secondary, '#fff', '#fff', '#fff'),
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'],
            12, byClass(2.2, 1.6, 1.2, 0.9, 0.4, 0.2),
            18, byClass(26, 22, 18, 14, 11, 6)] } }],
      explain: `<p><b>step</b> makes stairs: below the first stop you get the first value, and the output <i>jumps</i> at each stop. <b>interpolate</b> makes a ramp: it blends between stops.</p>
<pre>["step", ["zoom"], 1,  13, 3,  15, 8]      → 1 … jump to 3 at z13 … jump to 8 at z15
["interpolate", ["exponential", 1.5], ["zoom"], 12, 1,  18, 20]  → smooth curve</pre>
<p>Line widths are in pixels but the ground doubles in size every zoom level, so an <b>exponential</b> ramp (base 1.2–1.5) feels like the road grows with the ground. <code>["zoom"]</code> may only be the input of a top-level step or interpolate, but the outputs can be data expressions, like a <code>match</code> per class.</p>`,
      spot: `A <code>step</code> on zoom for a size makes visible jumps at 13, 15 and 17: that is the "popping". And every class gets the same width, so the hierarchy is carried by colour alone.`,
      say: `"Width is a continuous thing, so I want interpolate, not step. I use an exponential base around 1.5 because the map's scale doubles each zoom and a linear ramp feels like roads shrink as you zoom in. Then I put a match per class inside the stops so the motorway is always the widest. Zoom is the top-level input and class is nested in the outputs, which is the order the spec requires."`,
      careful: ['Don\'t nest ["zoom"] inside the match: the validator rejects zoom anywhere but the top-level input.', 'Exponential base > 1 keeps low zooms thin; check z12 doesn\'t vanish.', 'Changing widths changes label placement along lines; glance at road labels after.'],
      followups: [['When is step right on zoom?', 'For things that should switch, not blend: which POI ranks show, an icon swap, text-transform. Discrete choices.'], ['Why base 1.5 and not 2?', 'Base 2 matches the ground exactly and gets huge fast. 1.2–1.5 is a designed compromise, the same family MapTiler and others use.']],
      ai: 'Explain, without code first, what this line-width does at z12, 14, 16, 18. Then propose an interpolate exponential version that keeps motorway > primary > secondary at every zoom.',
      checks: [['uses interpolate', (s) => /"interpolate"/.test(s)], ['exponential curve', (s) => /"exponential"/.test(s)], ['width differs by class', (s, L) => L.some((l) => /"match"/.test(JSON.stringify(l.paint?.['line-width'] || '')))]],
    },
    {
      id: 'step-poi', group: 'Expressions', title: 'step for what appears and what drops out',
      ask: 'At zoom 14 the centre is crowded with cafés and kiosks, and which ones survive changes as you pan. Decide what appears at each zoom.',
      cam: { at: [0, -150], zoom: 14.5 }, drop: [], slot: 'labels', hide: ['poi-label'],
      before: [{ id: 'poi', type: 'symbol', source: 'poi',
        layout: { 'icon-image': ['get', 'class'], 'icon-size': 0.8, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-anchor': 'left', 'text-offset': [0.9, 0] },
        paint: { 'text-color': T.ink, 'text-halo-color': '#fff', 'text-halo-width': 1.25 } }],
      after: [{ id: 'poi', type: 'symbol', source: 'poi',
        filter: ['<=', ['get', 'rank'], ['step', ['zoom'], 2, 15, 3, 16, 4, 17, 6]],
        layout: { 'icon-image': ['get', 'class'], 'icon-size': 0.8, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-anchor': 'left', 'text-offset': [0.9, 0],
          'symbol-sort-key': ['get', 'rank'] },
        paint: { 'text-color': T.ink, 'text-halo-color': '#fff', 'text-halo-width': 1.25 } }],
      explain: `<p>Here <b>step</b> is the right tool, because showing a POI is a yes/no decision. <code>rank</code> 1 is most important. The step returns the <i>highest rank allowed</i> at this zoom:</p>
<pre>["<=", ["get","rank"], ["step", ["zoom"], 2,  15, 3,  16, 4,  17, 6]]
   z&lt;15: ranks 1–2 · z15: up to 3 · z16: up to 4 · z17+: all</pre>
<p><code>symbol-sort-key</code> then tells the collision engine who wins when two labels still fight: lower key is placed first.</p>`,
      spot: `No filter, so all 20 POIs compete at z14 and the collision engine picks winners by tile order, which looks random and changes while panning. There's no priority, so a kiosk can beat the hospital.`,
      say: `"This is a 'what appears at which zoom' decision, so I use step: it's discrete. I let rank 1 and 2 show from the start, then open up a rank per zoom. Then symbol-sort-key on rank makes the collision engine place the hospital before the kiosk. So I decide the hierarchy, not the tile order."`,
      careful: ['Know the data: is rank 1 high or low priority? (OpenMapTiles: lower = more important.)', 'Don\'t hide everything: check z14 still has landmarks.', 'Sort-key and filter work together; one is not a replacement for the other.'],
      followups: [['Why not minzoom per class?', 'Rank already encodes importance across classes, so one filter scales. minzoom is per layer and is cheaper, so I\'d split layers if one class must appear far earlier.'], ['What about popping when zooming?', 'Stable sort keys and rank-gated thresholds that line up with zoom levels keep the same winners; fades hide the rest.']],
      ai: 'Given poi.rank from 1 (most important) to 6, suggest a zoom→max-rank table for a city basemap and argue for each threshold in one line. No code yet.',
      checks: [['filter uses step on zoom', (s) => /"filter"[\s\S]*"step"[\s\S]*"zoom"/.test(s)], ['priority with symbol-sort-key', (s) => /symbol-sort-key/.test(s)]],
    },
    {
      id: 'case-order', group: 'Expressions', title: 'case: the first true branch wins',
      ask: 'Tall buildings and churches should be darker, but every building looks the same. One of them has no height. Fix the expression.',
      cam: { at: [-20, 250], zoom: 15.8 }, drop: ['buildings'], slot: 'labels',
      before: [{ id: 'building', type: 'fill', source: 'building', paint: { 'fill-outline-color': T.buildingEdge, 'fill-color': ['case',
        ['>=', ['get', 'render_height'], 10], '#cdbfae',
        ['>=', ['get', 'render_height'], 30], '#8f7f6c',
        ['==', cls, 'church'], '#c98a6b',
        '#e4ded4'] } }],
      after: [{ id: 'building', type: 'fill', source: 'building', paint: { 'fill-outline-color': T.buildingEdge, 'fill-color': ['case',
        ['==', cls, 'church'], '#c98a6b',
        ['step', ['coalesce', ['get', 'render_height'], 0], '#e4ded4', 10, '#cdbfae', 30, '#8f7f6c']] } }],
      explain: `<p><b>case</b> is if / else-if / else. It tests conditions <i>in order</i> and returns the output of the <b>first</b> true one:</p>
<pre>["case",
  CONDITION_1, OUTPUT_1,
  CONDITION_2, OUTPUT_2,
  FALLBACK]</pre>
<p>Use it when the test is a real condition: a comparison, two properties at once, <code>has</code>, or <code>feature-state</code> (hover/selected). <b>Rule of thumb:</b> category → match · number to buckets → step · number to smooth → interpolate · anything else → case.</p>`,
      spot: `<code>>= 10</code> comes first, so a 96 m tower stops there and never reaches <code>>= 30</code>; churches are tall too, so they never reach their branch. The Town Hall has <code>render_height: null</code>: comparing null with a number is an evaluation error, so it silently gets the fallback. Most specific test first, and <code>coalesce</code> the missing value.`,
      say: `"case returns the first true branch, so order is the logic. I put the most specific rule first: churches by class. For height I'd swap the chained comparisons for a step, because 'number into buckets' is exactly what step is for. And I wrap the property in coalesce, because real data has gaps and a null in a comparison is an error that fails quietly."`,
      careful: ['Changing order changes meaning: say which rule should win and why.', 'coalesce fallback 0 puts unknown buildings in the lowest class. That is a design choice, and I\'d say so.', 'Keep the outline colour; it is what keeps footprints readable at z15.'],
      followups: [['case vs match for class?', 'For one class test inside a larger condition, case is fine. For a table of classes, match.'], ['How would you show hover?', '["case", ["boolean", ["feature-state","hover"], false], HOVER, NORMAL] plus setFeatureState in JS.']],
      ai: 'Trace this case expression for three buildings: height 5, height 96, class church height 32. Tell me which branch fires for each, then fix the order.',
      checks: [['church test comes first', (s) => { const i = s.indexOf('church'), j = s.indexOf('render_height'); return i > -1 && (j === -1 || i < j); }], ['handles null height (coalesce)', (s) => /coalesce/.test(s)]],
    },
    {
      id: 'interp-order', group: 'Expressions', title: 'interpolate: read the validator error',
      ask: 'The building layer vanished after a colleague added a stop. Read the error under the map and fix it.',
      cam: { at: [-20, 250], zoom: 15.8 }, drop: ['buildings'], slot: 'labels',
      before: [{ id: 'building', type: 'fill', source: 'building', paint: { 'fill-outline-color': T.buildingEdge,
        'fill-color': ['interpolate', ['linear'], ['get', 'render_height'], 30, '#b9a993', 4, '#ece6dc', 60, '#7d6c58'] } }],
      after: [{ id: 'building', type: 'fill', source: 'building', paint: { 'fill-outline-color': T.buildingEdge,
        'fill-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 0], 4, '#ece6dc', 30, '#b9a993', 60, '#7d6c58'] } }],
      explain: `<p><b>interpolate</b> needs: a curve type (<code>["linear"]</code>, <code>["exponential", base]</code> or <code>["cubic-bezier", …]</code>), an input number, then <i>stop, output</i> pairs in <b>strictly ascending</b> order. Between two stops it blends; below the first and above the last it holds the end values.</p>
<pre>["interpolate", ["linear"], ["get","render_height"],
   4, LIGHT,   30, MID,   60, DARK]</pre>`,
      spot: `Stops 30, 4, 60 are not ascending, so the whole layer is rejected and nothing draws. The error message names the path: <code>layers[…].paint.fill-color</code>.`,
      say: `"First I read the error instead of guessing: it says the input stops must be strictly ascending. The colleague put 30 before 4. I reorder to 4, 30, 60. The layer disappearing completely is a clue: an invalid style property rejects the layer, while bad data usually only affects single features."`,
      careful: ['Fix the order without changing the colours each height means.', 'Add coalesce while you\'re there, but mention it as a separate change.'],
      followups: [['How do you catch this before it ships?', 'Validate the style in CI (gl-style-validate from the style-spec package) and run a zoom-by-zoom screenshot check.']],
      ai: 'Paste the exact validator error plus the one layer. Ask: what does this error mean, which value breaks it, and what is the smallest fix?',
      checks: [['stops ascending (4, 30, 60)', (s) => { const m = s.match(/(\d+)\s*,\s*"#[0-9a-f]{6}"\s*,\s*(\d+)\s*,\s*"#[0-9a-f]{6}"\s*,\s*(\d+)/i); return !!m && +m[1] < +m[2] && +m[2] < +m[3]; }]],
    },
    // ──────────────────────────────── ROADS ────────────────────────────────
    {
      id: 'hierarchy', group: 'Roads', title: 'Road hierarchy at low zoom',
      ask: 'At zoom 13 this town is a grey net: you can\'t tell the motorway from a back street. Give it a hierarchy that reads at every zoom.',
      cam: { at: [0, -200], zoom: 13.2 }, drop: ['roads'], slot: 'buildings',
      before: [{ id: 'roads', type: 'line', source: 'transportation', filter: notRailPath,
        paint: { 'line-color': '#9a948b', 'line-width': 2 } }],
      after: [
        { id: 'roads-minor', type: 'line', source: 'transportation', minzoom: 13, filter: ['match', cls, ['minor', 'service'], true, false],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#ffffff', 'line-width': W(0.4, 11), 'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1] } },
        { id: 'roads-major', type: 'line', source: 'transportation', filter: ['match', cls, ['motorway', 'primary', 'secondary', 'tertiary'], true, false],
          layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['match', cls, 'motorway', 4, 'primary', 3, 'secondary', 2, 1] },
          paint: { 'line-color': byClass(T.motorway, T.primary, '#f7df8e', '#ffffff', '#fff', '#fff'), 'line-width': W(byClass(2.2, 1.6, 1.2, 0.9, 0.4, 0.2), byClass(26, 22, 18, 14, 11, 6)) } }],
      explain: `<p>A road hierarchy uses four levers at once: <b>width</b> (biggest signal), <b>colour</b> (warm = important), <b>which zoom a class appears</b>, and <b>drawing order</b> (important roads on top). The aim at each zoom: the reader sees the skeleton first, then the detail fills in.</p>`,
      spot: `One colour and one fixed 2 px width for every class at every zoom; minor streets show from zoom 0. The lines don't scale with the ground, so at z13 detail swamps structure and at z17 roads are hairlines.`,
      say: `"I think about what a reader needs at each zoom. At 13 they need the skeleton: motorway, primaries, secondaries. So minor streets fade in from 13 to 14 instead of popping in, and the major classes get warm colours and exponential widths that keep motorway > primary > secondary. Inside the major layer, line-sort-key puts the motorway on top. Then I zoom through 12 to 18 and check each level before I'd call it done."`,
      careful: ['Splitting into two layers changes the order: minor must stay under major.', 'Don\'t fade by opacity alone at high zoom: a half-transparent road on a busy map looks like a bug.', 'Check label layers still use the same class names.'],
      followups: [['Why split minor into its own layer?', 'minzoom on a layer is cheaper than a filter with zoom, and fading one group in is simpler.'], ['How do you test "reads well at every zoom"?', 'A zoom matrix: same place at z10–18, side by side, and compare to the brief.']],
      ai: 'I\'m designing a road hierarchy for a light basemap. For z10–18, which classes should be visible and what should dominate? Give a table, then I\'ll write the layers.',
      checks: [['width changes with zoom', (s) => /"zoom"/.test(s) && /line-width"\s*:\s*\[/.test(s)], ['colour by class', (s, L) => L.some((l) => /"match"|"case"/.test(JSON.stringify(l.paint?.['line-color'] || '')))], ['minor streets wait for higher zoom', (s) => /minzoom/.test(s) || /"step"/.test(s)]],
    },
    {
      id: 'casing', group: 'Roads', title: 'Intersections and casing',
      ask: 'Look at the junction where Old Town Road bends across Mill Lane and Market Street. Casing lines cut through the junction and the road ends look notched. Fix it.',
      cam: { at: [-700, -450], zoom: 16.8 }, drop: ['roads'], slot: 'buildings',
      before: ['minor', 'tertiary', 'secondary', 'primary'].flatMap((c) => [
        { id: `${c}-casing`, type: 'line', source: 'transportation', filter: ['==', cls, c], layout: { 'line-cap': 'butt', 'line-join': 'miter' },
          paint: { 'line-color': '#9c8f7c', 'line-width': W({ minor: 1.4, tertiary: 1.9, secondary: 2.2, primary: 2.6 }[c], { minor: 17, tertiary: 21, secondary: 25, primary: 29 }[c]) } },
        { id: c, type: 'line', source: 'transportation', filter: ['==', cls, c], layout: { 'line-cap': 'butt', 'line-join': 'miter' },
          paint: { 'line-color': T[c], 'line-width': W({ minor: 0.4, tertiary: 0.9, secondary: 1.2, primary: 1.6 }[c], { minor: 11, tertiary: 14, secondary: 18, primary: 22 }[c]) } }]),
      after: [
        ...['minor', 'tertiary', 'secondary', 'primary'].map((c) => ({ id: `${c}-casing`, type: 'line', source: 'transportation', filter: ['==', cls, c], layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#9c8f7c', 'line-width': W({ minor: 1.4, tertiary: 1.9, secondary: 2.2, primary: 2.6 }[c], { minor: 17, tertiary: 21, secondary: 25, primary: 29 }[c]) } })),
        ...['minor', 'tertiary', 'secondary', 'primary'].map((c) => ({ id: c, type: 'line', source: 'transportation', filter: ['==', cls, c], layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': T[c], 'line-width': W({ minor: 0.4, tertiary: 0.9, secondary: 1.2, primary: 1.6 }[c], { minor: 11, tertiary: 14, secondary: 18, primary: 22 }[c]) } }))],
      explain: `<p>A <b>casing</b> is a wider, darker line drawn under the road fill, so the road gets an edge. The renderer paints layers in array order, so the order decides what happens at junctions:</p>
<pre>casing A, fill A, casing B, fill B   ✗ B's casing cuts across road A
casing A, casing B, fill A, fill B   ✓ fills merge into one junction</pre>
<p><b>line-cap</b> shapes line ends (butt / round / square); <b>line-join</b> shapes corners (miter / round / bevel). Round caps hide the joins where one road is split into several segments.</p>`,
      spot: `Each class draws casing then fill before the next class, so the primary's casing paints over the minor and secondary fills at every crossing. Butt caps leave notches where segments meet (Main Street is three segments around the bridge), and miter joins spike on sharp bends.`,
      say: `"At a junction on the same level I want the fills to merge, so all the casings go first and all the fills after, from minor to major. Round caps and joins close the gaps where a street is split into segments. Bridges are the exception: there I do want a casing over the road below, so they get their own casing-plus-fill pair on top. That's the next exercise."`,
      careful: ['Reordering also changes how tunnels and bridges sit; keep them in their own stacks.', 'Round caps on tunnels can look like blobs at portals; tunnels often keep butt.', 'Do not change widths in the same edit: one variable at a time.'],
      followups: [['Why not one layer with line-gap-width?', 'line-gap-width draws a hollow line (good for one-off outlines), but it doesn\'t solve merging between features in different layers.'], ['Performance?', 'Two layers per class is normal; layers sharing source and filter are batched well.']],
      ai: 'Here are my road layer ids in draw order. Without changing any paint values, give me the reordered list so all casings draw before all fills, and flag anything that should stay on top (bridges).',
      checks: [['all casings before all fills', (s, L) => { const ids = L.map((l) => l.id); const lc = Math.max(...ids.map((d, i) => (/casing/.test(d) ? i : -1))); const ff = ids.findIndex((d) => !/casing/.test(d)); return lc > -1 && ff > lc; }], ['round caps/joins', (s) => /"line-cap"\s*:\s*"round"/.test(s) && /"line-join"\s*:\s*"round"/.test(s)]],
    },
    {
      id: 'verticality', group: 'Roads', title: 'Verticality: bridges, tunnels, water',
      ask: 'The river covers the Main Street bridge, and the railway tunnel draws over the river and the streets. Fix the z-order.',
      cam: { at: [-40, 40], zoom: 15.6, bearing: -15 }, drop: ['water', 'rail', 'roads'], slot: 'buildings',
      before: [
        { id: 'roads-casing', type: 'line', source: 'transportation', filter: notRailPath, layout: { 'line-join': 'round' }, paint: { 'line-color': T.casing, 'line-width': W(1.6, 20) } },
        { id: 'roads', type: 'line', source: 'transportation', filter: notRailPath, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': byClass(T.motorway, T.primary, T.secondary, '#fff', '#fff', '#fff'), 'line-width': W(1.2, 17) } },
        { id: 'rail', type: 'line', source: 'transportation', filter: ['==', cls, 'rail'], paint: { 'line-color': T.rail, 'line-width': W(0.8, 4) } },
        { id: 'water', type: 'fill', source: 'water', paint: { 'fill-color': T.water } }],
      after: [
        { id: 'water', type: 'fill', source: 'water', paint: { 'fill-color': T.water } },
        { id: 'rail-tunnel', type: 'line', source: 'transportation', filter: ['all', ['==', cls, 'rail'], ['==', ['get', 'brunnel'], 'tunnel']], paint: { 'line-color': T.rail, 'line-width': W(0.8, 4), 'line-opacity': 0.4, 'line-dasharray': [2, 1.5] } },
        { id: 'roads-casing', type: 'line', source: 'transportation', filter: ['all', notRailPath, ['!=', ['get', 'brunnel'], 'bridge']], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': T.casing, 'line-width': W(1.6, 20) } },
        { id: 'roads', type: 'line', source: 'transportation', filter: ['all', notRailPath, ['!=', ['get', 'brunnel'], 'bridge']], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': byClass(T.motorway, T.primary, T.secondary, '#fff', '#fff', '#fff'), 'line-width': W(1.2, 17) } },
        { id: 'rail', type: 'line', source: 'transportation', filter: ['all', ['==', cls, 'rail'], ['!=', ['get', 'brunnel'], 'tunnel']], paint: { 'line-color': T.rail, 'line-width': W(0.8, 4) } },
        { id: 'bridge-casing', type: 'line', source: 'transportation', filter: ['all', notRailPath, ['==', ['get', 'brunnel'], 'bridge']], layout: { 'line-join': 'round', 'line-cap': 'butt' }, paint: { 'line-color': '#7f7466', 'line-width': W(2.2, 23) } },
        { id: 'bridge', type: 'line', source: 'transportation', filter: ['all', notRailPath, ['==', ['get', 'brunnel'], 'bridge']], layout: { 'line-join': 'round', 'line-cap': 'butt' }, paint: { 'line-color': byClass(T.motorway, T.primary, T.secondary, '#fff', '#fff', '#fff'), 'line-width': W(1.2, 17) } }],
      explain: `<p>The renderer has no idea what is "above" in the real world: <b>layer order is verticality</b>. A safe order:</p>
<pre>tunnels (faded, dashed) → water → ground roads → rail → bridges (with casing) → buildings → labels</pre>
<p>The data helps: <code>brunnel</code> says bridge / tunnel, and OSM's <code>layer</code> (−5…5) says the level. Split the stack with filters on <code>brunnel</code>; within one layer, <code>line-sort-key: ["get","layer"]</code> can order features.</p>`,
      spot: `Water is drawn last, so it covers the bridges. Rail ignores brunnel, so the tunnel is drawn solid on top of the river. Bridges get no casing of their own, so nothing tells the eye the road is lifted.`,
      say: `"Layer order is how a 2D map shows height. I split roads by brunnel: tunnels first, faded and dashed so they read as 'under'; then water; then ground roads; then bridges with a darker casing that reads as the bridge edge. The casing on top is the one place I want it to cut across what's below: that's the visual cue that it passes over."`,
      careful: ['Every road must land in exactly one stack: check the filters cover bridge, tunnel and the rest (!= bridge catches "" and nulls).', 'Butt caps on bridges stop the casing from bulging onto the ground road at the ends.', 'Labels stay above everything, including bridges.'],
      followups: [['What about multi-level interchanges?', 'Use the OSM layer value: either one bridge stack per level, or line-sort-key on layer inside the bridge layer.'], ['In 3D with terrain?', 'Lines drape on terrain, so bridges sink into valleys; you\'d need 3D geometry (models) or accept the drape.']],
      ai: 'Here is my layer order and the brunnel/layer properties in the data. Check whether every road ends up in exactly one of: tunnel, ground, bridge. List any gaps.',
      checks: [['water is not on top', (s, L) => { const i = L.findIndex((l) => l.source === 'water'); return i > -1 && i < L.length - 1; }], ['bridges handled separately', (s) => /"bridge"/.test(s)], ['tunnel handled', (s) => /"tunnel"/.test(s)]],
    },
    // ─────────────────────────────── LABELS ────────────────────────────────
    {
      id: 'collisions', group: 'Labels', title: 'Label popping and collisions',
      ask: 'Labels pile on top of each other, and street names float flat over roads. Clean it up and tell me how you\'d stop labels popping while zooming.',
      cam: { at: [20, -220], zoom: 15.4 }, drop: [], slot: 'labels', hide: ['poi-label', 'road-label'],
      before: [
        { id: 'road-label', type: 'symbol', source: 'transportation_name', minzoom: 14, filter: ['!=', ['get', 'name'], ''],
          layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-allow-overlap': true },
          paint: { 'text-color': T.inkSoft, 'text-halo-color': '#fff', 'text-halo-width': 1.25 } },
        { id: 'poi', type: 'symbol', source: 'poi',
          layout: { 'icon-image': ['get', 'class'], 'icon-size': 0.8, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.9],
            'text-allow-overlap': true, 'icon-allow-overlap': true },
          paint: { 'text-color': T.ink, 'text-halo-color': '#fff', 'text-halo-width': 1.25 } }],
      after: [
        { id: 'road-label', type: 'symbol', source: 'transportation_name', minzoom: 14, filter: ['all', ['!=', ['get', 'name'], ''], ['match', cls, ['rail', 'path', 'service'], false, true]],
          layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 18, 14], 'symbol-spacing': 350, 'text-max-angle': 30, 'text-padding': 2 },
          paint: { 'text-color': T.inkSoft, 'text-halo-color': '#fff', 'text-halo-width': 1.25 } },
        { id: 'poi', type: 'symbol', source: 'poi', filter: ['<=', ['get', 'rank'], ['step', ['zoom'], 2, 15, 4, 16, 5, 17, 6]],
          layout: { 'icon-image': ['get', 'class'], 'icon-size': 0.8, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11,
            'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.1, 'text-justify': 'auto',
            'symbol-sort-key': ['get', 'rank'], 'text-padding': 4, 'text-optional': true },
          paint: { 'text-color': T.ink, 'text-halo-color': '#fff', 'text-halo-width': 1.25 } }],
      explain: `<p>Every symbol gets a <b>collision box</b>. Placement goes in order, and a label whose box hits an already placed one is hidden. Your levers:</p>
<ul><li><b>allow-overlap</b> false (default): let collisions hide things. Turning it on is almost never the fix.</li>
<li><b>symbol-sort-key</b>: who gets placed first (lower first).</li>
<li><b>text-variable-anchor</b> + <b>text-radial-offset</b>: try left, right, top, bottom until one fits.</li>
<li><b>text-optional</b>: keep the icon if the text doesn't fit.</li>
<li><b>text-padding</b>: breathing room around each box.</li>
<li><b>symbol-placement: line</b>: street names follow the street; <b>text-max-angle</b> keeps them off sharp bends.</li></ul>
<p><b>Popping</b> is labels appearing and disappearing as you zoom. Placement re-runs every frame, so unstable priorities and thresholds make different winners each time. Stable sort keys, rank thresholds per zoom and fewer candidates keep the same winners.</p>`,
      spot: `allow-overlap is on for text and icons, so nothing is ever hidden: that's the pile-up. There's no priority, no alternative anchors. Road names use point placement, so they float horizontally across blocks, and rail and paths are labelled too.`,
      say: `"Overlap isn't the fix, priority is. I turn allow-overlap off and tell the engine who matters: sort key by rank, and a rank filter per zoom so fewer candidates compete. Variable anchors give each POI four chances to fit before it's dropped, and text-optional keeps the icon if only the name collides. Street names go on the line. For popping, I keep priorities stable so the same labels win at each zoom, and I line thresholds up with whole zooms so changes happen at predictable moments."`,
      careful: ['Variable anchor replaces text-anchor/text-offset: remove those or they conflict.', 'text-optional only makes sense with an icon.', 'Check that the hospital and museum still show at the starting zoom.'],
      followups: [['Why do labels still flicker on pan?', 'Labels near tile edges are placed per tile; cross-tile collision and fade-duration smooth it, and padding reduces near-misses.'], ['icon-allow-overlap is ever ok?', 'Yes, for markers the user placed or must always see (their location, a selected result), usually in a separate layer on top.']],
      ai: 'Act as a reviewer. Here are my two symbol layers. List every property that affects collision or placement and say whether my value helps or hurts readability at z15. Don\'t rewrite yet.',
      checks: [['overlap not forced', (s) => !/allow-overlap"\s*:\s*true/.test(s)], ['priority (sort key)', (s) => /symbol-sort-key/.test(s)], ['street names on the line', (s) => /"symbol-placement"\s*:\s*"line"/.test(s)], ['variable anchors', (s) => /text-variable-anchor/.test(s)]],
    },
    {
      id: 'halos', group: 'Labels', title: 'Halos and text hierarchy',
      ask: 'The place and road labels look heavy and blurry, and the river name sits in a white blob. Tune the halos and the type.',
      cam: { at: [-200, -80], zoom: 15 }, drop: [], slot: 'labels', hide: ['place-label', 'water-label', 'road-label'],
      before: [
        { id: 'water-label', type: 'symbol', source: 'water_name', filter: ['==', cls, 'river'], layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'symbol-placement': 'line' },
          paint: { 'text-color': T.waterInk, 'text-halo-color': '#ffffff', 'text-halo-width': 6 } },
        { id: 'road-label', type: 'symbol', source: 'transportation_name', minzoom: 14, filter: ['all', ['!=', ['get', 'name'], ''], ['match', cls, ['rail', 'path', 'service'], false, true]],
          layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 },
          paint: { 'text-color': '#222', 'text-halo-color': '#000000', 'text-halo-width': 2, 'text-halo-blur': 2 } },
        { id: 'place-label', type: 'symbol', source: 'place', layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 16 },
          paint: { 'text-color': '#000', 'text-halo-color': '#ffff00', 'text-halo-width': 3 } }],
      after: [
        { id: 'water-label', type: 'symbol', source: 'water_name', filter: ['==', cls, 'river'], layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Italic'], 'text-size': 13, 'text-letter-spacing': 0.15, 'symbol-placement': 'line' },
          paint: { 'text-color': T.waterInk, 'text-halo-color': 'rgba(169,203,230,0.7)', 'text-halo-width': 1 } },
        { id: 'road-label', type: 'symbol', source: 'transportation_name', minzoom: 14, filter: ['all', ['!=', ['get', 'name'], ''], ['match', cls, ['rail', 'path', 'service'], false, true]],
          layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 18, 14] },
          paint: { 'text-color': T.inkSoft, 'text-halo-color': '#ffffff', 'text-halo-width': 1.25, 'text-halo-blur': 0.5 } },
        { id: 'place-label', type: 'symbol', source: 'place', layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Medium'], 'text-size': ['match', cls, 'suburb', 16, 13], 'text-transform': 'uppercase', 'text-letter-spacing': 0.12 },
          paint: { 'text-color': T.ink, 'text-halo-color': 'rgba(255,255,255,0.85)', 'text-halo-width': 1.5 } }],
      explain: `<p>A <b>halo</b> is a soft outline that separates text from busy ground. It should feel like the background showing through, not like an outline:</p>
<ul><li><b>colour</b>: close to the ground the text sits on (white on a light map; water-tinted on water).</li>
<li><b>width</b>: 1–1.5 px for normal text; max is a quarter of text-size.</li>
<li><b>blur</b>: 0–0.5 px. More makes text look out of focus.</li></ul>
<p>Hierarchy in type comes from <b>weight, size, case, spacing and colour</b>: places in medium caps with tracking, roads in regular, water in italic blue (the cartographic convention).</p>`,
      spot: `A 6 px white halo on the river name makes a blob that hides the water. Black halos on dark road text make it look bold and smudged, and the 2 px blur makes it fuzzy. Yellow halos on places shout louder than any data. Everything uses the same weight, so there's no hierarchy.`,
      say: `"A halo should be invisible: it's the background protecting the letters. So I match it to what's underneath, keep it near 1 px with almost no blur. Then I build the hierarchy with type itself rather than outlines: districts in medium caps with spacing, streets regular and grey, water in italic blue because that's the convention readers already know."`,
      careful: ['Halo colour that matches one background fails on another (labels over parks or buildings). Test on the busiest area.', 'Letter spacing on line labels stretches them along curves: keep it small.', 'Fonts must exist on the glyph server under that exact name.', 'symbol-placement is not data-driven: a match there is rejected. Rivers (line) and lakes (point) need two layers. I hit this bug while building this lab.'],
      followups: [['Halo vs icon backgrounds?', 'For shields and pills, use an icon with icon-text-fit; halos are for free text.'], ['Dark mode?', 'Same logic inverted: dark halo matching the dark ground, lighter text, slightly wider halo because light text bleeds less.']],
      ai: 'Here are three label layers. Give me a type hierarchy table (font, size, case, spacing, colour, halo) for place, road, water labels on a light basemap, and one sentence of reasoning per row.',
      checks: [['halo width ≤ 2', (s) => [...s.matchAll(/"text-halo-width"\s*:\s*([\d.]+)/g)].every((m) => +m[1] <= 2)], ['halo blur ≤ 1', (s) => [...s.matchAll(/"text-halo-blur"\s*:\s*([\d.]+)/g)].every((m) => +m[1] <= 1)], ['no yellow / black halos', (s) => !/halo-color"\s*:\s*"#(ffff00|000000)"/i.test(s)]],
    },
    // ─────────────────────────── VISUAL LANGUAGE ───────────────────────────
    {
      id: 'icons', group: 'Visual language', title: 'Icons and sprites as one system',
      ask: 'Every POI shows the café icon, the icons are blurry, and the colour property doesn\'t work. Fix the icon setup.',
      cam: { at: [20, -200], zoom: 16 }, drop: [], slot: 'labels', hide: ['poi-label'],
      before: [{ id: 'poi', type: 'symbol', source: 'poi',
        layout: { 'icon-image': 'cafe', 'icon-size': 2, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'symbol-sort-key': ['get', 'rank'] },
        paint: { 'icon-color': '#ff0000', 'text-color': T.ink, 'text-halo-color': '#fff', 'text-halo-width': 1.25 } }],
      after: [{ id: 'poi', type: 'symbol', source: 'poi',
        layout: { 'icon-image': ['coalesce', ['image', ['get', 'class']], ['image', 'dot-sdf']],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.7, 18, 1],
          'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11,
          'text-variable-anchor': ['left', 'right'], 'text-radial-offset': 1, 'text-optional': true, 'symbol-sort-key': ['get', 'rank'] },
        paint: { 'icon-color': '#6a645c', 'text-color': T.ink, 'text-halo-color': '#fff', 'text-halo-width': 1.25 } }],
      explain: `<p>A <b>sprite</b> is one image sheet of all icons plus a JSON index (name → x, y, width, height, pixelRatio), with a <code>@2x</code> version for sharp screens. The style points to it with the root <code>"sprite"</code> property, and layers pick an icon by name with <code>icon-image</code>.</p>
<ul><li><code>icon-image</code> can be data-driven: <code>["get","class"]</code> picks the icon named like the class.</li>
<li><code>["coalesce", ["image", …], ["image","fallback"]]</code> gives a fallback when an icon is missing.</li>
<li><code>icon-color</code> only works on <b>SDF</b> icons (single-colour shapes stored as distance fields). Full-colour icons ignore it.</li>
<li>Scaling a raster icon past ~1.2 blurs it. Draw at the size you need; scale gently with zoom.</li></ul>
<p>As a <b>system</b>: one grid (e.g. 15 px), one stroke weight, one corner radius, one background shape, colour families per category.</p>`,
      spot: `<code>icon-image</code> is the constant "cafe", so a hospital looks like a café. <code>icon-size: 2</code> upscales a 16 px raster, so it blurs. <code>icon-color</code> does nothing on a full-colour icon. Text sits on top of the icon with no offset.`,
      say: `"icon-image should read the class, with a fallback so a missing icon doesn't leave a hole: coalesce of image expressions does that. I don't scale raster icons up by 2, I'd ship them at the right size in the sprite and only scale between 0.7 and 1. icon-color only works with SDF icons, so either I make the icon set SDF where I want recolouring, or I remove the property. And I treat icons as a system: same grid, same stroke, colour by category, so the map reads as one hand."`,
      careful: ['Icon names in the sprite must match the data exactly (and the naming convention, e.g. "cafe_11" in older sets).', 'Changing icon size changes collision boxes: re-check density.', 'SDF icons lose multi-colour detail. Use them for simple pictograms.'],
      followups: [['How do you build a sprite?', 'SVGs in a folder → spritezero / maplibre-sprite tooling (or MapTiler Cloud) → sprite.png, sprite.json, @2x.'], ['Why SDF?', 'One asset, any colour, crisp at any size: good for theming light/dark variants.']],
      ai: 'Here is my icon list and the POI classes in the data. Find classes with no icon and icons no class uses. Then suggest a naming convention.',
      checks: [['icon depends on the data', (s) => /"icon-image"\s*:\s*\[/.test(s)], ['icon-size ≤ 1.2', (s) => !/"icon-size"\s*:\s*([2-9]|1\.[3-9])/.test(s)], ['text moved off the icon', (s) => /text-(radial-)?offset|text-variable-anchor/.test(s)]],
    },
    {
      id: 'patterns', group: 'Visual language', title: 'Fill patterns and dashes',
      ask: 'The park pattern is noisy at low zoom, wetland has no pattern, and the footpaths and railway dashes look wrong. Improve the texture layer.',
      cam: { at: [-850, -80], zoom: 14.4 }, drop: [], slot: 'water', hide: ['landcover', 'path', 'rail', 'rail-ties'],
      before: [
        { id: 'landcover', type: 'fill', source: 'landcover', paint: { 'fill-pattern': 'hatch' } },
        { id: 'path', type: 'line', source: 'transportation', filter: ['==', cls, 'path'], paint: { 'line-color': T.path, 'line-width': 1, 'line-dasharray': [10, 10] } },
        { id: 'rail', type: 'line', source: 'transportation', filter: ['all', ['==', cls, 'rail'], ['!=', ['get', 'brunnel'], 'tunnel']], paint: { 'line-color': T.rail, 'line-width': 3, 'line-dasharray': [1, 1] } }],
      after: [
        { id: 'landcover', type: 'fill', source: 'landcover', paint: { 'fill-color': ['match', cls, 'wood', T.wood, 'wetland', T.wetland, 'grass', ['match', ['get', 'subclass'], 'cemetery', T.cemetery, T.park], T.park] } },
        { id: 'landcover-pattern', type: 'fill', source: 'landcover', minzoom: 14, filter: ['any', ['==', cls, 'wetland'], ['==', ['get', 'subclass'], 'cemetery']],
          paint: { 'fill-pattern': ['match', cls, 'wetland', 'wetland', 'cross'], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 0.8] } },
        { id: 'path', type: 'line', source: 'transportation', minzoom: 14, filter: ['==', cls, 'path'], paint: { 'line-color': T.path, 'line-width': W(0.5, 2.5), 'line-dasharray': [2, 1.2] } },
        { id: 'rail', type: 'line', source: 'transportation', filter: ['all', ['==', cls, 'rail'], ['!=', ['get', 'brunnel'], 'tunnel']], paint: { 'line-color': T.rail, 'line-width': W(0.8, 4) } },
        { id: 'rail-ties', type: 'line', source: 'transportation', minzoom: 14, filter: ['all', ['==', cls, 'rail'], ['!=', ['get', 'brunnel'], 'tunnel']], paint: { 'line-color': T.rail, 'line-width': W(2.5, 10), 'line-dasharray': [0.15, 1.5] } }],
      explain: `<p><b>fill-pattern</b> tiles an image from the sprite inside a polygon. Patterns carry meaning without colour (wetland, cemetery, military), but they add noise, so use them for few classes and fade them in at high zoom (a pattern can't be faded by colour, only by <code>fill-opacity</code> or a separate layer).</p>
<p><b>line-dasharray</b> is <i>[dash, gap, dash, gap…]</i> in <b>multiples of the line width</b>, not pixels. A 1 px line with [10, 10] is 10 px dashes; the same array on a 4 px line is 40 px dashes.</p>
<p><b>Rail ties trick</b>: a wide line with a tiny dash and long gap draws cross-ties: <code>width 10, dasharray [0.15, 1.5]</code>, layered over a thin solid line.</p>`,
      spot: `Hatching every landcover class (even woods) at every zoom gives a busy texture with no meaning. The path has a fixed width with huge [10,10] dashes, so it looks like a boundary. Rail [1,1] on 3 px reads as a dotted road, not track.`,
      say: `"I keep texture for things where it adds meaning, here wetland and the cemetery, and give everything else flat colour. Patterns go in their own layer so I can fade them in from zoom 14; you can't interpolate a pattern itself. For dashes I remember the units are line widths, so I scale the width with zoom and keep the dash ratio small. The railway gets the classic two-layer trick: a thin solid line and a wide, mostly-gap dash for the ties."`,
      careful: ['fill-pattern overrides fill-color in the same layer: keep the base colour in a separate layer.', 'Pattern images must be in the sprite with matching names.', 'Changing dash arrays with zoom: the dash pattern is not interpolated smoothly; switch with step if needed.'],
      followups: [['Can fill-pattern be data-driven?', 'Yes, match on class to pick the image, as done here.'], ['Boundaries?', 'Admin boundaries use dash patterns too: longer dashes for higher levels, often with a soft wide casing.']],
      ai: 'Here are my landcover classes. Which deserve a pattern on a general-purpose light basemap, and from which zoom? Answer as a short table with a reason each.',
      checks: [['pattern not on everything', (s, L) => !L.some((l) => l.paint?.['fill-pattern'] === 'hatch' && !l.filter)], ['path width scales with zoom', (s, L) => Array.isArray(L.find((l) => l.id === 'path')?.paint?.['line-width'])], ['dashes smaller than [10,10]', (s) => !/dasharray"\s*:\s*\[\s*10\s*,\s*10/.test(s)]],
    },
    {
      id: 'translate', group: 'Visual language', title: 'Translate: drop shadows that behave',
      ask: 'The designer added building shadows. They sit on top of the roofs, stay huge when zoomed out, and swing around when the map rotates. Fix it.',
      cam: { at: [-330, -420], zoom: 17, bearing: 35 }, drop: ['buildings'], slot: 'labels',
      before: [
        { id: 'building', type: 'fill', source: 'building', paint: { 'fill-color': T.building, 'fill-outline-color': T.buildingEdge } },
        { id: 'building-shadow', type: 'fill', source: 'building', paint: { 'fill-color': '#000', 'fill-opacity': 0.25, 'fill-translate': [12, 12] } }],
      after: [
        { id: 'building-shadow', type: 'fill', source: 'building', minzoom: 15, paint: { 'fill-color': '#5b4f40', 'fill-opacity': 0.28,
          'fill-translate': ['interpolate', ['exponential', 2], ['zoom'], 15, ['literal', [1, 1]], 18, ['literal', [8, 8]]], 'fill-translate-anchor': 'viewport' } },
        { id: 'building', type: 'fill', source: 'building', paint: { 'fill-color': T.building, 'fill-outline-color': T.buildingEdge } }],
      explain: `<p><b>translate</b> shifts what a layer draws by <i>[x, y] pixels</i> without changing the data. It exists for fill, line, circle, text, icon and fill-extrusion. Uses: drop shadows, inner glows, a slight offset for a highlight.</p>
<ul><li>Units are screen pixels, so a fixed value is far too big when zoomed out. Interpolate it with zoom.</li>
<li><b>translate-anchor</b>: <code>map</code> (default) rotates the offset with the map; <code>viewport</code> keeps it fixed on screen, like a light from the top-left, the same convention as hillshade.</li>
<li>An array output in an expression needs <code>["literal", [x, y]]</code>.</li></ul>`,
      spot: `The shadow layer is drawn after the buildings, so it darkens the roofs. The 12 px offset is constant, so at lower zoom the shadow is bigger than the house. With the default anchor (map) the shadow turns with the bearing, so the "light" moves.`,
      say: `"A shadow is underneath, so the order flips: shadow first, building on top. Translate is in pixels, so I ramp it with zoom, and I start it from 15 so small buildings don't get smudges. I anchor it to the viewport so the light always comes from the top-left of the screen, the same as the hillshade, and the reader reads one consistent light. Then I take the black down to a warm, low-opacity grey so it feels like depth, not a stain."`,
      careful: ['Array outputs inside interpolate need "literal".', 'If the map uses pitch, a 2D shadow fights fill-extrusion: pick one approach for depth.', 'Keep the shadow colour in the palette family, not pure black.'],
      followups: [['map or viewport anchor?', 'viewport = consistent light on screen (my choice for a basemap with hillshade); map = shadow tied to a real sun direction.'], ['Other translate uses?', 'text-translate to nudge labels, line-translate for a double-line effect, fill-extrusion-translate for a quick 3D offset look.']],
      ai: 'Shadow layer below. In one paragraph: what will a reader notice when I rotate the map with translate-anchor map vs viewport? Which fits a basemap that already has hillshade?',
      checks: [['shadow under buildings', (s, L) => { const a = L.findIndex((l) => /shadow/.test(l.id)), b = L.findIndex((l) => l.id === 'building'); return a > -1 && b > a; }], ['offset scales with zoom', (s) => /"fill-translate"\s*:\s*\[\s*"interpolate"/.test(s)], ['anchor chosen', (s) => /fill-translate-anchor/.test(s)]],
    },
    // ─────────────────────────────────── 3D ─────────────────────────────────
    {
      id: 'extrusion', group: '3D', title: '3D buildings that read well',
      ask: 'This 3D building layer looks like a wall of identical dark blocks, the spire starts at the ground, and the Town Hall is missing. Make it read as a city.',
      cam: { at: [-60, -380], zoom: 16.2, pitch: 60, bearing: -25 }, drop: ['buildings'], slot: 'labels',
      before: [{ id: 'building-3d', type: 'fill-extrusion', source: 'building', paint: { 'fill-extrusion-color': '#6b6157', 'fill-extrusion-height': ['get', 'render_height'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 1 } }],
      after: [{ id: 'building-3d', type: 'fill-extrusion', source: 'building', minzoom: 14,
        paint: { 'fill-extrusion-color': ['interpolate', ['linear'], H, 0, '#e6e0d6', 30, '#cfc5b6', 90, '#b3a593'],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14, 0, 15.5, H],
          'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 14, 0, 15.5, ['coalesce', ['get', 'render_min_height'], 0]],
          'fill-extrusion-opacity': 0.92, 'fill-extrusion-vertical-gradient': true } }],
      light: { anchor: 'viewport', color: '#ffffff', intensity: 0.35, position: [1.15, 210, 30] },
      explain: `<p><b>fill-extrusion</b> raises polygons: <code>height</code> is the top, <code>base</code> the bottom (both metres). Data gives <code>render_height</code> and <code>render_min_height</code>; a spire on a roof has a base above zero.</p>
<ul><li><b>coalesce</b> for missing heights, or those buildings disappear.</li>
<li><b>Grow in with zoom</b>: interpolate height from 0 at z14 to the real value at ~z15.5 so 3D appears gently.</li>
<li><b>Light</b> is a root property (<code>anchor</code>, <code>position</code> [radial, azimuth, polar], <code>intensity</code>): sides get shaded from it. Soft light keeps faces readable.</li>
<li><b>vertical-gradient</b> darkens the base, which helps separate stacked blocks.</li>
<li>Light, desaturated colours: in 3D the shading already adds contrast.</li></ul>`,
      spot: `Base is fixed at 0, so the spire (base 32) is drawn from the ground as a 78 m block. The Town Hall has no height, so ['get'] returns null and it isn't drawn. One dark colour plus full opacity turns the centre into a single mass, and the extrusion pops in at full height.`,
      say: `"I use both height and base from the data, so parts like the spire sit on their podium: that's what makes landmarks recognisable. Missing heights get a sensible default through coalesce. Height grows in with zoom so 3D doesn't snap on. Colour is light and ramps slightly with height so the skyline reads, and a soft viewport light gives each face a different tone. This is the 'symbolic realism' idea: real shapes, simplified materials, so data and labels still win."`,
      careful: ['Interpolating height with zoom: zoom must be the top-level input; the data value goes in the stop output.', 'A light change affects every extrusion and model in the style, not just this layer.', 'Opacity < 1 on extrusions is per layer, not per building; don\'t mix with other transparent 3D.'],
      followups: [['How do labels sit with 3D?', 'Labels stay on top; with pitch, symbol-z-order and text-pitch-alignment (viewport) keep them readable.'], ['Terrain + buildings?', 'Extrusions sit on the terrain surface; heights stay relative to ground.']],
      ai: 'Here is my fill-extrusion layer and root light. Describe what the reader sees at z15 and z17 with pitch 60. Then suggest one change to colour and one to light, with the reason.',
      checks: [['base from data', (s) => /render_min_height/.test(s)], ['missing heights handled', (s) => /coalesce/.test(s)], ['height grows with zoom', (s, L) => { const h = L[0]?.paint?.['fill-extrusion-height']; return Array.isArray(h) && h[0] === 'interpolate' && JSON.stringify(h[2]) === '["zoom"]'; }]],
    },
    {
      id: 'trees', group: '3D', title: 'Symbolic 3D: trees from simple parts',
      ask: 'We want 3D trees in the park without loading models. The current layer gives green cylinders standing on the ground. Make a symbolic tree.',
      cam: { at: [-440, 420], zoom: 17.2, pitch: 62, bearing: 20 }, drop: [], slot: 'labels',
      before: [{ id: 'trees-3d', type: 'fill-extrusion', source: 'tree3d', filter: ['==', ['get', 'part'], 'crown'],
        paint: { 'fill-extrusion-color': '#00ff00', 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': 0 } }],
      after: [{ id: 'trees-3d', type: 'fill-extrusion', source: 'tree3d', minzoom: 15,
        paint: { 'fill-extrusion-color': ['match', ['get', 'part'], 'trunk', '#7a5c43', ['interpolate', ['linear'], ['get', 'height'], 12, '#7fa86a', 19, '#5e8d4f']],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15, 0, 16, ['get', 'height']],
          'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 15, 0, 16, ['get', 'base']],
          'fill-extrusion-vertical-gradient': true } }],
      light: { anchor: 'viewport', color: '#ffffff', intensity: 0.35, position: [1.15, 210, 30] },
      explain: `<p><b>Symbolic realism</b> means recognisable shapes with simplified form and colour: the reader knows it's a tree without photoreal leaves. With only <code>fill-extrusion</code> you can stack parts: a thin trunk (base 0) and a wider crown (base ≈ trunk height). The data carries one feature per part, with its own <code>base</code> and <code>height</code>.</p>
<p>For richer shapes, the next step is a <b>glTF model</b>: a custom layer with three.js (what I did in my MGM build), or the 3D model support MapTiler ships in its SDK. Extrusions are cheap and styleable from JSON; models look better and cost more to load.</p>`,
      spot: `Only crowns, with base 0, so each tree is a solid green cylinder from the ground. Pure #00ff00 is a screen colour, not a landscape colour, and fights everything on the map.`,
      say: `"I stack two parts per tree, trunk and crown, each with base and height from the data, so the crown floats above the trunk: that's enough for the eye to say 'tree'. Colours come from the park palette with a slight change by height so the canopy isn't flat. They grow in with zoom like the buildings. If we needed real species shapes I'd switch to instanced glTF models, which is what I did for tree cover in my MGM build, but for a basemap layer this stays fast and stylable in pure JSON."`,
      careful: ['One layer for both parts keeps them sorted together in 3D. Two layers can draw crowns over trunks wrongly.', 'Thousands of tree polygons cost vertices: limit by minzoom and density.', 'Make sure the 2D park fill still reads from above.'],
      followups: [['When glTF instead?', 'When the shape matters (landmarks, specific species), or for many identical objects with instancing.'], ['How does MapTiler do 3D?', 'Terrain + extrusions in styles, plus 3D Tiles / glTF and models via the SDK; symbolic realism is about choosing which.']],
      ai: 'Suggest a symbolic 3D tree built only from fill-extrusion parts (trunk, crown) with base/height per part. Then list what would make me switch to glTF instancing instead.',
      checks: [['uses base from data', (s) => /"get"\s*,\s*"base"/.test(s)], ['trunk and crown styled separately', (s) => /trunk/.test(s)], ['natural colour, not #00ff00', (s) => !/#00ff00/i.test(s)]],
    },
  ];

  window.LAB_EXERCISES = EX;
})();
