import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PALETTES, DEFAULT_PALETTE, ROLE_STYLE } from './palettes.js';
import { MODEL_META, MODEL_ORDER } from './manifest.js';

const FLOOR_Y = -1.42;
const CAMERA_HOME = new THREE.Vector3(5.65, 3.82, 8.7);
const TARGET_HOME = new THREE.Vector3(0, 0.24, 0);
const ROLES = ['primary', 'accent', 'secondary', 'base'];

function nearestRole(color) {
  const electric = PALETTES[DEFAULT_PALETTE];
  let best = 'primary';
  let bestDistance = Infinity;
  const c = new THREE.Color(color);
  for (const role of ROLES) {
    const ref = new THREE.Color(electric[role]);
    const distance = (c.r - ref.r) ** 2 + (c.g - ref.g) ** 2 + (c.b - ref.b) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = role;
    }
  }
  return best;
}

function detectRole(material) {
  const raw = `${material.name || ''} ${material.userData?.role || ''}`.toLowerCase();
  for (const role of ROLES) {
    if (raw.includes(role)) return role;
  }
  if (material.color) return nearestRole(material.color);
  return null;
}

function normalizeModel(root) {
  root.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(root);
  const center = initialBox.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.updateMatrixWorld(true);
  const shiftedBox = new THREE.Box3().setFromObject(root);
  root.position.y += FLOOR_Y - shiftedBox.min.y + 0.01;
  root.updateMatrixWorld(true);
  return root;
}

export async function initThreeExperience(section) {
  const card = section.querySelector('#threeViewer');
  const canvas = section.querySelector('#threeCanvas');
  const fallbackImg = section.querySelector('#viewerFallback');
  const tabs = Array.from(section.querySelectorAll('[data-model-tab]'));
  const paletteButtons = Array.from(section.querySelectorAll('.palette-btn'));
  const toolButtons = Array.from(section.querySelectorAll('[data-action]'));
  const wireframeButton = section.querySelector('[data-action="wireframe"]');
  const rotateButton = section.querySelector('[data-action="rotate"]');
  const resetButton = section.querySelector('[data-action="reset"]');
  const loadingEl = section.querySelector('#viewerLoading');
  const noteEl = section.querySelector('#viewerNote');
  const statusEl = section.querySelector('#viewerStatus');
  const nameEl = section.querySelector('#modelName');
  const descriptionEl = section.querySelector('#modelDescription');
  const downloadEl = section.querySelector('#modelDownload');
  if (!card || !canvas) return;

  const assetUrl = (relativePath) => new URL(relativePath, import.meta.url).href;
  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const state = {
    slug: null,
    palette: DEFAULT_PALETTE,
    wireframe: false,
    rotate: !reduceMotionQuery.matches,
    webgl: false,
    dragging: false,
    ready: false,
  };

  const setLoading = (show) => {
    if (loadingEl) loadingEl.hidden = !show;
    card.setAttribute('aria-busy', show ? 'true' : 'false');
  };

  const setFallbackNote = (message) => {
    if (!noteEl) return;
    noteEl.textContent = message;
    noteEl.hidden = !message;
  };

  const updateMeta = (slug) => {
    const meta = MODEL_META[slug];
    if (!meta) return;
    tabs.forEach((tab) => {
      const active = tab.dataset.modelTab === slug;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.tabIndex = active ? 0 : -1;
    });
    card.setAttribute('aria-labelledby', `three-tab-${slug}`);
    if (nameEl) nameEl.textContent = meta.name;
    if (descriptionEl) descriptionEl.textContent = meta.description;
    if (fallbackImg) {
      fallbackImg.src = assetUrl(`../3d/${meta.poster}`);
      fallbackImg.alt = meta.alt;
    }
    if (downloadEl) {
      downloadEl.href = assetUrl(`../models/${meta.file}`);
      downloadEl.setAttribute('download', meta.file);
    }
    canvas.setAttribute(
      'aria-label',
      `Интерактивная 3D-модель «${meta.name}». ${meta.alt}. Вращайте перетаскиванием, колесом мыши или стрелками клавиатуры.`,
    );
  };

  /* ---------------------------------------------------------------------- */
  /*  WebGL-сцена                                                            */
  /* ---------------------------------------------------------------------- */

  let renderer;
  let scene;
  let camera;
  let controls;
  let environmentTexture;
  let modelsGroup;
  let needsRender = true;
  let cardVisible = false;
  let loopRunning = false;
  let resizeFrame = 0;
  let loadToken = 0;
  const modelCache = new Map();
  const loader = new GLTFLoader();

  function setupWebGL() {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping || THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    scene = new THREE.Scene();
    scene.environmentIntensity = 0.5;
    const pmrem = new THREE.PMREMGenerator(renderer);
    environmentTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = environmentTexture;
    pmrem.dispose();

    scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd8ee, 0.52));

    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(5.2, 8.6, 6.8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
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

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.ShadowMaterial({ color: 0x0b1220, opacity: 0.17 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    floor.receiveShadow = true;
    scene.add(floor);

    camera = new THREE.PerspectiveCamera(31, 1.25, 0.1, 60);
    camera.position.copy(CAMERA_HOME);
    camera.lookAt(TARGET_HOME);

    controls = new OrbitControls(camera, canvas);
    controls.target.copy(TARGET_HOME);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.enablePan = false;
    controls.minDistance = 7;
    controls.maxDistance = 15.5;
    controls.minPolarAngle = 0.42;
    controls.maxPolarAngle = 1.82;
    controls.rotateSpeed = 0.82;
    controls.zoomSpeed = 0.72;
    controls.autoRotate = state.rotate;
    controls.autoRotateSpeed = 1.0;
    controls.update();

    controls.addEventListener('start', () => {
      state.dragging = true;
      card.classList.add('is-dragging');
      controls.autoRotate = false;
    });
    controls.addEventListener('end', () => {
      state.dragging = false;
      card.classList.remove('is-dragging');
      controls.autoRotate = state.rotate;
    });
    controls.addEventListener('change', () => {
      needsRender = true;
    });

    modelsGroup = new THREE.Group();
    scene.add(modelsGroup);
  }

  function applyRoleStyle(material, role) {
    const palette = PALETTES[state.palette] || PALETTES[DEFAULT_PALETTE];
    const style = ROLE_STYLE[role];
    material.color.set(palette[role]);
    material.roughness = style.roughness;
    material.metalness = style.metalness;
    material.envMapIntensity = style.envMapIntensity;
    if ('clearcoat' in material) {
      material.clearcoat = style.clearcoat;
      material.clearcoatRoughness = style.clearcoatRoughness;
    }
    material.wireframe = state.wireframe;
    material.needsUpdate = true;
  }

  function restyleEntry(entry) {
    for (const [role, material] of entry.roles) applyRoleStyle(material, role);
    needsRender = true;
  }

  async function loadModel(slug) {
    if (modelCache.has(slug)) return modelCache.get(slug);
    const meta = MODEL_META[slug];
    const gltf = await loader.loadAsync(assetUrl(`../models/${meta.file}`));
    const root = normalizeModel(gltf.scene);
    const roles = new Map();
    root.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      const list = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of list) {
        if (!material) continue;
        const role = detectRole(material);
        if (!role) continue;
        material.userData.role = role;
        if (!roles.has(role)) roles.set(role, material);
        material.side = THREE.FrontSide;
      }
    });
    const entry = { root, roles };
    restyleEntry(entry);
    root.visible = false;
    modelsGroup.add(root);
    modelCache.set(slug, entry);
    return entry;
  }

  function resize() {
    if (!renderer || !camera) return;
    const width = Math.max(1, card.clientWidth);
    const height = Math.max(1, card.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    const aspect = width / height;
    camera.aspect = aspect;
    camera.fov = aspect < 0.88 ? 38 : aspect < 1.15 ? 34 : 31;
    camera.updateProjectionMatrix();
    needsRender = true;
    if (renderer) {
      controls.update();
      renderer.render(scene, camera);
      needsRender = false;
    }
  }

  function scheduleResize() {
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      resize();
    });
  }

  function tick() {
    if (!renderer || !controls) return;
    controls.update();
    if (needsRender) {
      renderer.render(scene, camera);
      needsRender = false;
    }
  }

  function startLoop() {
    if (loopRunning || !renderer) return;
    loopRunning = true;
    needsRender = true;
    renderer.setAnimationLoop(tick);
  }

  function stopLoop() {
    if (!loopRunning || !renderer) return;
    loopRunning = false;
    renderer.setAnimationLoop(null);
  }

  function resetView() {
    if (!state.webgl) return;
    camera.position.copy(CAMERA_HOME);
    controls.target.copy(TARGET_HOME);
    controls.update();
    needsRender = true;
    if (statusEl) statusEl.textContent = 'Ракурс модели сброшен.';
  }

  function updateToolButtons() {
    if (paletteButtons.length) {
      paletteButtons.forEach((button) => {
        const active = button.dataset.palette === state.palette;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    if (wireframeButton) {
      wireframeButton.setAttribute('aria-pressed', state.wireframe ? 'true' : 'false');
    }
    if (rotateButton) {
      rotateButton.setAttribute('aria-pressed', state.rotate ? 'true' : 'false');
    }
  }

  function activateFallbackMode(message) {
    state.webgl = false;
    state.ready = false;
    stopLoop();
    card.classList.remove('is-ready');
    card.classList.add('is-fallback');
    setLoading(false);
    setFallbackNote(message);
    paletteButtons.forEach((button) => { button.disabled = true; });
    toolButtons.forEach((button) => { button.disabled = true; });
    if (canvas) canvas.setAttribute('aria-hidden', 'true');
  }

  async function selectModel(slug, { announce = true } = {}) {
    const meta = MODEL_META[slug];
    if (!meta) return;
    const token = ++loadToken;
    state.slug = slug;
    updateMeta(slug);

    if (!state.webgl) {
      setLoading(false);
      if (announce && statusEl) statusEl.textContent = `Показан рендер модели «${meta.name}».`;
      return;
    }

    card.classList.remove('is-ready');
    setLoading(true);
    try {
      const entry = await loadModel(slug);
      if (token !== loadToken) return;
      for (const [key, item] of modelCache) item.root.visible = key === slug;
      restyleEntry(entry);
      controls.autoRotate = state.rotate && !state.dragging;
      resize();
      controls.update();
      renderer.render(scene, camera);
      needsRender = false;
      card.classList.add('is-ready');
      setLoading(false);
      state.ready = true;
      if (announce && statusEl) {
        statusEl.textContent = `Модель «${meta.name}» загружена. Вращайте перетаскиванием или стрелками клавиатуры.`;
      }
    } catch (error) {
      if (token !== loadToken) return;
      console.warn('Не удалось загрузить 3D-модель:', error);
      activateFallbackMode('Не удалось запустить 3D-сцену — показан статичный рендер. Модель доступна для скачивания в формате GLB.');
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  События интерфейса                                                     */
  /* ---------------------------------------------------------------------- */

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectModel(tab.dataset.modelTab));
    tab.addEventListener('keydown', (event) => {
      let nextIndex = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = tabs.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      tabs[nextIndex].focus();
      selectModel(tabs[nextIndex].dataset.modelTab);
    });
  });

  paletteButtons.forEach((button) => {
    button.addEventListener('click', () => {
      if (!state.webgl) return;
      state.palette = button.dataset.palette || DEFAULT_PALETTE;
      for (const entry of modelCache.values()) restyleEntry(entry);
      updateToolButtons();
      needsRender = true;
      const label = PALETTES[state.palette]?.label || '';
      if (statusEl) statusEl.textContent = `Палитра модели: ${label}.`;
    });
  });

  if (wireframeButton) {
    wireframeButton.addEventListener('click', () => {
      if (!state.webgl) return;
      state.wireframe = !state.wireframe;
      for (const entry of modelCache.values()) restyleEntry(entry);
      updateToolButtons();
      needsRender = true;
      if (statusEl) statusEl.textContent = state.wireframe ? 'Включён режим каркаса.' : 'Включён режим материалов.';
    });
  }

  if (rotateButton) {
    rotateButton.addEventListener('click', () => {
      if (!state.webgl) return;
      state.rotate = !state.rotate;
      controls.autoRotate = state.rotate && !state.dragging;
      updateToolButtons();
      if (statusEl) statusEl.textContent = state.rotate ? 'Автоповорот включён.' : 'Автоповорот остановлен.';
    });
  }

  if (resetButton) {
    resetButton.addEventListener('click', resetView);
  }

  canvas.addEventListener('keydown', (event) => {
    if (!state.webgl) return;
    const handled = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'];
    if (!handled.includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home') {
      resetView();
      return;
    }
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    if (event.key === 'ArrowLeft') spherical.theta -= 0.22;
    if (event.key === 'ArrowRight') spherical.theta += 0.22;
    if (event.key === 'ArrowUp') spherical.phi -= 0.12;
    if (event.key === 'ArrowDown') spherical.phi += 0.12;
    spherical.phi = THREE.MathUtils.clamp(spherical.phi, controls.minPolarAngle, controls.maxPolarAngle);
    offset.setFromSpherical(spherical);
    camera.position.copy(controls.target).add(offset);
    controls.update();
    needsRender = true;
  });

  const onReduceMotionChange = (event) => {
    if (event.matches) {
      state.rotate = false;
      if (controls) controls.autoRotate = false;
      updateToolButtons();
    }
  };
  if (reduceMotionQuery.addEventListener) reduceMotionQuery.addEventListener('change', onReduceMotionChange);

  /* ---------------------------------------------------------------------- */
  /*  Запуск                                                                 */
  /* ---------------------------------------------------------------------- */

  updateToolButtons();
  updateMeta(MODEL_ORDER[0]);
  setLoading(true);

  try {
    setupWebGL();
    state.webgl = true;
    card.classList.add('is-webgl');
    card.classList.remove('is-fallback');
    setFallbackNote('');
    const resizeObserver = new ResizeObserver(scheduleResize);
    resizeObserver.observe(card);
    resize();
    startLoop();

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        cardVisible = entries.some((entry) => entry.isIntersecting);
        if (cardVisible && !document.hidden) startLoop();
        else stopLoop();
      },
      { threshold: 0.02 },
    );
    intersectionObserver.observe(card);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopLoop();
      else if (cardVisible) startLoop();
    });

    canvas.addEventListener('pointerdown', () => card.classList.add('is-dragging'));
    window.addEventListener('pointerup', () => card.classList.remove('is-dragging'), { passive: true });
    window.addEventListener('pointercancel', () => card.classList.remove('is-dragging'), { passive: true });

    await selectModel(MODEL_ORDER[0], { announce: false });
  } catch (error) {
    console.warn('WebGL недоступен, используется статичный рендер:', error);
    activateFallbackMode('WebGL недоступен в этом браузере — показан статичный рендер. Модель можно скачать в формате GLB.');
    await selectModel(MODEL_ORDER[0], { announce: false });
  }
}
