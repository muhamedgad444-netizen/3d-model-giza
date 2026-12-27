import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import {
  ORIGIN_GPS,
  gpsToWorld,
  worldToGps,
  formatDMS,
  latLonToUTM36R,
  geodesicMetrics,
  findMonumentInGeofence,
  stepFlyAnimation,
} from '../utils/gizaLogic';
import {
  KEY_POINTS,
  getTerrainHeight,
  getWalkableSurfaceY,
  createMaterials,
  buildPlateauTerrain,
  buildEnvironmentDetails,
} from './terrain.js';
import { MONUMENTS, TOUR_IDS, buildMonuments } from './monuments.js';
import { createGpsController, makeBeacon, clearGroupAndDispose } from './gps.js';
import { createComfortMeterController } from './comfortMeter.js';

function detectSoftwareGl() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '' : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(String(rendererStr));
  } catch {
    return false;
  }
}

export function initGizaScene(canvasHost, rootEl) {
  const isMobileDevice =
    window.innerWidth < 820 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const isSoftwareGl = detectSoftwareGl();

  if (isSoftwareGl) {
    document.body.classList.add('software-gl');
  }

  let currentLang = 'en';
  let navMode = 'orbit';
  let eraMode = 'modern';
  let qualityLevel = isSoftwareGl || isMobileDevice ? 'med' : 'high';
  let xrayActive = false;
  let labelsVisible = true;
  let measureMode = false;
  let measurePts = [];
  let currentSolarHour = 10.25;
  let activeInfoId = null;
  let tourActive = false;
  let tourIdx = 0;
  let flyAnim = null;
  let eraMorphTarget = 0;
  let eraMorph = 0;
  let disposed = false;

  const loadingBar = document.getElementById('loadingBar');
  const setProgress = (p) => {
    if (loadingBar) loadingBar.style.width = `${p}%`;
  };
  setProgress(12);

  // Toast notification helper (zero window.alert)
  function showToast(message, variant = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    while (container.children.length >= 2) {
      container.firstElementChild?.remove();
    }
    const el = document.createElement('div');
    el.className = `toast-item toast-${variant}`;
    el.setAttribute('role', 'status');
    el.textContent = message;
    container.appendChild(el);
    window.setTimeout(() => {
      el.classList.add('toast-out');
      window.setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  // Three.js Scene, Camera & Renderer
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xdcc29e, 0.0002);

  const camera = new THREE.PerspectiveCamera(
    46,
    window.innerWidth / Math.max(1, window.innerHeight),
    1,
    12000,
  );
  camera.position.set(275, 195, -515);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl && !isMobileDevice,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(
    isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isMobileDevice ? 1.5 : 2),
  );
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvasHost.appendChild(renderer.domElement);

  // WebGL context loss / restoration safety
  const onContextLost = (e) => {
    e.preventDefault();
    showToast(
      currentLang === 'ar'
        ? 'تم إيقاف سياق الرسوميات مؤقتاً — جارٍ الاستعادة...'
        : 'WebGL context paused — restoring scene...',
      'warn',
    );
  };
  const onContextRestored = () => {
    showToast(
      currentLang === 'ar' ? 'تمت استعادة المشهد ثلاثي الأبعاد.' : '3D graphics context restored.',
      'success',
    );
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

  // Environment IBL (kept active on Software GL so PBR limestone/granite never look flat)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.maxPolarAngle = Math.PI / 2 - 0.008;
  controls.minDistance = 8;
  controls.maxDistance = 3200;
  controls.target.set(-140, 22, 220);
  controls.update();

  // Pass 1 fix: immediately cancel camera flight when user interacts with OrbitControls
  controls.addEventListener('start', () => {
    flyAnim = null;
  });

  // Pass 1 fix (a): Single-pass ACES & gamma via OutputPass (no double ACES/gamma in shader)
  let composer = null;
  let bloomPass = null;
  let heatShimmerPass = null;
  if (!isSoftwareGl) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.16,
      0.38,
      0.94,
    );
    composer.addPass(bloomPass);
    heatShimmerPass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uHeat: { value: 0.45 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform float uHeat;
        varying vec2 vUv;
        void main() {
          vec2 uv = vUv;
          float horizonBand = smoothstep(0.15, 0.46, uv.y) * (1.0 - smoothstep(0.46, 0.72, uv.y));
          float shimmer = sin(uv.y * 85.0 + uTime * 3.2) * cos(uv.x * 38.0 - uTime * 2.1);
          uv.x += shimmer * 0.00055 * uHeat * horizonBand;
          vec4 tex = texture2D(tDiffuse, clamp(uv, 0.001, 0.999));
          float vig = 1.0 - dot((vUv - 0.5) * 1.15, (vUv - 0.5) * 1.15) * 0.14;
          gl_FragColor = vec4(tex.rgb * vig, tex.a);
        }
      `,
    });
    composer.addPass(heatShimmerPass);
    composer.addPass(new OutputPass());
  }

  // Sky Dome, Stars & Lighting
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x2867a8) },
    uHorizonColor: { value: new THREE.Color(0xedd1a9) },
    uGroundColor: { value: new THREE.Color(0xc29e70) },
    uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.3).normalize() },
    uSunColor: { value: new THREE.Color(0xfff1d0) },
    uHaze: { value: 0.35 },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(5600, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGroundColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uHaze;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = dir.y;
          vec3 col = h >= 0.0
            ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.52))
            : mix(uHorizonColor, uGroundColor, pow(clamp(-h * 2.5, 0.0, 1.0), 0.7));
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 220.0) * 1.4;
          col += uSunColor * pow(sunDot, 16.0) * (0.24 + uHaze * 0.25);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  scene.add(skyDome);

  const starCount = 850;
  const starGeo = new THREE.BufferGeometry();
  const starArr = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const th = (i * 2.39996) % (Math.PI * 2);
    const ph = Math.acos(0.08 + ((i * 7919) % 1000) / 1100);
    const r = 4600;
    starArr[i * 3] = r * Math.sin(ph) * Math.cos(th);
    starArr[i * 3 + 1] = r * Math.cos(ph);
    starArr[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starArr, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xf8fafc,
    size: 16,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  scene.add(starPoints);

  const hemiLight = new THREE.HemisphereLight(0xd9e8ff, 0x9e7a4f, 0.72);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.5);
  sunLight.position.set(600, 900, 420);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(isMobileDevice ? 1024 : 2048, isMobileDevice ? 1024 : 2048);
  sunLight.shadow.camera.near = 100;
  sunLight.shadow.camera.far = 3600;
  sunLight.shadow.camera.left = -1250;
  sunLight.shadow.camera.right = 1250;
  sunLight.shadow.camera.top = 1250;
  sunLight.shadow.camera.bottom = -1250;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.35;
  scene.add(sunLight);

  const nightLightGroup = new THREE.Group();
  nightLightGroup.visible = false;
  [
    [KEY_POINTS.ptKhufu.x, 22, KEY_POINTS.ptKhufu.z + 130, 0xfbbf24, 380],
    [KEY_POINTS.ptKhafre.x + 120, 26, KEY_POINTS.ptKhafre.z + 120, 0xf59e0b, 360],
    [KEY_POINTS.ptMenk.x + 70, 22, KEY_POINTS.ptMenk.z + 80, 0xfbbf24, 280],
    [KEY_POINTS.ptSphinx.x + 35, 16, KEY_POINTS.ptSphinx.z, 0x38bdf8, 220],
  ].forEach(([lx, ly, lz, col, dist]) => {
    const pl = new THREE.PointLight(col, 650, dist, 1.5);
    pl.position.set(lx, getTerrainHeight(lx, lz) + ly, lz);
    nightLightGroup.add(pl);
  });
  scene.add(nightLightGroup);

  setProgress(32);

  // Build Materials, Terrain, Monuments & Environment
  const worldRoot = new THREE.Group();
  worldRoot.name = 'Giza_World_Root';
  scene.add(worldRoot);

  const materials = createMaterials(renderer);
  const terrain = buildPlateauTerrain(worldRoot, materials, isMobileDevice);
  setProgress(56);

  const monumentBuild = buildMonuments(worldRoot, materials, { terrain, getTerrainHeight });
  setProgress(78);

  const envDetails = buildEnvironmentDetails(worldRoot, scene, materials, {
    registerModern: monumentBuild.registerModern,
    isMobileDevice,
    prefersReducedMotion,
  });

  // Hover highlight ring
  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.0, 48),
    new THREE.MeshBasicMaterial({
      color: 0xf4c47f,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.visible = false;
  scene.add(hoverRing);

  // Measure group
  const measureGroup = new THREE.Group();
  measureGroup.name = 'Giza_Measure_Overlay';
  scene.add(measureGroup);

  // Comfort Meter & GPS Controllers
  const comfort = createComfortMeterController({
    getLang: () => currentLang,
    getSolarHour: () => currentSolarHour,
  });

  function flyTo(posVec, tgtVec) {
    flyAnim = {
      t: 0,
      p0: camera.position.clone(),
      p1: posVec.clone(),
      t0: controls.target.clone(),
      t1: tgtVec.clone(),
    };
  }

  function showInfoCard(id) {
    const m = MONUMENTS.find((x) => x.id === id);
    if (!m) return;
    activeInfoId = id;
    comfort.setZoneFromMonument(id);

    const card = document.getElementById('infoCard');
    if (!card) return;
    const isAr = currentLang === 'ar';
    const setText = (elId, txt) => {
      const el = document.getElementById(elId);
      if (el) el.textContent = txt;
    };
    setText('icTitle', isAr ? m.nameAr : m.name);
    setText('icEra', `${isAr ? m.builderAr : m.builder} · ${isAr ? m.eraAr : m.era}`);
    setText('icDims', isAr ? m.dimensionsAr : m.dimensions);
    const utm = latLonToUTM36R(m.lat, m.lon);
    setText(
      'icGps',
      `WGS84: ${m.lat.toFixed(6)}°N, ${m.lon.toFixed(6)}°E · Zone ${m.geofenceRadius} m · UTM ${Math.round(utm.easting)}E ${Math.round(utm.northing)}N`,
    );
    setText('icDesc', isAr ? m.descAr : m.desc);
    setText('icSources', `${isAr ? 'المصادر' : 'Sources'}: ${m.sources}`);
    const approxEl = document.getElementById('icApprox');
    if (approxEl) {
      approxEl.style.display = m.approx ? 'inline-block' : 'none';
      approxEl.textContent = isAr ? 'إحداثيات تقريبية' : 'Approximate coordinates';
    }
    card.style.display = 'block';
    card.setAttribute('data-monument', id);
    document.querySelectorAll('.mon-item').forEach((btn) => {
      btn.classList.toggle('active-mon', btn.dataset.id === id);
    });
  }

  function closeInfoCard() {
    const card = document.getElementById('infoCard');
    if (card) card.style.display = 'none';
    activeInfoId = null;
  }

  function stepInfoCard(delta) {
    if (!MONUMENTS.length) return;
    const idx = activeInfoId ? MONUMENTS.findIndex((m) => m.id === activeInfoId) : -1;
    const next = MONUMENTS[(idx + delta + MONUMENTS.length) % MONUMENTS.length];
    selectMonument(next.id);
  }

  function selectMonument(id) {
    const m = MONUMENTS.find((x) => x.id === id);
    if (!m) return;
    const w = gpsToWorld(m.lat, m.lon);
    const gy = getTerrainHeight(w.x, w.z);
    const [ox, oy, oz] = m.camOffset || [180, 95, 180];
    flyTo(
      new THREE.Vector3(w.x + ox, gy + oy, w.z + oz),
      new THREE.Vector3(w.x, gy + (m.targetY || 18), w.z),
    );
    showInfoCard(id);
  }

  const gps = createGpsController({
    scene,
    monuments: MONUMENTS,
    getTerrainHeight,
    getLang: () => currentLang,
    flyTo,
    showInfoCard,
    showToast,
    onZoneDetected: (monumentId) => comfort.setZoneFromMonument(monumentId),
    isTourActive: () => tourActive,
  });

  // Solar Lighting
  function setSun(hour) {
    currentSolarHour = Math.max(0, Math.min(24, Number(hour)));
    const slider = document.getElementById('sunSlider');
    if (slider) slider.value = String(currentSolarHour);
    const hh = Math.floor(currentSolarHour);
    const mm = Math.round((currentSolarHour - hh) * 60) % 60;
    const badge = document.getElementById('sunTimeBadge');
    if (badge) {
      badge.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} EET`;
    }

    const dayFrac = (currentSolarHour - 6) / 12; // 0 at 06:00, 0.5 at 12:00, 1 at 18:00
    const elev = Math.sin(dayFrac * Math.PI);
    const az = (dayFrac - 0.5) * Math.PI * 0.92;
    const isNight = elev < -0.06;

    const sunDir = new THREE.Vector3(
      Math.sin(az) * Math.cos(Math.max(elev, -0.2)),
      Math.max(elev, 0.08),
      Math.cos(az) * 0.52 + 0.35,
    ).normalize();
    sunLight.position.copy(sunDir).multiplyScalar(1400);
    skyUniforms.uSunDir.value.copy(sunDir);

    if (isNight) {
      sunLight.intensity = 0.25;
      sunLight.color.setHex(0x8bb4e8);
      hemiLight.intensity = 0.36;
      hemiLight.color.setHex(0x3a5b8c);
      hemiLight.groundColor.setHex(0x231d16);
      skyUniforms.uTopColor.value.setHex(0x091326);
      skyUniforms.uHorizonColor.value.setHex(0x1b2b44);
      skyUniforms.uGroundColor.value.setHex(0x16120e);
      skyUniforms.uSunColor.value.setHex(0x9ec5f8);
      skyUniforms.uHaze.value = 0.12;
      scene.fog.color.setHex(0x162235);
      starMat.opacity = 0.85;
      nightLightGroup.visible = true;
      if (heatShimmerPass) heatShimmerPass.uniforms.uHeat.value = 0.0;
    } else if (elev < 0.28) {
      // Dawn / Sunset golden hour
      const t = Math.max(0, elev / 0.28);
      sunLight.intensity = 1.2 + t * 1.1;
      sunLight.color.setHex(0xffb470);
      hemiLight.intensity = 0.5 + t * 0.22;
      hemiLight.color.setHex(0xffd2a6);
      hemiLight.groundColor.setHex(0x7c5838);
      skyUniforms.uTopColor.value.setHex(0x274d7e);
      skyUniforms.uHorizonColor.value.setHex(0xf3a86b);
      skyUniforms.uGroundColor.value.setHex(0x9b724d);
      skyUniforms.uSunColor.value.setHex(0xffc985);
      skyUniforms.uHaze.value = 0.65;
      scene.fog.color.setHex(0xdca87c);
      starMat.opacity = Math.max(0, 0.32 - t * 0.32);
      nightLightGroup.visible = elev < 0.08;
      if (heatShimmerPass) heatShimmerPass.uniforms.uHeat.value = 0.22;
    } else {
      // Bright Egyptian daylight
      const mid = Math.min(1, (elev - 0.28) / 0.72);
      sunLight.intensity = 2.3 + mid * 0.45;
      sunLight.color.setHex(0xfff3db);
      hemiLight.intensity = 0.72 + mid * 0.14;
      hemiLight.color.setHex(0xd6e8ff);
      hemiLight.groundColor.setHex(0x9c7b52);
      skyUniforms.uTopColor.value.setHex(0x2666ab);
      skyUniforms.uHorizonColor.value.setHex(0xecd3ad);
      skyUniforms.uGroundColor.value.setHex(0xc29f72);
      skyUniforms.uSunColor.value.setHex(0xfff2cf);
      skyUniforms.uHaze.value = 0.35 + mid * 0.15;
      scene.fog.color.setHex(0xddc4a0);
      starMat.opacity = 0;
      nightLightGroup.visible = false;
      if (heatShimmerPass) heatShimmerPass.uniforms.uHeat.value = 0.42 + mid * 0.45;
    }

    comfort.render();
    if (rootEl) rootEl.dataset.solarHour = currentSolarHour.toFixed(2);
  }

  // Era, X-Ray, Nav Mode, Quality, Layers
  function setEra(mode) {
    eraMode = mode === 'ancient' ? 'ancient' : 'modern';
    eraMorphTarget = eraMode === 'ancient' ? 1 : 0;
    document.getElementById('btnModern')?.classList.toggle('active', eraMode === 'modern');
    document.getElementById('btnAncient')?.classList.toggle('active', eraMode === 'ancient');
    if (rootEl) rootEl.dataset.era = eraMode;
  }

  function setNavMode(mode) {
    navMode = mode === 'walk' ? 'walk' : 'orbit';
    document.getElementById('btnOrbit')?.classList.toggle('active', navMode === 'orbit');
    document.getElementById('btnWalk')?.classList.toggle('active', navMode === 'walk');
    const hint = document.getElementById('modeHint');
    if (hint) {
      hint.textContent =
        navMode === 'walk'
          ? currentLang === 'ar'
            ? 'وضع المشي والتسلق · WASD للمشي على التضاريس والأهرامات'
            : 'Walk & Climb · WASD walks terrain & stepped pyramids'
          : currentLang === 'ar'
            ? 'الماوس: دوران/تكبير · WASD/الأسهم للتحرك · Space/C أعلى/أسفل'
            : 'Mouse: Orbit/Zoom · WASD/Arrows move · Space/C up/down';
    }
    if (navMode === 'walk') {
      const groundY = getWalkableSurfaceY(camera.position.x, camera.position.z, monumentBuild.climbablePyramids);
      camera.position.y = Math.max(groundY + 2.2, Math.min(camera.position.y, groundY + 18));
    }
    if (rootEl) rootEl.dataset.navMode = navMode;
  }

  function setQuality(level) {
    qualityLevel = level;
    ['High', 'Med', 'Low'].forEach((k) => {
      document.getElementById(`btnQ${k}`)?.classList.toggle('active', k.toLowerCase() === level);
    });
    if (isSoftwareGl) {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
      return;
    }
    if (level === 'high') {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      sunLight.castShadow = true;
    } else if (level === 'med') {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = true;
      sunLight.castShadow = true;
    } else {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
      sunLight.castShadow = false;
    }
  }

  const xrayOriginalMats = monumentBuild.xrayShellMeshes.map((mesh) => mesh.material);

  function toggleXRay() {
    xrayActive = !xrayActive;
    document.getElementById('btnXRay')?.classList.toggle('active', xrayActive);
    monumentBuild.chambersGroup.visible = xrayActive;
    monumentBuild.xrayShellMeshes.forEach((mesh, i) => {
      mesh.material = xrayActive ? materials.xrayShellMat : xrayOriginalMats[i];
    });
    if (xrayActive) {
      selectMonument('khufu');
    }
    if (rootEl) rootEl.dataset.xray = String(xrayActive);
  }

  function toggleLabels() {
    labelsVisible = !labelsVisible;
    document.getElementById('btnLabels')?.classList.toggle('active', labelsVisible);
    const box = document.getElementById('labelsContainer');
    if (box) box.style.display = labelsVisible ? 'block' : 'none';
  }

  function toggleGrid() {
    envDetails.gpsGridGroup.visible = !envDetails.gpsGridGroup.visible;
    document.getElementById('btnGrid')?.classList.toggle('active', envDetails.gpsGridGroup.visible);
  }

  function toggleAlignments() {
    envDetails.alignGroup.visible = !envDetails.alignGroup.visible;
    document.getElementById('btnAlign')?.classList.toggle('active', envDetails.alignGroup.visible);
  }

  function toggleMeasure() {
    measureMode = !measureMode;
    document.getElementById('btnMeasure')?.classList.toggle('active', measureMode);
    if (!measureMode) {
      measurePts = [];
      clearGroupAndDispose(measureGroup);
      const out = document.getElementById('measureResult');
      if (out) out.textContent = '';
    } else {
      const out = document.getElementById('measureResult');
      if (out) {
        out.textContent =
          currentLang === 'ar'
            ? 'انقر على نقطتين في المشهد لقياس المسافة والانحدار...'
            : 'Click two points on the plateau to measure distance & slope...';
      }
    }
  }

  function resetOverview() {
    setNavMode('orbit');
    flyTo(new THREE.Vector3(275, 195, -515), new THREE.Vector3(-140, 22, 220));
  }

  function flyToPanorama() {
    selectMonument('panorama');
  }

  // Guided Tour
  function renderTourStep() {
    const id = TOUR_IDS[tourIdx];
    const m = MONUMENTS.find((x) => x.id === id);
    if (!m) return;
    const isAr = currentLang === 'ar';
    const banner = document.getElementById('tourBanner');
    const stepEl = document.getElementById('tourStepLabel');
    const textEl = document.getElementById('tourText');
    if (stepEl) {
      stepEl.textContent = isAr
        ? `الجولة الإرشادية ${tourIdx + 1} / ${TOUR_IDS.length} · ${m.nameAr}`
        : `Guided Tour ${tourIdx + 1} / ${TOUR_IDS.length} · ${m.name}`;
    }
    if (textEl) textEl.textContent = isAr ? m.descAr : m.desc;
    if (banner) banner.style.display = 'block';
    selectMonument(id);
    gps.syncProximityBannerPosition();
  }

  function toggleTour() {
    tourActive = !tourActive;
    document.getElementById('btnTour')?.classList.toggle('active', tourActive);
    const banner = document.getElementById('tourBanner');
    if (tourActive) {
      tourIdx = 0;
      renderTourStep();
    } else if (banner) {
      banner.style.display = 'none';
      gps.syncProximityBannerPosition();
    }
  }

  function nextTour(delta) {
    if (!tourActive) return;
    tourIdx = (tourIdx + delta + TOUR_IDS.length) % TOUR_IDS.length;
    renderTourStep();
  }

  function toggleHelp() {
    const modal = document.getElementById('helpModal');
    if (!modal) return;
    const isOpen = modal.style.display === 'flex';
    modal.style.display = isOpen ? 'none' : 'flex';
  }

  function togglePanel(panelId) {
    const el = document.getElementById(panelId);
    if (!el) return;
    el.classList.toggle('collapsed');
  }

  // Share View URL hash & restore
  function shareView() {
    const params = new URLSearchParams({
      cx: camera.position.x.toFixed(1),
      cy: camera.position.y.toFixed(1),
      cz: camera.position.z.toFixed(1),
      tx: controls.target.x.toFixed(1),
      ty: controls.target.y.toFixed(1),
      tz: controls.target.z.toFixed(1),
      sun: currentSolarHour.toFixed(2),
      era: eraMode,
      xray: xrayActive ? '1' : '0',
      lang: currentLang,
    });
    const hash = `#${params.toString()}`;
    window.history.replaceState(null, '', hash);
    const fullUrl = window.location.href;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(fullUrl).catch(() => {});
    }
    showToast(
      currentLang === 'ar'
        ? 'تم تحديث رابط العرض ونسخه إلى الحافظة.'
        : 'View link updated in URL and copied to clipboard.',
      'success',
    );
  }

  function applyHashState() {
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) return;
    const p = new URLSearchParams(raw);
    const nums = ['cx', 'cy', 'cz', 'tx', 'ty', 'tz'].map((k) => Number(p.get(k)));
    if (nums.every(Number.isFinite)) {
      camera.position.set(nums[0], nums[1], nums[2]);
      controls.target.set(nums[3], nums[4], nums[5]);
      controls.update();
    }
    if (p.has('sun') && Number.isFinite(Number(p.get('sun')))) {
      setSun(Number(p.get('sun')));
    }
    if (p.get('era') === 'ancient') setEra('ancient');
    if (p.get('xray') === '1' && !xrayActive) toggleXRay();
    if (p.get('lang') === 'ar' && currentLang !== 'ar') toggleLang();
  }

  // Monument Directory List (native <button> elements)
  function populateDirectory(filterText = '') {
    const list = document.getElementById('monList');
    if (!list) return;
    const q = filterText.trim().toLowerCase();
    const isAr = currentLang === 'ar';
    list.innerHTML = '';
    MONUMENTS.forEach((m) => {
      const title = isAr ? m.nameAr : m.name;
      const sub = isAr ? m.descAr : m.desc;
      if (
        q &&
        !m.name.toLowerCase().includes(q) &&
        !m.nameAr.toLowerCase().includes(q) &&
        !m.id.toLowerCase().includes(q)
      ) {
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mon-item';
      btn.dataset.id = m.id;
      if (m.id === activeInfoId) btn.classList.add('active-mon');

      const nameSpan = document.createElement('span');
      nameSpan.className = 'mon-name';
      nameSpan.textContent = title;

      const metaSpan = document.createElement('span');
      metaSpan.className = 'mon-meta';
      metaSpan.textContent = `${m.lat.toFixed(4)}°N, ${m.lon.toFixed(4)}°E · ${m.geofenceRadius}m`;

      const descSpan = document.createElement('span');
      descSpan.className = 'mon-desc';
      descSpan.textContent = sub;

      btn.append(nameSpan, metaSpan, descSpan);
      btn.addEventListener('click', () => selectMonument(m.id));
      list.appendChild(btn);
    });
  }

  // 3D Projected Labels (native <button class="label-tag">)
  const labelContainer = document.getElementById('labelsContainer');
  const labelNodes = [];
  if (labelContainer) {
    labelContainer.innerHTML = '';
    monumentBuild.labelData.forEach((ld) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'label-tag';
      btn.dataset.id = ld.id;
      const m = MONUMENTS.find((x) => x.id === ld.id);
      btn.textContent = ld.name || (m ? m.name : ld.id);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectMonument(ld.id);
      });
      labelContainer.appendChild(btn);
      labelNodes.push({ el: btn, data: ld, vec: new THREE.Vector3(ld.x, ld.y, ld.z) });
    });
  }

  // Bilingual EN / AR RTL updates
  function updateLangTexts() {
    const isAr = currentLang === 'ar';
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
    document.documentElement.lang = isAr ? 'ar' : 'en';
    if (rootEl) rootEl.dataset.lang = currentLang;

    const map = {
      appTitle: isAr ? 'هضبة الجيزة 3D' : 'Giza Plateau 3D',
      secEraText: isAr ? 'الحقبة الزمنية' : 'Time Era',
      btnModern: isAr ? 'الحاضر' : 'Modern Today',
      btnAncient: isAr ? '2500 ق.م' : '2500 BC Built',
      secSunText: isAr ? 'موقع الشمس' : 'Egypt Solar Time',
      btnDawn: isAr ? 'الفجر' : 'Dawn',
      btnNoon: isAr ? 'الظهر' : 'Noon',
      btnSunset: isAr ? 'الغروب' : 'Sunset',
      btnNight: isAr ? 'الليل' : 'Night',
      comfortTitleText: isAr ? 'مؤشر الراحة الذكي' : 'Smart Comfort Meter',
      secNavText: isAr ? 'التنقل والطبقات' : 'Navigation & Layers',
      btnOrbit: isAr ? 'مدار حر' : 'Orbit',
      btnWalk: isAr ? 'مشي وتسلق' : 'Walk & Climb',
      btnXRay: isAr ? 'أشعة الحجرات' : 'X-Ray Chambers',
      btnTour: isAr ? 'جولة إرشادية' : 'Guided Tour',
      btnMeasure: isAr ? 'قياس المسافة' : 'Measure 2-Pt',
      btnLabels: isAr ? 'التسميات' : '3D Labels',
      btnGrid: isAr ? 'شبكة GPS' : 'GPS Grid',
      btnAlign: isAr ? 'المحاور' : 'Alignments',
      btnOverview: isAr ? 'نظرة شاملة' : 'Overview',
      btnPano: isAr ? 'بانوراما' : 'Panorama',
      btnShare: isAr ? 'مشاركة العرض' : 'Share View',
      btnHelp: isAr ? 'دليل الاستخدام' : 'Help (?)',
      secQualityText: isAr ? 'جودة الرسوميات' : 'Visual Quality',
      dirTitle: isAr ? 'المعالم و GPS' : 'Monuments & GPS',
      secTrackerText: isAr ? 'تتبع الزائر المباشر' : 'Live Visitor Tracker',
      btnLiveGps: isAr ? 'GPS مباشر' : 'Live GPS',
      btnSimWalk: isAr ? 'مشي تجريبي' : 'Simulated Walk',
      secGpsJumpText: isAr ? 'انتقال بإحداثيات WGS84' : 'Jump to WGS84 GPS',
      btnGpsGo: isAr ? 'انتقال' : 'Go',
      secRouteText: isAr ? 'مسار المشي' : 'Walking Route',
      btnRouteGo: isAr ? 'رسم المسار' : 'Route',
      btnRouteClear: isAr ? 'مسح' : 'Clear',
      btnLang: isAr ? 'EN' : 'AR',
      minimapLabel: isAr ? 'خريطة الهضبة' : 'Plateau Map',
      btnTourPrev: isAr ? 'السابق' : 'Prev',
      btnTourNext: isAr ? 'التالي' : 'Next',
      btnTourEnd: isAr ? 'إنهاء' : 'End',
      icPrevBtn: isAr ? 'السابق' : 'Prev',
      icNextBtn: isAr ? 'التالي' : 'Next',
    };

    Object.entries(map).forEach(([id, txt]) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    });

    const searchEl = document.getElementById('monSearch');
    if (searchEl) {
      searchEl.placeholder = isAr ? 'ابحث عن معلم أثري...' : 'Filter monuments...';
    }
    const gpsInput = document.getElementById('gpsInput');
    if (gpsInput) {
      gpsInput.placeholder = isAr ? '29.97526, 31.13758' : '29.97526, 31.13758';
    }

    labelNodes.forEach(({ el, data }) => {
      const m = MONUMENTS.find((x) => x.id === data.id);
      if (isAr) {
        el.textContent = data.nameAr || (m ? m.nameAr : data.name);
      } else {
        el.textContent = data.name || (m ? m.name : data.id);
      }
    });

    setNavMode(navMode);
    populateDirectory(searchEl?.value || '');
    gps.refreshLanguage();
    comfort.render();
    if (activeInfoId) showInfoCard(activeInfoId);
    if (tourActive) renderTourStep();
  }

  function toggleLang() {
    currentLang = currentLang === 'en' ? 'ar' : 'en';
    updateLangTexts();
  }

  // Keyboard & Touch Navigation
  const keys = {};
  let touchMoveX = 0;
  let touchMoveY = 0;
  let touchVert = 0;

  const onKeyDown = (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (k === 'm') toggleMeasure();
    else if (k === 'l') toggleLabels();
    else if (k === 't') toggleTour();
    else if (k === 'h' || k === '?') toggleHelp();
    else if (k === 'escape') {
      closeInfoCard();
      const modal = document.getElementById('helpModal');
      if (modal) modal.style.display = 'none';
      if (measureMode) toggleMeasure();
    }
  };
  const onKeyUp = (e) => {
    keys[e.key.toLowerCase()] = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Touch joystick & Pass 1 Fix (c): touchcancel on vertical buttons
  const joyBase = document.getElementById('joyBase');
  const joyKnob = document.getElementById('joyKnob');
  const cleanups = [];
  if (joyBase && joyKnob) {
    let joyActive = false;
    const updateJoy = (clientX, clientY) => {
      const rect = joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.38;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      touchMoveX = dx / maxR;
      touchMoveY = -dy / maxR;
    };
    const resetJoy = () => {
      joyActive = false;
      touchMoveX = 0;
      touchMoveY = 0;
      joyKnob.style.transform = 'translate(0px, 0px)';
    };
    const onJoyStart = (e) => {
      joyActive = true;
      const t = e.touches ? e.touches[0] : e;
      updateJoy(t.clientX, t.clientY);
    };
    const onJoyMove = (e) => {
      if (!joyActive) return;
      e.preventDefault();
      const t = e.touches ? e.touches[0] : e;
      updateJoy(t.clientX, t.clientY);
    };
    joyBase.addEventListener('touchstart', onJoyStart, { passive: true });
    joyBase.addEventListener('touchmove', onJoyMove, { passive: false });
    joyBase.addEventListener('touchend', resetJoy);
    joyBase.addEventListener('touchcancel', resetJoy);
    cleanups.push(() => {
      joyBase.removeEventListener('touchstart', onJoyStart);
      joyBase.removeEventListener('touchmove', onJoyMove);
      joyBase.removeEventListener('touchend', resetJoy);
      joyBase.removeEventListener('touchcancel', resetJoy);
    });
  }

  const bindVertBtn = (id, dir) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    const start = (e) => {
      e.preventDefault();
      touchVert = dir;
    };
    const stop = () => {
      touchVert = 0;
    };
    btn.addEventListener('touchstart', start, { passive: false });
    btn.addEventListener('touchend', stop);
    btn.addEventListener('touchcancel', stop);
    btn.addEventListener('mousedown', start);
    btn.addEventListener('mouseup', stop);
    btn.addEventListener('mouseleave', stop);
    cleanups.push(() => {
      btn.removeEventListener('touchstart', start);
      btn.removeEventListener('touchend', stop);
      btn.removeEventListener('touchcancel', stop);
      btn.removeEventListener('mousedown', start);
      btn.removeEventListener('mouseup', stop);
      btn.removeEventListener('mouseleave', stop);
    });
  };
  bindVertBtn('touchUpBtn', 1);
  bindVertBtn('touchDownBtn', -1);

  // Raycasting for Monument Picking, Hover Ring & 2-Point Measure
  const raycaster = new THREE.Raycaster();
  const mouseNdc = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

  const onPointerDown = (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e) => {
    if (isSoftwareGl) return;
    const rect = renderer.domElement.getBoundingClientRect();
    mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouseNdc, camera);
    const hits = raycaster.intersectObjects(monumentBuild.landmarkPickables, false);
    if (hits.length > 0 && hits[0].object.userData?.monumentId) {
      const m = MONUMENTS.find((x) => x.id === hits[0].object.userData.monumentId);
      if (m) {
        const w = gpsToWorld(m.lat, m.lon);
        const gy = getTerrainHeight(w.x, w.z);
        const rad = Math.max(24, m.radius || 45);
        hoverRing.position.set(w.x, gy + 1.2, w.z);
        hoverRing.scale.set(rad, rad, 1);
        hoverRing.visible = true;
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
    }
    hoverRing.visible = false;
    renderer.domElement.style.cursor = measureMode ? 'crosshair' : 'grab';
  };

  const onCanvasClick = (e) => {
    const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (moved > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouseNdc, camera);

    if (measureMode) {
      const hits = raycaster.intersectObjects(monumentBuild.pickableObjects, false);
      if (!hits.length) return;
      const pt = hits[0].point.clone();
      if (measurePts.length >= 2) {
        measurePts = [];
        clearGroupAndDispose(measureGroup);
      }
      measurePts.push(pt);
      const b = makeBeacon(measurePts.length === 1 ? 0x38bdf8 : 0x34d399, 18);
      b.position.copy(pt);
      measureGroup.add(b);
      if (measurePts.length === 2) {
        const [a, c] = measurePts;
        measureGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([
              a.clone().add(new THREE.Vector3(0, 1.5, 0)),
              c.clone().add(new THREE.Vector3(0, 1.5, 0)),
            ]),
            new THREE.LineBasicMaterial({ color: 0xfbbf24 }),
          ),
        );
        const gA = worldToGps(a.x, a.z);
        const gB = worldToGps(c.x, c.z);
        const met = geodesicMetrics(gA, gB);
        const dY = c.y - a.y;
        const slopeDeg = (Math.atan2(Math.abs(dY), Math.max(0.1, met.dist)) * 180) / Math.PI;
        const out = document.getElementById('measureResult');
        if (out) {
          const dTxt = met.dist >= 1000 ? `${(met.dist / 1000).toFixed(2)} km` : `${met.dist.toFixed(1)} m`;
          out.textContent =
            currentLang === 'ar'
              ? `المسافة: ${dTxt} · الاتجاه: ${met.bearing.toFixed(0)}° · فرق الارتفاع: ${dY.toFixed(1)} م (${slopeDeg.toFixed(1)}°)`
              : `Dist: ${dTxt} · Bearing: ${met.bearing.toFixed(0)}° · ΔElev: ${dY.toFixed(1)} m (${slopeDeg.toFixed(1)}°)`;
        }
      }
      return;
    }

    const hits = raycaster.intersectObjects(monumentBuild.landmarkPickables, false);
    if (hits.length > 0 && hits[0].object.userData?.monumentId) {
      showInfoCard(hits[0].object.userData.monumentId);
    }
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('click', onCanvasClick);

  // Minimap Rendering & Click-to-Teleport
  const mmCanvas = document.getElementById('minimap');
  const mmCtx = mmCanvas ? mmCanvas.getContext('2d') : null;
  const worldToMM = (wx, wz) => ({
    mx: ((wx + 950) / 1700) * 168,
    my: ((wz + 300) / 1450) * 168,
  });

  if (mmCanvas) {
    const onMinimapClick = (e) => {
      const r = mmCanvas.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width;
      const ny = (e.clientY - r.top) / r.height;
      const wx = nx * 1700 - 950;
      const wz = ny * 1450 - 300;
      const gy = getTerrainHeight(wx, wz);
      flyTo(new THREE.Vector3(wx + 140, gy + 125, wz + 140), new THREE.Vector3(wx, gy + 10, wz));
    };
    mmCanvas.addEventListener('click', onMinimapClick);
    cleanups.push(() => mmCanvas.removeEventListener('click', onMinimapClick));
  }

  function drawMinimap() {
    if (!mmCtx) return;
    mmCtx.clearRect(0, 0, 168, 168);
    mmCtx.fillStyle = '#1b150f';
    mmCtx.fillRect(0, 0, 168, 168);

    // Subtle elevation contour lines
    mmCtx.strokeStyle = 'rgba(217, 179, 130, 0.14)';
    mmCtx.lineWidth = 1;
    for (let gx = 24; gx < 168; gx += 28) {
      mmCtx.beginPath();
      mmCtx.moveTo(gx, 0);
      mmCtx.lineTo(gx, 168);
      mmCtx.stroke();
    }
    for (let gy = 24; gy < 168; gy += 28) {
      mmCtx.beginPath();
      mmCtx.moveTo(0, gy);
      mmCtx.lineTo(168, gy);
      mmCtx.stroke();
    }

    // Active walking route
    const route = gps.getActiveRouteCoords();
    if (route) {
      const p1 = worldToMM(route.x1, route.z1);
      const p2 = worldToMM(route.x2, route.z2);
      mmCtx.strokeStyle = '#fbbf24';
      mmCtx.lineWidth = 2;
      mmCtx.beginPath();
      mmCtx.moveTo(p1.mx, p1.my);
      mmCtx.lineTo(p2.mx, p2.my);
      mmCtx.stroke();
    }

    // Pyramids & Sphinx footprints
    const drawSq = (pt, size, fill) => {
      const p = worldToMM(pt.x, pt.z);
      mmCtx.fillStyle = fill;
      mmCtx.fillRect(p.mx - size / 2, p.my - size / 2, size, size);
    };
    drawSq(KEY_POINTS.ptKhufu, 15, '#e8c488');
    drawSq(KEY_POINTS.ptKhafre, 14, '#e3be82');
    drawSq(KEY_POINTS.ptMenk, 8, '#d4aa72');
    const sp = worldToMM(KEY_POINTS.ptSphinx.x, KEY_POINTS.ptSphinx.z);
    mmCtx.fillStyle = '#38bdf8';
    mmCtx.fillRect(sp.mx - 4, sp.my - 2, 8, 4);

    // Live GPS / Simulated Walk tracker marker
    const tr = gps.getTrackerPosition();
    if (tr) {
      const tp = worldToMM(tr.x, tr.z);
      mmCtx.fillStyle = '#38bdf8';
      mmCtx.beginPath();
      mmCtx.arc(tp.mx, tp.my, 4.2, 0, Math.PI * 2);
      mmCtx.fill();
      mmCtx.strokeStyle = '#e0f2fe';
      mmCtx.lineWidth = 1.4;
      mmCtx.stroke();
    }

    // Camera position & heading cone
    const cp = worldToMM(camera.position.x, camera.position.z);
    const tp = worldToMM(controls.target.x, controls.target.z);
    const ang = Math.atan2(tp.my - cp.my, tp.mx - cp.mx);
    mmCtx.fillStyle = 'rgba(244, 196, 127, 0.25)';
    mmCtx.beginPath();
    mmCtx.moveTo(cp.mx, cp.my);
    mmCtx.arc(cp.mx, cp.my, 24, ang - 0.42, ang + 0.42);
    mmCtx.closePath();
    mmCtx.fill();

    mmCtx.fillStyle = '#f4c47f';
    mmCtx.beginPath();
    mmCtx.arc(cp.mx, cp.my, 3.2, 0, Math.PI * 2);
    mmCtx.fill();
  }

  // Resize handler
  const onResize = () => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (composer) composer.setSize(w, h);
    if (bloomPass) bloomPass.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  // Software GL GPU-fence pacing helper
  function afterDraw(cb) {
    if (disposed) return;
    const gl = renderer.getContext();
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.clientWaitSync(sync, 0, 0);
        if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
          gl.deleteSync(sync);
          pendingTimerId = window.setTimeout(cb, 80);
        } else {
          pendingTimerId = window.setTimeout(poll, 5);
        }
      };
      pendingTimerId = window.setTimeout(poll, 5);
    } else {
      pendingTimerId = window.setTimeout(cb, 100);
    }
  }

  // Main Animation Loop
  let rafId = null;
  let pendingTimerId = null;
  let lastFrameMs = performance.now();
  let elapsedTotal = 0;
  let fpsFrames = 0;
  let fpsAccum = 0;
  let uiAccum = 0.1;
  const tmpForward = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const projVec = new THREE.Vector3();

  function animate() {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min((now - lastFrameMs) / 1000, 0.05);
    lastFrameMs = now;
    elapsedTotal += dt;

    // Frame-rate independent camera flight (Pass 1 fix)
    if (flyAnim) {
      const nextT = stepFlyAnimation(flyAnim.t, dt);
      flyAnim.t = nextT;
      const eased =
        nextT < 0.5 ? 4 * nextT * nextT * nextT : 1 - Math.pow(-2 * nextT + 2, 3) / 2;
      camera.position.lerpVectors(flyAnim.p0, flyAnim.p1, eased);
      controls.target.lerpVectors(flyAnim.t0, flyAnim.t1, eased);
      if (nextT >= 1) flyAnim = null;
    }

    // WASD + Touch movement
    let moveF = 0;
    let moveR = 0;
    let moveU = 0;
    if (keys.w || keys.arrowup) moveF += 1;
    if (keys.s || keys.arrowdown) moveF -= 1;
    if (keys.d || keys.arrowright) moveR += 1;
    if (keys.a || keys.arrowleft) moveR -= 1;
    if (keys[' ']) moveU += 1;
    if (keys.c) moveU -= 1;
    moveF += touchMoveY;
    moveR += touchMoveX;
    moveU += touchVert;

    if (moveF !== 0 || moveR !== 0 || moveU !== 0) {
      flyAnim = null;
      const speed = (keys.shift ? 260 : 110) * dt;
      camera.getWorldDirection(tmpForward);
      tmpForward.y = 0;
      if (tmpForward.lengthSq() > 0.0001) tmpForward.normalize();
      tmpRight.crossVectors(tmpForward, tmpUp).normalize();
      const dx = (tmpForward.x * moveF + tmpRight.x * moveR) * speed;
      const dz = (tmpForward.z * moveF + tmpRight.z * moveR) * speed;
      const dy = moveU * speed * 0.7;
      camera.position.x += dx;
      camera.position.z += dz;
      camera.position.y += dy;
      controls.target.x += dx;
      controls.target.z += dz;
      controls.target.y += dy;
    }

    if (navMode === 'walk') {
      const groundY = getWalkableSurfaceY(
        camera.position.x,
        camera.position.z,
        monumentBuild.climbablePyramids,
      );
      const minY = groundY + 2.2;
      if (camera.position.y < minY) {
        const diff = minY - camera.position.y;
        camera.position.y = minY;
        controls.target.y += diff;
      }
    } else {
      const groundY = getTerrainHeight(camera.position.x, camera.position.z);
      if (camera.position.y < groundY + 3) camera.position.y = groundY + 3;
    }

    controls.update();

    // Era Morph animation
    if (Math.abs(eraMorph - eraMorphTarget) > 0.001) {
      eraMorph += (eraMorphTarget - eraMorph) * Math.min(1, dt * 5.2);
      const showAncient = eraMorph > 0.05;
      const showModern = eraMorph < 0.95;
      monumentBuild.eraAncient.forEach((obj) => {
        obj.visible = showAncient;
      });
      monumentBuild.eraModern.forEach((obj) => {
        obj.visible = showModern;
      });
      monumentBuild.ancientRevealGroups.forEach((obj) => {
        if (obj && obj.scale) {
          obj.scale.y = Math.max(0.02, eraMorph);
        }
      });
    }

    // Water ripples & desert dust drift
    if (!prefersReducedMotion) {
      materials.waterNormal.offset.x += dt * 0.03;
      materials.waterNormal.offset.y += dt * 0.018;
      if (envDetails.dustPoints.visible) {
        const pos = envDetails.dustGeo.attributes.position;
        for (let i = 0; i < envDetails.dustCount; i++) {
          let x = pos.getX(i) + dt * 6.5;
          if (x > 500) x = -700;
          pos.setX(i, x);
        }
        pos.needsUpdate = true;
      }
    }

    // GPS Simulated Walk & Walker Beacon Pulse
    gps.update(dt, elapsedTotal, prefersReducedMotion);

    // 3D Projected Labels
    if (labelsVisible && labelNodes.length) {
      const cw = window.innerWidth;
      const ch = window.innerHeight;
      for (let i = 0; i < labelNodes.length; i++) {
        const { el, vec } = labelNodes[i];
        const dist = camera.position.distanceTo(vec);
        projVec.copy(vec).project(camera);
        if (projVec.z < 1 && dist < 1750 && Math.abs(projVec.x) <= 1.05 && Math.abs(projVec.y) <= 1.05) {
          const sx = (projVec.x * 0.5 + 0.5) * cw;
          const sy = (-projVec.y * 0.5 + 0.5) * ch;
          el.style.display = 'block';
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        } else {
          el.style.display = 'none';
        }
      }
    }

    // Throttled HUD telemetry, compass & minimap updates (~10Hz)
    fpsFrames++;
    fpsAccum += dt;
    uiAccum += dt;
    if (fpsAccum >= 0.6) {
      const fpsEl = document.getElementById('fpsBadge');
      if (fpsEl) fpsEl.textContent = `${Math.round(fpsFrames / fpsAccum)} FPS`;
      fpsFrames = 0;
      fpsAccum = 0;
    }
    if (uiAccum >= 0.1) {
      uiAccum = 0;
      const tgtGps = worldToGps(controls.target.x, controls.target.z);
      const camElev = Math.round(camera.position.y + ORIGIN_GPS.elevASL);
      const latEl = document.getElementById('hudLat');
      const lonEl = document.getElementById('hudLon');
      const elevEl = document.getElementById('hudElev');
      const utmEl = document.getElementById('hudUtm');
      if (latEl) latEl.textContent = formatDMS(tgtGps.lat, 'N', 'S');
      if (lonEl) lonEl.textContent = formatDMS(tgtGps.lon, 'E', 'W');
      if (elevEl) elevEl.textContent = `${camElev} m ASL`;
      if (utmEl) {
        const utm = latLonToUTM36R(tgtGps.lat, tgtGps.lon);
        utmEl.textContent = `36R ${Math.round(utm.easting)}E ${Math.round(utm.northing)}N`;
      }

      const compassEl = document.getElementById('compassNeedle');
      if (compassEl) {
        camera.getWorldDirection(tmpForward);
        const deg = (Math.atan2(tmpForward.x, -tmpForward.z) * 180) / Math.PI;
        compassEl.style.transform = `rotate(${-deg.toFixed(1)}deg)`;
      }

      // Sync Comfort Meter zone when no walker is active and user orbits near a landmark
      if (!gps.getTrackerPosition() && !activeInfoId) {
        const near = findMonumentInGeofence(tgtGps.lat, tgtGps.lon, MONUMENTS);
        if (near) comfort.setZoneFromMonument(near.monument.id);
      }

      drawMinimap();
    }

    // Render frame
    if (!isSoftwareGl && composer && qualityLevel === 'high') {
      if (heatShimmerPass) heatShimmerPass.uniforms.uTime.value = elapsedTotal;
      composer.render();
    } else {
      renderer.render(scene, camera);
    }

    if (isSoftwareGl) {
      afterDraw(animate);
    } else {
      rafId = window.requestAnimationFrame(animate);
    }
  }

  // Initial setup
  setQuality(qualityLevel);
  setSun(10.25);
  setEra('modern');
  setNavMode('orbit');
  updateLangTexts();
  applyHashState();
  setProgress(100);

  const loadScreen = document.getElementById('loadingScreen');
  if (loadScreen) {
    loadScreen.style.opacity = '0';
    window.setTimeout(() => {
      loadScreen.style.display = 'none';
    }, 320);
  }
  if (rootEl) rootEl.dataset.ready = 'true';

  animate();

  const api = {
    setEra,
    setSun,
    setNavMode,
    setQuality,
    toggleXRay,
    toggleTour,
    nextTour,
    toggleMeasure,
    toggleLabels,
    toggleGrid,
    toggleAlignments,
    resetOverview,
    flyToPanorama,
    shareView,
    toggleHelp,
    toggleLang,
    togglePanel,
    selectMonument,
    showInfoCard,
    closeInfoCard,
    stepInfoCard,
    filterMonuments: populateDirectory,
    toggleComfort: () => comfort.toggleCollapsed(),
    goToCustomGPS: () => gps.goToCustomGPS(),
    toggleLiveGps: () => gps.toggleLiveGps(),
    toggleSimWalk: () => gps.toggleSimWalk(),
    dismissProximityAlert: () => gps.dismissProximityAlert(),
    buildRoute: () => gps.buildRoute(),
    clearRoute: () => gps.clearRoute(),
  };

  function dispose() {
    disposed = true;
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    if (pendingTimerId !== null) window.clearTimeout(pendingTimerId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('resize', onResize);
    renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
    renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    renderer.domElement.removeEventListener('pointermove', onPointerMove);
    renderer.domElement.removeEventListener('click', onCanvasClick);
    cleanups.forEach((fn) => fn());
    clearGroupAndDispose(measureGroup);
    gps.dispose();
    comfort.dispose();
    controls.dispose();
    if (composer) composer.dispose();
    envTex.dispose();
    pmrem.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode) {
      renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
    document.body.classList.remove('software-gl');
  }

  return { api, dispose };
}
