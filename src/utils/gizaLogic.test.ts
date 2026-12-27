import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ORIGIN_GPS,
  gpsToWorld,
  worldToGps,
  formatDMS,
  latLonToUTM36R,
  geodesicMetrics,
  validateGizaGpsInput,
  getMonumentGeofenceRadius,
  findMonumentInGeofence,
  computeCrowdLoad,
  computeHeatStress,
  computeComfortScore,
  getZoneHeatProfile,
  stepFlyAnimation,
} from './gizaLogic';

test('WGS84 gpsToWorld and worldToGps round-trip accurately', () => {
  const originW = gpsToWorld(ORIGIN_GPS.lat, ORIGIN_GPS.lon);
  assert.equal(originW.x, 0);
  assert.equal(originW.z, 0);

  const sphinxLat = 29.97526;
  const sphinxLon = 31.13758;
  const w = gpsToWorld(sphinxLat, sphinxLon);
  const back = worldToGps(w.x, w.z);
  assert.ok(Math.abs(back.lat - sphinxLat) < 1e-9);
  assert.ok(Math.abs(back.lon - sphinxLon) < 1e-9);
});

test('DMS, UTM36R, and geodesic metrics return accurate Giza values', () => {
  const dms = formatDMS(29.979167, 'N', 'S');
  assert.ok(dms.startsWith('29°58\''));
  assert.ok(dms.endsWith('N'));

  const utm = latLonToUTM36R(ORIGIN_GPS.lat, ORIGIN_GPS.lon);
  assert.ok(utm.easting > 319000 && utm.easting < 321000);
  assert.ok(utm.northing > 3317000 && utm.northing < 3319000);

  // Khufu to Sphinx is ~542m southeast
  const m = geodesicMetrics(
    { lat: 29.979167, lon: 31.1342 },
    { lat: 29.97526, lon: 31.13758 },
  );
  assert.ok(m.dist > 500 && m.dist < 580);
  assert.ok(m.bearing > 125 && m.bearing < 155);
});

test('validateGizaGpsInput enforces syntax and Giza Plateau bounds', () => {
  assert.deepEqual(validateGizaGpsInput('not coordinates'), { ok: false, reason: 'syntax' });
  assert.deepEqual(validateGizaGpsInput('29.97526'), { ok: false, reason: 'syntax' });
  const outOfBounds = validateGizaGpsInput('40.7128, -74.0060');
  assert.equal(outOfBounds.ok, false);
  if (!outOfBounds.ok) assert.equal(outOfBounds.reason, 'bounds');

  const valid = validateGizaGpsInput('29.97526, 31.13758');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.lat, 29.97526);
    assert.equal(valid.lon, 31.13758);
  }
});

test('Per-monument geofence radii match Khufu 150m, Khafre 135m, Menkaure 90m, Sphinx 80m, default 110m', () => {
  assert.equal(getMonumentGeofenceRadius('khufu'), 150);
  assert.equal(getMonumentGeofenceRadius('khafre'), 135);
  assert.equal(getMonumentGeofenceRadius('menkaure'), 90);
  assert.equal(getMonumentGeofenceRadius('sphinx'), 80);
  assert.equal(getMonumentGeofenceRadius('khentkawes'), 110);
  assert.equal(getMonumentGeofenceRadius('heit'), 110);

  const sampleMonuments = [
    { id: 'khufu', lat: 29.979167, lon: 31.1342 },
    { id: 'khafre', lat: 29.975975, lon: 31.130735 },
    { id: 'menkaure', lat: 29.972499, lon: 31.128248 },
    { id: 'sphinx', lat: 29.97526, lon: 31.13758 },
  ];

  // 140m north of Khufu is inside Khufu's 150m geofence
  const nearKhufu = worldToGps(0, -140);
  const khufuMatch = findMonumentInGeofence(nearKhufu.lat, nearKhufu.lon, sampleMonuments);
  assert.equal(khufuMatch?.monument.id, 'khufu');
  assert.equal(khufuMatch?.radius, 150);

  // 95m east of Sphinx is outside Sphinx's 80m geofence
  const spW = gpsToWorld(29.97526, 31.13758);
  const outsideSphinx = worldToGps(spW.x + 95, spW.z);
  const noMatch = findMonumentInGeofence(outsideSphinx.lat, outsideSphinx.lon, sampleMonuments);
  assert.equal(noMatch, null);

  // 65m east of Sphinx is inside Sphinx's 80m geofence
  const insideSphinx = worldToGps(spW.x + 65, spW.z);
  const sphinxMatch = findMonumentInGeofence(insideSphinx.lat, insideSphinx.lon, sampleMonuments);
  assert.equal(sphinxMatch?.monument.id, 'sphinx');
  assert.equal(sphinxMatch?.radius, 80);
});

test('Smart Comfort Meter applies exact weighted formula and terrain multipliers', () => {
  const hotDay = { temp: 36, uv: 9.5, wind: 8, radiation: 860 };

  assert.equal(getZoneHeatProfile('sphinx').multiplier, 1.35);
  assert.equal(getZoneHeatProfile('khufu').multiplier, 1.25);
  assert.equal(getZoneHeatProfile('khafre').multiplier, 1.25);
  assert.equal(getZoneHeatProfile('menkaure').multiplier, 1.0);

  assert.ok(computeCrowdLoad(10.25) > computeCrowdLoad(6.2));
  assert.ok(computeCrowdLoad(10.25) > computeCrowdLoad(17.2));

  const sphinxHeat = computeHeatStress(hotDay, 12.5, 1.35);
  const menkHeat = computeHeatStress(hotDay, 12.5, 1.0);
  assert.ok(sphinxHeat > menkHeat);

  const evalPeak = computeComfortScore(hotDay, 10.25, 'sphinx');
  const expected = Math.max(
    0,
    Math.min(100, Math.round(100 - (0.55 * evalPeak.crowdLoad + 0.45 * evalPeak.heatStress))),
  );
  assert.equal(evalPeak.score, expected);
  assert.equal(evalPeak.level, 'red');

  const mildMorning = { temp: 22, uv: 3, wind: 14, radiation: 280 };
  const evalDawn = computeComfortScore(mildMorning, 6.2, 'menkaure');
  assert.equal(evalDawn.level, 'green');
  assert.ok(evalDawn.score >= 70);
});

test('stepFlyAnimation is frame-rate independent across 60Hz and 144Hz', () => {
  let t60 = 0;
  for (let i = 0; i < 30; i++) t60 = stepFlyAnimation(t60, 1 / 60);

  let t144 = 0;
  for (let i = 0; i < 72; i++) t144 = stepFlyAnimation(t144, 1 / 144);

  assert.ok(Math.abs(t60 - t144) < 1e-6);
  assert.ok(Math.abs(t60 - 0.5 * 1.85) < 1e-6);
});
