import * as THREE from '/vendor/three.module.min.js';

const NAMES = ['position', 'normal', 'uv'];
const SIZES = { position: 3, normal: 3, uv: 2 };

// One geometry out of many placed meshes. `toLocal` turns world coordinates into those of the new parent.
function join(meshes, toLocal) {
  let vertices = 0, indices = 0;
  for (const { geometry: g } of meshes) {
    vertices += g.attributes.position.count;
    indices += g.index ? g.index.count : g.attributes.position.count;
  }
  const out = Object.fromEntries(NAMES.map((n) => [n, new Float32Array(vertices * SIZES[n])]));
  const index = new (vertices > 65535 ? Uint32Array : Uint16Array)(indices);
  const matrix = new THREE.Matrix4(), normal = new THREE.Matrix3(), v = new THREE.Vector3();
  let at = 0, ia = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry, n = g.attributes.position.count;
    matrix.multiplyMatrices(toLocal, mesh.matrixWorld);
    normal.getNormalMatrix(matrix);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(matrix).toArray(out.position, (at + i) * 3);
      v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(normal).normalize().toArray(out.normal, (at + i) * 3);
    }
    if (g.attributes.uv) for (let i = 0; i < n; i++) {
      out.uv[(at + i) * 2] = g.attributes.uv.getX(i);
      out.uv[(at + i) * 2 + 1] = g.attributes.uv.getY(i);
    }
    const count = g.index ? g.index.count : n;
    for (let i = 0; i < count; i++) index[ia + i] = at + (g.index ? g.index.getX(i) : i);
    at += n;
    ia += count;
  }
  const geo = new THREE.BufferGeometry();
  for (const n of NAMES) geo.setAttribute(n, new THREE.BufferAttribute(out[n], SIZES[n]));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return geo;
}

const mergeable = (o) => o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && o.geometry.attributes.normal
  && !o.geometry.attributes.color && !o.children.length && o.matrixWorld.determinant() > 0;

/*
 * Joins still meshes with the same material, so that a room takes tens of draw calls instead of hundreds.
 * Meshes far from each other stay apart (`cellOf`), otherwise the whole hall would be drawn for any corner of it.
 * `live` objects are left alone, `anchors` keep their own meshes, and `only` are groups shown in one style of the hall.
 */
export function bake(root, { live = [], anchors = [], only = {}, cellOf = () => 0 } = {}) {
  root.updateMatrixWorld(true);
  const skip = new Set(live), keep = new Set([root, ...anchors]);
  const styleOf = new Map(Object.entries(only).flatMap(([style, list]) => list.map((o) => [o, style])));
  const parts = new Map();
  const ids = new Map();
  const center = new THREE.Vector3();
  const id = (o) => ids.get(o) ?? (ids.set(o, ids.size), ids.size - 1);
  (function walk(o, anchor, style) {
    if (skip.has(o)) return;
    if (keep.has(o)) { anchor = o; style = ''; }
    style = styleOf.get(o) || style;
    if (mergeable(o)) {
      const key = [id(anchor), style, anchor === root ? cellOf(center.setFromMatrixPosition(o.matrixWorld)) : 0, id(o.material), o.castShadow, o.receiveShadow, o.renderOrder].join();
      if (!parts.has(key)) parts.set(key, { anchor, style, meshes: [] });
      parts.get(key).meshes.push(o);
    }
    for (const c of o.children) walk(c, anchor, style);
  })(root, root, '');
  for (const { anchor, style, meshes } of parts.values()) {
    if (meshes.length < 2) continue;
    const [first] = meshes;
    const mesh = new THREE.Mesh(join(meshes, anchor.matrixWorld.clone().invert()), first.material);
    Object.assign(mesh, { castShadow: first.castShadow, receiveShadow: first.receiveShadow, renderOrder: first.renderOrder, matrixAutoUpdate: false });
    for (const m of meshes) m.removeFromParent();
    anchor.add(mesh);
    if (style) {
      mesh.visible = only[style].some((o) => o.visible);
      only[style].push(mesh);
    }
  }
  root.updateMatrixWorld(true);
  return root;
}
