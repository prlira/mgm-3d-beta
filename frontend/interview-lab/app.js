{
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const { build, makeImage, layers: BASE } = window.LAB_STYLE;
  const EX = window.LAB_EXERCISES, { STEPS, PAIRS, QA } = window.LAB_CONTENT;
  const C = window.LAB_DATA.center;
  const at = ([x, y]) => [C[0] + x / 72150, C[1] + y / 111320];

  // ---------- glyphs: served from ./fonts through a custom protocol ----------
  const here = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
  const fontCache = {};
  maplibregl.addProtocol('lab', async (params) => {
    const m = params.url.match(/fonts\/([^/]+)\/(\d+)-\d+\.pbf/);
    const stack = decodeURIComponent(m[1]).split(',')[0].trim();
    if (m[2] !== '0') return { data: new ArrayBuffer(0) };
    const file = { 'Noto Sans Medium': 'Noto_Sans_Medium', 'Noto Sans Italic': 'Noto_Sans_Italic' }[stack] || 'Noto_Sans_Regular';
    fontCache[file] ||= fetch(here + 'fonts/' + file + '.pbf').then((r) => r.arrayBuffer());
    return { data: (await fontCache[file]).slice(0) };
  });

  // ---------- maps ----------
  function makeMap(el, onErr) {
    const map = new maplibregl.Map({ container: el, style: build({}), center: C, zoom: 14, attributionControl: false, maxPitch: 75, fadeDuration: 200 });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    map.on('styleimagemissing', (e) => { const im = makeImage(e.id); if (im && !map.hasImage(e.id)) map.addImage(e.id, im.img, im.opt); });
    map.on('error', (e) => onErr && onErr(e.error?.message || String(e.error)));
    map._tok = 0;
    return map;
  }
  // Load the base style (minus dropped groups / hidden ids), then add exercise layers one by one,
  // so an invalid layer only removes itself and its error is reported.
  function render(map, ex, layers, light) {
    const style = build({ drop: ex.drop || [] });
    style.layers = style.layers.filter((l) => !(ex.hide || []).includes(l.id));
    const slotIdx = ex.slot === 'end' ? -1 : style.layers.findIndex((l) => l.metadata.group === ex.slot);
    const beforeId = slotIdx > -1 ? style.layers[slotIdx].id : undefined;
    const tok = ++map._tok;
    map.setStyle(style, { diff: false });
    map.once('style.load', () => {
      if (tok !== map._tok) return;
      for (const l of layers) { try { map.addLayer(l, beforeId); } catch (err) { map.fire('error', { error: err }); } }
      map.setLight(light || { anchor: 'viewport', intensity: 0.5, position: [1.15, 210, 30], color: '#ffffff' });
    });
  }
  const camOf = (c) => ({ center: at(c.at || [0, 0]), zoom: c.zoom ?? 14, pitch: c.pitch || 0, bearing: c.bearing || 0 });

  // ---------- JSON formatter that keeps expression pairs on one line ----------
  const HEAD = { match: 2, case: 1, step: 3, interpolate: 3, 'interpolate-hcl': 3, 'interpolate-lab': 3 };
  function fmt(v, ind = '') {
    const flat = JSON.stringify(v);
    if (v === null || typeof v !== 'object' || flat.length + ind.length <= 76) return flat;
    const ni = ind + '  ';
    if (Array.isArray(v)) {
      const h = HEAD[v[0]];
      if (h) {
        const rows = [v.slice(0, h).map((x) => fmt(x, ni)).join(', ')];
        for (let i = h; i < v.length; i += 2) {
          const pair = v.slice(i, i + 2);
          const one = pair.map((x) => JSON.stringify(x)).join(', ');
          rows.push(one.length + ni.length <= 76 ? one : pair.map((x) => fmt(x, ni)).join(',\n' + ni));
        }
        return '[' + rows[0] + ',\n' + rows.slice(1).map((r) => ni + r).join(',\n') + '\n' + ind + ']';
      }
      return '[\n' + v.map((x) => ni + fmt(x, ni)).join(',\n') + '\n' + ind + ']';
    }
    return '{\n' + Object.entries(v).map(([k, x]) => ni + JSON.stringify(k) + ': ' + fmt(x, ni)).join(',\n') + '\n' + ind + '}';
  }
  const fmtLayers = (L) => '[\n' + L.map((l) => '  ' + fmt(l, '  ')).join(',\n') + '\n]';

  // ---------- exercises ----------
  let cur = EX[0], view = 'model', mine = null, sync = false;
  const errA = [], errB = [];
  const showErrs = () => { $('errs').textContent = [...errA.map((m) => 'Before: ' + m), ...errB.map((m) => (view === 'mine' ? 'My edit: ' : 'After: ') + m)].join('\n'); };
  const mapA = makeMap('mapA', (m) => { errA.push(m); showErrs(); });
  const mapB = makeMap('mapB', (m) => { errB.push(m); showErrs(); });
  const link = (a, b) => a.on('move', () => { if (sync) return; sync = true; b.jumpTo({ center: a.getCenter(), zoom: a.getZoom(), pitch: a.getPitch(), bearing: a.getBearing() }); sync = false; });
  link(mapA, mapB); link(mapB, mapA);
  mapA.on('zoom', () => { $('zinfo').textContent = 'Zoom ' + mapA.getZoom().toFixed(1) + (mapA.getPitch() > 1 ? ' · pitch ' + Math.round(mapA.getPitch()) + '°' : ''); });

  const groups = [...new Set(EX.map((e) => e.group))];
  $('exList').innerHTML = groups.map((g) => `<h4>${esc(g)}</h4>` + EX.filter((e) => e.group === g).map((e) => `<button data-id="${e.id}">${esc(e.title)}</button>`).join('')).join('');
  $('exList').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) select(b.dataset.id, true); });

  const TABS = [['concept', 'Concept'], ['spot', "What's wrong"], ['say', 'Say it aloud'], ['careful', 'Be careful'], ['follow', 'Follow-ups'], ['model', 'Model answer'], ['ai', 'With Claude']];
  let tab = 'concept', locked = false;
  $('tabs').innerHTML = TABS.map(([k, n]) => `<button role="tab" data-t="${k}" aria-selected="false">${n}</button>`).join('');
  $('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; drawTab(); } });
  function drawTab() {
    document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.t === tab)));
    const e = cur, lockMsg = '<p class="spoil">Hidden during the mock interview. Talk it through first.</p>';
    const hideable = { spot: 1, say: 1, model: 1, careful: 1, follow: 1 };
    if (locked && hideable[tab]) { $('tabbody').innerHTML = lockMsg; return; }
    const body = {
      concept: e.explain,
      spot: `<div class="spoil hidden" id="spoil"><p>${e.spot}</p></div>`,
      say: `<p class="say">${esc(e.say)}</p><p style="color:var(--soft);font-size:14px">Say it in your own words. Structure: what I see → the rule behind it → my change → what I'd check next.</p>`,
      careful: '<ul>' + e.careful.map((c) => `<li>${esc(c)}</li>`).join('') + '</ul>',
      follow: '<dl class="fu">' + e.followups.map(([q, a]) => `<dt>${esc(q)}</dt><dd>${esc(a)}</dd>`).join('') + '</dl>',
      model: `<pre>${esc(fmtLayers(e.after))}</pre>${e.light ? `<p>Plus the root light: <code>${esc(JSON.stringify(e.light))}</code></p>` : ''}`,
      ai: `<p>A scoped prompt I'd use here:</p><pre style="white-space:pre-wrap">${esc(e.ai)}</pre><p style="font-size:14px;color:var(--soft)">Note the shape: one layer, one decision, a limit, and a request for reasoning. See <a href="#ai">How I use Claude</a>.</p>`,
    }[tab];
    $('tabbody').innerHTML = body;
    const sp = $('spoil'); if (sp) sp.addEventListener('click', () => sp.classList.remove('hidden'), { once: true });
  }

  function setView(v) {
    view = v;
    $('vModel').setAttribute('aria-pressed', String(v === 'model')); $('vMine').setAttribute('aria-pressed', String(v === 'mine'));
    $('rightTag').textContent = v === 'model' ? (locked ? 'After (hidden)' : 'After') : 'My edit';
    errB.length = 0; showErrs();
    if (v === 'model' && locked) { render(mapB, cur, [], cur.light); return; }
    render(mapB, cur, v === 'model' ? cur.after : (mine || cur.before), cur.light);
  }
  $('vModel').onclick = () => setView('model');
  $('vMine').onclick = () => setView('mine');

  function select(id, scroll) {
    cur = EX.find((e) => e.id === id) || EX[0]; mine = null;
    document.querySelectorAll('#exList button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.id === cur.id)));
    $('exGroup').textContent = cur.group + ' · ' + cur.title;
    $('exAsk').textContent = cur.ask;
    $('ed').value = fmtLayers(cur.before);
    $('checks').innerHTML = cur.checks.map(([n]) => `<li>${esc(n)}</li>`).join('');
    errA.length = 0; errB.length = 0; showErrs();
    const cam = camOf(cur.cam);
    sync = true; mapA.jumpTo(cam); mapB.jumpTo(cam); sync = false;
    render(mapA, cur, cur.before, cur.light);
    setView('model');
    tab = 'concept'; drawTab();
    if (scroll && innerWidth < 1000) document.querySelector('.ask').scrollIntoView();
  }

  function parseEd() {
    let L;
    try { L = JSON.parse($('ed').value); } catch (err) {
      const m = String(err.message).match(/position (\d+)/);
      const line = m ? $('ed').value.slice(0, +m[1]).split('\n').length : null;
      errB.length = 0; errB.push('JSON syntax: ' + err.message + (line ? ' (line ' + line + ')' : '')); showErrs(); return null;
    }
    return Array.isArray(L) ? L : [L];
  }
  $('bApply').onclick = () => { const L = parseEd(); if (!L) return; mine = L; setView('mine'); runChecks(L); };
  $('bCheck').onclick = () => { const L = parseEd(); if (L) runChecks(L); };
  $('bReset').onclick = () => { $('ed').value = fmtLayers(cur.before); mine = null; $('checks').innerHTML = cur.checks.map(([n]) => `<li>${esc(n)}</li>`).join(''); setView('model'); };
  $('bModel').onclick = () => { $('ed').value = fmtLayers(cur.after); };
  $('bCopy').onclick = async (e) => { try { await navigator.clipboard.writeText($('ed').value); e.target.textContent = 'Copied'; setTimeout(() => (e.target.textContent = 'Copy'), 1200); } catch { e.target.textContent = 'Select and copy'; } };
  function runChecks(L) {
    const s = JSON.stringify(L, null, 1);
    $('checks').innerHTML = cur.checks.map(([n, f]) => { let ok = false; try { ok = !!f(s, L); } catch { ok = false; } return `<li class="${ok ? 'ok' : 'no'}">${esc(n)}</li>`; }).join('');
  }
  // Tab key inserts two spaces in the editor
  $('ed').addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); const t = e.target, s = t.selectionStart; t.setRangeText('  ', s, t.selectionEnd, 'end'); }
  });

  const startId = (location.hash.match(/^#ex-([\w-]+)$/) || [])[1];
  select(EX.some((e) => e.id === startId) ? startId : EX[0].id);

  // ---------- primer: a tiny evaluator, so you can watch which branch fires ----------
  const PC = {
    match: { title: 'match on class', out: 'colour', rows: [
      ['["match", ["get", "class"],', null], ['  "motorway", "#f2a65a",', (c) => c.cls === 'motorway', '#f2a65a'], ['  "primary",  "#fbd178",', (c) => c.cls === 'primary', '#fbd178'],
      ['  ["secondary", "tertiary"], "#fff0b8",', (c) => ['secondary', 'tertiary'].includes(c.cls), '#fff0b8'], ['  "#ffffff"]          // fallback', () => true, '#ffffff']],
      say: 'Looks up the class in a table. The first row whose label equals the input wins; if none does, the fallback.' },
    step: { title: 'step on zoom', out: 'number', rows: [
      ['["step", ["zoom"],', null], ['  1,            // below 13', (c) => c.z < 13, 1], ['  13, 3,        // from 13', (c) => c.z < 15, 3], ['  15, 8,        // from 15', (c) => c.z < 17, 8], ['  17, 18]       // from 17', () => true, 18]],
      say: 'Stairs. The output stays flat, then jumps exactly at each stop. Good for yes/no and buckets, bad for sizes.' },
    interp: { title: 'interpolate on zoom', out: 'number', rows: [
      ['["interpolate", ["exponential", 1.5], ["zoom"],', null], ['  12, 1,', (c) => c.z <= 12, 1], ['  18, 20]', (c) => c.z >= 18, 20]],
      calc: (c) => { const t = Math.min(1, Math.max(0, (c.z - 12) / 6)); const b = 1.5; return 1 + (20 - 1) * ((b ** (t * 6) - 1) / (b ** 6 - 1)); },
      say: 'A ramp. Between the stops it blends; below the first and above the last it holds the end value.' },
    case: { title: 'case: conditions in order', out: 'colour', rows: [
      ['["case",', null], ['  ["boolean", ["feature-state", "selected"], false], "#e8642c",', (c) => c.sel, '#e8642c'],
      ['  [">=", ["get", "render_height"], 30], "#8f7f6c",', (c) => c.h >= 30, '#8f7f6c'], ['  [">=", ["get", "render_height"], 10], "#cdbfae",', (c) => c.h >= 10, '#cdbfae'], ['  "#e4ded4"]          // fallback', () => true, '#e4ded4']],
      say: 'If / else if / else. It checks top to bottom and stops at the first true line, so put the most specific rule first.' },
  };
  function drawPrimer() {
    const c = { cls: $('pClass').value, z: +$('pZoom').value, h: +$('pH').value, sel: $('pSel').checked };
    $('pZoomO').textContent = c.z.toFixed(1); $('pHO').textContent = c.h;
    $('pCards').innerHTML = Object.values(PC).map((p) => {
      let hit = -1, val;
      if (p.calc && !p.rows.slice(1).some(([, f]) => f(c))) { val = p.calc(c).toFixed(2) + ' px'; }
      else { hit = p.rows.findIndex(([, f]) => f && f(c)); val = p.rows[hit][2]; if (p.out === 'number') val += ' px'; }
      const rows = p.rows.map(([code, f], i) => `<div class="${i === hit ? 'on' : (f && hit > -1 && i > hit ? 'dim' : '')}">${esc(code)}</div>`).join('');
      const res = p.out === 'colour' ? `<span class="sw" style="background:${val}"></span>${val}` : (hit === -1 ? 'blended: ' : '') + val;
      return `<div class="card"><h3>${esc(p.title)} <span class="res">→ ${res}</span></h3><div class="rows">${rows}</div><p>${esc(p.say)}</p></div>`;
    }).join('');
    drawChart(c.z);
  }
  function drawChart(z) {
    const svg = $('chart'), w = svg.clientWidth || 600, h = 220, pad = { l: 36, r: 12, t: 12, b: 26 };
    const X = (zz) => pad.l + (zz - 10) / 9 * (w - pad.l - pad.r), Y = (v) => h - pad.b - v / 20 * (h - pad.t - pad.b);
    const stepF = (zz) => (zz < 13 ? 1 : zz < 15 ? 3 : zz < 17 ? 8 : 18);
    const lin = (zz) => zz <= 12 ? 1 : zz >= 18 ? 20 : 1 + 19 * (zz - 12) / 6;
    const ex = (zz) => zz <= 12 ? 1 : zz >= 18 ? 20 : 1 + 19 * ((1.5 ** (zz - 12) - 1) / (1.5 ** 6 - 1));
    const path = (f) => Array.from({ length: 181 }, (_, i) => 10 + i * 0.05).map((zz, i) => (i ? 'L' : 'M') + X(zz).toFixed(1) + ' ' + Y(f(zz)).toFixed(1)).join('');
    const ax = [10, 12, 14, 16, 18].map((zz) => `<text x="${X(zz)}" y="${h - 8}" font-size="12" text-anchor="middle" fill="currentColor">z${zz}</text><line x1="${X(zz)}" x2="${X(zz)}" y1="${pad.t}" y2="${h - pad.b}" stroke="currentColor" opacity=".12"/>`).join('');
    const ay = [0, 10, 20].map((v) => `<text x="${pad.l - 6}" y="${Y(v) + 4}" font-size="12" text-anchor="end" fill="currentColor">${v}px</text>`).join('');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.innerHTML = ax + ay +
      `<path d="${path(stepF)}" fill="none" stroke="#e8642c" stroke-width="3"/><path d="${path(lin)}" fill="none" stroke="#2f6fa3" stroke-width="2.5"/><path d="${path(ex)}" fill="none" stroke="#7a5bb5" stroke-width="2.5"/>` +
      `<line x1="${X(z)}" x2="${X(z)}" y1="${pad.t}" y2="${h - pad.b}" stroke="currentColor" stroke-dasharray="4 3"/>` +
      `<text x="${X(10.1)}" y="${pad.t + 12}" font-size="13" fill="#e8642c" font-weight="700">step</text><text x="${X(10.1)}" y="${pad.t + 28}" font-size="13" fill="#2f6fa3" font-weight="700">linear</text><text x="${X(10.1)}" y="${pad.t + 44}" font-size="13" fill="#7a5bb5" font-weight="700">exponential 1.5</text>`;
    $('pChartRes').textContent = `z${z.toFixed(1)}: step ${stepF(z)} · linear ${lin(z).toFixed(1)} · exp ${ex(z).toFixed(1)} px`;
  }
  ['pClass', 'pZoom', 'pH', 'pSel'].forEach((i) => $(i).addEventListener('input', drawPrimer));
  const chartRO = new ResizeObserver(() => drawChart(+$('pZoom').value)); chartRO.observe($('chart'));
  drawPrimer();

  // ---------- where I start: the style grows step by step ----------
  let mapC = null, stepI = 0;
  $('steps').innerHTML = STEPS.map((s, i) => `<button data-i="${i}" aria-pressed="${i === 0}">${esc(s.name)}</button>`).join('');
  $('steps').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) showStep(+b.dataset.i); });
  const extrusion = { id: 'building-3d', type: 'fill-extrusion', source: 'building', minzoom: 14, paint: {
    'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8], 0, '#e6e0d6', 30, '#cfc5b6', 90, '#b3a593'],
    'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14, 0, 15.5, ['coalesce', ['get', 'render_height'], 8]],
    'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 14, 0, 15.5, ['coalesce', ['get', 'render_min_height'], 0]], 'fill-extrusion-vertical-gradient': true } };
  const trees = { id: 'trees-3d', type: 'fill-extrusion', source: 'tree3d', minzoom: 15, paint: {
    'fill-extrusion-color': ['match', ['get', 'part'], 'trunk', '#7a5c43', '#6f9b5d'], 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': ['get', 'base'] } };
  const light = { anchor: 'viewport', color: '#ffffff', intensity: 0.35, position: [1.15, 210, 30] };
  function showStep(i) {
    stepI = i; const s = STEPS[i];
    document.querySelectorAll('#steps button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.i === i)));
    const style = build({});
    style.layers = style.layers.filter((l) => s.only ? s.only.includes(l.id) : s.groups.includes(l.metadata.group));
    const prev = i > 0 ? STEPS[i - 1].groups : [];
    const added = s.only ? style.layers : style.layers.filter((l) => !prev.includes(l.metadata.group));
    let shown = added.map(({ metadata, ...l }) => l);
    if (s.extrude) { const li = style.layers.findIndex((l) => l.metadata.group === 'labels'); style.layers.splice(li, 0, extrusion, trees); style.light = light; shown = [extrusion, trees]; }
    $('stepNote').innerHTML = s.note;
    const head = i === 0 ? '{\n  "version": 8,\n  "name": "Labtown",\n  "glyphs": "lab://fonts/{fontstack}/{range}.pbf",\n  "sources": { "transportation": { "type": "geojson", "data": "…" }, "…": {} },\n  "layers": ' : (s.extrude ? '// 3D: buildings swap to fill-extrusion, plus "light" at the root\n"light": ' + JSON.stringify(light) + ',\n"layers": [ …, ' : '// layers added in this step (inserted in drawing order)\n');
    $('stepCode').textContent = head + fmtLayers(shown) + (i === 0 ? '\n}' : '');
    if (!mapC) return;
    mapC.setStyle(style, { diff: false });
    const cam = camOf(s.cam); mapC.easeTo({ ...cam, duration: 800 });
  }
  const io = new IntersectionObserver((ents) => {
    if (ents.some((e) => e.isIntersecting) && !mapC) { mapC = makeMap('mapC'); showStep(stepI); io.disconnect(); }
  }, { rootMargin: '200px' });
  io.observe($('mapC'));
  showStep(0);

  // ---------- AI section ----------
  $('pairs').innerHTML = PAIRS.map((p, i) => `<details class="pp" ${i < 2 ? 'open' : ''}><summary>${esc(p.title)}</summary>
    <div class="pair"><div class="weak"><h4>Weak</h4><pre>${esc(p.weak)}</pre></div><div class="strong"><h4>Mine</h4><pre>${esc(p.strong)}</pre></div></div>
    <p class="crit">${p.crit}</p></details>`).join('');
  const F = ['Reader', 'Scale', 'Data', 'Decision', 'Limits', 'Proof'];
  const drawPrompt = () => { $('pout').textContent = F.map((f) => `${f}: ${$('f' + f).value.trim()}`).join('\n'); };
  F.forEach((f) => $('f' + f).addEventListener('input', drawPrompt)); drawPrompt();
  $('bPCopy').onclick = async (e) => { try { await navigator.clipboard.writeText($('pout').textContent); e.target.textContent = 'Copied'; setTimeout(() => (e.target.textContent = 'Copy prompt'), 1200); } catch { e.target.textContent = 'Select and copy'; } };

  // ---------- mock interview ----------
  $('qa').innerHTML = QA.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');
  let timerId = null, left = 0;
  const tick = () => { $('timer').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); };
  function endMock() { clearInterval(timerId); timerId = null; locked = false; setView(view); drawTab(); }
  $('bMock').onclick = () => {
    const pool = EX.filter((e) => e.id !== cur.id); const pick = pool[Math.floor(Math.random() * pool.length)];
    select(pick.id); locked = true; setView('model'); drawTab();
    left = 180; tick(); clearInterval(timerId);
    timerId = setInterval(() => { left--; tick(); if (left <= 0) endMock(); }, 1000);
    document.getElementById('exercises').scrollIntoView();
  };
  $('bStop').onclick = () => { left = 0; tick(); endMock(); };
}
