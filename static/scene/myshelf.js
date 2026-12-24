import * as THREE from '/vendor/three.module.min.js';
import { GEO, add, blob, cast, mat, restyle } from './kit.js';
import { MY_SHELF } from './layout.js';

const COLS = 7, ROWS = 3, W = MY_SHELF.w, H = 1.75, D = MY_SHELF.d;
const CELL = (W - 0.2) / COLS, STEP = 0.52;
export const MY_SHELF_BOOKS = COLS * ROWS;

function plaque(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#e8c27a';
  g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#3a2412';
  g.font = '600 38px Literata, Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 34, 490);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The reader's own bookcase: finished books face out. Only its owner sees it filled.
export function buildMyShelf(scene, refs, onChange) {
  const unit = new THREE.Group();
  unit.position.set(MY_SHELF.x, 0, MY_SHELF.z);
  scene.add(unit);
  const wood = restyle(refs.look, new THREE.MeshStandardMaterial({ color: 0x7a4a2c, roughness: 0.45 }), { color: 0xe9e3d9 });
  const back = restyle(refs.look, new THREE.MeshStandardMaterial({ color: 0x4a2c1a, roughness: 0.7 }), { color: 0xcfc8bb });
  add(unit, GEO.box, back, [0, H / 2, -D / 2 + 0.02], [W, H, 0.04]);
  for (const s of [-1, 1]) add(unit, GEO.box, wood, [s * (W / 2 - 0.04), H / 2, 0], [0.08, H, D]);
  for (let i = 0; i <= ROWS; i++) add(unit, GEO.box, wood, [0, 0.1 + i * STEP, 0], [W - 0.06, 0.045, D]);
  const sign = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  add(unit, GEO.box, wood, [0, H, 0.02], [W + 0.1, 0.07, D + 0.08]);
  add(unit, GEO.plane, sign, [0, H - 0.055, D / 2 + 0.012], [1.1, 0.12, 1]);
  blob(unit, W + 0.5, D + 0.5);
  cast(unit);
  const shelf = new THREE.Group();
  unit.add(shelf);
  const pages = mat(0xf3ead6);
  let version = 0, last = '';

  function clear() {
    for (const o of [...shelf.children]) {
      shelf.remove(o);
      if (o.userData.own) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    }
  }

  return {
    group: unit,
    fill(title, urls) {
      const key = title + urls.join();
      if (key === last) return;
      last = key;
      const mine = ++version;
      sign.map?.dispose();
      sign.map = plaque(title);
      sign.needsUpdate = true;
      clear();
      urls.slice(0, MY_SHELF_BOOKS).forEach((url, i) => {
        const img = new Image();
        img.onload = () => {
          if (mine !== version) return;
          const c = document.createElement('canvas');
          const ratio = Math.min(1.7, Math.max(1.1, img.height / img.width));
          c.width = 128;
          c.height = Math.round(128 * ratio);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          const map = new THREE.CanvasTexture(c);
          map.colorSpace = THREE.SRGBColorSpace;
          const w = CELL * 0.82, h = Math.min(STEP - 0.09, w * ratio);
          const x = (i % COLS - (COLS - 1) / 2) * CELL, y = 0.125 + (ROWS - 1 - Math.floor(i / COLS)) * STEP + h / 2;
          add(shelf, GEO.box, pages, [x, y, 0.03], [w, h, 0.045], [-0.08, 0, 0]);
          const face = add(shelf, GEO.plane, new THREE.MeshStandardMaterial({ map, roughness: 0.6 }), [x, y, 0.056], [w, h, 1], [-0.08, 0, 0]);
          face.userData.own = true;
          onChange();
        };
        img.src = url;
      });
      onChange();
    },
  };
}
