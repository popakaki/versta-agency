import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PALETTES, DEFAULT_PALETTE, ROLE_STYLE } from './palettes.js';
export { MODEL_META, MODEL_ORDER } from './manifest.js';

export function createRoleMaterials(paletteId = DEFAULT_PALETTE) {
  const palette = PALETTES[paletteId] || PALETTES[DEFAULT_PALETTE];
  const materials = {};
  for (const role of Object.keys(ROLE_STYLE)) {
    const material = new THREE.MeshPhysicalMaterial({
      name: `role_${role}`,
      color: new THREE.Color(palette[role]),
      ...ROLE_STYLE[role],
    });
    material.userData.role = role;
    materials[role] = material;
  }
  return materials;
}

function roundedBox(w, h, d, radius = 0.1, segments = 2) {
  return new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, w / 2, h / 2, d / 2));
}

function addMesh(parent, geometry, material, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], cast = true, receive = true } = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...p);
  mesh.rotation.set(...r);
  mesh.scale.set(...s);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

function roundedRectPoints(x, y, w, h, radius, cornerSegments = 5) {
  const r = Math.min(radius, w / 2, h / 2);
  const points = [];
  const corners = [
    [x + w - r, y + r, -Math.PI / 2, 0],
    [x + w - r, y + h - r, 0, Math.PI / 2],
    [x + r, y + h - r, Math.PI / 2, Math.PI],
    [x + r, y + r, Math.PI, (3 * Math.PI) / 2],
  ];
  for (const [cx, cy, from, to] of corners) {
    for (let i = 0; i <= cornerSegments; i += 1) {
      const a = from + ((to - from) * i) / cornerSegments;
      points.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
  }
  return points;
}

function createLetterBShape() {
  // Геометрическая «В»: широкие штрихи, скруглённые чаши и мягкая выемка справа.
  const shape = new THREE.Shape();
  shape.moveTo(-0.82, -1.5);
  shape.lineTo(0.5, -1.5);
  shape.quadraticCurveTo(1.15, -1.5, 1.15, -0.92);
  shape.lineTo(1.15, -0.42);
  shape.quadraticCurveTo(1.15, -0.12, 0.92, 0.02);
  shape.quadraticCurveTo(1.19, 0.14, 1.19, 0.55);
  shape.lineTo(1.19, 0.9);
  shape.quadraticCurveTo(1.19, 1.5, 0.5, 1.5);
  shape.lineTo(-0.82, 1.5);
  shape.quadraticCurveTo(-1.16, 1.5, -1.16, 1.15);
  shape.lineTo(-1.16, -1.15);
  shape.quadraticCurveTo(-1.16, -1.5, -0.82, -1.5);
  const upper = new THREE.Path(roundedRectPoints(-0.27, 0.18, 0.95, 0.85, 0.35, 5).reverse());
  const lower = new THREE.Path(roundedRectPoints(-0.27, -1.06, 1.05, 0.89, 0.4, 5).reverse());
  shape.holes.push(upper, lower);
  return shape;
}

function buildFormaModel(materials) {
  const group = new THREE.Group();
  group.name = 'NabornayaForma';

  // Тёмное наборное основание.
  addMesh(group, roundedBox(4.75, 0.42, 3.05, 0.18, 4), materials.base, { p: [0, -1.17, 0] });

  // Светлая архитектурная плита на заднем плане.
  addMesh(group, roundedBox(1.72, 2.56, 0.58, 0.24, 4), materials.secondary, {
    p: [-1.26, 0.23, -0.86],
    r: [0.02, 0.17, -0.045],
  });

  // Главная объёмная буква «В».
  const letterGeometry = new THREE.ExtrudeGeometry(createLetterBShape(), {
    depth: 0.92,
    steps: 1,
    curveSegments: 7,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.07,
    bevelSegments: 2,
  });
  letterGeometry.center();
  addMesh(group, letterGeometry, materials.primary, {
    p: [0.07, 0.57, 0.24],
    r: [-0.025, -0.17, -0.018],
  });

  // Лаймовый шар у правого края.
  addMesh(group, new THREE.SphereGeometry(0.58, 48, 32), materials.accent, { p: [1.71, -0.34, 0.84] });

  // Светлое кольцо-контрформа слева.
  addMesh(group, new THREE.TorusGeometry(0.43, 0.135, 18, 56), materials.secondary, {
    p: [-1.63, -0.38, 0.14],
    r: [0.18, 0.55, 0.06],
  });

  // Наборные кубики на переднем плане.
  addMesh(group, roundedBox(0.62, 0.62, 0.62, 0.2, 4), materials.accent, {
    p: [-1.58, -0.65, 0.84],
    r: [0, 0.32, 0],
  });
  addMesh(group, roundedBox(0.43, 0.43, 0.43, 0.14, 3), materials.secondary, {
    p: [-0.98, -0.745, 1.1],
    r: [0, 0.48, 0],
  });
  addMesh(group, roundedBox(0.36, 0.36, 0.36, 0.12, 2), materials.base, {
    p: [0.9, -0.78, 1.16],
    r: [0, 0.3, 0],
  });
  return group;
}

function buildLayersModel(materials) {
  const group = new THREE.Group();
  group.name = 'SloiSayta';

  // ---- Задняя панель: тёмный каркас ----
  const back = new THREE.Group();
  back.position.set(0.38, 0.56, -0.92);
  back.rotation.set(-0.055, 0.32, -0.022);
  group.add(back);
  addMesh(back, roundedBox(4.3, 2.82, 0.16, 0.17, 4), materials.base);
  addMesh(back, roundedBox(1.5, 0.09, 0.05, 0.04, 2), materials.accent, { p: [-0.92, 1.16, 0.11] });
  addMesh(back, roundedBox(0.86, 0.09, 0.05, 0.04, 2), materials.secondary, { p: [1.58, 1.16, 0.11] });
  addMesh(back, roundedBox(0.12, 1.2, 0.05, 0.05, 2), materials.secondary, { p: [1.93, 0.12, 0.11] });
  addMesh(back, roundedBox(0.32, 0.32, 0.05, 0.07, 2), materials.accent, { p: [1.52, 0.48, 0.11], r: [0, 0, 0.78] });

  // ---- Средняя панель: дизайн-система ----
  const middle = new THREE.Group();
  middle.position.set(-0.02, 0.36, -0.24);
  middle.rotation.set(-0.025, 0.19, 0.008);
  group.add(middle);
  addMesh(middle, roundedBox(4.04, 2.64, 0.16, 0.17, 4), materials.primary);
  addMesh(middle, roundedBox(1.3, 0.11, 0.05, 0.05, 2), materials.secondary, { p: [-0.77, 1.08, 0.11] });
  addMesh(middle, roundedBox(0.62, 0.11, 0.05, 0.05, 2), materials.secondary, { p: [-1.12, 0.9, 0.11] });
  addMesh(middle, roundedBox(0.66, 0.24, 0.055, 0.1, 2), materials.accent, { p: [1.56, 1.08, 0.12] });
  addMesh(middle, roundedBox(0.1, 0.72, 0.05, 0.045, 2), materials.secondary, { p: [1.77, 0.02, 0.11] });
  addMesh(middle, roundedBox(0.1, 0.36, 0.05, 0.045, 2), materials.accent, { p: [1.77, -0.62, 0.11] });
  addMesh(middle, new THREE.TorusGeometry(0.28, 0.085, 14, 44), materials.secondary, { p: [1.6, -0.15, 0.13] });

  // ---- Передняя панель: готовый интерфейс ----
  const front = new THREE.Group();
  front.position.set(-0.42, 0.1, 0.5);
  front.rotation.set(0.05, 0.035, 0.012);
  group.add(front);
  addMesh(front, roundedBox(3.8, 2.46, 0.18, 0.17, 4), materials.secondary);

  const zUI = 0.105;
  // Верхняя панель браузера.
  addMesh(front, roundedBox(3.48, 0.27, 0.055, 0.085, 2), materials.base, { p: [0, 0.935, zUI + 0.012], cast: false });
  [['accent', -1.57], ['primary', -1.42], ['secondary', -1.27]].forEach(([role, x]) => {
    addMesh(front, new THREE.SphereGeometry(0.044, 12, 8), materials[role], { p: [x, 0.935, zUI + 0.05], cast: false });
  });
  addMesh(front, roundedBox(1.22, 0.13, 0.035, 0.05, 2), materials.base, { p: [0.2, 0.935, zUI + 0.046], cast: false });
  addMesh(front, roundedBox(0.64, 0.05, 0.028, 0.025, 2), materials.secondary, { p: [0.15, 0.935, zUI + 0.068], cast: false });

  // Заголовок и текст на первом экране.
  addMesh(front, roundedBox(1.36, 0.23, 0.055, 0.09, 2), materials.primary, { p: [-0.9, 0.52, zUI + 0.018], cast: false });
  addMesh(front, roundedBox(1.08, 0.23, 0.055, 0.09, 2), materials.primary, { p: [-1.04, 0.22, zUI + 0.018], cast: false });
  addMesh(front, roundedBox(1.18, 0.065, 0.035, 0.032, 2), materials.base, { p: [-0.99, -0.07, zUI + 0.014], cast: false });
  addMesh(front, roundedBox(0.86, 0.065, 0.035, 0.032, 2), materials.base, { p: [-1.15, -0.19, zUI + 0.014], cast: false });
  addMesh(front, roundedBox(0.92, 0.31, 0.07, 0.13, 3), materials.accent, { p: [-1.16, -0.52, zUI + 0.03], cast: false });
  addMesh(front, roundedBox(0.25, 0.06, 0.03, 0.03, 1), materials.base, { p: [-1.27, -0.52, zUI + 0.075], cast: false });
  addMesh(front, roundedBox(0.13, 0.13, 0.03, 0.03, 1), materials.base, { p: [-0.88, -0.52, zUI + 0.075], r: [0, 0, 0.78], cast: false });

  // Правая карточка-визуал.
  addMesh(front, roundedBox(1.23, 1.42, 0.075, 0.15, 3), materials.primary, { p: [0.9, 0.19, zUI + 0.035], cast: false });
  addMesh(front, new THREE.SphereGeometry(0.27, 24, 16), materials.accent, { p: [0.69, 0.38, zUI + 0.19], cast: false });
  addMesh(front, new THREE.TorusGeometry(0.28, 0.065, 14, 40), materials.secondary, { p: [1.08, 0.22, zUI + 0.16], r: [0.2, 0.1, 0], cast: false });
  addMesh(front, roundedBox(0.73, 0.075, 0.035, 0.035, 2), materials.secondary, { p: [0.9, -0.2, zUI + 0.1], cast: false });
  addMesh(front, roundedBox(0.45, 0.06, 0.035, 0.03, 2), materials.accent, { p: [0.76, -0.34, zUI + 0.1], cast: false });

  // Три карточки внизу страницы.
  const cardX = [-1.16, 0.02, 1.2];
  cardX.forEach((x, index) => {
    addMesh(front, roundedBox(1.03, 0.46, 0.06, 0.095, 2), materials.base, { p: [x, -0.82, zUI + 0.03], cast: false });
    const dotRole = index === 0 ? 'accent' : index === 1 ? 'primary' : 'secondary';
    addMesh(front, new THREE.SphereGeometry(0.075, 14, 10), materials[dotRole], { p: [x - 0.34, -0.76, zUI + 0.08], cast: false });
    addMesh(front, roundedBox(0.5, 0.055, 0.028, 0.027, 1), materials.secondary, { p: [x + 0.12, -0.74, zUI + 0.072], cast: false });
    addMesh(front, roundedBox(0.34, 0.045, 0.028, 0.022, 1), materials.secondary, { p: [x + 0.04, -0.86, zUI + 0.072], cast: false });
  });

  // Парящие элементы вокруг интерфейса.
  addMesh(group, new THREE.SphereGeometry(0.27, 24, 16), materials.accent, { p: [1.98, 1.34, 0.94] });
  addMesh(group, roundedBox(0.56, 0.56, 0.56, 0.16, 4), materials.primary, {
    p: [-2.14, -0.16, 1.12],
    r: [0.3, 0.55, 0.22],
  });
  addMesh(group, new THREE.TorusGeometry(0.28, 0.085, 14, 40), materials.base, {
    p: [1.64, -1.06, 1.1],
    r: [0.95, 0.45, 0.35],
  });
  addMesh(group, roundedBox(0.34, 0.34, 0.34, 0.1, 3), materials.secondary, {
    p: [-1.82, 1.26, 0.96],
    r: [0.3, -0.2, 0.4],
  });

  return group;
}

function buildOrbitaModel(materials) {
  const group = new THREE.Group();
  group.name = 'Orbita';
  const centerY = 0.14;

  // Основание.
  addMesh(group, new THREE.CylinderGeometry(1.52, 1.68, 0.26, 64), materials.base, { p: [0, -1.24, 0] });
  addMesh(group, new THREE.TorusGeometry(1.3, 0.05, 14, 80), materials.accent, {
    p: [0, -1.105, 0],
    r: [Math.PI / 2, 0, 0],
  });

  // Центральная сфера.
  addMesh(group, new THREE.SphereGeometry(1.02, 52, 36), materials.primary, { p: [0, centerY, 0] });

  // Большое лаймовое кольцо и тонкая светлая орбита.
  addMesh(group, new THREE.TorusGeometry(2.05, 0.088, 20, 128), materials.accent, {
    p: [0, centerY, 0],
    r: [1.12, 0.18, -0.19],
  });
  addMesh(group, new THREE.TorusGeometry(2.56, 0.032, 12, 144), materials.secondary, {
    p: [0, centerY + 0.02, 0],
    r: [0.9, -0.32, 0.42],
  });

  // Тёмная дуга, поддерживающая композицию.
  addMesh(group, new THREE.TorusGeometry(1.58, 0.115, 18, 92, Math.PI * 1.3), materials.base, {
    p: [0, centerY - 0.02, 0],
    r: [1.42, 0.1, 0.34],
  });

  // Спутники.
  addMesh(group, new THREE.SphereGeometry(0.31, 28, 18), materials.accent, { p: [1.42, 0.98, 0.96] });
  addMesh(group, new THREE.SphereGeometry(0.2, 24, 16), materials.primary, { p: [-1.72, -0.45, 1.02] });
  addMesh(group, new THREE.SphereGeometry(0.16, 20, 14), materials.secondary, { p: [0.92, -1.04, 1.12] });
  addMesh(group, new THREE.SphereGeometry(0.105, 16, 12), materials.accent, { p: [-1.25, 1.36, 1.04] });

  return group;
}

export function buildModel(slug, materials) {
  if (slug === 'forma') return buildFormaModel(materials);
  if (slug === 'layers') return buildLayersModel(materials);
  if (slug === 'orbita') return buildOrbitaModel(materials);
  throw new Error(`Неизвестная 3D-модель: ${slug}`);
}
