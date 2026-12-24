// World units are metres. Only the crossing shot uses simulation coordinates.
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const steel = 0x273746,
  rubber = 0x151e26,
  paint = 0xffae29,
  trim = 0xff671b;
const half = Math.PI / 2;
function texture(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function mesh(g, m, x, y, z, parent) {
  const obj = new T.Mesh(g, m);
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
function plane(parent, map, x, y, z, w, h, alpha = 1) {
  const obj = mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, opacity: alpha, depthWrite: false }),
    x,
    y,
    z,
    parent,
  );
  obj.rotation.x = -half;
  return obj;
}
function decal(parent, text, x, y, z, w, h, fg, bg) {
  const map = texture(512, 160, (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 160);
    c.textAlign = "center";
    c.fillStyle = fg;
    c.font = "900 125px sans-serif";
    c.fillText(text, 256, 127, 480);
  });
  return plane(parent, map, x, y, z, w, h);
}
function shadow(parent, x, z, w, h, strength) {
  const map = texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, "#000");
    g.addColorStop(0.5, "#000b");
    g.addColorStop(1, "#0000");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  return plane(parent, map, x, 0.008, z, w, h, strength);
}
// Batch static geometry by shading model, including the small labels on the crates.
function builder(group) {
  const batches = [[], [], []];
  function add(g, x, y, z, color, kind = 0, rx = 0, ry = 0, rz = 0) {
    let b = g.index ? g.toNonIndexed() : g;
    b.rotateX(rx);
    b.rotateY(ry);
    b.rotateZ(rz);
    b.translate(x, y, z);
    const rgb = new T.Color(color),
      a = new Float32Array(3 * b.attributes.position.count);
    for (let i = 0; i < a.length; i += 3) rgb.toArray(a, i);
    b.setAttribute("color", new T.BufferAttribute(a, 3));
    batches[kind].push(b);
  }
  function box(x, y, z, w, h, d, c, r = 0, k = 0, angle = 0) {
    add(r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), x, y, z, c, k, 0, 0, angle);
  }
  function cyl(x, y, z, r, h, c, k = 0, rx = 0) {
    add(new T.CylinderGeometry(r, r, h, 32), x, y, z, c, k, rx);
  }
  function finish() {
    const opts = { vertexColors: true };
    const mats = [
      new T.MeshLambertMaterial(opts),
      new T.MeshPhongMaterial({ ...opts, specular: 0x606878, shininess: 36 }),
      new T.MeshBasicMaterial(opts),
    ];
    batches.forEach((items, i) => {
      if (items.length) mesh(mergeGeometries(items), mats[i], 0, 0, 0, group);
    });
    return group;
  }
  return { box, cyl, finish };
}

export function robot(id) {
  const g = new T.Group(),
    { box, cyl, finish } = builder(g);
  shadow(g, 0, 0, 1.48, 1.16, 0.91);
  shadow(g, 0, 0, 1.15, 0.89, 0.98);
  for (const sign of [-1, 1]) {
    cyl(0, 0.115, sign * 0.305, 0.115, 0.075, rubber, 0, half);
    cyl(0, 0.115, sign * 0.347, 0.075, 0.012, steel, 1, half);
    cyl(0, 0.115, sign * 0.356, 0.035, 0.012, 0x91a0aa, 1, half);
    for (const k of [-1, 1]) cyl(k * 0.255, 0.065, sign * 0.19, 0.065, 0.052, rubber, 0, half);
  }
  box(0, 0.162, 0, 0.79, 0.162, 0.63, rubber, 0.065, 1);
  box(0, 0.239, 0, 0.81, 0.112, 0.65, 0x3d474e, 0.045, 1);
  box(0, 0.352, 0, 0.804, 0.198, 0.65, paint, 0.054, 1);
  box(0, 0.45, 0, 0.744, 0.048, 0.596, steel, 0.023, 1);
  box(0, 0.483, 0, 0.676, 0.028, 0.549, 0x849099, 0.013, 1);
  for (let j = -3; j <= 3; j++) box(j * 0.084, 0.502, 0, 0.054, 0.014, 0.488, rubber, 0.006);
  for (const s of [-1, 1]) {
    box(0.39 * s, 0.272, 0, 0.036, 0.116, 0.385, rubber, 0.017);
    for (let k = -1; k <= 1; k += 2) {
      box(0.411 * s, 0.296, k * 0.092, 0.008, 0.022, 0.135, s === 1 ? 0xe7ffff : 0xff5039, 0, 2);
      cyl(0.288 * s, 0.48, k * 0.222, 0.022, 0.018, 0xd1d7d7, 1);
    }
    box(0.073, 0.345, s * 0.326, 0.403, 0.074, 0.017, rubber, 0.008);
    box(0.092, 0.349, s * 0.337, 0.322, 0.018, 0.008, id === 2 ? 0xf5ffff : 0x4ef9f1, 0, 2);
    for (let i = 0; i < 6; i++) box(-0.285 + i * 0.021, 0.354, s * 0.324, 0.009, 0.065, 0.009, steel);
  }
  cyl(0.282, 0.51, 0, 0.077, 0.062, rubber, 1);
  cyl(0.282, 0.548, 0, 0.072, 0.021, 0x56fff7, 2);
  cyl(0.282, 0.565, 0, 0.073, 0.014, rubber);
  cyl(-0.281, 0.521, 0.161, 0.031, 0.037, 0xe83120, 1);
  decal(g, "A–0" + id, 0, 0.514, 0, 0.335, 0.126, "#edf1f2", "#15232b");
  decal(g, "0" + id, -0.22, 0.352, 0.332, 0.17, 0.077, "#181e23", "#ffad25").rotation.x = 0;
  return finish();
}

function rack(n) {
  const g = new T.Group(),
    { box, finish } = builder(g);
  const blue = 0x29547b;
  for (let i = 0; i <= n; i++) {
    const x = 2 * i - n;
    for (const z of [-0.47, 0.47]) {
      box(x, 2.06, z, 0.083, 4.12, 0.08, blue);
      box(x, 0.19, z, 0.135, 0.38, 0.137, paint);
      box(x, 0.04, z, 0.19, 0.07, 0.19, steel);
      for (let j = 1; j < 5; j++) box(x, j * 0.8, z + 0.044, 0.045, 0.07, 0.015, steel);
    }
  }
  for (let i = 0; i < n; i++) {
    const x = 2 * i - n + 1;
    for (let j = 0; j < 4; j++) {
      const y = 0.19 + 0.99 * j;
      box(x, y, 0, 1.94, 0.048, 0.87, steel);
      for (const z of [-0.475, 0.475]) {
        box(x, y, z, 1.93, 0.1, 0.075, trim);
        box(x - 0.64, y, z + Math.sign(z) * 0.041, 0.21, 0.061, 0.008, 0xf8edde);
      }
      if ((i * 2 + j * 3) % 11 === 3) continue;
      for (let k = 0; k < 3; k++) {
        const px = x + (k - 1) * 0.618,
          h = 0.44 + ((i * 7 + k * 13 + j * 31) % 5) * 0.08;
        const c = [0xc68955, 0xe4b67c, 0x9a704c, 0xbf8c65, 0xe6d6ae][(j * 3 + k + i) % 5];
        box(px, y + 0.082, 0, 0.605, 0.09, 0.84, 0x98704c);
        box(px, y + 0.127 + h / 2, 0, 0.584, h, 0.79, c);
        box(px, y + 0.13 + h / 2, 0, 0.046, h + 0.01, 0.795, 0xb08963);
        for (const side of [-1, 1]) {
          box(px + 0.145, y + 0.23, side * 0.398, 0.157, 0.13, 0.007, 0xf0e9d3);
          box(px + 0.143, y + 0.25, side * 0.404, 0.095, 0.015, 0.005, 0x222830);
        }
      }
    }
    shadow(g, x, 0, 5.6, 2.6, 0.7);
  }
  return finish();
}
function floorMap() {
  return texture(2048, 2048, (c, w, h) => {
    const buf = c.createImageData(w, h);
    let seed = 4789;
    for (let i = 0; i < w * h; i++) {
      seed = (seed * 16807) % 2147483647;
      const v = (seed % 15) + 114;
      buf.data.set([v, v + 7, v + 10, 255], 4 * i);
    }
    c.putImageData(buf, 0, 0);
    c.strokeStyle = "#414f55";
    c.lineWidth = 4;
    c.strokeRect(0, 0, w, h);
    c.strokeStyle = "#9fafb5";
    c.lineWidth = 2;
    c.strokeRect(4, 4, w - 8, h - 8);
  });
}
export function warehouse(wide) {
  const g = new T.Group(),
    { box, finish } = builder(g);
  const map = floorMap();
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(14, 14);
  const floor = mesh(
    new T.PlaneGeometry(56, 56),
    new T.MeshPhongMaterial({ map, shininess: 14, specular: 0x303941 }),
    0,
    0,
    0,
    g,
  );
  floor.rotation.x = -half;
  if (wide) {
    // Soft reflected bands under the skylights.
    const band = texture(256, 256, (c, w, h) => {
      const gradient = c.createLinearGradient(0, 0, w, 0);
      for (const [t, a] of [
        [0, 0],
        [0.34, 0.08],
        [0.5, 0.22],
        [0.66, 0.08],
        [1, 0],
      ])
        gradient.addColorStop(t, "rgba(212,234,255," + a + ")");
      c.fillStyle = gradient;
      c.fillRect(0, 0, w, h);
    });
    for (let i = -4; i < 5; i++) plane(g, band, i * 3.8, 0.003, 0, 3.1, 6);
  }
  const shelves = rack(3);
  const place = (x, z) => {
    const r = shelves.clone();
    r.position.set(x, 0, z);
    g.add(r);
  };
  place(0, -3.5);
  if (wide) {
    for (const x of [-12.6, -6.3, 0, 6.3, 12.6]) for (const z of [-3.5, 3.5]) if (x || z > 0) place(x, z);
    for (const x of [-14, -10, -6, -2, 2, 6, 10, 14]) {
      box(x, 6, 0, 0.14, 0.21, 12, steel);
      for (const z of [-1.4, 1.4]) {
        box(x, 5.79, z, 3.55, 0.06, 0.17, 0xe7faff, 0, 2);
        box(x, 5.85, z, 3.6, 0.08, 0.22, steel);
      }
    }
    box(0, 6.18, 0, 35, 0.1, 16, 0x98aab7);
    // Close the far end of the aisle with a ribbed loading bay, windows and bollards.
    for (const end of [-1, 1]) {
      box(16 * end, 3, 0, 0.18, 6, 18, 0x9baab3);
      for (let z = -8; z <= 8; z += 4) {
        box(15.8 * end, 2.05, z, 0.22, 4.1, 3.8, steel);
        for (let k = 0; k < 16; k++) box(15.65 * end, 0.14 + 0.25 * k, z, 0.15, 0.24, 3.58, 0x798793);
        for (let k = -1; k <= 1; k++) box(15.5 * end, 1.8, z + k, 0.08, 0.37, 0.85, 0xd1eeff, 0, 2);
        box(15.5 * end, 5, z, 0.22, 1, 3.67, 0xe9f7ff, 0, 2);
        box(15.1 * end, 0.48, z - 1.86, 0.14, 0.96, 0.14, paint);
      }
    }
    for (const sign of [-1, 1]) {
      box(0, 3, sign * 4.32, 34, 6, 0.12, 0x758999);
      for (let i = -8; i <= 8; i++) {
        box(2 * i, 5, sign * 4.18, 1.83, 1.27, 0.055, 0xe5f1fc, 0, 2);
        box(2 * i + 1, 3.02, sign * 4.05, 0.092, 6, 0.11, steel);
      }
    }
    for (const z of [-2, 0, 2]) box(15.85, 2, z, 0.12, 4, 1.84, 0x96b6cc);
  } else {
    for (let k = -10; k <= 10; k++) box(k, 0.006, 0, 0.011, 0.005, 10, 0x8a9aa1);
    for (let k = -5; k <= 5; k++) box(0, 0.007, k, 20, 0.005, 0.011, 0x8a9aa1);
  }
  for (const z of [-2.65, 2.65]) {
    box(0, 0.011, z, 32, 0.007, 0.054, paint);
    for (let j = -15; j <= 15; j++) box(j, 0.011, z * 0.89, 0.37, 0.007, 0.03, 0xc8d7d9);
  }
  return finish();
}
