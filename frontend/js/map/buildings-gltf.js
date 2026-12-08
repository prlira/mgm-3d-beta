// =============================================================
// map/buildings-gltf.js
// Detail view: the buildings in 3D, each painted in the colour its
// hexagon has on the map right now (the score, or whatever layer is
// picked in the panel). Shown from DETAIL_3D.zoom on, where the
// priority columns have sunk into the ground.
//
// The buildings are ONE glTF model (assets/models/olomouc_buildings.glb,
// made by backend/scripts/buildings_to_glb.py from our footprints and
// OSM levels). It has one node per H3 hexagon, named by h3_index, so
// one hexagon's buildings can be shown, hidden and coloured together.
//
// MapLibre has no glTF layer, so three.js draws the model in a
// "custom" layer, with the map's camera.
// =============================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DETAIL_3D } from '../config.js';
import { hexColour } from './layers.js';

const ID = 'buildings-3d';

let model = null;    // the loaded glTF scene
let loading = null;  // promise while it downloads (~8 MB, once)

// Where the model's (0, 0, 0) is on the map, and its scale.
const origin = maplibregl.MercatorCoordinate.fromLngLat(DETAIL_3D.origin, 0);
const metre = origin.meterInMercatorCoordinateUnits();
const placeModel = new THREE.Matrix4()
  .makeTranslation(origin.x, origin.y, origin.z)
  .scale(new THREE.Vector3(metre, -metre, metre))   // model: x east, y up, z south
  .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));

const inDetail = (map) => map.getZoom() >= DETAIL_3D.zoom;

// Model metres → [lng, lat]
function toLngLat(x, z) {
  return new maplibregl.MercatorCoordinate(origin.x + x * metre, origin.y + z * metre).toLngLat();
}

function load(map, layer) {
  loading ??= new GLTFLoader().loadAsync(DETAIL_3D.model).then((gltf) => {
    model = gltf.scene;
    model.traverse((node) => {
      if (!node.isMesh) return;
      // Own material per hexagon, so it can take its hexagon's colour.
      // flatShading: walls and roofs get crisp light without normals in the file.
      node.material = new THREE.MeshLambertMaterial({ flatShading: true, side: THREE.DoubleSide });
      node.geometry.computeBoundingBox();
      const c = node.geometry.boundingBox.getCenter(new THREE.Vector3());
      node.userData.lngLat = toLngLat(c.x, c.z);
      node.userData.centre = c;
      node.visible = false;
    });
    layer.scene.add(model);
    showNearby(map);
  }).catch((err) => console.warn('3D buildings not loaded:', err));
  return loading;
}

// Show only the hexagons near the map centre (fast), each standing on
// the terrain (when MapTiler terrain is on).
function showNearby(map) {
  if (!model) return;
  const c = maplibregl.MercatorCoordinate.fromLngLat(map.getCenter());
  const cx = (c.x - origin.x) / metre;
  const cz = (c.y - origin.y) / metre;
  model.traverse((node) => {
    if (!node.isMesh) return;
    const d = Math.hypot(node.userData.centre.x - cx, node.userData.centre.z - cz);
    node.visible = d < DETAIL_3D.radius;
    if (node.visible) node.position.y = map.queryTerrainElevation?.(node.userData.lngLat) || 0;
  });
  map.triggerRepaint();
}

/** Add the 3D buildings layer (call once, after the hexagon layers). */
export function addBuildingsLayer(map) {
  const layer = {
    id: ID,
    type: 'custom',
    renderingMode: '3d',

    onAdd(map, gl) {
      this.camera = new THREE.Camera();
      this.scene = new THREE.Scene();
      // Light from the north-west, as on paper maps and in MapLibre's
      // own extrusions, so walls facing south-east are darker.
      this.scene.add(new THREE.AmbientLight(0xffffff, 1.9));
      const sun = new THREE.DirectionalLight(0xffffff, 1.4);
      sun.position.set(-1, 2, -1.2);
      this.scene.add(sun);
      this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
      this.renderer.autoClear = false;
    },

    render(gl, matrix) {
      if (!model || !inDetail(map)) return;
      // Paint each visible hexagon's buildings in its current map
      // colour. Checked every frame, so presets, sliders and the
      // Map layers panel are followed with no extra wiring.
      model.traverse((node) => {
        if (!node.isMesh || !node.visible) return;
        const colour = hexColour(node.name);
        if (node.userData.colour !== colour) {
          node.material.color.set(colour);
          node.userData.colour = colour;
        }
      });
      this.camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix).multiply(placeModel);
      this.renderer.resetState();
      this.renderer.render(this.scene, this.camera);
    },
  };
  map.addLayer(layer);

  // Load the model the first time someone zooms in (most visitors
  // who stay on the overview never download it).
  const update = () => {
    if (!inDetail(map)) return;
    if (!model) load(map, layer);
    else showNearby(map);
  };
  map.on('moveend', update);
  update();
}
