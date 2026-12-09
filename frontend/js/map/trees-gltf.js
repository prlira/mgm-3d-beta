// =============================================================
// map/trees-gltf.js
// "Existing tree cover": a glTF tree on every hexagon where trees
// already cover at least TREES_3D.minTreeCover % of the ground
// (Copernicus Tree Cover Density). It marks the green the city
// already has, next to the need shown by the colours. It has its
// own row and eye in the Map layers panel.
//
// One model (assets/models/tree.glb, made for this app, metres,
// Y up) is drawn a few hundred times with three.js instancing, inside a
// MapLibre "custom" layer that shares the map's camera.
// =============================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DETAIL_3D, TREES_3D } from '../config.js';
import { hasPeople } from './layers.js';

const ID = 'existing-trees';

let visible = true;  // the eye in the Map layers panel
let spots = [];      // [{ lngLat, x, z, hasColumn, ground }]
let meshes = [];     // one InstancedMesh per part of the model (trunk, crown)
let mapRef = null;

// Same placement as the buildings model: metres around DETAIL_3D.origin.
const origin = maplibregl.MercatorCoordinate.fromLngLat(DETAIL_3D.origin, 0);
const metre = origin.meterInMercatorCoordinateUnits();
const placeModel = new THREE.Matrix4()
  .makeTranslation(origin.x, origin.y, origin.z)
  .scale(new THREE.Vector3(metre, -metre, metre))   // x east, y up, z south
  .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));

// Tree size: real size (~32 m) close up, drawn larger when zoomed
// out so it still reads as a symbol (×1.6 per zoom level, max ×3).
function sizeAt(zoom) {
  return Math.min(3, Math.max(1, 1.6 ** (DETAIL_3D.zoom + 1 - zoom)));
}

// Write one matrix per tree. In the overview: only the centre tree,
// and none on hexes with a priority column (it would stand inside it).
function placeTrees() {
  if (!meshes.length || !mapRef) return;
  const zoom = mapRef.getZoom();
  const detail = zoom >= DETAIL_3D.zoom - 0.7;
  const s = sizeAt(zoom);
  const m = new THREE.Matrix4();
  spots.forEach((t, i) => {
    t.ground = mapRef.queryTerrainElevation?.(t.lngLat) || 0;
    const show = detail || (t.primary && !t.hasColumn);
    m.makeTranslation(t.x, t.ground, t.z).scale(new THREE.Vector3(s, s, s).multiplyScalar(show ? 1 : 0));
    meshes.forEach((mesh) => mesh.setMatrixAt(i, m));
  });
  meshes.forEach((mesh) => { mesh.instanceMatrix.needsUpdate = true; });
  mapRef.triggerRepaint();
}

/** Add the tree layer (call once, after the hexagon layers). */
export function addTreeLayer(map, hexes) {
  mapRef = map;
  // Close up, each hexagon gets a small grove: one tree per ~15 %
  // of tree cover (2–6), spread around its centre in a fixed pattern.
  // Zoomed out only the centre tree is drawn, as a symbol.
  spots = hexes
    .filter((h) => (h.props.raw_tree_cover ?? 0) >= TREES_3D.minTreeCover)
    .flatMap((h) => {
      const c = maplibregl.MercatorCoordinate.fromLngLat(h.center);
      const x = (c.x - origin.x) / metre;
      const z = (c.y - origin.y) / metre;
      const n = Math.min(6, Math.max(2, Math.round(h.props.raw_tree_cover / 15)));
      return Array.from({ length: n }, (_, i) => {
        const angle = i * 2.4; // golden angle: an even, natural-looking spread
        const r = i === 0 ? 0 : 12 + 6 * i;
        const tx = x + r * Math.cos(angle);
        const tz = z + r * Math.sin(angle);
        return {
          lngLat: new maplibregl.MercatorCoordinate(origin.x + tx * metre, origin.y + tz * metre).toLngLat(),
          x: tx,
          z: tz,
          primary: i === 0,
          hasColumn: hasPeople(h.props),
        };
      });
    });

  map.addLayer({
    id: ID,
    type: 'custom',
    renderingMode: '3d', // shares the depth buffer with columns and buildings

    onAdd(map, gl) {
      this.camera = new THREE.Camera();
      this.scene = new THREE.Scene();
      this.scene.add(new THREE.AmbientLight(0xffffff, 1.6));
      const sun = new THREE.DirectionalLight(0xffffff, 1.6);
      sun.position.set(-1, 2, -1.2);
      this.scene.add(sun);

      new GLTFLoader().load(TREES_3D.model, (gltf) => {
        gltf.scene.traverse((node) => {
          if (!node.isMesh) return;
          const mesh = new THREE.InstancedMesh(node.geometry, node.material, spots.length);
          mesh.frustumCulled = false; // instances are spread over the whole city
          meshes.push(mesh);
          this.scene.add(mesh);
        });
        placeTrees();
      }, undefined, (err) => console.warn('Tree model not loaded:', err));

      this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
      this.renderer.autoClear = false;
    },

    render(gl, matrix) {
      if (!meshes.length || !visible) return;
      this.camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix).multiply(placeModel);
      this.renderer.resetState();
      this.renderer.render(this.scene, this.camera);
    },
  });

  // Re-size and re-seat the trees after each move (zoom changes their
  // size; terrain tiles may have loaded).
  map.on('moveend', placeTrees);
  map.on('zoom', () => { if (meshes.length) placeTrees(); });
}

/** Show or hide the trees (the eye in the Map layers panel). */
export function setTreesVisible(map, on) {
  visible = on;
  map.triggerRepaint();
}
