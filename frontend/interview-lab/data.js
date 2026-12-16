// A small made-up town ("Labtown") used by every exercise.
// The sources are named after the OpenMapTiles layers that MapTiler's own
// vector tiles use (transportation, building, poi, water, landcover, place…)
// and the properties follow the same schema (class, brunnel, layer, rank,
// render_height…). So the style code you practise here reads like the code
// you'd write against MapTiler tiles, minus the "source-layer" line.
(function () {
  const C = [17.25, 49.595];               // centre (lon, lat)
  const LON = 1 / 72150, LAT = 1 / 111320; // degrees per metre at ~49.6°N
  const P = ([x, y]) => [+(C[0] + x * LON).toFixed(6), +(C[1] + y * LAT).toFixed(6)];
  const line = (pts, props) => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: pts.map(P) } });
  const poly = (ring, props) => ({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]].map(P)] } });
  const point = (p, props) => ({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: P(p) } });
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const circle = (cx, cy, r, n = 10) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(2 * Math.PI * i / n), cy + r * Math.sin(2 * Math.PI * i / n)]);
  const fc = (features) => ({ type: 'FeatureCollection', features });

  // seeded random so the town looks the same on every load
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // --- water: a river band through the middle + a pond ---------------------
  const riverLine = [[-1600, -230], [-1000, -60], [-500, 100], [0, -25], [300, -100], [800, 20], [1600, 260]];
  const offset = (pts, d) => pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    return [p[0] - dy / L * d, p[1] + dx / L * d];
  });
  const river = [...offset(riverLine, 32), ...offset(riverLine, -32).reverse()];
  const water = fc([
    poly(river, { class: 'river' }),
    poly(circle(820, 700, 140, 18), { class: 'lake' }),
  ]);
  const water_name = fc([
    { type: 'Feature', properties: { class: 'river', name: 'Morava River' }, geometry: { type: 'LineString', coordinates: riverLine.map(P) } },
    point([820, 700], { class: 'lake', name: 'Mill Pond' }),
  ]);

  // --- landcover / landuse -------------------------------------------------
  const landcover = fc([
    poly(rect(-650, 300, -230, 700), { class: 'grass', subclass: 'park', name: 'Smetana Park' }),
    poly(rect(900, 900, 1600, 1500), { class: 'wood' }),
    poly(rect(-1600, 900, -900, 1500), { class: 'wood' }),
    poly(rect(-1500, -800, -1000, -500), { class: 'wetland' }),
    poly(rect(200, -800, 600, -560), { class: 'grass', subclass: 'cemetery', name: 'Old Cemetery' }),
  ]);
  const landuse = fc([
    poly(rect(-900, 150, 1100, 860), { class: 'residential' }),
    poly(rect(-900, -820, 1100, -180), { class: 'residential' }),
    poly(rect(1100, -820, 1600, -300), { class: 'industrial' }),
  ]);

  // --- transportation (roads, rail, paths) ---------------------------------
  const roads = [];
  const R = (pts, cls, name, extra = {}) => roads.push(line(pts, { class: cls, name: name || '', brunnel: '', layer: 0, oneway: 0, ...extra }));
  // motorway across the south, with a link road
  R([[-1700, -950], [1700, -950]], 'motorway', 'D35 Motorway', { ref: 'D35' });
  // Main Street (primary) crosses the river on a bridge
  R([[0, -1500], [0, -80]], 'primary', 'Main Street');
  R([[0, -80], [0, 30]], 'primary', 'Main Street', { brunnel: 'bridge', layer: 1 });
  R([[0, 30], [0, 1500]], 'primary', 'Main Street');
  // Ring Road (primary) east–west in the north
  R([[-1700, 500], [1700, 500]], 'primary', 'Ring Road');
  // secondaries
  R([[-700, -1500], [-700, 0]], 'secondary', 'Mill Lane');
  R([[-700, 0], [-700, 140]], 'secondary', 'Mill Lane', { brunnel: 'bridge', layer: 1 });
  R([[-700, 140], [-700, 1500]], 'secondary', 'Mill Lane');
  R([[700, -1500], [700, -1000]], 'secondary', 'Station Road');
  R([[700, -1000], [700, -900]], 'secondary', 'Station Road', { brunnel: 'bridge', layer: 1 });
  R([[700, -900], [700, -50]], 'secondary', 'Station Road');
  R([[700, -50], [700, 70]], 'secondary', 'Station Road', { brunnel: 'bridge', layer: 1 });
  R([[700, 70], [700, 1500]], 'secondary', 'Station Road');
  R([[-1700, -450], [1700, -450]], 'secondary', 'Market Street');
  // tertiary diagonal
  R([[-1200, -820], [-700, -450], [0, -260], [700, -300], [1300, -620]], 'tertiary', 'Old Town Road');
  // minor grid streets in the two residential blocks
  for (let x = -500; x <= 900; x += 200) if (x !== 0 && x !== 700) {
    R([[x, 180], [x, 840]], 'minor', ['Lipova', 'Dubova', 'Javor', 'Brezova', 'Kastan', 'Habrova', 'Olsova', 'Tisova'][((x + 500) / 200) % 8] + ' St');
    R([[x, -800], [x, -200]], 'minor', ['Pekarska', 'Ruzova', 'Kosinova', 'Uzka', 'Panska', 'Dlouha', 'Kratka', 'Nova'][((x + 500) / 200) % 8] + ' St');
  }
  for (let y = 300; y <= 800; y += 160) if (y !== 460 && y !== 500) R([[-900, y], [1100, y]], 'minor', 'Street ' + y / 10);
  for (let y = -700; y <= -250; y += 150) R([[-900, y], [1100, y]], 'minor', '');
  // service roads and paths in the park
  R([[1150, -700], [1450, -700], [1450, -400]], 'service', '');
  R([[-620, 330], [-260, 670]], 'path', 'Park Walk');
  R([[-620, 670], [-260, 330]], 'path', 'Park Walk');
  R([[-440, 300], [-440, 700]], 'path', '');
  // railway: crosses under the river and the city centre in a tunnel
  const railY = (x) => 0.5 * x + 150;
  R([[-1700, railY(-1700)], [-320, railY(-320)]], 'rail', 'Main Line');
  R([[-320, railY(-320)], [320, railY(320)]], 'rail', 'Main Line', { brunnel: 'tunnel', layer: -1 });
  R([[320, railY(320)], [1700, railY(1700)]], 'rail', 'Main Line');
  const transportation = fc(roads);

  // --- buildings -----------------------------------------------------------
  const blds = [];
  const onRoad = (x0, y0, x1, y1) => roads.some((f) => {
    if (f.properties.class === 'path' || f.properties.class === 'rail') return false;
    const pts = f.geometry.coordinates.map(([lon, lat]) => [(lon - C[0]) / LON, (lat - C[1]) / LAT]);
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      for (let t = 0; t <= 1; t += 0.05) {
        const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        if (x > x0 - 16 && x < x1 + 16 && y > y0 - 16 && y < y1 + 16) return true;
      }
    }
    return false;
  });
  const inWaterOrPark = (x0, y0, x1, y1) => {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    // river: distance to the centre line, roughly
    for (let i = 0; i < riverLine.length - 1; i++) {
      const [a, b] = [riverLine[i], riverLine[i + 1]];
      if (cx >= a[0] && cx <= b[0]) { const y = a[1] + (b[1] - a[1]) * (cx - a[0]) / (b[0] - a[0]); if (Math.abs(cy - y) < 70) return true; }
    }
    if (Math.hypot(cx - 820, cy - 700) < 170) return true;
    if (cx > -670 && cx < -210 && cy > 280 && cy < 720) return true;
    if (cx > 180 && cx < 620 && cy > -820 && cy < -540) return true;
    return Math.abs(cy - railY(cx)) < 26;
  };
  for (let x = -880; x < 1080; x += 42) for (let y = -800; y < 840; y += 42) {
    if (rnd() < 0.18) continue;
    const w = 18 + rnd() * 16, h = 18 + rnd() * 16;
    const x0 = x + rnd() * 6, y0 = y + rnd() * 6, x1 = x0 + w, y1 = y0 + h;
    if (y1 > -200 && y0 < 150) continue; // keep the river corridor open
    if (onRoad(x0, y0, x1, y1) || inWaterOrPark(x0, y0, x1, y1)) continue;
    const centre = Math.hypot(x, y) < 450;
    const levels = centre ? 3 + Math.floor(rnd() * 5) : 1 + Math.floor(rnd() * 3);
    blds.push(poly(rect(x0, y0, x1, y1), { render_height: levels * 3.2 + 1, render_min_height: 0, levels, class: centre ? 'commercial' : 'residential' }));
  }
  // landmarks: a cathedral and a tower on a podium (two parts: base + top)
  blds.push(poly(rect(60, 190, 150, 240), { render_height: 32, render_min_height: 0, class: 'church', name: 'St Wenceslas Cathedral' }));
  blds.push(poly(rect(120, 205, 150, 225), { render_height: 78, render_min_height: 32, class: 'church', name: 'Cathedral spire' }));
  blds.push(poly(rect(-160, -380, -60, -300), { render_height: 12, render_min_height: 0, class: 'commercial', name: 'Tower podium' }));
  blds.push(poly(rect(-140, -365, -85, -315), { render_height: 96, render_min_height: 12, class: 'commercial', name: 'River Tower' }));
  blds.push(poly(rect(-150, 260, -50, 330), { render_height: null, render_min_height: 0, class: 'civic', name: 'Town Hall (height missing)' }));
  const building = fc(blds);

  // --- symbolic 3D trees: a trunk and a crown per tree ---------------------
  const trees = [];
  for (let i = 0; i < 70; i++) {
    const x = -630 + rnd() * 380, y = 320 + rnd() * 360;
    const s = 0.8 + rnd() * 0.5;
    trees.push(poly(circle(x, y, 1.2 * s, 6), { part: 'trunk', height: 5 * s, base: 0 }));
    trees.push(poly(circle(x, y, 6 * s, 10), { part: 'crown', height: 15 * s, base: 4 * s }));
  }
  const tree3d = fc(trees);

  // --- POIs: deliberately crowded around the centre ------------------------
  const pois = [];
  const poiDefs = [
    ['cafe', 'Kavarna Nova', 3], ['cafe', 'Cafe Mlyn', 4], ['cafe', 'Bean & Leaf', 4], ['cafe', 'Espresso Bar', 5],
    ['cafe', 'Tea House', 5], ['bus', 'Main Sq. stop', 3], ['bus', 'Market stop', 4], ['bus', 'Station stop', 3],
    ['hospital', 'City Hospital', 1], ['school', 'Riverside School', 2], ['museum', 'Town Museum', 1],
    ['pharmacy', 'Pharmacy', 4], ['cafe', 'Corner Cafe', 5], ['bus', 'Park stop', 5], ['museum', 'Art Gallery', 2],
    ['pharmacy', 'Night Pharmacy', 3], ['cafe', 'Bistro', 5], ['school', 'Music School', 3], ['cafe', 'Kiosk', 6], ['bus', 'Mill stop', 5],
  ];
  poiDefs.forEach(([cls, name, rank], i) => {
    const a = i * 2.4, r = 40 + i * 13;
    pois.push(point([Math.cos(a) * r + 20, Math.sin(a) * r * 0.8 - 250 + (i % 2 ? 0 : 520)], { class: cls, name, rank }));
  });
  const poi = fc(pois);

  // --- places ---------------------------------------------------------------
  const place = fc([
    point([-80, -120 - 250], { class: 'suburb', name: 'Old Town', rank: 1 }),
    point([200, 620], { class: 'suburb', name: 'North Hill', rank: 1 }),
    point([1250, -600], { class: 'neighbourhood', name: 'Factory Quarter', rank: 2 }),
    point([-1150, 300], { class: 'neighbourhood', name: 'Riverside', rank: 2 }),
    point([450, -650], { class: 'neighbourhood', name: 'Station District', rank: 3 }),
  ]);

  window.LAB_DATA = { center: C, transportation, transportation_name: transportation, building, tree3d, poi, place, water, water_name, landcover, landuse };
})();
