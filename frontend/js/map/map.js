// =============================================================
// map/map.js
// Creates the MapLibre map.
// This file only sets up the base map. Our own buttons are wired
// in controls.js, and our data layers are added in layers.js.
// =============================================================

import { MAP_CONFIG, MAPTILER } from '../config.js';
import { t } from '../ui/i18n.js';

// `maplibregl` is a global variable created by the MapLibre
// <script> tag in index.html. It is loaded before our modules,
// so it is always available here.

/**
 * Create the map inside the given HTML element.
 *
 * @param {string} containerId - id of the element that holds the map
 * @returns {maplibregl.Map} the map instance
 */
export function initMap(containerId) {
  // 1. Create the map with the settings from config.js.
  const map = new maplibregl.Map({
    container: containerId,
    style: MAP_CONFIG.style,
    center: MAP_CONFIG.center,
    zoom: MAP_CONFIG.zoom,
    minZoom: MAP_CONFIG.minZoom,
    maxZoom: MAP_CONFIG.maxZoom,
    maxBounds: MAP_CONFIG.maxBounds,
    pitch: MAP_CONFIG.pitch,
    bearing: MAP_CONFIG.bearing,
    maxPitch: MAP_CONFIG.maxPitch,
    attributionControl: false, // added below in a compact form
  });

  // 2. Rotation and tilt are on: in 3D a tall column can hide a
  //    shorter one behind it, so readers must be able to turn the
  //    view. The compass shows north and resets the view on click.
  //    (Zoom buttons are our own, styled from the design; see
  //    controls.js.)
  map.addControl(
    new maplibregl.NavigationControl({ showZoom: false, visualizePitch: true }),
    'bottom-right'
  );

  // 3. Scale bar. Required on a cartographic map so readers
  //    can judge distances.
  map.addControl(
    new maplibregl.ScaleControl({ maxWidth: 100, unit: 'metric' }),
    'bottom-right'
  );

  // 4. Attribution. The basemap licence requires that the data
  //    sources are credited. "compact" folds it into an (i) button.
  map.addControl(
    new maplibregl.AttributionControl({
      compact: true,
      // Credit for the search results (Mapy.com terms of use).
      // (set once, in the language the page opened in)
      customAttribution: `${t('attribution.search')} © <a href="https://mapy.com" target="_blank" rel="noopener">Mapy.com</a>`,
    }),
    'bottom-right'
  );

  // MapLibre opens the compact attribution at start. Fold it back
  // into the (i) button once the map loads, so it doesn't cover
  // the map; users can click (i) to read it.
  map.once('load', () => {
    map.getContainer()
      .querySelector('.maplibregl-ctrl-attrib')
      ?.classList.remove('maplibregl-compact-show');
  });

  // 5. MapTiler 3D terrain and hillshade (only with a MapTiler key).
  if (MAPTILER.key) map.once('load', () => addTerrain(map));

  return map;
}

/**
 * MapTiler Terrain-RGB as a "raster-dem" source, used twice:
 *   - terrain: the map surface (hexes, roads, labels) is draped on it
 *   - hillshade: a soft grey relief shading, so the hills read even
 *     when the map is seen from straight above
 */
function addTerrain(map) {
  map.addSource('maptiler-dem', { type: 'raster-dem', url: MAPTILER.terrain });
  map.setTerrain({ source: 'maptiler-dem', exaggeration: MAPTILER.terrainExaggeration });

  // Under the basemap labels, and under our hexes (added later,
  // also just under the first label layer).
  const firstLabel = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  map.addLayer({
    id: 'maptiler-hillshade',
    type: 'hillshade',
    source: 'maptiler-dem',
    paint: {
      'hillshade-exaggeration': 0.25,          // subtle: it is context, not data
      'hillshade-shadow-color': '#6b6b6b',     // neutral grey, no hue that
      'hillshade-highlight-color': '#ffffff',  // could be mistaken for data
    },
  }, firstLabel);
}

/**
 * Wait until the map style has fully loaded.
 * Layers and sources can only be added after this point.
 *
 * @param {maplibregl.Map} map
 * @returns {Promise<void>} resolves when the map is ready,
 *   rejects if the basemap fails to load
 */
export function whenMapLoaded(map) {
  return new Promise((resolve, reject) => {
    // Already loaded (e.g. called a second time): continue at once.
    if (map.loaded()) {
      resolve();
      return;
    }

    map.once('load', () => resolve());

    // An error before 'load' usually means the basemap style
    // could not be fetched (no internet, wrong URL).
    map.once('error', (event) => {
      if (!map.loaded()) reject(event.error);
    });
  });
}
