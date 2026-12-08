// =============================================================
// map/layers.js
// Adds the GI index hexagons to the map and recolours them.
//
// The scores live in MapLibre "feature state" (keyed by h3_index),
// not in the GeoJSON itself. Updating feature state for ~500 hexes
// is much faster than re-sending the whole GeoJSON, so the map
// keeps up while a slider is being dragged (~3,000 hexes at r10).
// =============================================================

import { SCORE_CLASSES, HEX_OPACITY, RES, COLUMNS_3D, DETAIL_3D } from '../config.js';

const SOURCE = 'gi-hexes';
const FILL = 'gi-hexes-fill';
const OUTLINE = 'gi-hexes-outline';
const SELECTED = 'gi-hexes-selected';
const COLUMNS = 'gi-hexes-columns'; // 3D: hexes extruded by priority score
const VACANT = 'gi-hexes-vacant';
const BOUNDARY_SOURCE = 'microzones';
const BOUNDARY_LAYER = 'microzones-line';

// Colour expression for one feature-state value: each class gets
// one flat colour ('step'). Hexes without a value are light grey.
function colourBy(key, classes = SCORE_CLASSES) {
  const value = ['feature-state', key];
  return [
    'case',
    ['==', ['typeof', value], 'number'],
    ['step', value, classes[0].color,
      ...classes.slice(1).flatMap((c) => [c.from, c.color])],
    '#e6e6e6',
  ];
}

// ---------- 3D priority columns ----------
// Height = the overall priority score, in the same 5 classes as the
// colours ('step' with the SCORE_CLASSES breaks). Colour = the layer
// chosen in the Map layers panel. So with the default layer both
// show the score twice (redundant, easy to read), and with e.g.
// "Surface temperature" the map shows two things at once:
// how urgent (height) and why (colour).
const score = ['feature-state', 'score'];
const columnHeight = [
  'case',
  ['==', ['typeof', score], 'number'],
  ['step', score, COLUMNS_3D.heights[0],
    ...SCORE_CLASSES.slice(1).flatMap((c, i) => [c.from, COLUMNS_3D.heights[i + 1]])],
  0,
];

// Only hexes where people live or work get a column: nature-based
// solutions there help people. Fields, forest and water stay flat.
// (A filter can only read GeoJSON properties, not feature state.)
export const hasPeople = (p) => (p.raw_residents ?? 0) + (p.raw_day_people ?? 0) > 0;
const peopleFilter = ['>',
  ['+', ['coalesce', ['get', 'raw_residents'], 0], ['coalesce', ['get', 'raw_day_people'], 0]],
  0];

// Height of one hex's column in metres (same rule as the
// expression above), for things placed on top of it.
export function columnHeightOf(hex) {
  if (!hasPeople(hex.props) || typeof hex.score !== 'number') return 0;
  const i = SCORE_CLASSES.findLastIndex((c) => hex.score >= c.from);
  return COLUMNS_3D.heights[Math.max(i, 0)];
}

// In the detail view the hexes become a light tint, so the coloured
// buildings stand out against them.
const fillOpacity = (opacity) => ['interpolate', ['linear'], ['zoom'],
  DETAIL_3D.zoom - 0.7, opacity, DETAIL_3D.zoom, opacity * 0.35];

// The values of every hex (as in feature state), and the colour
// layer shown now, so the glTF buildings can be painted the same.
const values = new Map();
let keyNow = 'score';
let classesNow = SCORE_CLASSES;

/** The colour a hex has on the map now (same rule as colourBy). */
export function hexColour(h3) {
  const v = values.get(h3)?.[keyNow];
  if (typeof v !== 'number') return '#e6e6e6';
  return classesNow.findLast((c) => v >= c.from)?.color ?? classesNow[0].color;
}

// The colour shown now, and the selected hex (drawn dark).
let colourNow = colourBy('score');
let selectedNow = '';
const columnColour = () => [
  'case',
  ['==', ['get', 'h3_index'], selectedNow], '#3A3A3A',
  colourNow,
];

// "Brownfields and vacant land" overlay: hexes where at least 5 %
// is brownfield or vacant land / construction site.
const VACANT_FROM = 0.05;
const vacantShare = ['+',
  ['coalesce', ['get', 'raw_brownfield_share'], 0],
  ['coalesce', ['get', 'raw_vacant_share'], 0]];
let vacantVisible = false; // off by default; kept if toggled before the data loads

// "Public buildings" overlay: hexes where public buildings (schools,
// offices, hospitals, sports halls) cover at least 5 %.
const PUBLIC = 'gi-hexes-public';
const PUBLIC_FROM = 0.05;
const PUBLIC_COLOR = '#2F6FB3'; // same blue as the icon in css/map.css
let publicVisible = false;

// Put our layers under the basemap's first label layer, so street
// and place names stay readable on top of the colours.
function firstLabelLayer(map) {
  return map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
}

/**
 * Add the hexagon source and layers.
 *
 * @param {maplibregl.Map} map
 * @param {GeoJSON.FeatureCollection} geojson
 * @param {(h3: string) => void} onClick - called with the clicked hex id
 */
export function addHexLayer(map, geojson, onClick) {
  const before = firstLabelLayer(map);

  map.addSource(SOURCE, {
    type: 'geojson',
    data: geojson,
    promoteId: 'h3_index', // feature-state is keyed by h3_index
  });

  map.addLayer({
    id: FILL,
    type: 'fill',
    source: SOURCE,
    paint: {
      'fill-color': colourBy('score'),
      'fill-opacity': fillOpacity(HEX_OPACITY),
    },
  }, before);

  map.addLayer({
    id: OUTLINE,
    type: 'line',
    source: SOURCE,
    paint: {
      'line-color': '#ffffff',
      'line-width': RES.outline.width,
      // Small hexagons (r10): no outlines when zoomed out, so the
      // map reads as a smooth surface; they fade in when zooming in.
      'line-opacity': RES.outline.fade
        ? ['interpolate', ['linear'], ['zoom'], RES.outline.fade[0], 0, RES.outline.fade[1], 0.8]
        : 0.8,
    },
  }, before);

  // Brownfields and vacant land: thick dark outline on top of the
  // colours, under the selection outline.
  map.addLayer({
    id: VACANT,
    type: 'line',
    source: SOURCE,
    filter: ['>=', vacantShare, VACANT_FROM],
    layout: { visibility: vacantVisible ? 'visible' : 'none' },
    paint: { 'line-color': '#1F1F1F', 'line-width': 2.5 },
  }, before);

  // Public buildings: blue outline, drawn inset a little so it stays
  // visible where a hex is also outlined as brownfield / vacant.
  map.addLayer({
    id: PUBLIC,
    type: 'line',
    source: SOURCE,
    filter: ['>=', ['coalesce', ['get', 'raw_public_building_share'], 0], PUBLIC_FROM],
    layout: { visibility: publicVisible ? 'visible' : 'none' },
    paint: { 'line-color': PUBLIC_COLOR, 'line-width': 2, 'line-offset': 2 },
  }, before);

  // Thick dark outline around the selected hex.
  map.addLayer({
    id: SELECTED,
    type: 'line',
    source: SOURCE,
    filter: ['==', ['get', 'h3_index'], ''],
    paint: { 'line-color': '#3A3A3A', 'line-width': 2.5 },
  }, before);

  // 3D priority columns, on top of the flat layers.
  map.addLayer({
    id: COLUMNS,
    type: 'fill-extrusion',
    source: SOURCE,
    filter: peopleFilter,
    paint: {
      'fill-extrusion-color': columnColour(),
      // Columns sink into the ground as you zoom in to the detail
      // view, where the 3D buildings take over (map/buildings-gltf.js).
      'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'],
        DETAIL_3D.zoom - 0.7, columnHeight, DETAIL_3D.zoom, 0],
      'fill-extrusion-base': 0,
      // Nearly solid (not linked to the opacity slider): see-through
      // columns show their back walls and become hard to read.
      'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'],
        DETAIL_3D.zoom - 0.7, COLUMNS_3D.opacity, DETAIL_3D.zoom, 0],
      // Darker sides: MapLibre shades the walls by the light
      // direction, so each column reads as a solid.
      'fill-extrusion-vertical-gradient': true,
    },
  }, before);

  // A click on a column must pick that column, not the flat hex
  // behind it on the ground: ask for the topmost feature.
  const clickable = [COLUMNS, FILL];
  map.on('click', (e) => {
    const f = map.queryRenderedFeatures(e.point, { layers: clickable.filter((l) => map.getLayer(l)) })[0];
    const id = f?.properties?.h3_index;
    if (id) onClick(id);
  });
  clickable.forEach((layer) => {
    map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
  });
}

/**
 * Write the current values of every hex into feature state.
 *
 * @param {maplibregl.Map} map
 * @param {Array<{ id: string, score: number, dims: Object }>} hexes
 */
export function updateHexValues(map, hexes) {
  if (!map.getSource(SOURCE)) return;
  for (const h of hexes) {
    const v = {
      score: h.score, he: h.dims.he, v: h.dims.v, gd: h.dims.gd, feas: h.dims.feas,
      lst: h.props.raw_lst_copernicus, // Surface temperature (Landsat), °C
      night: h.props.mu_heatwave_tmin, // Night-time heat (raw 0–1 membership)
      sealing: h.props.raw_sealing,    // Sealed ground, share 0–1
      veg: h.props.raw_vegetation_share, // Green vegetation (NDVI), share 0–1
      reports: h.props.val_perceived_heat, // Residents' heat reports, 0–1 or null (grey)
    };
    values.set(h.id, v);
    map.setFeatureState({ source: SOURCE, id: h.id }, v);
  }
}

/**
 * Colour the map by another value (a `key` from MAP_LAYERS in
 * config.js), with that layer's colour classes when it has its own.
 */
export function setColourKey(map, key, classes) {
  colourNow = colourBy(key, classes);
  keyNow = key;
  classesNow = classes ?? SCORE_CLASSES;
  if (map.getLayer(FILL)) map.setPaintProperty(FILL, 'fill-color', colourNow);
  if (map.getLayer(COLUMNS)) map.setPaintProperty(COLUMNS, 'fill-extrusion-color', columnColour());
}

/** Opacity of the hexagon colours, 0–1. */
export function setHexOpacity(map, opacity) {
  if (map.getLayer(FILL)) map.setPaintProperty(FILL, 'fill-opacity', fillOpacity(opacity));
}

/** Outline one hex (or none with null). */
export function highlightHex(map, h3) {
  if (map.getLayer(SELECTED)) {
    map.setFilter(SELECTED, ['==', ['get', 'h3_index'], h3 ?? '']);
  }
  selectedNow = h3 ?? '';
  if (map.getLayer(COLUMNS)) map.setPaintProperty(COLUMNS, 'fill-extrusion-color', columnColour());
}

/** Show or hide all hexagons (fill, outline, selection and 3D columns). */
export function setHexesVisible(map, visible) {
  [FILL, OUTLINE, SELECTED, COLUMNS].forEach((id) => {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
  });
}

/** Show or hide the "Brownfields and vacant land" overlay. */
export function setVacantVisible(map, visible) {
  vacantVisible = visible;
  if (map.getLayer(VACANT)) map.setLayoutProperty(VACANT, 'visibility', visible ? 'visible' : 'none');
}

/** Show or hide the "Public buildings" overlay. */
export function setPublicVisible(map, visible) {
  publicVisible = visible;
  if (map.getLayer(PUBLIC)) map.setLayoutProperty(PUBLIC, 'visibility', visible ? 'visible' : 'none');
}

/**
 * Optional microzone outlines (dashed dark lines), hidden at start
 * (or as the user set the eye before the file loaded).
 * Added after the hexagons so the outlines are drawn ON TOP of them
 * (still under the basemap's place names).
 */
let boundariesVisible = false;

export function addBoundaryLayer(map, geojson) {
  map.addSource(BOUNDARY_SOURCE, { type: 'geojson', data: geojson });
  map.addLayer({
    id: BOUNDARY_LAYER,
    type: 'line',
    source: BOUNDARY_SOURCE,
    layout: { visibility: boundariesVisible ? 'visible' : 'none' },
    paint: { 'line-color': '#3A3A3A', 'line-width': 1.2, 'line-dasharray': [2, 1.5] },
  }, firstLabelLayer(map));
}

export function setBoundariesVisible(map, visible) {
  boundariesVisible = visible;
  if (map.getLayer(BOUNDARY_LAYER)) {
    map.setLayoutProperty(BOUNDARY_LAYER, 'visibility', visible ? 'visible' : 'none');
  }
}

// The Building layer is switched together with the basemap's own
// footprints, so basemap.js owns it (see map/buildings.js).
export { setBuildingsVisible } from './basemap.js';
