import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildModel, createRoleMaterials } from './models.js';
import { MODEL_ORDER, MODEL_META } from './manifest.js';
import { DEFAULT_PALETTE } from './palettes.js';

const FLOOR_Y = -1.42;

function createStudio(width, height, { shadowMapSize = 2048 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping || THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd8ee, 0.52);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffffff, 1.9);
  key.position.set(5.2, 8.6, 6.8);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  key.shadow.camera.left = -6;
  key.shadow.camera.right = 6;
  key.shadow.camera.top = 6;
  key.shadow.camera.bottom = -6;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 28;
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 4;
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xc4d9ff, 0.78);
  rim.position.set(-6.5, 4.2, -4.5);
  scene.add(rim);

  const fill = new THREE.DirectionalLight(0xffffff, 0.28);
  fill.position.set(1.5, 2.2, 9);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(31, width / height, 0.1, 60);
  camera.position.set(5.65, 3.82, 8.7);
  camera.lookAt(0, 0.24, 0);

  const floorMaterial = new THREE.ShadowMaterial({ color: 0x0b1220, opacity: 0.17 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.receiveShadow = true;
  scene.add(floor);

  return { renderer, scene, camera, environment, floor };
}

function normalizeModel(group) {
  group.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(group);
  const center = initialBox.getCenter(new THREE.Vector3());
  group.position.x -= center.x;
  group.position.z -= center.z;
  group.updateMatrixWorld(true);
  const shiftedBox = new THREE.Box3().setFromObject(group);
  group.position.y += FLOOR_Y - shiftedBox.min.y + 0.01;
  group.updateMatrixWorld(true);
  return group;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function countTriangles(root) {
  let triangles = 0;
  root.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    const geometry = node.geometry;
    if (geometry.index) triangles += geometry.index.count / 3;
    else if (geometry.attributes.position) triangles += geometry.attributes.position.count / 3;
  });
  return Math.round(triangles);
}

async function exportModel(slug, materials) {
  const group = buildModel(slug, materials);
  group.updateMatrixWorld(true);
  const triangles = countTriangles(group);
  const exporter = new GLTFExporter();
  const result = await exporter.parseAsync(group, { binary: true, onlyVisible: true });
  return { buffer: result, triangles };
}

function renderPoster(slug, width = 1400, height = 1050) {
  const studio = createStudio(width, height, { shadowMapSize: 2048 });
  const materials = createRoleMaterials(DEFAULT_PALETTE);
  const model = normalizeModel(buildModel(slug, materials));
  studio.scene.add(model);
  studio.renderer.render(studio.scene, studio.camera);
  const dataUrl = studio.renderer.domElement.toDataURL('image/png');
  studio.renderer.dispose();
  studio.renderer.forceContextLoss();
  studio.environment.dispose();
  return dataUrl;
}

/* -------------------------------------------------------------------------- */
/*  3D-упаковка кофе для кейса «Пар»                                           */
/* -------------------------------------------------------------------------- */

const PACK_VARIANTS = [
  {
    id: 'ethiopia',
    name: 'ЭФИОПИЯ',
    sub: 'ГУДЖИ · МЫТАЯ',
    notes: 'Бергамот, мандарин, чёрный чай.\nСветлая обжарка. 250 г.',
    color: '#C85B33',
    dark: '#984222',
  },
  {
    id: 'colombia',
    name: 'КОЛУМБИЯ',
    sub: 'УИЛА · МЫТАЯ',
    notes: 'Молочный шоколад, яблоко, карамель.\nСредняя обжарка. 250 г.',
    color: '#3E5948',
    dark: '#2B4034',
  },
  {
    id: 'brazil',
    name: 'БРАЗИЛИЯ',
    sub: 'СЕРРАДО · НАТУРАЛЬНАЯ',
    notes: 'Жареный фундук, какао, сгущёнка.\nТёмная обжарка. 250 г.',
    color: '#C79636',
    dark: '#997125',
  },
];

function fitCanvasText(ctx, text, maxWidth, initialSize, fontFamily, weight = 400) {
  let size = initialSize;
  do {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  } while (size > 20);
  return size;
}

function createLabelTexture(variant) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d');

  // Тёплая бумажная этикетка.
  ctx.fillStyle = '#F7F0E5';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(43, 27, 19, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, 968, 1224);

  // Шапка бренда: знак-волна и название.
  const drawWave = (x0, y0, width) => {
    ctx.strokeStyle = '#D15B32';
    ctx.lineWidth = 5;
    for (let row = 0; row < 3; row += 1) {
      ctx.beginPath();
      const y = y0 + row * 13;
      for (let x = 0; x <= width; x += 2) {
        const wave = Math.sin((x / width) * Math.PI * 2 + row) * 3.6;
        if (x === 0) ctx.moveTo(x0 + x, y + wave);
        else ctx.lineTo(x0 + x, y + wave);
      }
      ctx.stroke();
    }
  };
  drawWave(80, 88, 42);
  ctx.fillStyle = '#2B1B13';
  ctx.font = '700 36px "Golos Text", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('ПАР', 142, 108);
  ctx.fillStyle = '#8B6B54';
  ctx.font = '600 23px "Golos Text", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('ОБЖАРКА · С 2019', 948, 108);

  ctx.strokeStyle = 'rgba(43, 27, 19, 0.26)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(76, 166);
  ctx.lineTo(948, 166);
  ctx.stroke();

  // Название сорта.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2B1B13';
  const nameSize = fitCanvasText(ctx, variant.name, 760, 138, 'Prata, serif');
  ctx.font = `400 ${nameSize}px Prata, serif`;
  ctx.fillText(variant.name, 512, 332);

  ctx.fillStyle = '#A24D2E';
  const subSize = fitCanvasText(ctx, variant.sub, 760, 30, '"Golos Text", sans-serif', 600);
  ctx.font = `600 ${subSize}px "Golos Text", sans-serif`;
  ctx.letterSpacing = '5px';
  ctx.fillText(variant.sub, 512, 438);
  ctx.letterSpacing = '0px';

  // Круглая печать.
  ctx.strokeStyle = 'rgba(43, 27, 19, 0.34)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(512, 664, 132, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(512, 664, 116, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#2B1B13';
  ctx.font = '600 25px "Golos Text", sans-serif';
  ctx.fillText('СВЕЖАЯ ОБЖАРКА', 512, 612);
  ctx.font = '400 66px Prata, serif';
  ctx.fillText('ПАР', 512, 680);
  ctx.font = '600 20px "Golos Text", sans-serif';
  ctx.fillStyle = '#8B6B54';
  ctx.fillText('САНКТ-ПЕТЕРБУРГ', 512, 730);

  // Вкусовые ноты.
  ctx.fillStyle = '#2B1B13';
  ctx.font = '400 37px "Golos Text", sans-serif';
  variant.notes.split('\n').forEach((line, index) => {
    ctx.fillText(line, 512, 896 + index * 56);
  });

  // Нижняя строка.
  ctx.strokeStyle = 'rgba(43, 27, 19, 0.26)';
  ctx.beginPath();
  ctx.moveTo(76, 1088);
  ctx.lineTo(948, 1088);
  ctx.stroke();
  ctx.fillStyle = '#8B6B54';
  ctx.font = '600 23px "Golos Text", sans-serif';
  ctx.fillText('100% АРАБИКА  ·  ДЛЯ ФИЛЬТРА И ЭСПРЕССО', 512, 1140);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function roundedBox(w, h, d, radius = 0.1, segments = 6) {
  return new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, w / 2, h / 2, d / 2));
}

function buildCoffeePack(variant, labelTexture) {
  const group = new THREE.Group();
  group.name = `ParCoffeePack_${variant.id}`;
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(variant.color),
    roughness: 0.58,
    metalness: 0.02,
    clearcoat: 0.2,
    clearcoatRoughness: 0.46,
    sheen: 0.35,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color('#ffffff'),
    envMapIntensity: 0.9,
  });
  const darkMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(variant.dark),
    roughness: 0.48,
    metalness: 0.04,
    clearcoat: 0.3,
    clearcoatRoughness: 0.35,
    envMapIntensity: 0.9,
  });
  const labelMaterial = new THREE.MeshStandardMaterial({
    map: labelTexture,
    roughness: 0.68,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const sheenMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(variant.dark).offsetHSL(0, 0, 0.08),
    roughness: 0.5,
    metalness: 0.05,
  });

  // Мягкий корпус-пакет.
  const body = new THREE.Mesh(roundedBox(1.96, 2.58, 0.86, 0.31, 6), bodyMaterial);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Верхний запай.
  const seal = new THREE.Mesh(roundedBox(1.84, 0.25, 0.24, 0.065, 4), darkMaterial);
  seal.position.set(0, 1.29, 0);
  seal.castShadow = true;
  group.add(seal);
  for (const y of [1.215, 1.29, 1.365]) {
    const ridge = new THREE.Mesh(roundedBox(1.7, 0.022, 0.255, 0.011, 1), sheenMaterial);
    ridge.position.set(0, y, 0);
    ridge.castShadow = false;
    group.add(ridge);
  }

  // Донная складка.
  const gusset = new THREE.Mesh(roundedBox(1.82, 0.16, 0.79, 0.075, 4), darkMaterial);
  gusset.position.set(0, -1.3, 0);
  gusset.castShadow = true;
  gusset.receiveShadow = true;
  group.add(gusset);

  // Бумажная этикетка с лёгким изгибом по форме пакета.
  const labelGeometry = new THREE.PlaneGeometry(1.4, 1.72, 24, 1);
  const labelPositions = labelGeometry.attributes.position;
  for (let i = 0; i < labelPositions.count; i += 1) {
    const x = labelPositions.getX(i);
    const nx = x / 0.7;
    labelPositions.setZ(i, 0.048 * (1 - nx * nx));
  }
  labelPositions.needsUpdate = true;
  labelGeometry.computeVertexNormals();
  const label = new THREE.Mesh(labelGeometry, labelMaterial);
  label.position.set(0, 0.05, 0.433);
  label.castShadow = false;
  label.receiveShadow = true;
  group.add(label);

  return group;
}

function renderCoffeePack(variant, width = 720, height = 880) {
  const studio = createStudio(width, height, { shadowMapSize: 2048 });
  studio.camera.fov = 26;
  studio.camera.position.set(2.05, 0.78, 7.0);
  studio.camera.lookAt(0, -0.02, 0);
  studio.camera.updateProjectionMatrix();
  studio.scene.environmentIntensity = 0.46;
  studio.floor.position.y = -1.49;

  const labelTexture = createLabelTexture(variant);
  const pack = buildCoffeePack(variant, labelTexture);
  pack.rotation.y = -0.16;
  studio.scene.add(pack);
  studio.renderer.render(studio.scene, studio.camera);
  const dataUrl = studio.renderer.domElement.toDataURL('image/png');
  studio.renderer.dispose();
  studio.renderer.forceContextLoss();
  studio.environment.dispose();
  labelTexture.dispose();
  return dataUrl;
}

async function generateAll() {
  await document.fonts.ready;
  const result = { models: [], posters: [], coffee: [], errors: [] };

  for (const slug of MODEL_ORDER) {
    try {
      const materials = createRoleMaterials(DEFAULT_PALETTE);
      const exported = await exportModel(slug, materials);
      result.models.push({
        slug,
        file: MODEL_META[slug].file,
        triangles: exported.triangles,
        base64: arrayBufferToBase64(exported.buffer),
      });
      result.posters.push({
        slug,
        file: MODEL_META[slug].poster,
        dataUrl: renderPoster(slug),
      });
    } catch (error) {
      result.errors.push(`${slug}: ${error?.stack || error}`);
    }
  }

  for (const variant of PACK_VARIANTS) {
    try {
      result.coffee.push({
        id: variant.id,
        dataUrl: renderCoffeePack(variant),
      });
    } catch (error) {
      result.errors.push(`coffee-${variant.id}: ${error?.stack || error}`);
    }
  }

  try {
    const variant = PACK_VARIANTS[0];
    const labelTexture = createLabelTexture(variant);
    const pack = buildCoffeePack(variant, labelTexture);
    const exporter = new GLTFExporter();
    const glb = await exporter.parseAsync(pack, { binary: true, onlyVisible: true });
    result.models.push({
      slug: 'coffee-pack',
      file: 'coffee-pack.glb',
      triangles: countTriangles(pack),
      base64: arrayBufferToBase64(glb),
    });
  } catch (error) {
    result.errors.push(`coffee-pack.glb: ${error?.stack || error}`);
  }

  return result;
}

window.ThreeStudio = { generateAll };
