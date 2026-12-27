import * as THREE from 'three';
import { ORIGIN_GPS, gpsToWorld } from '../utils/gizaLogic';

export function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function smoothNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm(x, y, oct = 3) {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    v += a * smoothNoise(x * f, y * f);
    f *= 2.02;
    a *= 0.5;
  }
  return v;
}

export function createSeededRandom(seed = 2560) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function ensureWhiteColors(geo) {
  if (!geo.attributes.color) {
    const a = new Float32Array(geo.attributes.position.count * 3);
    a.fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  return geo;
}

export function finalizeInstances(inst) {
  inst.instanceMatrix.needsUpdate = true;
  if (typeof inst.computeBoundingSphere === 'function') {
    inst.computeBoundingSphere();
  } else {
    inst.frustumCulled = false;
  }
}

export function buildBoxInstances(specs, mat, name, worldRoot) {
  const inst = new THREE.InstancedMesh(
    ensureWhiteColors(new THREE.BoxGeometry(1, 1, 1)),
    mat,
    specs.length,
  );
  inst.name = name;
  const d = new THREE.Object3D();
  specs.forEach((s, i) => {
    d.position.set(s.x, s.y, s.z);
    d.rotation.set(0, s.ry || 0, 0);
    d.scale.set(s.sx, s.sy, s.sz);
    d.updateMatrix();
    inst.setMatrixAt(i, d.matrix);
  });
  finalizeInstances(inst);
  inst.castShadow = true;
  inst.receiveShadow = true;
  worldRoot.add(inst);
  return inst;
}

export const KEY_POINTS = {
  ptKhufu: gpsToWorld(29.979167, 31.1342),
  ptKhafre: gpsToWorld(29.975975, 31.130735),
  ptMenk: gpsToWorld(29.972499, 31.128248),
  ptSphinx: gpsToWorld(29.97526, 31.13758),
  ptGebel: gpsToWorld(29.9688, 31.1356),
  ptPano: gpsToWorld(29.9678, 31.1215),
};

export function getTerrainHeight(x, z) {
  const { ptKhufu, ptKhafre, ptMenk, ptSphinx, ptGebel, ptPano } = KEY_POINTS;
  let y = 0;
  const dKhafre = Math.hypot(x - ptKhafre.x, z - ptKhafre.z);
  y += 10.2 * Math.exp(-(dKhafre * dKhafre) / (2 * 255 * 255));
  const dMenk = Math.hypot(x - ptMenk.x, z - ptMenk.z);
  y += 6.5 * Math.exp(-(dMenk * dMenk) / (2 * 210 * 210));
  const dPano = Math.hypot(x - ptPano.x, z - ptPano.z);
  y += 14.0 * Math.exp(-(dPano * dPano) / (2 * 380 * 380));
  const dGebel = Math.hypot(x - ptGebel.x, z - ptGebel.z);
  y += 13.5 * Math.exp(-(dGebel * dGebel) / (2 * 95 * 95));

  const escarpX = 360 - 0.16 * (z - 250);
  if (x > escarpX) y -= 38.0 * smoothstep(escarpX, escarpX + 165, x);
  if (z < -265) y -= 24.0 * smoothstep(-265, -430, z);

  const dxS = (x - ptSphinx.x) / 62;
  const dzS = (z - ptSphinx.z) / 34;
  const dSphinx = dxS * dxS + dzS * dzS;
  if (dSphinx < 1.8) y -= 9.2 * Math.exp(-dSphinx * 2.3);

  const dxQ = (x - (ptKhafre.x + 295)) / 145;
  const dzQ = (z - (ptKhafre.z + 185)) / 110;
  const dQ = dxQ * dxQ + dzQ * dzQ;
  if (dQ < 2.2) y -= 4.2 * Math.exp(-dQ * 1.4);

  const dKhufu = Math.hypot(x - ptKhufu.x, z - ptKhufu.z);
  const flatMask =
    smoothstep(145, 220, dKhufu) *
    smoothstep(135, 210, dKhafre) *
    smoothstep(75, 130, dMenk);
  y +=
    flatMask *
    (Math.sin(x * 0.011 + 0.5) * Math.cos(z * 0.01) * 2.8 +
      Math.sin(x * 0.026 - z * 0.019) * 0.9);
  return y;
}

export function getWalkableSurfaceY(x, z, climbablePyramids, currentEra) {
  let y = getTerrainHeight(x, z);
  for (const p of climbablePyramids) {
    const d = Math.max(Math.abs(x - p.x), Math.abs(z - p.z));
    const half = p.base / 2;
    if (d < half) {
      y = Math.max(
        y,
        p.groundY + (currentEra === 'ancient' ? p.ancientH : p.modernH) * (1 - d / half),
      );
    }
  }
  return y;
}

function createNormalMapFromHeight(hBuf, size, strength = 3.0, repeat = 1, maxAniso = 8) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      let nx = -(hBuf[y * size + xp] - hBuf[y * size + xm]) * strength;
      let ny = (hBuf[yp * size + x] - hBuf[ym * size + x]) * strength;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const i = (y * size + x) * 4;
      d[i] = Math.round((nx * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAniso;
  return tex;
}

export function buildMasonryPBR(
  {
    size = 512,
    rows = 18,
    cols = 10,
    baseRGB = [198, 164, 118],
    mortarRGB = [125, 98, 66],
    blockVar = 26,
    chipStrength = 0.25,
    roughMin = 0.65,
    roughMax = 0.96,
    normalStrength = 3.8,
    metalness = 0.02,
    repeat = 1,
  },
  maxAniso = 8,
) {
  const hBuf = new Float32Array(size * size);
  const cAlb = document.createElement('canvas');
  const cRgh = document.createElement('canvas');
  cAlb.width = cRgh.width = size;
  cAlb.height = cRgh.height = size;
  const ctxA = cAlb.getContext('2d');
  const imgA = ctxA.createImageData(size, size);
  const dA = imgA.data;
  const ctxR = cRgh.getContext('2d');
  const imgR = ctxR.createImageData(size, size);
  const dR = imgR.data;
  const rh = size / rows;
  const cw = size / cols;

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / rh);
    const fy = (y - row * rh) / rh;
    const shift = (row % 2) * (cw * 0.5);
    for (let x = 0; x < size; x++) {
      const sx = (x + shift) % size;
      const col = Math.floor(sx / cw);
      const fx = (sx - col * cw) / cw;
      const bRand = hash2(col + row * 31, row * 17);
      const grain = fbm(x * 0.12, y * 0.12, 3);
      const edgeNoise = (grain - 0.5) * 0.08 * chipStrength;
      const bevel = Math.max(
        0,
        Math.min(
          1,
          Math.min(
            (Math.min(fx, 1 - fx) + edgeNoise) * 2.2,
            (Math.min(fy, 1 - fy) + edgeNoise) * 3.0,
          ) / 0.14,
        ),
      );
      const idx = y * size + x;
      hBuf[idx] = bevel * (0.5 + 0.25 * bRand + 0.25 * grain);
      const p = idx * 4;
      const tint = (bRand - 0.5) * blockVar + (grain - 0.5) * 28;
      dA[p] = Math.max(0, Math.min(255, mortarRGB[0] + (baseRGB[0] + tint - mortarRGB[0]) * bevel));
      dA[p + 1] = Math.max(
        0,
        Math.min(255, mortarRGB[1] + (baseRGB[1] + tint - mortarRGB[1]) * bevel),
      );
      dA[p + 2] = Math.max(
        0,
        Math.min(255, mortarRGB[2] + (baseRGB[2] + tint - mortarRGB[2]) * bevel),
      );
      dA[p + 3] = 255;
      const rv = Math.round(
        (roughMax - bevel * (roughMax - roughMin) * (0.5 + 0.5 * grain)) * 255,
      );
      dR[p] = dR[p + 1] = dR[p + 2] = rv;
      dR[p + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxR.putImageData(imgR, 0, 0);
  const map = new THREE.CanvasTexture(cAlb);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const rMap = new THREE.CanvasTexture(cRgh);
  rMap.wrapS = rMap.wrapT = THREE.RepeatWrapping;
  rMap.repeat.set(repeat, repeat);

  return new THREE.MeshStandardMaterial({
    map,
    normalMap: createNormalMapFromHeight(hBuf, size, normalStrength, repeat, maxAniso),
    roughnessMap: rMap,
    roughness: 1.0,
    metalness,
  });
}

function buildStrataPBR(size = 512, repeat = 2, maxAniso = 8) {
  const hBuf = new Float32Array(size * size);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x * 0.06, y * 0.06, 3);
      const fine = fbm(x * 0.24, y * 0.24, 2);
      const ledge = Math.pow(Math.sin((y / size) * Math.PI * 16 + n * 3.5) * 0.5 + 0.5, 1.4);
      const idx = y * size + x;
      hBuf[idx] = ledge * 0.65 + fine * 0.35;
      const p = idx * 4;
      d[p] = Math.min(255, 162 + ledge * 42 + (fine - 0.5) * 24);
      d[p + 1] = Math.min(255, 134 + ledge * 36 + (fine - 0.5) * 20);
      d[p + 2] = Math.min(255, 94 + ledge * 28 + (fine - 0.5) * 16);
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  return new THREE.MeshStandardMaterial({
    map,
    normalMap: createNormalMapFromHeight(hBuf, size, 4.2, repeat, maxAniso),
    roughness: 0.92,
    metalness: 0.02,
  });
}

function buildGranitePBR(size = 512, repeat = 1, maxAniso = 8) {
  const hBuf = new Float32Array(size * size);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const rh = size / 10;
  const cw = size / 6;
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / rh);
    const fy = (y - row * rh) / rh;
    const shift = (row % 2) * (cw * 0.5);
    for (let x = 0; x < size; x++) {
      const sx = (x + shift) % size;
      const col = Math.floor(sx / cw);
      const fx = (sx - col * cw) / cw;
      const bRand = hash2(col * 11, row * 23);
      const cr = hash2(x, y);
      const cl = fbm(x * 0.14, y * 0.14, 2);
      const bevel = Math.min(
        1,
        Math.min(Math.min(fx, 1 - fx) * 2.5, Math.min(fy, 1 - fy) * 3.0) / 0.1,
      );
      const idx = y * size + x;
      hBuf[idx] = bevel * (0.65 + 0.2 * cl + 0.15 * cr);
      const p = idx * 4;
      let r = 166 + (bRand - 0.5) * 22 + (cl - 0.5) * 24;
      let g = 106 + (bRand - 0.5) * 16 + (cl - 0.5) * 18;
      let b = 88 + (bRand - 0.5) * 14 + (cl - 0.5) * 14;
      if (cr < 0.16) {
        r *= 0.42;
        g *= 0.42;
        b *= 0.42;
      } else if (cr > 0.86) {
        r += 36;
        g += 32;
        b += 28;
      }
      const s = 0.5 + 0.5 * bevel;
      d[p] = Math.min(255, r * s);
      d[p + 1] = Math.min(255, g * s);
      d[p + 2] = Math.min(255, b * s);
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  return new THREE.MeshStandardMaterial({
    map,
    normalMap: createNormalMapFromHeight(hBuf, size, 3.2, repeat, maxAniso),
    roughness: 0.58,
    metalness: 0.08,
  });
}

function buildSandPBR(size = 512, repeat = 56, maxAniso = 8) {
  const hBuf = new Float32Array(size * size);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x * 0.04, y * 0.04, 3);
      const gr = hash2(x, y);
      const rp = Math.sin(((x * 4 + y * 2) / size) * Math.PI * 12 + n * 4.2) * 0.5 + 0.5;
      const idx = y * size + x;
      hBuf[idx] = rp * 0.55 + n * 0.35 + gr * 0.1;
      const p = idx * 4;
      const sh = 0.88 + rp * 0.12 + (gr - 0.5) * 0.06;
      d[p] = Math.min(255, 224 * sh);
      d[p + 1] = Math.min(255, 198 * sh);
      d[p + 2] = Math.min(255, 152 * sh);
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  return new THREE.MeshStandardMaterial({
    map,
    normalMap: createNormalMapFromHeight(hBuf, size, 2.0, repeat, maxAniso),
    roughness: 0.94,
    metalness: 0.01,
    vertexColors: true,
  });
}

function buildDreamSteleMaterial() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9e6c5a';
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = '#5c382b';
  ctx.fillStyle = '#d4a358';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 86, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(20, 86);
  ctx.quadraticCurveTo(75, 64, 106, 86);
  ctx.quadraticCurveTo(75, 104, 20, 86);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(236, 86);
  ctx.quadraticCurveTo(181, 64, 150, 86);
  ctx.quadraticCurveTo(181, 104, 236, 86);
  ctx.fill();
  ctx.fillStyle = 'rgba(65,38,28,0.65)';
  ctx.fillRect(42, 136, 44, 90);
  ctx.fillRect(170, 136, 44, 90);
  for (let y = 248; y < 486; y += 22) ctx.fillRect(28, y, 200, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    bumpMap: tex,
    bumpScale: 0.15,
    roughness: 0.72,
  });
}

function buildPalmFrondMaterial() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = '#5b6d2e';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 250);
  ctx.lineTo(128, 12);
  ctx.stroke();
  for (let y = 22; y < 236; y += 11) {
    const span = Math.sin((y / 256) * Math.PI) * 112;
    ctx.strokeStyle = y % 22 === 0 ? '#4e7a34' : '#3d6628';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(128, y);
    ctx.quadraticCurveTo(128 - span * 0.55, y - 6, 128 - span, y + 12);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(128, y);
    ctx.quadraticCurveTo(128 + span * 0.55, y - 6, 128 + span, y + 12);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.78,
  });
}

function buildWaterNormalMap(size = 256, maxAniso = 8) {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      h[y * size + x] = 0.5 + 0.25 * Math.sin(u * 4 + v * 2) + 0.25 * Math.cos(u * 3 - v * 5);
    }
  }
  return createNormalMapFromHeight(h, size, 1.4, 18, maxAniso);
}

function makeContactAOMaterial() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  g.addColorStop(0, 'rgba(18,12,6,0.45)');
  g.addColorStop(0.65, 'rgba(18,12,6,0.2)');
  g.addColorStop(1, 'rgba(18,12,6,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
  });
}

export function createMaterials(renderer) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
  const TEX_RES = 512;

  const coreMat = buildMasonryPBR(
    {
      size: TEX_RES,
      rows: 20,
      cols: 10,
      baseRGB: [196, 162, 114],
      mortarRGB: [115, 88, 56],
      roughMin: 0.76,
      roughMax: 0.96,
      normalStrength: 4.0,
    },
    maxAniso,
  );
  coreMat.color.setHex(0xcdb694);
  coreMat.vertexColors = true;

  const casingMat = buildMasonryPBR(
    {
      size: TEX_RES,
      rows: 26,
      cols: 14,
      baseRGB: [242, 233, 214],
      mortarRGB: [196, 184, 160],
      blockVar: 10,
      chipStrength: 0.08,
      roughMin: 0.32,
      roughMax: 0.52,
      normalStrength: 2.0,
    },
    maxAniso,
  );

  const basaltMat = buildMasonryPBR(
    {
      size: TEX_RES,
      rows: 12,
      cols: 12,
      baseRGB: [62, 60, 58],
      mortarRGB: [32, 30, 29],
      blockVar: 14,
      roughMin: 0.42,
      roughMax: 0.72,
      normalStrength: 3.0,
      metalness: 0.08,
    },
    maxAniso,
  );

  const mudMat = buildMasonryPBR(
    {
      size: TEX_RES,
      rows: 22,
      cols: 12,
      baseRGB: [152, 122, 86],
      mortarRGB: [98, 76, 52],
      blockVar: 22,
      chipStrength: 0.35,
      roughMin: 0.85,
      roughMax: 0.98,
      normalStrength: 3.4,
    },
    maxAniso,
  );

  const graniteMat = buildGranitePBR(TEX_RES, 1, maxAniso);
  graniteMat.vertexColors = true;

  const bedrockMat = buildStrataPBR(TEX_RES, 2, maxAniso);
  const terrainMat = buildSandPBR(TEX_RES, 56, maxAniso);
  const steleMat = buildDreamSteleMaterial();
  const palmFrondMat = buildPalmFrondMaterial();
  const contactAOMat = makeContactAOMaterial();

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf7ca52,
    roughness: 0.18,
    metalness: 0.92,
    envMapIntensity: 1.6,
  });

  const waterNormal = buildWaterNormalMap(256, maxAniso);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1e5c78,
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.12,
    metalness: 0.55,
    transparent: true,
    opacity: 0.88,
    envMapIntensity: 1.4,
  });

  const nemesMat = buildMasonryPBR(
    {
      size: TEX_RES,
      rows: 24,
      cols: 2,
      baseRGB: [212, 178, 118],
      mortarRGB: [148, 116, 72],
      blockVar: 10,
      chipStrength: 0.05,
      roughMin: 0.65,
      roughMax: 0.85,
      normalStrength: 2.2,
    },
    maxAniso,
  );

  const cityMat = buildMasonryPBR(
    {
      size: TEX_RES,
      rows: 8,
      cols: 6,
      baseRGB: [188, 165, 138],
      mortarRGB: [120, 104, 86],
      blockVar: 28,
      roughMin: 0.7,
      roughMax: 0.92,
      normalStrength: 2.0,
    },
    maxAniso,
  );

  const xrayShellMat = new THREE.MeshStandardMaterial({
    color: 0xf4d29c,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    roughness: 0.4,
  });

  const chamberMat = new THREE.MeshStandardMaterial({
    color: 0xff9f43,
    emissive: 0x6b2d00,
    roughness: 0.4,
  });

  const passageMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0c4a6e,
    roughness: 0.4,
  });

  return {
    coreMat,
    casingMat,
    basaltMat,
    mudMat,
    graniteMat,
    bedrockMat,
    terrainMat,
    steleMat,
    palmFrondMat,
    contactAOMat,
    goldMat,
    waterNormal,
    waterMat,
    nemesMat,
    cityMat,
    xrayShellMat,
    chamberMat,
    passageMat,
  };
}

export function buildPlateauTerrain(worldRoot, materials, isMobileDevice) {
  const { ptSphinx } = KEY_POINTS;
  const segs = isMobileDevice ? 135 : 185;
  const terrainGeo = new THREE.PlaneGeometry(2800, 2800, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  const tCol = [];
  for (let i = 0; i < tPos.count; i++) {
    const wx = tPos.getX(i) - 240;
    const wz = tPos.getZ(i) + 360;
    tPos.setX(i, wx);
    tPos.setZ(i, wz);
    const wy = getTerrainHeight(wx, wz);
    tPos.setY(i, wy);
    if (wy < -27) tCol.push(0.27, 0.32, 0.18);
    else if (wy < -12) tCol.push(0.48, 0.38, 0.24);
    else if (Math.hypot(wx - ptSphinx.x, wz - ptSphinx.z) < 62) tCol.push(0.46, 0.35, 0.22);
    else tCol.push(0.6, 0.48, 0.33);
  }
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(tCol, 3));
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, materials.terrainMat);
  terrain.name = 'Giza_Plateau_Terrain';
  terrain.receiveShadow = true;
  worldRoot.add(terrain);
  return terrain;
}

export function buildEnvironmentDetails(
  worldRoot,
  scene,
  materials,
  { registerModern, isMobileDevice, prefersReducedMotion },
) {
  const rand = createSeededRandom(4409);

  // Modern Visitor Asphalt Road
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x4b4844, roughness: 0.9 });
  const roadSpecs = [];
  const roadPts = [
    [29.981, 31.1342],
    [29.9806, 31.1302],
    [29.9774, 31.1282],
    [29.9735, 31.1258],
    [29.9698, 31.123],
    [29.9678, 31.1215],
    [29.9685, 31.128],
    [29.9708, 31.1355],
  ];
  for (let i = 0; i < roadPts.length - 1; i++) {
    const p1 = gpsToWorld(roadPts[i][0], roadPts[i][1]);
    const p2 = gpsToWorld(roadPts[i + 1][0], roadPts[i + 1][1]);
    const len = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const ang = Math.atan2(p2.z - p1.z, p2.x - p1.x);
    const segs = Math.max(4, Math.ceil(len / 35));
    for (let s = 0; s < segs; s++) {
      const t = (s + 0.5) / segs;
      const rx = p1.x + (p2.x - p1.x) * t;
      const rz = p1.z + (p2.z - p1.z) * t;
      roadSpecs.push({
        x: rx,
        y: getTerrainHeight(rx, rz) + 0.25,
        z: rz,
        sx: len / segs + 1,
        sy: 0.4,
        sz: 9,
        ry: -ang,
      });
    }
  }
  registerModern(buildBoxInstances(roadSpecs, roadMat, 'Visitor_Roads_Instances', worldRoot));

  // Nile Valley Palm Groves
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x6f533a,
    roughness: 0.92,
    normalMap: materials.mudMat.normalMap,
  });
  const frondGeo = new THREE.PlaneGeometry(5.5, 8.5, 1, 3);
  const fp = frondGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    fp.setZ(i, -Math.pow((fp.getY(i) + 4.25) / 8.5, 1.7) * 2.4);
  }
  frondGeo.computeVertexNormals();
  const palmCoords = [];
  for (let i = 0; i < 40; i++) {
    const pp = gpsToWorld(29.9685 + rand() * 0.014, 31.1396 + rand() * 0.0042);
    const py = getTerrainHeight(pp.x, pp.z);
    if (py < -20) {
      palmCoords.push({
        x: pp.x,
        y: py,
        z: pp.z,
        h: 10 + rand() * 6,
        tilt: (rand() - 0.5) * 0.12,
      });
    }
  }
  if (palmCoords.length) {
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.38, 0.72, 1, 7),
      trunkMat,
      palmCoords.length,
    );
    trunkInst.name = 'Palm_Trunks_Instances';
    const frondInst = new THREE.InstancedMesh(
      frondGeo,
      materials.palmFrondMat,
      palmCoords.length * 9,
    );
    frondInst.name = 'Palm_Fronds_Instances';
    const d = new THREE.Object3D();
    d.rotation.order = 'YXZ';
    let fIdx = 0;
    palmCoords.forEach((p, i) => {
      d.position.set(p.x, p.y + p.h / 2, p.z);
      d.rotation.set(0, 0, p.tilt);
      d.scale.set(1, p.h, 1);
      d.updateMatrix();
      trunkInst.setMatrixAt(i, d.matrix);
      for (let f = 0; f < 9; f++) {
        const ang = (f / 9) * Math.PI * 2;
        d.position.set(
          p.x + Math.sin(ang) * 2.5 - Math.sin(p.tilt) * p.h * 0.5,
          p.y + p.h + 0.4,
          p.z + Math.cos(ang) * 2.5,
        );
        d.rotation.set(0.75 + (f % 2) * 0.25, ang, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        frondInst.setMatrixAt(fIdx++, d.matrix);
      }
    });
    finalizeInstances(trunkInst);
    trunkInst.castShadow = true;
    finalizeInstances(frondInst);
    frondInst.castShadow = true;
    worldRoot.add(registerModern(trunkInst), registerModern(frondInst));
  }

  // Nazlet El-Semman Valley Buildings
  const bSpecs = [];
  for (let b = 0; b < 55; b++) {
    const bp = gpsToWorld(29.9685 + rand() * 0.0155, 31.1412 + rand() * 0.0045);
    const by = getTerrainHeight(bp.x, bp.z);
    if (by < -28) {
      const bh = 8 + rand() * 16;
      bSpecs.push({
        x: bp.x,
        y: by + bh / 2 - 0.5,
        z: bp.z,
        sx: 12 + rand() * 14,
        sy: bh,
        sz: 12 + rand() * 14,
      });
    }
  }
  if (bSpecs.length) {
    registerModern(
      buildBoxInstances(bSpecs, materials.cityMat, 'Valley_Buildings_Instances', worldRoot),
    );
  }

  // Desert Dust Particles
  const dustCount = isMobileDevice ? 140 : 320;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = -700 + rand() * 1200;
    dustPos[i * 3 + 1] = 2 + rand() * 85;
    dustPos[i * 3 + 2] = -250 + rand() * 1150;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = spriteCanvas.height = 32;
  const sCtx = spriteCanvas.getContext('2d');
  const grad = sCtx.createRadialGradient(16, 16, 1, 16, 16, 16);
  grad.addColorStop(0, 'rgba(246,224,182,0.75)');
  grad.addColorStop(1, 'rgba(246,224,182,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 32, 32);
  const dustMat = new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(spriteCanvas),
    size: 7.5,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.visible = !prefersReducedMotion;
  scene.add(dustPoints);

  // WGS84 GPS Grid Overlay
  const gpsGridGroup = new THREE.Group();
  const gridLineMat = new THREE.LineBasicMaterial({
    color: 0x6ee7b7,
    transparent: true,
    opacity: 0.42,
  });
  for (let lat = 29.966; lat <= 29.988; lat += 0.002) {
    const pts = [];
    for (let lon = 31.12; lon <= 31.145; lon += 0.0005) {
      const w = gpsToWorld(lat, lon);
      pts.push(new THREE.Vector3(w.x, getTerrainHeight(w.x, w.z) + 0.65, w.z));
    }
    gpsGridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridLineMat));
  }
  for (let lon = 31.12; lon <= 31.144; lon += 0.002) {
    const pts = [];
    for (let lat = 29.966; lat <= 29.988; lat += 0.0005) {
      const w = gpsToWorld(lat, lon);
      pts.push(new THREE.Vector3(w.x, getTerrainHeight(w.x, w.z) + 0.65, w.z));
    }
    gpsGridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridLineMat));
  }
  gpsGridGroup.visible = false;
  scene.add(gpsGridGroup);

  // Cardinal & Diagonal Pyramid Alignments
  const alignGroup = new THREE.Group();
  alignGroup.visible = false;
  const sePoints = [
    gpsToWorld(29.97813, 31.13539),
    gpsToWorld(29.975, 31.13185),
    gpsToWorld(29.97202, 31.1288),
  ].map((p) => new THREE.Vector3(p.x, getTerrainHeight(p.x, p.z) + 2, p.z));
  alignGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(sePoints),
      new THREE.LineBasicMaterial({ color: 0xff6b6b }),
    ),
  );
  const nLinePts = [];
  for (let la = 29.968; la <= 29.986; la += 0.001) {
    const w = gpsToWorld(la, ORIGIN_GPS.lon);
    nLinePts.push(new THREE.Vector3(w.x, getTerrainHeight(w.x, w.z) + 1.5, w.z));
  }
  alignGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(nLinePts),
      new THREE.LineBasicMaterial({ color: 0x60a5fa }),
    ),
  );
  scene.add(alignGroup);

  return {
    dustPoints,
    dustGeo,
    dustMat,
    dustCount,
    gpsGridGroup,
    alignGroup,
  };
}
