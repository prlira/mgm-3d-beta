// =============================================================
// map/trees-gltf.js
// A glTF tree on top of the 5 highest-priority columns: a 3D
// pictogram that says "start planting here". It moves when the
// sliders change the ranking.
//
// MapLibre has no built-in glTF layer, so this is a "custom" layer
// that lets three.js draw into the map's own WebGL canvas, with
// the map's camera (the pattern from the MapLibre "3D model"
// examples). The model is assets/models/tree.glb (made for this
// app, metres, Y up).
// =============================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { columnHeightOf, hasPeople } from './layers.js';
import { DETAIL_3D } from '../config.js';

const ID = 'priority-trees';
const MODEL_URL = 'assets/models/tree.glb';
const HOW_MANY = 5;  // same as the top of the ranking list
const SIZE = 3;      // the model is ~32 m; ×3 ≈ 100 m: a symbol, not to scale

let spots = []; // [{ lngLat: [lng, lat], height: metres }]

/** Add the tree layer (call once, after the hexagon layers). */
export function addTreeLayer(map) {
  map.addLayer({
    id: ID,
    type: 'custom',
    renderingMode: '3d', // shares the depth buffer: columns can hide trees

    onAdd(map, gl) {
      this.map = map;
      this.camera = new THREE.Camera();
      this.scene = new THREE.Scene();
      // Soft light from the north-west, like the map's own extrusions.
      this.scene.add(new THREE.AmbientLight(0xffffff, 1.6));
      const sun = new THREE.DirectionalLight(0xffffff, 1.6);
      sun.position.set(-1, 2, -1);
      this.scene.add(sun);

      new GLTFLoader().load(MODEL_URL, (gltf) => {
        this.model = gltf.scene;
        this.scene.add(this.model);
        map.triggerRepaint();
      }, undefined, (err) => console.warn('Tree model not loaded:', err));

      this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
      this.renderer.autoClear = false;
    },

    render(gl, matrix) {
      // Only on the overview: in the detail view the columns are gone.
      if (!this.model || this.map.getZoom() >= DETAIL_3D.zoom - 0.7) return;
      const projection = new THREE.Matrix4().fromArray(matrix);
      for (const s of spots) {
        // Stand on top of the column, which stands on the terrain.
        const ground = this.map.queryTerrainElevation(s.lngLat) || 0;
        const at = maplibregl.MercatorCoordinate.fromLngLat(s.lngLat, ground + s.height);
        const scale = at.meterInMercatorCoordinateUnits() * SIZE;
        const place = new THREE.Matrix4()
          .makeTranslation(at.x, at.y, at.z)
          .scale(new THREE.Vector3(scale, -scale, scale))
          .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)); // glTF Y-up → map Z-up
        this.camera.projectionMatrix = projection.clone().multiply(place);
        this.renderer.resetState();
        this.renderer.render(this.scene, this.camera);
      }
    },
  });
}

/** Move the trees to the current top 5 (call after every rescore). */
export function updateTrees(map, hexes) {
  spots = hexes
    .filter((h) => typeof h.score === 'number' && hasPeople(h.props))
    .sort((a, b) => b.score - a.score)
    .slice(0, HOW_MANY)
    .map((h) => ({ lngLat: h.center, height: columnHeightOf(h) }));
  if (map.getLayer(ID)) map.triggerRepaint();
}
