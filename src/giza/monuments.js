import * as THREE from 'three';
import { gpsToWorld, getMonumentGeofenceRadius } from '../utils/gizaLogic';
import {
  KEY_POINTS,
  createSeededRandom,
  ensureWhiteColors,
  finalizeInstances,
  buildBoxInstances,
} from './terrain.js';

export const MONUMENTS = [
  {
    id: 'khufu',
    name: 'Great Pyramid of Khufu (G1)',
    nameAr: 'الهرم الأكبر (خوفو)',
    lat: 29.979167,
    lon: 31.1342,
    geofenceRadius: getMonumentGeofenceRadius('khufu'), // 150m
    approx: false,
    builder: 'Pharaoh Khufu',
    builderAr: 'الملك خوفو',
    era: '4th Dynasty, c. 2560 BC (approx.)',
    eraAr: 'الأسرة 4، نحو 2560 ق.م (تقريباً)',
    dimensions: 'Base 230.33 m | Orig 146.6 m | Now ~138.5 m',
    dimensionsAr: 'القاعدة 230.33 م | الأصل 146.6 م | الحالي ~138.5 م',
    desc: '230.3m base · X-Ray chambers, chevron entrance & boat pits',
    descAr: 'أكبر أهرامات الجيزة، يضم حجرة الملك والبهو العظيم وحفر مراكب الشمس.',
    sources: 'W.M.F. Petrie (1883), The Pyramids and Temples of Gizeh; M. Lehner (1997)',
    camOffset: [260, 140, -240],
    targetY: 55,
    radius: 130,
  },
  {
    id: 'khafre',
    name: 'Pyramid of Khafre (G2)',
    nameAr: 'هرم خفرع (G2)',
    lat: 29.975975,
    lon: 31.130735,
    geofenceRadius: getMonumentGeofenceRadius('khafre'), // 135m
    approx: false,
    builder: 'Pharaoh Khafre',
    builderAr: 'الملك خفرع',
    era: '4th Dynasty, c. 2520 BC (approx.)',
    eraAr: 'الأسرة 4، نحو 2520 ق.م (تقريباً)',
    dimensions: 'Base 215.26 m | Orig 143.5 m | Now ~136.4 m',
    dimensionsAr: 'القاعدة 215.26 م | الأصل 143.5 م | الحالي ~136.4 م',
    desc: '215.3m base · +10m quarry terrace, white cap & causeway',
    descAr: 'مبني على مصطبة صخرية أعلى بـ 10 م ولا يزال يحتفظ بكسوة القمة البيضاء.',
    sources: 'W.M.F. Petrie (1883); M. Lehner (1997), The Complete Pyramids',
    camOffset: [250, 145, 220],
    targetY: 65,
    radius: 122,
  },
  {
    id: 'menkaure',
    name: 'Pyramid of Menkaure (G3)',
    nameAr: 'هرم منكاورع (G3)',
    lat: 29.972499,
    lon: 31.128248,
    geofenceRadius: getMonumentGeofenceRadius('menkaure'), // 90m
    approx: false,
    builder: 'Pharaoh Menkaure',
    builderAr: 'الملك منكاورع',
    era: '4th Dynasty, c. 2490 BC (approx.)',
    eraAr: 'الأسرة 4، نحو 2490 ق.م (تقريباً)',
    dimensions: 'Base ~105.5 m | Orig 65.5 m | Now ~61 m',
    dimensionsAr: 'القاعدة ~105.5 م | الأصل 65.5 م | الحالي ~61 م',
    desc: '105.5m base · Granite courses, 1196 AD gash & queens',
    descAr: 'يتميز بمداميك الجرانيت الوردي السفلى وثغرة الهدم الشمالية من عام 1196م.',
    sources: 'W.M.F. Petrie (1883); G.A. Reisner (1931), Mycerinus; M. Lehner (1997)',
    camOffset: [155, 85, -165],
    targetY: 32,
    radius: 68,
  },
  {
    id: 'sphinx',
    name: 'Great Sphinx & Dream Stele',
    nameAr: 'أبو الهول ولوحة الحلم',
    lat: 29.97526,
    lon: 31.13758,
    geofenceRadius: getMonumentGeofenceRadius('sphinx'), // 80m
    approx: false,
    builder: 'Attributed to Khafre (stele: Thutmose IV)',
    builderAr: 'يُنسب لخفرع (اللوحة: تحتمس الرابع)',
    era: '4th Dyn. (c. 2520 BC, approx.) / 18th Dyn.',
    eraAr: 'الأسرة 4 (نحو 2520 ق.م تقريباً) / الأسرة 18',
    dimensions: '~73.4 m long × 20 m tall × 19 m wide',
    dimensionsAr: 'الطول ~73.4 م × الارتفاع 20 م × العرض 19 م',
    desc: '73.4m × 20m in quarry trench · Dream Stele & temples',
    descAr: 'تمثال منحوت في محجر صخري تتوسط مخالبه لوحة الحلم الجرانيتية.',
    sources: 'M. Lehner (1991), Archaeology of an Image; AERA Giza Mapping Project',
    camOffset: [120, 38, 65],
    targetY: 5,
    radius: 52,
  },
  {
    id: 'valleyKhafre',
    name: 'Khafre Valley & Sphinx Temples',
    nameAr: 'معبد الوادي ومعبد أبو الهول',
    lat: 29.97505,
    lon: 31.13795,
    geofenceRadius: getMonumentGeofenceRadius('valleyKhafre'),
    approx: false,
    builder: 'Pharaoh Khafre',
    builderAr: 'الملك خفرع',
    era: '4th Dynasty, c. 2520 BC (approx.)',
    eraAr: 'الأسرة 4، نحو 2520 ق.م (تقريباً)',
    dimensions: 'Valley ~44 × 44 m | Sphinx Temple ~44 × 46 m',
    dimensionsAr: 'معبد الوادي ~44 × 44 م | معبد أبو الهول ~44 × 46 م',
    desc: 'Megalithic limestone & red granite 16-pillar T-hall',
    descAr: 'معبدان من الكتل الضخمة وأعمدة الجرانيت الأحمر.',
    sources: 'U. Hölscher (1912); M. Lehner (1997), The Complete Pyramids',
    camOffset: [110, 55, 110],
    targetY: 2,
    radius: 42,
  },
  {
    id: 'eastCem',
    name: 'East Field (G 7000, Meresankh III, Qar & Idu)',
    nameAr: 'الجبانة الشرقية (G 7000 وميرس عنخ الثالثة)',
    lat: 29.977808,
    lon: 31.137772,
    geofenceRadius: getMonumentGeofenceRadius('eastCem'),
    approx: true,
    builder: 'Royal family of Khufu & 6th Dynasty officials',
    builderAr: 'عائلة خوفو وموظفو الأسرة السادسة',
    era: '4th–6th Dynasties (approx.)',
    eraAr: 'الأسرات 4–6 (تقريباً)',
    dimensions: 'Cluster spans ~300 × 200 m (approximate)',
    dimensionsAr: 'نطاق ~300 × 200 م (موقع تقريبي للمركز)',
    desc: 'Royal family mastabas, Ankh-haf (G7510) & Queen Meresankh III',
    descAr: 'مصاطب أمراء الأسرة الرابعة ومقبرة عنخ حاف وميرس عنخ الثالثة.',
    sources: 'G.A. Reisner (1942), A History of the Giza Necropolis; Harvard Giza Project',
    camOffset: [135, 70, 115],
    targetY: 12,
    radius: 85,
  },
  {
    id: 'hemiunu',
    name: 'West Field & Mastaba of Hemiunu (G 4000)',
    nameAr: 'الجبانة الغربية ومصطبة حم إيونو',
    lat: 29.9791,
    lon: 31.1312,
    geofenceRadius: getMonumentGeofenceRadius('hemiunu'),
    approx: true,
    builder: 'Vizier Hemiunu & Old Kingdom elite',
    builderAr: 'الوزير حم إيونو ونبلاء الدولة القديمة',
    era: '4th–6th Dynasties (approx.)',
    eraAr: 'الأسرات 4–6 (تقريباً)',
    dimensions: 'G 4000 ~48 × 24 m (approximate center)',
    dimensionsAr: 'G 4000 ~48 × 24 م (موقع تقريبي)',
    desc: "Khufu architect's mastaba + gridded G1200/G2000/G4000/G6000",
    descAr: 'مصطبة مهندس الهرم الأكبر حم إيونو وشوارع المصاطب الغربية.',
    sources: 'H. Junker (1929), Giza I; G.A. Reisner (1942); Harvard Giza Project',
    camOffset: [-155, 100, -165],
    targetY: 10,
    radius: 110,
  },
  {
    id: 'campbell',
    name: "Campbell's Tomb & Osiris Shaft",
    nameAr: 'مقبرة كامبل وبئر أوزوريس',
    lat: 29.9759,
    lon: 31.1355,
    geofenceRadius: getMonumentGeofenceRadius('campbell'),
    approx: true,
    builder: 'Saite / Late Period builders',
    builderAr: 'عصر الأسرة 26 / العصر المتأخر',
    era: '26th Dynasty, c. 6th century BC (approx.)',
    eraAr: 'الأسرة 26، القرن 6 ق.م (تقريباً)',
    dimensions: 'Shaft depth ~30 m (approximate center)',
    dimensionsAr: 'عمق ~30 م (موقع تقريبي)',
    desc: 'Deep 26th-Dynasty shaft tomb & subterranean Osiris shaft',
    descAr: 'آبار دفن عميقة من العصر الصاوي شمال طريق خفرع الصاعد.',
    sources: 'H. Vyse (1840); Z. Hawass, Giza Reports',
    camOffset: [80, 55, 85],
    targetY: 4,
    radius: 24,
  },
  {
    id: 'boatPit',
    name: 'Khufu Solar Boat Pits (1954 Ship)',
    nameAr: 'حفر مراكب الشمس (مركب خوفو)',
    lat: 29.978056,
    lon: 31.134583,
    geofenceRadius: getMonumentGeofenceRadius('boatPit'),
    approx: false,
    builder: 'Pharaoh Khufu / Djedefre',
    builderAr: 'الملك خوفو / دجيدف رع',
    era: '4th Dynasty, c. 2550 BC (approx.)',
    eraAr: 'الأسرة 4، نحو 2550 ق.م (تقريباً)',
    dimensions: '43.6 m cedar barque in ~31 m pit',
    dimensionsAr: 'مركب 43.6 م في حفرة صخرية ~31 م',
    desc: '43.6m cedar solar barque & Southern Cemetery GI-S',
    descAr: 'حفرة مركب خوفو الخشبي المكتشف عام 1954 جنوب الهرم الأكبر.',
    sources: 'P. Lipke (1984), The Royal Ship of Cheops; M. Lehner (1997)',
    camOffset: [75, 45, 95],
    targetY: 4,
    radius: 28,
  },
  {
    id: 'khentkawes',
    name: 'Tomb of Khentkawes I (LG100) & Town',
    nameAr: 'هرم خنت كاوس الأولى ومدينة الكهنة',
    lat: 29.97285,
    lon: 31.1353,
    geofenceRadius: getMonumentGeofenceRadius('khentkawes'),
    approx: false,
    builder: 'Queen Khentkawes I',
    builderAr: 'الملكة خنت كاوس الأولى',
    era: 'Late 4th / Early 5th Dynasty (approx.)',
    eraAr: 'أواخر الأسرة 4 / أوائل 5 (تقريباً)',
    dimensions: 'Base ~45.5 × 45.8 m | Height ~17.5–18.5 m',
    dimensionsAr: 'القاعدة ~45.5 × 45.8 م | الارتفاع ~18 م',
    desc: '2-stepped bedrock monument + planned priest settlement',
    descAr: 'أثر جنائزي مدرج ذو قاعدة صخرية ومنازل الكهنة المجاورة.',
    sources: 'S. Hassan (1943), Excavations at Giza IV; M. Lehner / AERA',
    camOffset: [115, 58, 95],
    targetY: 8,
    radius: 36,
  },
  {
    id: 'heit',
    name: 'Wall of the Crow & Workers City',
    nameAr: 'حائط الغراب ومدينة العمال',
    lat: 29.96985,
    lon: 31.13895,
    geofenceRadius: getMonumentGeofenceRadius('heit'),
    approx: true,
    builder: '4th Dynasty state administration',
    builderAr: 'إدارة الدولة في الأسرة الرابعة',
    era: '4th Dynasty, Khafre/Menkaure (approx.)',
    eraAr: 'الأسرة 4 (تقريباً)',
    dimensions: 'Wall ~200 × 10 m | Town > 7 ha (approx. center)',
    dimensionsAr: 'الجدار ~200 × 10 م | المدينة > 7 هكتار (تقريبي)',
    desc: 'Heit el-Ghurab cyclopean wall, galleries & bakeries',
    descAr: 'الجدار الحجري الضخم وصالات العمال والمخابز الأثرية.',
    sources: 'M. Lehner & AERA, Giza Plateau Mapping Project',
    camOffset: [170, 95, 160],
    targetY: -10,
    radius: 75,
  },
  {
    id: 'workersCem',
    name: "Pyramid Builders' Workers Cemetery",
    nameAr: 'جبانة عمال بناة الأهرامات',
    lat: 29.9699,
    lon: 31.1351,
    geofenceRadius: getMonumentGeofenceRadius('workersCem'),
    approx: true,
    builder: 'Artisans & tomb overseers',
    builderAr: 'الحرفيون ومشرفو البناء',
    era: '4th–5th Dynasties (approx.)',
    eraAr: 'الأسرتان 4–5 (تقريباً)',
    dimensions: 'Cluster ~100 × 80 m (approximate)',
    dimensionsAr: 'نطاق ~100 × 80 م (تقريبي)',
    desc: 'Upper & lower mudbrick/domed tombs of skilled artisans',
    descAr: 'مقابر الطوب اللبن للحرفيين وبناة الأهرامات على المنحدر الجنوبي.',
    sources: 'Z. Hawass (1996); M. Lehner (1997), The Complete Pyramids',
    camOffset: [110, 60, 110],
    targetY: 5,
    radius: 45,
  },
  {
    id: 'panorama',
    name: 'Western Panorama Viewpoint',
    nameAr: 'نقطة البانوراما الغربية',
    lat: 29.9678,
    lon: 31.1215,
    geofenceRadius: getMonumentGeofenceRadius('panorama'),
    approx: true,
    builder: 'Modern visitor terrace',
    builderAr: 'منصة مشاهدة حديثة',
    era: 'Modern (approximate viewpoint)',
    eraAr: 'حديث (موقع تقريبي)',
    dimensions: 'Elevation ~74 m ASL',
    dimensionsAr: 'الارتفاع ~74 م فوق سطح البحر',
    desc: 'Desert ridge overlooking all 3 pyramids & queens',
    descAr: 'إطلالة بانورامية مرتفعة على الأهرامات الثلاثة.',
    sources: 'Standard Giza Plateau visitor overlook',
    camOffset: [-20, 25, 20],
    targetTo: [0, 35, 0],
    radius: 22,
  },
];

export const TOUR_IDS = [
  'khufu',
  'khafre',
  'sphinx',
  'valleyKhafre',
  'menkaure',
  'khentkawes',
  'heit',
  'panorama',
];

function pushQuad(pos, uv, col, p1, p2, p3, p4, u0, v0, u1, v1, shade = 1.0) {
  pos.push(
    p1[0],
    p1[1],
    p1[2],
    p2[0],
    p2[1],
    p2[2],
    p3[0],
    p3[1],
    p3[2],
    p1[0],
    p1[1],
    p1[2],
    p3[0],
    p3[1],
    p3[2],
    p4[0],
    p4[1],
    p4[2],
  );
  uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  for (let k = 0; k < 6; k++) col.push(shade, shade * 0.99, shade * 0.97);
}

function buildSteppedPyramidGeometry({
  base,
  height,
  tiers = 36,
  minYRatio = 0,
  maxYRatio = 1,
  hasNorthGash = false,
  gashWidthRatio = 0.13,
}) {
  const pos = [];
  const uv = [];
  const col = [];
  const startTier = Math.floor(minYRatio * tiers);
  const endTier = Math.ceil(maxYRatio * tiers);

  for (let i = startTier; i < endTier; i++) {
    const t0 = i / tiers;
    const t1 = (i + 1) / tiers;
    const y0 = t0 * height;
    const y1 = t1 * height;
    const w0 = (base / 2) * (1 - t0);
    const wTop = w0 * 0.992;
    const wNext = (base / 2) * (1 - t1);
    const uS = Math.max(0.5, (w0 * 2) / 34);
    const vS = 0.22;
    const wAO = 0.86 + 0.14 * t0;
    const trAO = 0.78 + 0.16 * t0;

    // South face (+Z)
    pushQuad(pos, uv, col, [-w0, y0, w0], [w0, y0, w0], [wTop, y1, wTop], [-wTop, y1, wTop], 0, 0, uS, vS, wAO);
    pushQuad(pos, uv, col, [-wTop, y1, wTop], [wTop, y1, wTop], [wNext, y1, wNext], [-wNext, y1, wNext], 0, 0, uS, 0.12, trAO);
    // East face (+X)
    pushQuad(pos, uv, col, [w0, y0, w0], [w0, y0, -w0], [wTop, y1, -wTop], [wTop, y1, wTop], 0, 0, uS, vS, wAO);
    pushQuad(pos, uv, col, [wTop, y1, wTop], [wTop, y1, -wTop], [wNext, y1, -wNext], [wNext, y1, wNext], 0, 0, uS, 0.12, trAO);
    // West face (-X)
    pushQuad(pos, uv, col, [-w0, y0, -w0], [-w0, y0, w0], [-wTop, y1, wTop], [-wTop, y1, -wTop], 0, 0, uS, vS, wAO);
    pushQuad(pos, uv, col, [-wTop, y1, -wTop], [-wTop, y1, wTop], [-wNext, y1, wNext], [-wNext, y1, -wNext], 0, 0, uS, 0.12, trAO);

    // North face (-Z) with optional Menkaure 1196 AD demolition gash
    if (!(hasNorthGash && t0 >= 0.12 && t0 <= 0.74)) {
      pushQuad(pos, uv, col, [w0, y0, -w0], [-w0, y0, -w0], [-wTop, y1, -wTop], [wTop, y1, -wTop], 0, 0, uS, vS, wAO);
      pushQuad(pos, uv, col, [wTop, y1, -wTop], [-wTop, y1, -wTop], [-wNext, y1, -wNext], [wNext, y1, -wNext], 0, 0, uS, 0.12, trAO);
    } else {
      const gw = Math.min(wNext * 0.75, (base / 2) * gashWidthRatio);
      const gD = 8.5 * Math.sin(((t0 - 0.12) / 0.62) * Math.PI);
      const z0 = -(w0 - gD);
      const zT = -(wTop - gD);
      pushQuad(pos, uv, col, [w0, y0, -w0], [gw, y0, -w0], [gw, y1, -wTop], [wTop, y1, -wTop], 0, 0, uS * 0.4, vS, wAO);
      pushQuad(pos, uv, col, [wTop, y1, -wTop], [gw, y1, -wTop], [gw, y1, -wNext], [wNext, y1, -wNext], 0, 0, uS * 0.4, 0.1, trAO);
      pushQuad(pos, uv, col, [-gw, y0, -w0], [-w0, y0, -w0], [-wTop, y1, -wTop], [-gw, y1, -wTop], 0, 0, uS * 0.4, vS, wAO);
      pushQuad(pos, uv, col, [-gw, y1, -wTop], [-wTop, y1, -wTop], [-wNext, y1, -wNext], [-gw, y1, -wNext], 0, 0, uS * 0.4, 0.1, trAO);
      pushQuad(pos, uv, col, [gw, y0, z0], [-gw, y0, z0], [-gw, y1, zT], [gw, y1, zT], 0, 0, uS * 0.25, vS, 0.7);
      pushQuad(pos, uv, col, [gw, y0, -w0], [gw, y0, z0], [gw, y1, zT], [gw, y1, -wTop], 0, 0, 0.2, vS, 0.68);
      pushQuad(pos, uv, col, [-gw, y0, z0], [-gw, y0, -w0], [-gw, y1, -wTop], [-gw, y1, zT], 0, 0, 0.2, vS, 0.68);
    }

    if (i === endTier - 1) {
      pushQuad(pos, uv, col, [-wNext, y1, wNext], [wNext, y1, wNext], [wNext, y1, -wNext], [-wNext, y1, -wNext], 0, 0, 1, 1, 1.0);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildMonuments(worldRoot, materials, { terrain, getTerrainHeight }) {
  const {
    coreMat,
    casingMat,
    basaltMat,
    mudMat,
    graniteMat,
    bedrockMat,
    steleMat,
    contactAOMat,
    goldMat,
    waterMat,
    nemesMat,
    chamberMat,
    passageMat,
  } = materials;
  const { ptKhufu, ptKhafre, ptMenk, ptSphinx, ptPano } = KEY_POINTS;

  const eraModern = [];
  const eraAncient = [];
  const ancientRevealGroups = [];
  const climbablePyramids = [];
  const xrayShellMeshes = [];
  const pickableObjects = [terrain];
  const landmarkPickables = [];
  const labelData = [];

  const chambersGroup = new THREE.Group();
  chambersGroup.visible = false;
  worldRoot.add(chambersGroup);

  const registerModern = (o) => {
    eraModern.push(o);
    return o;
  };
  const registerAncient = (o, reveal = true) => {
    o.visible = false;
    eraAncient.push(o);
    if (reveal) ancientRevealGroups.push(o);
    return o;
  };
  const tagMonumentPickable = (obj, monumentId) => {
    obj.userData.monumentId = monumentId;
    pickableObjects.push(obj);
    landmarkPickables.push(obj);
  };

  function addPassageSegment(parent, pA, pB, size = 1.6, mat = passageMat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, pA.distanceTo(pB)), mat);
    m.position.copy(pA).lerp(pB, 0.5);
    m.lookAt(pB);
    parent.add(m);
  }

  function createPyramidAtGPS({
    slotKey,
    monumentId,
    name,
    lat,
    lon,
    base,
    modernH,
    ancientH,
    tiers = 36,
    hasCap = false,
    graniteBaseRatio = 0,
    hasNorthGash = false,
    addEntranceChevron = false,
    addNorthCasingPatch = false,
    labelOffset = 18,
    useLOD = false,
  }) {
    const { x, z } = gpsToWorld(lat, lon);
    const groundY = getTerrainHeight(x, z);
    climbablePyramids.push({ x, z, base, modernH, ancientH, groundY });

    const group = new THREE.Group();
    group.name = name || 'Pyramid';
    group.position.set(x, groundY, z);

    const trackXray = (mesh) => {
      if (slotKey) {
        mesh.userData.origMat = mesh.material;
        xrayShellMeshes.push(mesh);
      }
      return mesh;
    };

    const aoPlane = new THREE.Mesh(new THREE.PlaneGeometry(base * 1.28, base * 1.28), contactAOMat);
    aoPlane.rotation.x = -Math.PI / 2;
    aoPlane.position.y = 0.28;
    group.add(aoPlane);

    function buildModernDetail(tCount) {
      const g = new THREE.Group();
      if (graniteBaseRatio > 0) {
        const lowM = trackXray(
          new THREE.Mesh(
            buildSteppedPyramidGeometry({
              base,
              height: modernH,
              tiers: tCount,
              minYRatio: 0,
              maxYRatio: graniteBaseRatio,
              hasNorthGash,
            }),
            graniteMat,
          ),
        );
        lowM.castShadow = true;
        lowM.receiveShadow = true;
        const upM = trackXray(
          new THREE.Mesh(
            buildSteppedPyramidGeometry({
              base,
              height: modernH,
              tiers: tCount,
              minYRatio: graniteBaseRatio,
              maxYRatio: 1,
              hasNorthGash,
            }),
            coreMat,
          ),
        );
        upM.castShadow = true;
        upM.receiveShadow = true;
        g.add(lowM, upM);
      } else {
        const modM = trackXray(
          new THREE.Mesh(
            buildSteppedPyramidGeometry({
              base,
              height: modernH,
              tiers: tCount,
              hasNorthGash,
            }),
            coreMat,
          ),
        );
        modM.castShadow = true;
        modM.receiveShadow = true;
        g.add(modM);
      }
      return g;
    }

    if (useLOD) {
      const lod = new THREE.LOD();
      lod.addLevel(buildModernDetail(tiers), 0);
      lod.addLevel(buildModernDetail(12), 1400);
      group.add(registerModern(lod));
    } else {
      group.add(registerModern(buildModernDetail(tiers)));
    }

    if (hasCap) {
      const capH = modernH * 0.25;
      const capGeo = new THREE.ConeGeometry(base * Math.SQRT1_2 * 0.253, capH, 4);
      capGeo.rotateY(Math.PI / 4);
      const capM = trackXray(new THREE.Mesh(capGeo, casingMat));
      capM.position.y = modernH - capH / 2 + 0.3;
      capM.castShadow = true;
      group.add(registerModern(capM));
    }

    if (addEntranceChevron) {
      const chevron = new THREE.Group();
      chevron.position.set(7.2, 17.5, -(base / 2) * (1 - 17 / modernH) - 0.5);
      const legGeo = ensureWhiteColors(new THREE.BoxGeometry(5.5, 1.8, 4.5));
      const l1 = new THREE.Mesh(legGeo, casingMat);
      l1.position.set(-1.8, 1.2, 0);
      l1.rotation.z = 0.65;
      const l2 = new THREE.Mesh(legGeo, casingMat);
      l2.position.set(1.8, 1.2, 0);
      l2.rotation.z = -0.65;
      chevron.add(l1, l2, new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.8, 3.2), basaltMat));
      group.add(registerModern(chevron));

      const mamun = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.0, 3.5), basaltMat);
      mamun.position.set(0, 7.5, -(base / 2) * (1 - 7.5 / modernH) - 0.3);
      group.add(registerModern(mamun));
    }

    if (addNorthCasingPatch) {
      const patch = new THREE.Mesh(new THREE.BoxGeometry(46, 3.6, 5.2), casingMat);
      patch.position.set(0, 1.8, -(base / 2) - 1.2);
      patch.rotation.x = 0.66;
      patch.receiveShadow = true;
      group.add(registerModern(patch));
    }

    // 2500 BC Ancient smooth Tura limestone casing + electrum pyramidion
    const ancGroup = new THREE.Group();
    const ancR = base * Math.SQRT1_2;
    if (graniteBaseRatio > 0) {
      const cutH = ancientH * graniteBaseRatio;
      const lowerGeo = ensureWhiteColors(
        new THREE.CylinderGeometry(ancR * (1 - graniteBaseRatio), ancR, cutH, 4),
      );
      lowerGeo.rotateY(Math.PI / 4);
      const lowerM = trackXray(new THREE.Mesh(lowerGeo, graniteMat));
      lowerM.position.y = cutH / 2;
      lowerM.castShadow = true;
      lowerM.receiveShadow = true;
      const upperH = ancientH - cutH;
      const upperGeo = new THREE.ConeGeometry(ancR * (1 - graniteBaseRatio), upperH, 4);
      upperGeo.rotateY(Math.PI / 4);
      const upperM = trackXray(new THREE.Mesh(upperGeo, casingMat));
      upperM.position.y = cutH + upperH / 2;
      upperM.castShadow = true;
      upperM.receiveShadow = true;
      ancGroup.add(lowerM, upperM);
    } else {
      const ancGeo = new THREE.ConeGeometry(ancR, ancientH, 4);
      ancGeo.rotateY(Math.PI / 4);
      const ancM = trackXray(new THREE.Mesh(ancGeo, casingMat));
      ancM.position.y = ancientH / 2;
      ancM.castShadow = true;
      ancM.receiveShadow = true;
      ancGroup.add(ancM);
    }
    if (slotKey) {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(base + 14, 0.7, base + 14), casingMat);
      apron.position.y = 0.35;
      apron.receiveShadow = true;
      ancGroup.add(apron);
    }
    const capstH = Math.max(2.2, ancientH * 0.032);
    const capstGeo = new THREE.ConeGeometry(ancR * 0.033, capstH, 4);
    capstGeo.rotateY(Math.PI / 4);
    const capst = new THREE.Mesh(capstGeo, goldMat);
    capst.position.y = ancientH - capstH / 2 + 0.25;
    ancGroup.add(capst);

    group.add(registerAncient(ancGroup, true));
    worldRoot.add(group);
    tagMonumentPickable(group, monumentId || slotKey || '');

    if (name) {
      labelData.push({
        id: monumentId || slotKey,
        name,
        lat,
        lon,
        x,
        y: groundY + modernH + labelOffset,
        z,
      });
    }
    return group;
  }

  // Three Great Pyramids
  createPyramidAtGPS({
    slotKey: 'khufu',
    monumentId: 'khufu',
    name: 'Great Pyramid of Khufu',
    lat: 29.979167,
    lon: 31.1342,
    base: 230.33,
    modernH: 138.5,
    ancientH: 146.6,
    tiers: 46,
    addEntranceChevron: true,
    addNorthCasingPatch: true,
    useLOD: true,
  });
  createPyramidAtGPS({
    slotKey: 'khafre',
    monumentId: 'khafre',
    name: 'Pyramid of Khafre',
    lat: 29.975975,
    lon: 31.130735,
    base: 215.26,
    modernH: 136.4,
    ancientH: 143.5,
    tiers: 42,
    hasCap: true,
    useLOD: true,
  });
  createPyramidAtGPS({
    slotKey: 'menkaure',
    monumentId: 'menkaure',
    name: 'Pyramid of Menkaure',
    lat: 29.972499,
    lon: 31.128248,
    base: 105.5,
    modernH: 61.0,
    ancientH: 65.5,
    tiers: 30,
    graniteBaseRatio: 0.25,
    hasNorthGash: true,
    useLOD: true,
  });

  // Base Rubble Scatter around Great Pyramids (deterministic)
  {
    const rand = createSeededRandom(1954);
    const count = 2400;
    const rubble = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.95 }),
      count,
    );
    rubble.name = 'Pyramid_Rubble_Instances';
    const d = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const p = climbablePyramids[i % 3];
      const half = p.base / 2 + 2 + Math.pow(rand(), 2.5) * 24;
      const side = Math.floor(rand() * 4);
      const t = (rand() * 2 - 1) * half;
      const x = p.x + (side === 0 ? half : side === 1 ? -half : t);
      const z = p.z + (side === 2 ? half : side === 3 ? -half : t);
      const k = 0.6 + rand() * 2;
      d.position.set(x, getTerrainHeight(x, z) + k * 0.2, z);
      d.rotation.set(rand() * 0.5, rand() * Math.PI, rand() * 0.5);
      d.scale.set(k * 1.4, k * 0.8, k);
      d.updateMatrix();
      rubble.setMatrixAt(i, d.matrix);
    }
    finalizeInstances(rubble);
    rubble.castShadow = true;
    rubble.receiveShadow = true;
    worldRoot.add(registerModern(rubble));
  }

  // X-Ray Internal Chambers & Passages (Khufu, Khafre, Menkaure)
  {
    const kCh = new THREE.Group();
    kCh.position.set(ptKhufu.x, getTerrainHeight(ptKhufu.x, ptKhufu.z), ptKhufu.z);
    const ent = new THREE.Vector3(7.3, 17, -96);
    const junc = new THREE.Vector3(7.3, 1.5, -58);
    const sub = new THREE.Vector3(7.3, -29, 8);
    const ggStart = new THREE.Vector3(0, 21, -20);
    const ggEnd = new THREE.Vector3(0, 43, 24);
    const qc = new THREE.Vector3(0, 21, 0);
    const kc = new THREE.Vector3(0, 43, 30);
    addPassageSegment(kCh, ent, sub, 1.5);
    addPassageSegment(kCh, junc, ggStart, 1.5);
    addPassageSegment(kCh, ggStart, ggEnd, 3.2);
    addPassageSegment(kCh, ggStart, qc, 1.4);
    addPassageSegment(kCh, ggEnd, kc, 1.5);
    const mSub = new THREE.Mesh(new THREE.BoxGeometry(14, 5, 8.5), chamberMat);
    mSub.position.copy(sub);
    const mQueen = new THREE.Mesh(new THREE.BoxGeometry(5.8, 6.2, 5.2), chamberMat);
    mQueen.position.copy(qc);
    const mKing = new THREE.Mesh(new THREE.BoxGeometry(10.5, 5.8, 5.2), chamberMat);
    mKing.position.copy(kc);
    for (let r = 0; r < 5; r++) {
      const rel = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.8, 5.2), chamberMat);
      rel.position.set(kc.x, kc.y + 5.2 + r * 2.5, kc.z);
      kCh.add(rel);
    }
    [
      [kc, [0, 79, -51]],
      [kc, [0, 81, 56]],
      [qc, [0, 62, -55]],
      [qc, [0, 64, 55]],
    ].forEach(([s, e]) => addPassageSegment(kCh, s, new THREE.Vector3(...e), 0.7, chamberMat));
    kCh.add(mSub, mQueen, mKing);
    chambersGroup.add(kCh);

    const kfCh = new THREE.Group();
    kfCh.position.set(ptKhafre.x, getTerrainHeight(ptKhafre.x, ptKhafre.z), ptKhafre.z);
    addPassageSegment(kfCh, new THREE.Vector3(0, 12, -96), new THREE.Vector3(0, -1, -30), 1.5);
    addPassageSegment(kfCh, new THREE.Vector3(0, -1, -30), new THREE.Vector3(0, 2, 0), 1.5);
    const mBel = new THREE.Mesh(new THREE.BoxGeometry(14, 6.8, 5), chamberMat);
    mBel.position.set(0, 2, 0);
    kfCh.add(mBel);
    chambersGroup.add(kfCh);

    const mCh = new THREE.Group();
    mCh.position.set(ptMenk.x, getTerrainHeight(ptMenk.x, ptMenk.z), ptMenk.z);
    addPassageSegment(mCh, new THREE.Vector3(0, 4, -49), new THREE.Vector3(0, -8, 4), 1.4);
    const mM = new THREE.Mesh(new THREE.BoxGeometry(6.6, 5, 2.6), chamberMat);
    mM.position.set(0, -9, 6);
    mCh.add(mM);
    chambersGroup.add(mCh);
  }

  // Queens' & Satellite Pyramids
  createPyramidAtGPS({ monumentId: 'eastCem', lat: 29.97887, lon: 31.13598, base: 47.5, modernH: 25.0, ancientH: 30.5, tiers: 14 });
  createPyramidAtGPS({ monumentId: 'eastCem', name: "Khufu Queens' (G1-a/b/c)", lat: 29.97833, lon: 31.13598, base: 50.0, modernH: 24.5, ancientH: 30.0, tiers: 14, labelOffset: 14 });
  createPyramidAtGPS({ monumentId: 'eastCem', lat: 29.97779, lon: 31.13598, base: 46.5, modernH: 23.0, ancientH: 29.5, tiers: 14 });
  createPyramidAtGPS({ monumentId: 'eastCem', lat: 29.97782, lon: 31.13538, base: 21.75, modernH: 4.5, ancientH: 13.8, tiers: 8 });
  createPyramidAtGPS({ monumentId: 'khafre', lat: 29.97468, lon: 31.13074, base: 20.5, modernH: 3.5, ancientH: 14.0, tiers: 8 });
  createPyramidAtGPS({ monumentId: 'menkaure', lat: 29.97172, lon: 31.12862, base: 44.0, modernH: 25.5, ancientH: 28.5, tiers: 14, graniteBaseRatio: 0.22 });
  createPyramidAtGPS({ monumentId: 'menkaure', name: "Menkaure Queens' (G3-a/b/c)", lat: 29.97172, lon: 31.12805, base: 31.2, modernH: 19.5, ancientH: 21.0, tiers: 4, labelOffset: 12 });
  createPyramidAtGPS({ monumentId: 'menkaure', lat: 29.97172, lon: 31.12755, base: 31.5, modernH: 13.5, ancientH: 21.0, tiers: 4 });

  function addStructureGPS(lat, lon, w, h, d, mat = graniteMat, rotY = 0, yShift = 0, monumentId = '') {
    const { x, z } = gpsToWorld(lat, lon);
    const y = getTerrainHeight(x, z);
    const mesh = new THREE.Mesh(ensureWhiteColors(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y + h / 2 - 0.3 + yShift, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    worldRoot.add(mesh);
    if (monumentId) tagMonumentPickable(mesh, monumentId);
    return mesh;
  }

  function addBoatPitGPS(lat, lon, len = 44, wid = 6.5, angle = 0, monumentId = '') {
    const { x, z } = gpsToWorld(lat, lon);
    const y = getTerrainHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = angle;
    const rim = new THREE.Mesh(new THREE.BoxGeometry(len, 1.4, wid), basaltMat);
    rim.position.y = 0.2;
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, len * 0.85, 8), mudMat);
    hull.rotation.z = Math.PI / 2;
    hull.position.y = 1.2;
    g.add(rim, registerAncient(hull, false));
    worldRoot.add(g);
    if (monumentId) tagMonumentPickable(g, monumentId);
  }

  const mastabaCoreSpecs = [];
  const mastabaMudSpecs = [];
  const queueMastaba = (lat, lon, w, h, d, isMud = false) => {
    const { x, z } = gpsToWorld(lat, lon);
    (isMud ? mastabaMudSpecs : mastabaCoreSpecs).push({
      x,
      y: getTerrainHeight(x, z) + h / 2 - 0.4,
      z,
      w,
      h,
      d,
    });
  };

  function buildMastabaInstances(specs, mat, name) {
    if (!specs.length) return null;
    const geo = ensureWhiteColors(new THREE.CylinderGeometry(0.6, 0.72, 1, 4));
    geo.rotateY(Math.PI / 4);
    const inst = new THREE.InstancedMesh(geo, mat, specs.length);
    inst.name = name;
    const d = new THREE.Object3D();
    specs.forEach((s, i) => {
      d.position.set(s.x, s.y, s.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(s.w, s.h, s.d);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    });
    finalizeInstances(inst);
    inst.castShadow = true;
    inst.receiveShadow = true;
    worldRoot.add(inst);
    return inst;
  }

  // Khufu Mortuary Temple & Solar Boat Pits
  addStructureGPS(29.979167, 31.13558, 40, 1.4, 52, basaltMat, 0, 0, 'khufu');
  addBoatPitGPS(29.97946, 31.13562, 46, 6.2, Math.PI / 2, 'khufu');
  addBoatPitGPS(29.97886, 31.13562, 46, 6.2, Math.PI / 2, 'khufu');
  addBoatPitGPS(29.9791, 31.13625, 22, 4.5, 0, 'khufu');
  addBoatPitGPS(29.978056, 31.134583, 45, 7.2, 0, 'boatPit');
  addBoatPitGPS(29.978056, 31.13382, 43, 6.8, 0, 'boatPit');

  // Pass 1 Bug Fix (b): compute Solar Boat Pits label height from its real WGS84 world coordinates
  const boatPitPos = gpsToWorld(29.978056, 31.134583);
  labelData.push({
    id: 'boatPit',
    name: 'Khufu Solar Boat Pits',
    lat: 29.978056,
    lon: 31.134583,
    x: boatPitPos.x,
    y: getTerrainHeight(boatPitPos.x, boatPitPos.z) + 11,
    z: boatPitPos.z,
  });

  // Western & Eastern Mastaba Fields
  queueMastaba(29.97935, 31.1301, 72, 8.2, 34);
  queueMastaba(29.97895, 31.13125, 24, 7.4, 48);
  const hemPos = gpsToWorld(29.9791, 31.1312);
  labelData.push({
    id: 'hemiunu',
    name: 'West Field (Hemiunu G4000)',
    lat: 29.9791,
    lon: 31.1312,
    x: hemPos.x,
    y: getTerrainHeight(hemPos.x, hemPos.z) + 14,
    z: hemPos.z,
  });
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 7; c++) {
      if (!(r === 2 && c === 4)) {
        queueMastaba(29.9778 + r * 0.00038, 31.1288 + c * 0.00046, 22, 4.8, 13);
      }
    }
  }
  for (let c = 0; c < 9; c++) queueMastaba(29.97735, 31.1328 + c * 0.00034, 18, 5.2, 24);
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 3; c++) {
      queueMastaba(29.9778 + r * 0.0004, 31.1365 + c * 0.00044, 24, 5.2, 16);
    }
  }
  queueMastaba(29.97805, 31.13805, 42, 7.8, 86);

  const merGeo = ensureWhiteColors(new THREE.CylinderGeometry(0.6, 0.72, 6.2, 4));
  merGeo.rotateY(Math.PI / 4);
  const merPos = gpsToWorld(29.977808, 31.137772);
  const merMesh = new THREE.Mesh(merGeo, casingMat);
  merMesh.scale.set(28, 1, 36);
  merMesh.position.set(merPos.x, getTerrainHeight(merPos.x, merPos.z) + 2.7, merPos.z);
  merMesh.castShadow = true;
  merMesh.receiveShadow = true;
  worldRoot.add(merMesh);
  tagMonumentPickable(merMesh, 'eastCem');

  const westPickProxy = new THREE.Mesh(
    new THREE.BoxGeometry(72, 8, 48),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  westPickProxy.position.set(hemPos.x, getTerrainHeight(hemPos.x, hemPos.z) + 4, hemPos.z);
  worldRoot.add(westPickProxy);
  tagMonumentPickable(westPickProxy, 'hemiunu');

  addStructureGPS(29.97895, 31.13685, 16, 3.0, 14, basaltMat, 0, 0, 'eastCem');
  labelData.push({
    id: 'eastCem',
    name: 'East Field (Meresankh III / G7000)',
    lat: 29.977808,
    lon: 31.137772,
    x: merPos.x,
    y: getTerrainHeight(merPos.x, merPos.z) + 15,
    z: merPos.z,
  });

  // Khafre Enclosure, Mortuary Temple & Boat Pits
  [
    [29.9771, 31.130735, 248, 5.5, 5],
    [29.97485, 31.130735, 248, 5.5, 5],
    [29.975975, 31.12945, 5, 5.5, 248],
  ].forEach(([la, lo, w, h, d]) => addStructureGPS(la, lo, w, h, d, bedrockMat, 0, 0, 'khafre'));
  addStructureGPS(29.975975, 31.13215, 78, 7.5, 56, coreMat, 0, 0, 'khafre');
  addStructureGPS(29.975975, 31.13225, 48, 3.0, 34, graniteMat, 0, 5.5, 'khafre');
  addBoatPitGPS(29.97635, 31.13218, 32, 5.5, 0, 'khafre');
  addBoatPitGPS(29.97558, 31.13218, 32, 5.5, 0, 'khafre');

  // Three Pyramid Causeways (Modern base + Ancient covered roofs)
  const cwCoreSpecs = [];
  const cwRoofSpecs = [];
  function queueCausewayGPS(lat1, lon1, lat2, lon2, width) {
    const p1 = gpsToWorld(lat1, lon1);
    const p2 = gpsToWorld(lat2, lon2);
    const len = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const ang = Math.atan2(p2.z - p1.z, p2.x - p1.x);
    const steps = 22;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const cx = p1.x + (p2.x - p1.x) * t;
      const cz = p1.z + (p2.z - p1.z) * t;
      const cy = getTerrainHeight(cx, cz);
      cwCoreSpecs.push({ x: cx, y: cy + 1.8, z: cz, sx: len / steps + 1.2, sy: 4.2, sz: width, ry: -ang });
      cwRoofSpecs.push({ x: cx, y: cy + 5.8, z: cz, sx: len / steps + 1.2, sy: 4.5, sz: width - 1.5, ry: -ang });
    }
  }
  queueCausewayGPS(29.97592, 31.13255, 29.97485, 31.13735, 11.5);
  queueCausewayGPS(29.97917, 31.13585, 29.98035, 31.1388, 10.0);
  queueCausewayGPS(29.9725, 31.1292, 29.97222, 31.1342, 10.0);
  buildBoxInstances(cwCoreSpecs, coreMat, 'Causeways_Core_Instances', worldRoot);
  registerAncient(
    buildBoxInstances(cwRoofSpecs, casingMat, 'Causeways_Roof_Instances', worldRoot),
    true,
  );

  // Khafre Valley Temple & Sphinx Temple
  const vtPos = gpsToWorld(29.9748, 31.13766);
  const vtGroup = new THREE.Group();
  vtGroup.name = 'Khafre_Valley_Temple';
  vtGroup.position.set(vtPos.x, getTerrainHeight(vtPos.x, vtPos.z), vtPos.z);
  const vtOuter = new THREE.Mesh(ensureWhiteColors(new THREE.BoxGeometry(44, 11, 44)), coreMat);
  vtOuter.position.y = 5.5;
  vtOuter.castShadow = true;
  vtOuter.receiveShadow = true;
  const vtCourt = new THREE.Mesh(ensureWhiteColors(new THREE.BoxGeometry(28, 2, 30)), graniteMat);
  vtCourt.position.y = 10.6;
  vtGroup.add(vtOuter, vtCourt);
  for (let px = -9; px <= 9; px += 6) {
    for (let pz = -10; pz <= 10; pz += 10) {
      const pil = new THREE.Mesh(ensureWhiteColors(new THREE.BoxGeometry(2.2, 4.5, 2.2)), graniteMat);
      pil.position.set(px, 12.2, pz);
      vtGroup.add(pil);
    }
  }
  worldRoot.add(vtGroup);
  tagMonumentPickable(vtGroup, 'valleyKhafre');

  const stPos = gpsToWorld(29.97526, 31.13825);
  const stGroup = new THREE.Group();
  stGroup.name = 'Sphinx_Temple';
  stGroup.position.set(stPos.x, getTerrainHeight(stPos.x, stPos.z), stPos.z);
  const stFloor = new THREE.Mesh(ensureWhiteColors(new THREE.BoxGeometry(44, 3.2, 46)), coreMat);
  stFloor.position.y = 1.6;
  stGroup.add(stFloor);
  [
    [-20, 0, 4, 9, 46],
    [20, 0, 4, 9, 46],
    [0, -21, 44, 9, 4],
    [0, 21, 44, 9, 4],
  ].forEach(([bx, bz, bw, bh, bd]) => {
    const w = new THREE.Mesh(ensureWhiteColors(new THREE.BoxGeometry(bw, bh, bd)), coreMat);
    w.position.set(bx, bh / 2 + 1.5, bz);
    w.castShadow = true;
    w.receiveShadow = true;
    stGroup.add(w);
  });
  for (let a = -12; a <= 12; a += 6) {
    [
      [-12, a],
      [12, a],
      [a, -13],
      [a, 13],
    ].forEach(([px, pz]) => {
      const col = new THREE.Mesh(ensureWhiteColors(new THREE.BoxGeometry(2, 7.5, 2)), graniteMat);
      col.position.set(px, 5.2, pz);
      col.castShadow = true;
      stGroup.add(col);
    });
  }
  worldRoot.add(stGroup);
  tagMonumentPickable(stGroup, 'valleyKhafre');

  // Amenhotep II Temple, Campbell's Tomb, Osiris Shaft, Menkaure Temples
  addStructureGPS(29.97565, 31.13778, 20, 5.5, 16, mudMat, 0, 0, 'sphinx');
  addStructureGPS(29.9759, 31.1355, 18, 2.5, 18, basaltMat, 0, 0, 'campbell');
  addStructureGPS(29.97535, 31.1349, 8, 2.0, 8, basaltMat, 0, 0, 'campbell');
  for (let c = 0; c < 8; c++) {
    queueMastaba(29.9739 + c * 0.00028, 31.1338 + (c % 2) * 0.0004, 15, 4.5, 12);
  }
  addStructureGPS(29.972499, 31.12902, 52, 6.8, 48, coreMat, 0, 0, 'menkaure');
  addStructureGPS(29.9722, 31.13445, 42, 6.2, 46, mudMat, 0, 0, 'menkaure');

  // Tomb of Khentkawes I & Priest Town
  const khPos = gpsToWorld(29.97285, 31.1353);
  const khY = getTerrainHeight(khPos.x, khPos.z);
  const khGroup = new THREE.Group();
  khGroup.name = 'Tomb_of_Khentkawes_I';
  khGroup.position.set(khPos.x, khY, khPos.z);
  const khStep1 = new THREE.Mesh(new THREE.BoxGeometry(45.5, 10, 45.8), bedrockMat);
  khStep1.position.y = 5;
  khStep1.castShadow = true;
  khStep1.receiveShadow = true;
  const khStep2 = new THREE.Mesh(ensureWhiteColors(new THREE.BoxGeometry(21, 7.5, 28.5)), coreMat);
  khStep2.position.y = 13.75;
  khStep2.castShadow = true;
  khStep2.receiveShadow = true;
  khGroup.add(khStep1, khStep2);
  worldRoot.add(khGroup);
  tagMonumentPickable(khGroup, 'khentkawes');
  labelData.push({
    id: 'khentkawes',
    name: 'Tomb of Khentkawes I',
    lat: 29.97285,
    lon: 31.1353,
    x: khPos.x,
    y: khY + 23,
    z: khPos.z,
  });
  for (let i = 0; i < 6; i++) {
    addStructureGPS(29.97285, 31.13575 + i * 0.00024, 14, 3.0, 12, mudMat, 0, 0, 'khentkawes');
  }

  // Wall of the Crow (Heit el-Ghurab) & Workers Town
  addStructureGPS(29.97078, 31.138, 88, 9.5, 10, coreMat, 0, 0, 'heit');
  addStructureGPS(29.97078, 31.13915, 92, 9.5, 10, coreMat, 0, 0, 'heit');
  addStructureGPS(29.97078, 31.13856, 22, 3.2, 11, graniteMat, 0, 6.4, 'heit');
  for (let g = 0; g < 6; g++) {
    addStructureGPS(29.96955, 31.1384 + g * 0.00022, 13, 2.6, 52, mudMat, 0, 0, 'heit');
  }
  const heitPos = gpsToWorld(29.96985, 31.13895);
  labelData.push({
    id: 'heit',
    name: 'Wall of the Crow & Workers Town',
    lat: 29.96985,
    lon: 31.13895,
    x: heitPos.x,
    y: getTerrainHeight(heitPos.x, heitPos.z) + 15,
    z: heitPos.z,
  });

  // Workers Cemetery
  for (let w = 0; w < 10; w++) {
    queueMastaba(
      29.9696 + (w % 3) * 0.00026,
      31.1348 + Math.floor(w / 3) * 0.00028,
      7.5,
      2.4,
      5.5,
      true,
    );
  }
  const wcPos = gpsToWorld(29.9699, 31.1351);
  const wcPickProxy = new THREE.Mesh(
    new THREE.BoxGeometry(60, 8, 50),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  wcPickProxy.position.set(wcPos.x, getTerrainHeight(wcPos.x, wcPos.z) + 4, wcPos.z);
  worldRoot.add(wcPickProxy);
  tagMonumentPickable(wcPickProxy, 'workersCem');

  buildMastabaInstances(mastabaCoreSpecs, coreMat, 'Limestone_Mastabas_Instances');
  buildMastabaInstances(mastabaMudSpecs, mudMat, 'Workers_Cemetery_Instances');

  // Sculpted Great Sphinx of Giza & Dream Stele
  const sphinxGroup = new THREE.Group();
  sphinxGroup.name = 'Great_Sphinx_of_Giza';
  const sphinxY = getTerrainHeight(ptSphinx.x, ptSphinx.z);
  sphinxGroup.position.set(ptSphinx.x, sphinxY, ptSphinx.z);

  const spAo = new THREE.Mesh(new THREE.PlaneGeometry(92, 42), contactAOMat);
  spAo.rotation.x = -Math.PI / 2;
  spAo.position.set(6, 0.2, 0);
  sphinxGroup.add(spAo);

  const tN = new THREE.Mesh(new THREE.BoxGeometry(92, 7.5, 6), bedrockMat);
  tN.position.set(2, 3.5, -24);
  tN.castShadow = tN.receiveShadow = true;
  const tS = new THREE.Mesh(new THREE.BoxGeometry(92, 7.5, 6), bedrockMat);
  tS.position.set(2, 3.5, 24);
  tS.castShadow = tS.receiveShadow = true;
  const tW = new THREE.Mesh(new THREE.BoxGeometry(6, 7.5, 54), bedrockMat);
  tW.position.set(-44, 3.5, 0);
  tW.castShadow = tW.receiveShadow = true;

  const spBody = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8, 46, 14), bedrockMat);
  spBody.rotation.z = Math.PI / 2;
  spBody.scale.set(0.85, 1, 1.05);
  spBody.position.set(-4, 6.5, 0);
  spBody.castShadow = spBody.receiveShadow = true;

  const spRump = new THREE.Mesh(new THREE.SphereGeometry(8.8, 14, 12), bedrockMat);
  spRump.scale.set(1.25, 0.9, 1);
  spRump.position.set(-24, 6.8, 0);
  spRump.castShadow = true;
  sphinxGroup.add(tN, tS, tW, spBody, spRump);

  [-7.8, 7.8].forEach((mz) => {
    const rep = new THREE.Mesh(ensureWhiteColors(new THREE.BoxGeometry(36, 4.2, 2.2)), coreMat);
    rep.position.set(-6, 2.1, mz);
    rep.castShadow = rep.receiveShadow = true;
    sphinxGroup.add(rep);
  });
  [-5.6, 5.6].forEach((pz) => {
    const paw = new THREE.Mesh(ensureWhiteColors(new THREE.BoxGeometry(23, 4.2, 4.6)), coreMat);
    paw.position.set(25, 2.1, pz);
    paw.castShadow = paw.receiveShadow = true;
    const tip = new THREE.Mesh(ensureWhiteColors(new THREE.SphereGeometry(2.5, 10, 8)), coreMat);
    tip.scale.set(1.2, 0.85, 1);
    tip.position.set(36.5, 2, pz);
    sphinxGroup.add(paw, tip);
  });

  const dreamStele = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.2, 2.6), [
    steleMat,
    graniteMat,
    graniteMat,
    graniteMat,
    graniteMat,
    graniteMat,
  ]);
  dreamStele.position.set(22.5, 2.1, 0);
  dreamStele.castShadow = true;

  const spChest = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 8.2, 13.5, 12), bedrockMat);
  spChest.position.set(15.5, 7.2, 0);
  spChest.castShadow = true;

  const nemes = new THREE.Mesh(new THREE.ConeGeometry(8.2, 10.5, 4), nemesMat);
  nemes.rotation.y = Math.PI / 4;
  nemes.scale.set(0.95, 1, 1.15);
  nemes.position.set(14.5, 16.5, 0);
  nemes.castShadow = true;

  const spHead = new THREE.Mesh(new THREE.BoxGeometry(6.8, 7.8, 6.4), bedrockMat);
  spHead.position.set(17.8, 16.4, 0);
  spHead.castShadow = true;
  const brow = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 5.2), bedrockMat);
  brow.position.set(21.1, 18.2, 0);
  const chin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 2.6), bedrockMat);
  chin.position.set(21.0, 13.8, 0);
  sphinxGroup.add(dreamStele, spChest, nemes, spHead, brow, chin);
  worldRoot.add(sphinxGroup);
  tagMonumentPickable(sphinxGroup, 'sphinx');
  labelData.push({
    id: 'sphinx',
    name: 'Great Sphinx',
    lat: 29.97526,
    lon: 31.13758,
    x: ptSphinx.x + 12,
    y: sphinxY + 25,
    z: ptSphinx.z,
  });

  // Ancient 2500 BC Flooded Nile Harbor
  const harbor1 = new THREE.Mesh(new THREE.PlaneGeometry(520, 1200), waterMat);
  harbor1.rotation.x = -Math.PI / 2;
  const hPos = gpsToWorld(29.9735, 31.1415);
  harbor1.position.set(hPos.x, -26.5, hPos.z);
  worldRoot.add(registerAncient(harbor1, false));

  // Western Panorama Viewpoint Platform
  addStructureGPS(29.9678, 31.1215, 28, 1.4, 28, basaltMat, 0, 0, 'panorama');
  labelData.push({
    id: 'panorama',
    name: 'Western Panorama Point',
    lat: 29.9678,
    lon: 31.1215,
    x: ptPano.x,
    y: getTerrainHeight(ptPano.x, ptPano.z) + 12,
    z: ptPano.z,
  });

  return {
    eraModern,
    eraAncient,
    ancientRevealGroups,
    climbablePyramids,
    xrayShellMeshes,
    chambersGroup,
    pickableObjects,
    landmarkPickables,
    labelData,
    harbor1,
    registerModern,
    registerAncient,
  };
}
