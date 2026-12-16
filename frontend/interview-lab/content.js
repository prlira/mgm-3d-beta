// Text content: builder steps, prompt pairs, verbal questions.
(function () {
  // Steps of "where I start": which base-layer groups are visible, what to say, where Claude helps.
  const STEPS = [
    { name: '1 · Skeleton', groups: [], only: ['background'], cam: { zoom: 14 },
      note: '<b>Start:</b> version 8, sources, glyphs, sprite, and one background layer. I pick the paper colour first because every other colour is judged against it.<br><b>Claude:</b> "Write a v8 skeleton with these three sources and nothing else." Pure boilerplate, quick to check.' },
    { name: '2 · Ground', groups: ['ground'], cam: { zoom: 13.5 },
      note: '<b>Ground:</b> landuse and landcover as quiet, close tones. One <code>match</code> on class per layer. Parks and woods are the only greens.<br><b>Claude:</b> "List every landcover class in the OpenMapTiles schema and which I haven\'t covered." An audit, not a design.' },
    { name: '3 · Water', groups: ['ground', 'water'], cam: { zoom: 13.5 },
      note: '<b>Water</b> goes above ground and below everything that crosses it, so tunnels can go under it and bridges over it later.<br><b>Claude:</b> not needed. One layer.' },
    { name: '4 · Roads', groups: ['ground', 'water', 'rail', 'roads'], cam: { zoom: 15, at: [0, -100] },
      note: '<b>Roads:</b> tunnels → ground roads (all casings, then all fills) → rail → bridges. Widths on an exponential zoom curve, a <code>match</code> per class inside the stops.<br><b>Claude:</b> "Generate the casing + fill pair for these six classes from this token table, in this order." Repetitive, so I let it type and I check the order.' },
    { name: '5 · Buildings', groups: ['ground', 'water', 'rail', 'roads', 'buildings'], cam: { zoom: 16, at: [0, -100] },
      note: '<b>Buildings</b> fade in from z14 to z15 with a thin outline in the same family as the fill.<br><b>Claude:</b> "What will a reader notice at z14.5 with this opacity ramp?" A second pair of eyes on behaviour, not looks.' },
    { name: '6 · Labels', groups: ['ground', 'water', 'rail', 'roads', 'buildings', 'labels'], cam: { zoom: 15.2, at: [0, -150] },
      note: '<b>Labels</b> always on top: water italic blue, roads on the line, POIs ranked by zoom with sort keys, places in medium caps.<br><b>Claude:</b> "Audit every symbol layer: list allow-overlap, sort key, padding, halo width." Then I decide.' },
    { name: '7 · 3D', groups: ['ground', 'water', 'rail', 'roads', 'labels'], extrude: true, cam: { zoom: 16.2, at: [0, -80], pitch: 60, bearing: -25 },
      note: '<b>3D:</b> buildings become fill-extrusions with base and height from data, growing in with zoom, under a soft viewport light. Trees as symbolic parts.<br><b>Claude:</b> "Compare extrusion vs glTF for these 70 trees: cost, look, styleability." I choose.' },
  ];

  const PAIRS = [
    { title: 'Starting a new style',
      weak: 'Make me a nice modern MapLibre style for a city map.',
      strong: `Reader: people planning a walk in a mid-size European city, on a phone, mostly z14–17.
Scale: at z14 the street grid and parks must read first; at z16 street names and cafés.
Data: MapTiler tiles, OpenMapTiles schema (transportation, building, poi, water, landcover).
Decision: give me only the v8 skeleton and the background, landcover and water layers.
Limits: use my tokens below for every colour; no roads or labels yet; MapLibre GL JS v5.
Proof: after the JSON, one line per layer on why it sits where it does in the order.

Tokens: paper #f3f1ec, park #d3e6c4, wood #bfd8ad, water #a9cbe6`,
      crit: '<b>Weak:</b> "nice" and "modern" are taste words with no reader, so Claude guesses a generic style and I end up arguing with 80 layers I didn\'t ask for. <b>Mine:</b> one step of the build, my own colours, and a reason per layer I can check in a few seconds.' },
    { title: 'Debugging a validator error',
      weak: 'My map is broken, fix it. [pastes the whole 3,000-line style]',
      strong: `This layer stopped rendering after a colleague's change. Here is the exact error and the one layer.

Error: layers[12].paint.fill-color: Input/output pairs for "interpolate" expressions must be arranged with input values in strictly ascending order.

{ "id": "building", ... }

1. In plain words, what does the error mean?
2. Which value breaks it?
3. Give the smallest fix that keeps every colour's meaning. Don't touch anything else.`,
      crit: '<b>Weak:</b> no error, too much context, and "fix it" invites a rewrite. <b>Mine:</b> the error verbatim, one layer, and three numbered asks that go from understanding to the smallest change. I learn the rule, so next time I don\'t need to ask.' },
    { title: 'Refactoring case into match',
      weak: 'Can you make this expression better?',
      strong: `Rewrite only "line-color" in this layer from a case/== chain to match.
Keep every colour exactly. Group labels that share a colour.
Then list any label that is not a real class value in OpenMapTiles "transportation".
Reply with the new expression and the list, nothing else.`,
      crit: '<b>Weak:</b> "better" has no direction. <b>Mine:</b> names the expression, the operator and what must stay the same, and adds the check I care about (the "secundary" typo would surface here).' },
    { title: 'Label density: diagnosis before code',
      weak: 'Labels overlap, add allow-overlap false and fix the collisions.',
      strong: `Act as a senior map designer reviewing my POI layer for a city basemap at z14–17.
Don't write code yet.
List every property that affects placement or collision, my current value, and whether it helps or hurts readability at z15.
Then tell me the two changes with the biggest effect, and what I'd lose with each.`,
      crit: '<b>Weak:</b> it prescribes the fix, so Claude will just do it, even if the real issue is a missing priority. <b>Mine:</b> asks for a diagnosis and trade-offs first. I make the call and can explain it, which is what the interview is about.' },
    { title: 'A colour ramp I can defend',
      weak: 'Give me a nice colour ramp for building heights.',
      strong: `I need a 3-stop ramp for building height (0–90 m) on a light, warm basemap (paper #f3f1ec).
The tallest buildings should read darker but stay quieter than any road colour (#f2a65a, #fbd178).
Give hex values, the contrast ratio of each against the paper, and how it looks for deuteranopia.
I'll test them on the map; keep it to one hue family.`,
      crit: '<b>Weak:</b> no context colours, no constraint. <b>Mine:</b> names what it must sit under in the hierarchy and asks for numbers I can verify. Claude computes; I look.' },
    { title: '3D: choosing extrusion or models',
      weak: 'Add 3D trees to the map.',
      strong: `I want trees in one park to read as 3D at z16–18, in a symbolic-realism style (recognisable, simplified).
Option A: fill-extrusion with trunk and crown parts (base/height per part).
Option B: instanced glTF via a three.js custom layer, like in my MGM build.
Compare load cost, look at pitch 60°, and how each can be styled from the style JSON.
Recommend one for 70 trees on a basemap, and say when you'd switch.`,
      crit: '<b>Weak:</b> leaves the method, the scale and the style open. <b>Mine:</b> brings my own prior work as context and asks for a comparison I can push back on.' },
    { title: 'Pushing back when Claude is wrong',
      weak: 'That didn\'t work.',
      strong: `Your version puts ["zoom"] inside the match. The validator rejects it: zoom can only be the input of a top-level step or interpolate.
Restructure it as interpolate on zoom with a match per class inside each stop output. Keep the same widths.`,
      crit: '<b>Weak:</b> no information, so it guesses again. <b>Mine:</b> names the rule it broke and the shape I want. Correcting the model precisely is part of showing I understand the spec.' },
    { title: 'Writing it up for the team',
      weak: 'Write a PR description.',
      strong: `Write a PR description for a product manager who doesn't read JSON.
Change: road casings now draw before all fills; bridges got their own casing; tunnels are dashed and faded.
Structure: one-sentence outcome, what users will notice at z14 and z17, risk, how to review (which 3 places to zoom to).
Under 120 words. Plain verbs. I'll edit it in my voice.`,
      crit: '<b>Weak:</b> no reader, no facts. <b>Mine:</b> I give the facts and the reader, Claude drafts, and I edit. My background is writing, so this is where I\'m fastest at spotting what\'s off.' },
  ];

  const QA = [
    ['How do you use AI in your design work?', 'As a collaborator for the parts that can be checked: boilerplate, refactors, audits across many layers, explaining errors, drafting write-ups. I write prompts like briefs: reader, scale, data, one decision, limits, and the proof I want back. The design decisions stay mine, and I verify everything on the map at every zoom. AI can\'t see the map; I can.'],
    ['Where do you start a new style?', 'With a brief and the schema. Who reads it, at which zooms, what must win at each zoom; then I read which class values the tiles actually have. Then I build bottom-up: background, ground, water, roads (tunnels, casings, fills, bridges), buildings, labels, 3D. I look at a zoom matrix after every step.'],
    ['How do you decide what appears at each zoom?', 'By what the reader needs at that scale. Low zoom: structure (water, major roads, big places). Mid: the network fills in. High: detail and names. In code that means minzoom per layer, step on zoom in filters for ranked features, and fades instead of hard pops.'],
    ['What makes a good label?', 'Legible at its size, placed where it belongs (on the line for streets), a halo that matches the background so it\'s nearly invisible, and a clear priority so the important labels win collisions. Type hierarchy comes from weight, size, case and colour, not from outlines.'],
    ['How do you keep icons, patterns and sprites coherent?', 'One grid, one stroke weight, one background shape, colour families per category. Patterns only where texture means something. Icons named after the data\'s class values, with a fallback, and SDF where we need recolouring for variants.'],
    ['What does symbolic realism mean to you?', 'Real-world shapes, simplified: buildings with true heights and parts, trees you recognise without leaves, terrain with soft light. Enough realism to orient people, simple enough that data and labels still win. Then pick the cheapest technique that gets there: extrusions, then glTF models, then 3D Tiles for large meshes.'],
    ['What would you do differently from MapTiler\'s current styles?', 'Be careful here: be specific and kind. Name one thing you\'ve looked at closely (e.g. how a style handles a zoom transition or label density in a dense city) and how you would test a change: a zoom matrix and a small A/B with users of one product.'],
  ];

  window.LAB_CONTENT = { STEPS, PAIRS, QA };
})();
