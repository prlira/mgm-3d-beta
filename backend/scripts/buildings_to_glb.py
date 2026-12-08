"""Turn the building footprints into one 3D glTF model (.glb) for the map.

Each footprint is extruded to its height and grouped by the H3 hexagon (r10)
its centre falls in: one glTF node per hexagon, named by its h3_index. The
website shows the nodes around a clicked hexagon and paints each node in that
hexagon's score colour.

Height: OSM `levels` x 3.2 m + 1 m roof where known (~56 % of buildings),
otherwise a typical height for the building type.

Coordinates: metres around ORIGIN in Web Mercator scale (x east, y up,
z south), so the map can place the model with one transform.

    uv run --with h3 --with mapbox-earcut python scripts/buildings_to_glb.py
"""

import json
import math
import struct
import sys
from pathlib import Path

import h3
import mapbox_earcut as earcut
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SHAPES = ROOT / "frontend/data/olomouc_buildings.geojson"        # WGS84 outlines
ATTRS = ROOT / "frontend/data/buildings_with_class.geojson"      # same order, has levels
HEXES = ROOT / "frontend/data/olomouc_gi_h3_r10.geojson"
OUTPUT = ROOT / "frontend/assets/models/olomouc_buildings.glb"
ORIGIN = (17.2509, 49.5938)  # = MAP_CONFIG.center in js/config.js
EARTH_CIRCUMFERENCE = 2 * math.pi * 6371008.8  # as MapLibre

TYPE_HEIGHT = {  # metres, when levels are unknown
    "garage": 3, "garages": 3, "shed": 3, "roof": 4, "greenhouse": 3, "barn": 6,
    "cabin": 4, "allotment_house": 4, "outbuilding": 4, "service": 4,
    "house": 7, "detached": 7, "semidetached_house": 7, "residential": 10,
    "apartments": 15, "civic": 12, "school": 12, "kindergarten": 6, "university": 15,
    "hospital": 15, "commercial": 9, "retail": 7, "industrial": 9, "warehouse": 9,
    "church": 20, "chapel": 8,
}
DEFAULT_HEIGHT = 8


def merc(lng, lat):
    x = (180 + lng) / 360
    y = (180 - math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))) / 360
    return x, y


def height_of(p):
    try:
        levels = float(str(p.get("levels")).split(";")[0])
        if 0 < levels <= 40:
            return levels * 3.2 + 1
    except (TypeError, ValueError):
        pass
    return TYPE_HEIGHT.get(p.get("building"), DEFAULT_HEIGHT)


def main(output: Path = OUTPUT) -> None:
    shapes = json.loads(SHAPES.read_text(encoding="utf-8"))["features"]
    attrs = json.loads(ATTRS.read_text(encoding="utf-8"))["features"]
    hexes = {f["properties"]["h3_index"] for f in json.loads(HEXES.read_text())["features"]}

    ox, oy = merc(*ORIGIN)
    unit = EARTH_CIRCUMFERENCE * math.cos(math.radians(ORIGIN[1]))  # metres per mercator unit at origin

    groups: dict[str, tuple[list, list]] = {}
    for shape, attr in zip(shapes, attrs, strict=True):
        geom = shape["geometry"]
        polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
        h = height_of(attr["properties"])
        for rings in polys:
            outer = rings[0]
            lng = sum(p[0] for p in outer[:-1]) / (len(outer) - 1)
            lat = sum(p[1] for p in outer[:-1]) / (len(outer) - 1)
            cell = h3.latlng_to_cell(lat, lng, 10)
            if cell not in hexes:
                continue
            pos, idx = groups.setdefault(cell, ([], []))
            # rings in local metres (x east, z south)
            rings_xy = []
            for ring in rings:
                pts = [((merc(*p)[0] - ox) * unit, (merc(*p)[1] - oy) * unit) for p in ring[:-1]]
                rings_xy.append(pts)
            flat = np.array([p for r in rings_xy for p in r], dtype=np.float64)
            ends = np.cumsum([len(r) for r in rings_xy]).astype(np.uint32)
            roof = earcut.triangulate_float64(flat, ends)
            base = len(pos) // 3
            n = len(flat)
            for x, z in flat:          # bottom ring
                pos += [x, 0.0, z]
            for x, z in flat:          # top ring
                pos += [x, h, z]
            idx += [base + n + int(i) for i in roof]  # roof
            start = 0
            for end in ends:           # walls, one quad per edge
                for i in range(start, end):
                    j = i + 1 if i + 1 < end else start
                    a, b, c, d = base + i, base + j, base + n + j, base + n + i
                    idx += [a, b, c, a, c, d]
                start = int(end)

    buf = b""
    views, accessors, meshes, nodes = [], [], [], []
    for cell, (pos, idx) in sorted(groups.items()):
        p = np.array(pos, dtype=np.float32).reshape(-1, 3)
        i = np.array(idx, dtype=np.uint16 if len(p) < 65536 else np.uint32)
        for data, target, acc in (
            (p.tobytes(), 34962, {"componentType": 5126, "count": len(p), "type": "VEC3",
                                  "min": p.min(0).tolist(), "max": p.max(0).tolist()}),
            (i.tobytes(), 34963, {"componentType": 5123 if i.dtype == np.uint16 else 5125,
                                  "count": len(i), "type": "SCALAR"}),
        ):
            buf += b"\0" * (-len(buf) % 4)
            views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(data), "target": target})
            accessors.append({"bufferView": len(views) - 1, **acc})
            buf += data
        meshes.append({"primitives": [{"attributes": {"POSITION": len(accessors) - 2},
                                       "indices": len(accessors) - 1, "material": 0}]})
        nodes.append({"name": cell, "mesh": len(meshes) - 1})

    gltf = {
        "asset": {"version": "2.0", "generator": "buildings_to_glb.py (More Green, Moravia)",
                  "extras": {"origin": list(ORIGIN), "units": "metres, x east, y up, z south"}},
        "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes, "meshes": meshes,
        "materials": [{"pbrMetallicRoughness": {"baseColorFactor": [0.8, 0.8, 0.8, 1],
                                                "metallicFactor": 0, "roughnessFactor": 1},
                       "doubleSided": True}],
        "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(buf)}],
    }
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    buf += b"\0" * (-len(buf) % 4)
    out = struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(buf))
    out += struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(buf), 0x004E4942) + buf
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(out)
    print(f"{output}: {len(nodes)} hexagons, {len(out) / 1e6:.1f} MB")


if __name__ == "__main__":
    main(*(Path(a) for a in sys.argv[1:2]))
