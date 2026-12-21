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

function centerGeometryZ(geometry) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  geometry.translate(0, 0, -(box.min.z + box.max.z) / 2);
  return geometry;
}

function createRingGeometry(outerRadius, innerRadius, depth, bevel = 0.07) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerRadius, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    steps: 1,
    curveSegments: 44,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.82,
    bevelSegments: 3,
  });
  return centerGeometryZ(geometry);
}

function createCursorGeometry() {
  // Классический указатель в локальных координатах: острие в (0, 0), корпус вниз-вправо.
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0, -17.4);
  shape.lineTo(4.1, -13.6);
  shape.lineTo(7.2, -20.1);
  shape.lineTo(10.5, -18.5);
  shape.lineTo(7.4, -12.2);
  shape.lineTo(12.8, -12.2);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: 4.4,
    steps: 1,
    curveSegments: 4,
    bevelEnabled: true,
    bevelThickness: 0.72,
    bevelSize: 0.42,
    bevelSegments: 3,
  });
}

function buildBoardModel(materials) {
  const group = new THREE.Group();
  group.name = 'DigitalBoard';
  const SURFACE = -0.95;

  // Тёмный корпус цифровой доски.
  addMesh(group, roundedBox(5.25, 0.32, 3.32, 0.19, 4), materials.base, { p: [0, -1.25, 0] });
  // Светлая рабочая поверхность — «экран» доски.
  addMesh(group, roundedBox(4.85, 0.14, 2.9, 0.17, 4), materials.secondary, { p: [0, -1.02, 0] });

  // Детали на переднем торце корпуса: индикатор и кнопка.
  addMesh(group, roundedBox(0.8, 0.045, 0.035, 0.02, 2), materials.accent, {
    p: [-1.72, -1.25, 1.652],
    cast: false,
  });
  addMesh(group, new THREE.SphereGeometry(0.05, 16, 12), materials.primary, {
    p: [1.68, -1.25, 1.65],
    cast: false,
  });

  // ---- Главный объект: объёмное слово dib ----
  const word = new THREE.Group();
  word.name = 'DibWordmark';
  word.position.set(-0.12, SURFACE + 0.72, -0.3);
  word.rotation.set(-0.018, -0.075, 0.012);
  group.add(word);

  const ringGeometry = createRingGeometry(0.715, 0.325, 0.8, 0.07);
  // d: чаша слева + высокая стойка справа.
  addMesh(word, ringGeometry, materials.primary, { p: [-1.46, 0.08, 0] });
  addMesh(word, roundedBox(0.42, 2.06, 0.86, 0.19, 4), materials.primary, { p: [-0.62, 0.32, 0] });
  // i: стойка и отдельная лаймовая точка-шар.
  addMesh(word, roundedBox(0.42, 1.42, 0.86, 0.19, 4), materials.primary, { p: [0, 0.09, 0] });
  addMesh(word, new THREE.SphereGeometry(0.255, 36, 24), materials.accent, {
    p: [0, 1.12, 0],
  });
  // b: высокая стойка слева + чаша справа.
  addMesh(word, roundedBox(0.42, 2.06, 0.86, 0.19, 4), materials.primary, { p: [0.62, 0.32, 0] });
  addMesh(word, ringGeometry, materials.primary, { p: [1.46, 0.08, 0] });

  // ---- Модульные плитки айдентики на переднем плане слева ----
  // Лаймовая и синяя плитки — «данные» и «интерфейс».
  addMesh(group, roundedBox(0.56, 0.25, 0.56, 0.12, 4), materials.accent, {
    p: [-1.9, SURFACE + 0.19, 0.6],
    r: [0, 0.15, 0],
  });
  addMesh(group, roundedBox(0.52, 0.31, 0.52, 0.12, 4), materials.primary, {
    p: [-1.1, SURFACE + 0.155, 0.66],
    r: [0, -0.12, 0],
  });
  // Светлая плитка в тёмной рамке.
  addMesh(group, roundedBox(0.64, 0.15, 0.64, 0.12, 4), materials.base, {
    p: [-1.74, SURFACE + 0.075, 1.12],
    r: [0, 0.08, 0],
  });
  addMesh(group, roundedBox(0.44, 0.1, 0.44, 0.08, 3), materials.secondary, {
    p: [-1.74, SURFACE + 0.2, 1.12],
    r: [0, 0.08, 0],
  });
  // Тёмная плитка с маленьким синим шаром-узлом.
  addMesh(group, roundedBox(0.5, 0.18, 0.5, 0.11, 3), materials.base, {
    p: [-1.1, SURFACE + 0.09, 1.12],
    r: [0, -0.16, 0],
  });
  addMesh(group, new THREE.SphereGeometry(0.105, 22, 16), materials.primary, {
    p: [-1.1, SURFACE + 0.235, 1.12],
  });

  // ---- Курсор и лаймовая плитка-кнопка справа ----
  addMesh(group, roundedBox(0.68, 0.25, 0.68, 0.17, 4), materials.accent, {
    p: [1.98, SURFACE + 0.125, 0.94],
    r: [0, 0.16, 0],
  });
  addMesh(group, new THREE.SphereGeometry(0.105, 22, 16), materials.base, {
    p: [1.98, SURFACE + 0.28, 0.94],
    s: [1, 0.55, 1],
  });
  const cursor = addMesh(group, createCursorGeometry(), materials.base, {
    p: [2.02, 0.16, 1.14],
    r: [0.05, 0.32, -0.08],
    s: [0.05, 0.05, 0.05],
  });
  cursor.name = 'Cursor';

  // ---- Лаймовое облако диалога слева сверху ----
  const bubble = new THREE.Group();
  bubble.name = 'DialogBubble';
  bubble.position.set(-1.58, 1.28, -0.82);
  bubble.rotation.set(0.07, -0.27, -0.08);
  group.add(bubble);
  addMesh(bubble, roundedBox(1.34, 0.86, 0.3, 0.3, 4), materials.accent);
  const tailShape = new THREE.Shape();
  tailShape.moveTo(-0.4, -0.24);
  tailShape.lineTo(-0.62, -0.8);
  tailShape.lineTo(-0.02, -0.34);
  tailShape.closePath();
  const tailGeometry = centerGeometryZ(new THREE.ExtrudeGeometry(tailShape, {
    depth: 0.24,
    steps: 1,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 2,
  }));
  addMesh(bubble, tailGeometry, materials.accent);
  [-0.34, 0, 0.34].forEach((x) => {
    addMesh(bubble, new THREE.SphereGeometry(0.088, 20, 14), materials.base, {
      p: [x, 0.02, 0.18],
    });
  });

  // ---- Парящий акцент: лаймовый шар-идея ----
  addMesh(group, new THREE.SphereGeometry(0.3, 32, 22), materials.accent, { p: [1.92, 0.86, -0.96] });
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
  if (slug === 'board') return buildBoardModel(materials);
  if (slug === 'layers') return buildLayersModel(materials);
  if (slug === 'orbita') return buildOrbitaModel(materials);
  throw new Error(`Неизвестная 3D-модель: ${slug}`);
}
