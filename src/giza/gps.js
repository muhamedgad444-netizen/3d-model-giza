import * as THREE from 'three';
import {
  ORIGIN_GPS,
  GIZA_BOUNDS,
  gpsToWorld,
  worldToGps,
  formatDMS,
  latLonToUTM36R,
  geodesicMetrics,
  validateGizaGpsInput,
  getMonumentGeofenceRadius,
  findMonumentInGeofence,
} from '../utils/gizaLogic';

export {
  ORIGIN_GPS,
  GIZA_BOUNDS,
  gpsToWorld,
  worldToGps,
  formatDMS,
  latLonToUTM36R,
  geodesicMetrics,
  validateGizaGpsInput,
  getMonumentGeofenceRadius,
  findMonumentInGeofence,
};

export function disposeObject3D(obj) {
  if (!obj) return;
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material.dispose();
    }
  });
}

export function clearGroupAndDispose(group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    disposeObject3D(child);
  }
}

export function makeBeacon(colorHex, height = 22) {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.8, 0.8, height, 8),
    new THREE.MeshBasicMaterial({ color: colorHex }),
  );
  stem.position.y = height * 0.5;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(2.8, 12, 12),
    new THREE.MeshBasicMaterial({ color: colorHex }),
  );
  head.position.y = height;
  g.add(stem, head);
  return g;
}

export function makeWalkerBeacon() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 6.2, 28),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.6;
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.4, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  body.position.y = 7.5;
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(2.8, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
  );
  orb.position.y = 16.5;
  g.add(ring, body, orb);
  g.visible = false;
  return { group: g, ring };
}

// Realistic Giza Plateau loop for Simulated Walk defense demo
const SIM_WALK_WAYPOINTS = [
  { lat: 29.9781, lon: 31.1346 }, // Khufu south / Solar Boat Pits
  { lat: 29.979167, lon: 31.1342 }, // Khufu (150m geofence)
  { lat: 29.9776, lon: 31.1325 }, // Limestone corridor toward Khafre
  { lat: 29.975975, lon: 31.130735 }, // Khafre (135m geofence)
  { lat: 29.9757, lon: 31.1338 }, // Khafre causeway descent
  { lat: 29.97526, lon: 31.13758 }, // Great Sphinx (80m geofence)
  { lat: 29.97505, lon: 31.13795 }, // Khafre Valley Temple (110m)
  { lat: 29.97285, lon: 31.1353 }, // Khentkawes (110m)
  { lat: 29.972499, lon: 31.128248 }, // Menkaure (90m geofence)
];

export function createGpsController({
  scene,
  monuments,
  getTerrainHeight,
  getLang,
  flyTo,
  showInfoCard,
  showToast,
  onZoneDetected,
  isTourActive,
}) {
  const routeGroup = new THREE.Group();
  routeGroup.name = 'Giza_Walking_Route';
  scene.add(routeGroup);

  const walker = makeWalkerBeacon();
  walker.group.name = 'Giza_Visitor_Tracker';
  scene.add(walker.group);

  let customPin = null;
  let activeRouteCoords = null;
  let liveWatchId = null;
  let liveGpsActive = false;
  let simWalkActive = false;
  let simLegIdx = 0;
  let simLegT = 0;
  let trackerPos = null; // { lat, lon, x, z, accuracy? }
  let lastProximityId = null;
  let dismissedProximityId = null;
  let activeProximityMonument = null;

  const statusEl = () => document.getElementById('gpsTrackerStatus');
  const proxBannerEl = () => document.getElementById('proximityBanner');
  const proxBtnEl = () => document.getElementById('proximityActionBtn');

  function updateTrackerButtons() {
    const liveBtn = document.getElementById('btnLiveGps');
    const simBtn = document.getElementById('btnSimWalk');
    if (liveBtn) liveBtn.classList.toggle('active', liveGpsActive);
    if (simBtn) simBtn.classList.toggle('active', simWalkActive);
  }

  function updateTrackerStatusText() {
    const el = statusEl();
    if (!el) return;
    const isAr = getLang() === 'ar';
    if (!liveGpsActive && !simWalkActive) {
      el.textContent = isAr
        ? 'خامل — شغّل GPS المباشر أو المشي التوضيحي'
        : 'Idle — start Live GPS or Demo Walk';
      return;
    }
    if (!trackerPos) {
      el.textContent = isAr ? 'جارٍ تحديد الموقع...' : 'Acquiring GPS signal...';
      return;
    }
    const modeLabel = simWalkActive
      ? isAr
        ? 'مشي تجريبي'
        : 'Demo Walk'
      : isAr
        ? 'GPS مباشر'
        : 'Live GPS';
    const accStr =
      trackerPos.accuracy != null ? ` (±${Math.round(trackerPos.accuracy)}m)` : '';
    const match = findMonumentInGeofence(trackerPos.lat, trackerPos.lon, monuments);
    const zoneStr = match
      ? ` · ${isAr ? match.monument.nameAr : match.monument.name} (${Math.round(match.distance)}m / ≤${match.radius}m)`
      : isAr
        ? ' · الهضبة المفتوحة'
        : ' · Open Plateau';
    el.textContent = `${modeLabel}: ${trackerPos.lat.toFixed(5)}°, ${trackerPos.lon.toFixed(5)}°${accStr}${zoneStr}`;
  }

  function syncProximityBannerPosition() {
    const banner = proxBannerEl();
    if (!banner) return;
    banner.classList.toggle('shifted', Boolean(isTourActive && isTourActive()));
  }

  function hideProximityBanner() {
    const banner = proxBannerEl();
    if (banner) banner.style.display = 'none';
    activeProximityMonument = null;
  }

  function renderProximityBanner(match) {
    const banner = proxBannerEl();
    const btn = proxBtnEl();
    if (!banner || !btn) return;
    const isAr = getLang() === 'ar';
    const name = isAr ? match.monument.nameAr : match.monument.name;
    btn.textContent = isAr
      ? `أنت بالقرب من ${name} (${Math.round(match.distance)} م · نطاق ${match.radius} م) — انقر لعرض التفاصيل`
      : `Approaching ${name} (${Math.round(match.distance)} m · ${match.radius} m zone) — Click for details`;
    btn.onclick = () => {
      showInfoCard(match.monument.id);
    };
    syncProximityBannerPosition();
    banner.style.display = 'block';
    activeProximityMonument = match;
  }

  function evaluateProximity(lat, lon) {
    const match = findMonumentInGeofence(lat, lon, monuments);
    if (match) {
      onZoneDetected?.(match.monument.id);
      if (match.monument.id !== dismissedProximityId) {
        renderProximityBanner(match);
      }
      lastProximityId = match.monument.id;
    } else {
      if (lastProximityId !== null) {
        lastProximityId = null;
        dismissedProximityId = null;
      }
      hideProximityBanner();
      onZoneDetected?.('plateau');
    }
  }

  function placeWalkerAt(lat, lon, accuracy = null) {
    const w = gpsToWorld(lat, lon);
    const gy = getTerrainHeight(w.x, w.z);
    walker.group.position.set(w.x, gy, w.z);
    walker.group.visible = true;
    trackerPos = { lat, lon, x: w.x, z: w.z, accuracy };
    evaluateProximity(lat, lon);
    updateTrackerStatusText();
  }

  function stopLiveGps(silent = false) {
    if (liveWatchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(liveWatchId);
      liveWatchId = null;
    }
    liveGpsActive = false;
    if (!simWalkActive) {
      walker.group.visible = false;
      trackerPos = null;
      hideProximityBanner();
    }
    updateTrackerButtons();
    updateTrackerStatusText();
    if (!silent) {
      showToast(
        getLang() === 'ar' ? 'تم إيقاف تتبع GPS المباشر.' : 'Live GPS tracking stopped.',
        'info',
      );
    }
  }

  function stopSimWalk(silent = false) {
    simWalkActive = false;
    if (!liveGpsActive) {
      walker.group.visible = false;
      trackerPos = null;
      hideProximityBanner();
    }
    updateTrackerButtons();
    updateTrackerStatusText();
    if (!silent) {
      showToast(
        getLang() === 'ar' ? 'تم إيقاف المشي التوضيحي.' : 'Simulated walk stopped.',
        'info',
      );
    }
  }

  function toggleLiveGps() {
    const isAr = getLang() === 'ar';
    if (liveGpsActive) {
      stopLiveGps();
      return;
    }
    if (!navigator.geolocation) {
      showToast(
        isAr
          ? 'المتصفح لا يدعم خدمة الموقع الجغرافي — جرّب المشي التوضيحي.'
          : 'Geolocation unavailable in this browser — try Simulated Walk.',
        'warn',
      );
      return;
    }
    if (simWalkActive) stopSimWalk(true);
    liveGpsActive = true;
    updateTrackerButtons();
    updateTrackerStatusText();

    liveWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        const check = validateGizaGpsInput(`${latitude}, ${longitude}`);
        if (!check.ok) {
          showToast(
            isAr
              ? 'موقعك الحالي خارج حدود هضبة الجيزة — جرّب المشي التوضيحي.'
              : 'Your GPS is outside Giza Plateau bounds — try Simulated Walk.',
            'warn',
          );
          stopLiveGps(true);
          return;
        }
        placeWalkerAt(latitude, longitude, accuracy);
        const w = gpsToWorld(latitude, longitude);
        const gy = getTerrainHeight(w.x, w.z);
        flyTo(
          new THREE.Vector3(w.x + 110, gy + 80, w.z + 110),
          new THREE.Vector3(w.x, gy + 10, w.z),
        );
      },
      (err) => {
        const msg =
          err.code === 1
            ? isAr
              ? 'تم رفض إذن الموقع — يمكنك استخدام المشي التوضيحي.'
              : 'Location permission denied — use Simulated Walk instead.'
            : isAr
              ? 'تعذر الحصول على إشارة GPS — جرّب المشي التوضيحي.'
              : 'Unable to acquire GPS signal — try Simulated Walk.';
        showToast(msg, 'error');
        stopLiveGps(true);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 },
    );
  }

  function toggleSimWalk() {
    const isAr = getLang() === 'ar';
    if (simWalkActive) {
      stopSimWalk();
      return;
    }
    if (liveGpsActive) stopLiveGps(true);
    simWalkActive = true;
    simLegIdx = 0;
    simLegT = 0;
    dismissedProximityId = null;
    updateTrackerButtons();
    const startPt = SIM_WALK_WAYPOINTS[0];
    placeWalkerAt(startPt.lat, startPt.lon);
    const w = gpsToWorld(startPt.lat, startPt.lon);
    const gy = getTerrainHeight(w.x, w.z);
    flyTo(
      new THREE.Vector3(w.x + 170, gy + 115, w.z + 185),
      new THREE.Vector3(w.x, gy + 16, w.z),
    );
    showToast(
      isAr
        ? 'بدأ المشي التوضيحي عبر معالم هضبة الجيزة.'
        : 'Simulated plateau walk started across Giza landmarks.',
      'success',
    );
  }

  function dismissProximityAlert() {
    if (activeProximityMonument) {
      dismissedProximityId = activeProximityMonument.monument.id;
    }
    hideProximityBanner();
  }

  function goToCustomGPS() {
    const input = document.getElementById('gpsInput');
    if (!input) return;
    const isAr = getLang() === 'ar';
    const res = validateGizaGpsInput(input.value);
    if (!res.ok) {
      if (res.reason === 'syntax') {
        showToast(
          isAr
            ? 'أدخل إحداثيات صحيحة مثل: 29.97526, 31.13758'
            : 'Enter valid coordinates like: 29.97526, 31.13758',
          'error',
        );
      } else {
        showToast(
          isAr
            ? `الإحداثيات خارج نطاق الجيزة (${GIZA_BOUNDS.minLat}–${GIZA_BOUNDS.maxLat}°N, ${GIZA_BOUNDS.minLon}–${GIZA_BOUNDS.maxLon}°E)`
            : `Coordinates outside Giza bounds (${GIZA_BOUNDS.minLat}–${GIZA_BOUNDS.maxLat}°N, ${GIZA_BOUNDS.minLon}–${GIZA_BOUNDS.maxLon}°E)`,
          'warn',
        );
      }
      return;
    }
    const w = gpsToWorld(res.lat, res.lon);
    const gy = getTerrainHeight(w.x, w.z);
    if (customPin) {
      scene.remove(customPin);
      disposeObject3D(customPin);
    }
    customPin = makeBeacon(0xf43f5e);
    customPin.position.set(w.x, gy, w.z);
    scene.add(customPin);
    flyTo(
      new THREE.Vector3(w.x + 120, gy + 85, w.z + 120),
      new THREE.Vector3(w.x, gy + 10, w.z),
    );
    const match = findMonumentInGeofence(res.lat, res.lon, monuments);
    onZoneDetected?.(match ? match.monument.id : 'plateau');
    showToast(
      isAr
        ? `تم الانتقال إلى ${res.lat.toFixed(5)}°N, ${res.lon.toFixed(5)}°E`
        : `Flew to ${res.lat.toFixed(5)}°N, ${res.lon.toFixed(5)}°E`,
      'success',
    );
  }

  function populateRouteSelectors() {
    const fromSel = document.getElementById('routeFrom');
    const toSel = document.getElementById('routeTo');
    if (!fromSel || !toSel) return;
    const prevFrom = fromSel.value || monuments[0]?.id;
    const prevTo = toSel.value || monuments[3]?.id || monuments[1]?.id;
    const isAr = getLang() === 'ar';
    fromSel.innerHTML = '';
    toSel.innerHTML = '';
    monuments.forEach((m) => {
      const label = isAr ? m.nameAr : m.name;
      fromSel.add(new Option(label, m.id, m.id === prevFrom, m.id === prevFrom));
      toSel.add(new Option(label, m.id, m.id === prevTo, m.id === prevTo));
    });
  }

  function buildRoute() {
    clearGroupAndDispose(routeGroup);
    const fromEl = document.getElementById('routeFrom');
    const toEl = document.getElementById('routeTo');
    const m1 = monuments.find((m) => m.id === fromEl?.value);
    const m2 = monuments.find((m) => m.id === toEl?.value);
    if (!m1 || !m2) return;
    const p1 = gpsToWorld(m1.lat, m1.lon);
    const p2 = gpsToWorld(m2.lat, m2.lon);
    const pts = [];
    const steps = 42;
    let dist = 0;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const rx = p1.x + (p2.x - p1.x) * t;
      const rz = p1.z + (p2.z - p1.z) * t;
      const v = new THREE.Vector3(rx, getTerrainHeight(rx, rz) + 2.5, rz);
      if (i > 0) dist += v.distanceTo(pts[i - 1]);
      pts.push(v);
    }
    routeGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0xfbbf24 }),
      ),
    );
    const b1 = makeBeacon(0x38bdf8);
    b1.position.copy(pts[0]).setY(pts[0].y - 2.5);
    const b2 = makeBeacon(0x34d399);
    b2.position.copy(pts[steps]).setY(pts[steps].y - 2.5);
    routeGroup.add(b1, b2);
    activeRouteCoords = { x1: p1.x, z1: p1.z, x2: p2.x, z2: p2.z };

    const mins = dist / (4500 / 60);
    const dStr = dist >= 1000 ? `${(dist / 1000).toFixed(2)} km` : `${Math.round(dist)} m`;
    const resEl = document.getElementById('routeResult');
    if (resEl) {
      resEl.textContent =
        getLang() === 'ar'
          ? `المسافة: ${dStr} · وقت المشي (4.5 كم/س): ${mins.toFixed(1)} دقيقة`
          : `Distance: ${dStr} · Walk time (4.5 km/h): ${mins.toFixed(1)} min`;
    }
  }

  function clearRoute() {
    clearGroupAndDispose(routeGroup);
    activeRouteCoords = null;
    const resEl = document.getElementById('routeResult');
    if (resEl) resEl.textContent = '';
  }

  function update(dt, elapsedTotal, prefersReducedMotion) {
    if (walker.group.visible && !prefersReducedMotion) {
      const pulse = 1 + 0.14 * Math.sin(elapsedTotal * 3.8);
      walker.ring.scale.set(pulse, pulse, 1);
    }
    if (!simWalkActive) return;
    const a = SIM_WALK_WAYPOINTS[simLegIdx];
    const b = SIM_WALK_WAYPOINTS[(simLegIdx + 1) % SIM_WALK_WAYPOINTS.length];
    const segDist = Math.max(20, geodesicMetrics(a, b).dist);
    // ~28 m/s accelerated demo pace so thesis reviewers see crossings within seconds
    const stepFrac = (28 * dt) / segDist;
    simLegT += stepFrac;
    if (simLegT >= 1) {
      simLegT = 0;
      simLegIdx = (simLegIdx + 1) % SIM_WALK_WAYPOINTS.length;
    }
    const pA = SIM_WALK_WAYPOINTS[simLegIdx];
    const pB = SIM_WALK_WAYPOINTS[(simLegIdx + 1) % SIM_WALK_WAYPOINTS.length];
    const lat = pA.lat + (pB.lat - pA.lat) * simLegT;
    const lon = pA.lon + (pB.lon - pA.lon) * simLegT;
    placeWalkerAt(lat, lon);
  }

  function refreshLanguage() {
    populateRouteSelectors();
    updateTrackerStatusText();
    if (activeProximityMonument) {
      renderProximityBanner(activeProximityMonument);
    }
  }

  function dispose() {
    stopLiveGps(true);
    stopSimWalk(true);
    clearGroupAndDispose(routeGroup);
    if (customPin) {
      scene.remove(customPin);
      disposeObject3D(customPin);
      customPin = null;
    }
    scene.remove(walker.group);
    disposeObject3D(walker.group);
  }

  populateRouteSelectors();
  updateTrackerStatusText();

  return {
    goToCustomGPS,
    toggleLiveGps,
    toggleSimWalk,
    dismissProximityAlert,
    buildRoute,
    clearRoute,
    update,
    refreshLanguage,
    syncProximityBannerPosition,
    getActiveRouteCoords: () => activeRouteCoords,
    getTrackerPosition: () => trackerPos,
    dispose,
  };
}
