// The reference basemap for the lab, written the way I'd write a real style:
// tokens first, then layers in drawing order (ground → water → roads → buildings → labels).
// Each layer has a "group" in metadata so an exercise can drop a group and put
// its own (broken or fixed) layers in that slot.
(function () {
  const T = { // design tokens: the style spec has no variables, so I keep them here
    paper: '#f3f1ec', residential: '#ebe7df', industrial: '#e6e1e8', park: '#d3e6c4', wood: '#bfd8ad', wetland: '#d6e8e3', cemetery: '#d9e3cf',
    water: '#a9cbe6', waterInk: '#3f6f97',
    motorway: '#f2a65a', primary: '#fbd178', secondary: '#fff0b8', tertiary: '#ffffff', minor: '#ffffff', casing: '#b9ad9c', casingMajor: '#c98a46',
    rail: '#8f8a83', path: '#8e7b65',
    building: '#ddd6cb', buildingEdge: '#c9c0b2',
    ink: '#2d2a26', inkSoft: '#6a645c', halo: '#ffffff',
  };
  const W = (z12, z18) => ['interpolate', ['exponential', 1.5], ['zoom'], 12, z12, 18, z18];
  const roadClasses = ['motorway', 'primary', 'secondary', 'tertiary', 'minor', 'service'];
  const width = { motorway: [2.2, 26], primary: [1.6, 22], secondary: [1.2, 18], tertiary: [0.9, 14], minor: [0.4, 11], service: [0.2, 6] };
  const minz = { motorway: 0, primary: 0, secondary: 11, tertiary: 12, minor: 13.5, service: 15 };
  const g = (group, layer) => ({ ...layer, metadata: { group } });

  function roadStack(brunnel, idPrefix, group) {
    const f = (cls) => ['all', ['==', ['get', 'class'], cls], ['==', ['get', 'brunnel'], brunnel]];
    const out = [];
    // all casings first, then all fills: that is what makes intersections clean
    [...roadClasses].reverse().forEach((c) => out.push(g(group, {
      id: `${idPrefix}-${c}-casing`, type: 'line', source: 'transportation', minzoom: minz[c], filter: f(c),
      layout: { 'line-cap': brunnel === 'tunnel' ? 'butt' : 'round', 'line-join': 'round' },
      paint: { 'line-color': ['motorway', 'primary'].includes(c) ? T.casingMajor : T.casing, 'line-width': W(width[c][0] + 1, width[c][1] + 3),
        ...(brunnel === 'tunnel' ? { 'line-dasharray': [0.6, 0.4] } : {}) },
    })));
    [...roadClasses].reverse().forEach((c) => out.push(g(group, {
      id: `${idPrefix}-${c}`, type: 'line', source: 'transportation', minzoom: minz[c], filter: f(c),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': T[c] || T.minor, 'line-width': W(width[c][0], width[c][1]), ...(brunnel === 'tunnel' ? { 'line-opacity': 0.5 } : {}) },
    })));
    return out;
  }

  const layers = [
    g('ground', { id: 'background', type: 'background', paint: { 'background-color': T.paper } }),
    g('ground', { id: 'landuse', type: 'fill', source: 'landuse', paint: { 'fill-color': ['match', ['get', 'class'], 'industrial', T.industrial, T.residential] } }),
    g('ground', { id: 'landcover', type: 'fill', source: 'landcover', paint: {
      'fill-color': ['match', ['get', 'class'], 'wood', T.wood, 'wetland', T.wetland, 'grass', ['match', ['get', 'subclass'], 'cemetery', T.cemetery, T.park], T.park] } }),
    g('water', { id: 'water', type: 'fill', source: 'water', paint: { 'fill-color': T.water } }),
    // tunnels sit under the water and under everything else
    g('rail', { id: 'rail-tunnel', type: 'line', source: 'transportation', filter: ['all', ['==', ['get', 'class'], 'rail'], ['==', ['get', 'brunnel'], 'tunnel']],
      paint: { 'line-color': T.rail, 'line-width': W(0.8, 4), 'line-opacity': 0.45, 'line-dasharray': [2, 1.5] } }),
    ...roadStack('tunnel', 'tunnel', 'roads'),
    g('roads', { id: 'path', type: 'line', source: 'transportation', minzoom: 14, filter: ['==', ['get', 'class'], 'path'],
      paint: { 'line-color': T.path, 'line-width': W(0.5, 2.5), 'line-dasharray': [2, 1.2] } }),
    g('rail', { id: 'rail', type: 'line', source: 'transportation', filter: ['all', ['==', ['get', 'class'], 'rail'], ['!=', ['get', 'brunnel'], 'tunnel']],
      paint: { 'line-color': T.rail, 'line-width': W(0.8, 4) } }),
    g('rail', { id: 'rail-ties', type: 'line', source: 'transportation', minzoom: 14, filter: ['all', ['==', ['get', 'class'], 'rail'], ['!=', ['get', 'brunnel'], 'tunnel']],
      paint: { 'line-color': T.rail, 'line-width': W(2.5, 10), 'line-dasharray': [0.15, 1.5] } }),
    ...roadStack('', 'road', 'roads'),
    ...roadStack('bridge', 'bridge', 'roads'),
    g('buildings', { id: 'building', type: 'fill', source: 'building', minzoom: 14, paint: {
      'fill-color': T.building, 'fill-outline-color': T.buildingEdge, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] } }),
    // symbol-placement can't be data-driven, so rivers (on the line) and lakes (a point) are two layers
    ...[['water-label', 'line', '=='], ['water-label-lake', 'point', '!=']].map(([id, place, op]) => g('labels', { id, type: 'symbol', source: 'water_name', filter: [op, ['get', 'class'], 'river'],
      layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Italic'], 'text-size': 13, 'symbol-placement': place, 'text-letter-spacing': 0.15, 'symbol-spacing': 400 },
      paint: { 'text-color': T.waterInk, 'text-halo-color': 'rgba(169,203,230,0.7)', 'text-halo-width': 1 } })),
    g('labels', { id: 'road-label', type: 'symbol', source: 'transportation_name', minzoom: 14,
      filter: ['all', ['has', 'name'], ['!=', ['get', 'name'], ''], ['match', ['get', 'class'], ['motorway', 'primary', 'secondary', 'tertiary', 'minor'], true, false]],
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 18, 14], 'symbol-spacing': 350, 'text-max-angle': 30 },
      paint: { 'text-color': T.inkSoft, 'text-halo-color': T.halo, 'text-halo-width': 1.25 } }),
    g('labels', { id: 'poi-label', type: 'symbol', source: 'poi', minzoom: 14,
      filter: ['<=', ['get', 'rank'], ['step', ['zoom'], 2, 15, 3, 16, 4, 17, 6]],
      layout: { 'icon-image': ['get', 'class'], 'icon-size': 0.8, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11,
        'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.1, 'text-justify': 'auto', 'symbol-sort-key': ['get', 'rank'], 'text-padding': 4, 'text-optional': true },
      paint: { 'text-color': T.ink, 'text-halo-color': T.halo, 'text-halo-width': 1.25 } }),
    g('labels', { id: 'place-label', type: 'symbol', source: 'place', layout: {
      'text-field': ['get', 'name'], 'text-font': ['Noto Sans Medium'], 'text-size': ['match', ['get', 'class'], 'suburb', 16, 13],
      'text-transform': 'uppercase', 'text-letter-spacing': 0.12, 'symbol-sort-key': ['get', 'rank'] },
      paint: { 'text-color': T.ink, 'text-halo-color': 'rgba(255,255,255,0.85)', 'text-halo-width': 1.5 } }),
  ];

  const sources = Object.fromEntries(['transportation', 'transportation_name', 'building', 'tree3d', 'poi', 'place', 'water', 'water_name', 'landcover', 'landuse']
    .map((k) => [k, { type: 'geojson', data: window.LAB_DATA[k] }]));

  // Build a full style: base layers minus dropped groups, with exercise layers in a slot.
  function build({ drop = [], insert = [], slot = 'labels', light, sky } = {}) {
    const base = layers.filter((l) => !drop.includes(l.metadata.group));
    const i = slot === 'end' ? base.length : Math.max(0, base.findIndex((l) => l.metadata.group === slot));
    const out = [...base.slice(0, i === -1 ? base.length : i), ...insert, ...base.slice(i === -1 ? base.length : i)];
    const style = { version: 8, name: 'Labtown', glyphs: 'lab://fonts/{fontstack}/{range}.pbf', sources, layers: JSON.parse(JSON.stringify(out)) };
    if (light) style.light = light;
    return style;
  }

  // ---- icons and patterns, drawn on a canvas (stand-in for a sprite sheet) --
  const ICON = {
    cafe: ['#8a5a3b', (c) => { c.fillRect(-5, -3, 8, 7); c.strokeRect(3, -1, 3, 3); c.fillRect(-6, 5, 10, 1.5); }],
    bus: ['#2a6fb0', (c) => { c.fillRect(-5, -6, 10, 10); c.clearRect(-4, -5, 8, 4); c.beginPath(); c.arc(-3, 5, 1.5, 0, 7); c.arc(3, 5, 1.5, 0, 7); c.fill(); }],
    hospital: ['#c0392b', (c) => { c.fillRect(-1.6, -6, 3.2, 12); c.fillRect(-6, -1.6, 12, 3.2); }],
    school: ['#7a5bb5', (c) => { c.beginPath(); c.moveTo(-7, -1); c.lineTo(0, -5); c.lineTo(7, -1); c.lineTo(0, 3); c.fill(); c.fillRect(-4, 1, 8, 3); }],
    museum: ['#6b6157', (c) => { c.beginPath(); c.moveTo(-7, -3); c.lineTo(0, -7); c.lineTo(7, -3); c.fill(); [-5, -1.5, 2].forEach((x) => c.fillRect(x, -2, 2.5, 7)); c.fillRect(-7, 5, 14, 1.6); }],
    pharmacy: ['#2e8b57', (c) => { c.fillRect(-1.4, -5, 2.8, 10); c.fillRect(-5, -1.4, 10, 2.8); }],
  };
  function makeImage(id) {
    const s = 2, n = 32; // pixelRatio 2, 16 css px
    const cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d');
    if (ICON[id]) {
      const [col, draw] = ICON[id];
      c.translate(n / 2, n / 2); c.scale(s * 0.9, s * 0.9);
      c.fillStyle = col; c.beginPath(); c.arc(0, 0, 8.3, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineWidth = 1.2; draw(c);
      return { img: c.getImageData(0, 0, n, n), opt: { pixelRatio: s } };
    }
    if (id === 'dot-sdf') { // a plain white shape: an SDF icon can be recoloured with icon-color
      c.fillStyle = '#fff'; c.beginPath(); c.arc(n / 2, n / 2, 11, 0, 7); c.fill();
      return { img: c.getImageData(0, 0, n, n), opt: { pixelRatio: s, sdf: true } };
    }
    if (id === 'hatch' || id === 'wetland' || id === 'dots' || id === 'cross') {
      c.strokeStyle = c.fillStyle = { hatch: '#7fae6a', wetland: '#5f9c8f', dots: '#8aa37a', cross: '#8a9c84' }[id]; c.lineWidth = 2;
      if (id === 'hatch') { c.beginPath(); c.moveTo(0, n); c.lineTo(n, 0); c.moveTo(-n / 2, n / 2); c.lineTo(n / 2, -n / 2); c.moveTo(n / 2, n * 1.5); c.lineTo(n * 1.5, n / 2); c.stroke(); }
      if (id === 'wetland') { [8, 24].forEach((y) => { c.beginPath(); c.moveTo(6, y); c.lineTo(26, y); c.stroke(); c.beginPath(); c.moveTo(16, y); c.lineTo(16, y - 6); c.stroke(); }); }
      if (id === 'dots') { c.beginPath(); c.arc(8, 8, 2.2, 0, 7); c.arc(24, 24, 2.2, 0, 7); c.fill(); }
      if (id === 'cross') { c.beginPath(); c.moveTo(16, 9); c.lineTo(16, 23); c.moveTo(11, 14); c.lineTo(21, 14); c.stroke(); }
      return { img: c.getImageData(0, 0, n, n), opt: { pixelRatio: s } };
    }
    return null;
  }

  window.LAB_STYLE = { T, layers, build, makeImage };
})();
