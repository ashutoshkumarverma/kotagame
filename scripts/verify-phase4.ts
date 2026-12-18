import assert from 'node:assert/strict';
import {
  FIXED_NOTE_ANCHORS,
  HOSTEL_SPAWNS,
  KOTA_BUILDINGS,
  KOTA_DISTRICTS,
  KOTA_INTERSECTIONS,
  KOTA_LANDMARKS,
  KOTA_ROADS,
  KOTA_ROAD_SIGNS,
  WORLD_BENCHES,
  isPointInsideObstacle,
} from '../packages/game-config/src/index.ts';

function verify(): void {
  const requiredDistricts = [
    'landmark-city',
    'rajiv-gandhi-nagar',
    'talwandi',
    'indra-vihar',
    'vigyan-nagar',
    'kunhadi',
  ];
  for (const id of requiredDistricts) {
    assert.ok(
      KOTA_DISTRICTS.some((d) => d.id === id),
      `Missing district: ${id}`,
    );
  }

  const requiredKinds = [
    'coaching',
    'library',
    'chai',
    'mess',
    'restaurant',
    'photocopy',
    'stationery',
    'park',
    'hangout',
    'residential',
    'market',
  ];
  for (const kind of requiredKinds) {
    assert.ok(
      KOTA_BUILDINGS.some((b) => b.kind === kind),
      `Missing building kind: ${kind}`,
    );
  }
  assert.ok(HOSTEL_SPAWNS.length >= 5, 'Expected >= 5 distributed hostels');

  for (const hostel of HOSTEL_SPAWNS) {
    assert.equal(
      isPointInsideObstacle(hostel.x, hostel.z, 0.5),
      false,
      `Hostel spawn ${hostel.id} overlaps solid building`,
    );
  }

  for (const note of FIXED_NOTE_ANCHORS) {
    assert.equal(
      isPointInsideObstacle(note.x, note.z, 0.5),
      false,
      `Fixed note ${note.id} overlaps solid building`,
    );
  }

  for (const bench of WORLD_BENCHES) {
    assert.equal(
      isPointInsideObstacle(bench.x, bench.z, 0.2),
      false,
      `Bench ${bench.id} overlaps solid building`,
    );
  }

  assert.ok(KOTA_ROADS.length >= 8, 'Expected connected arterial road network');
  assert.ok(KOTA_INTERSECTIONS.length >= 6, 'Expected traffic signal intersections');
  assert.ok(KOTA_ROAD_SIGNS.length >= 6, 'Expected directional road signs');
  assert.ok(KOTA_LANDMARKS.length >= 4, 'Expected iconic Kota landmarks');

  console.log('Phase 4 Kota open-world integrity verified:', {
    districts: KOTA_DISTRICTS.length,
    hostels: HOSTEL_SPAWNS.length,
    buildingsAndZones: KOTA_BUILDINGS.length,
    roads: KOTA_ROADS.length,
    trafficIntersections: KOTA_INTERSECTIONS.length,
    roadSigns: KOTA_ROAD_SIGNS.length,
    landmarks: KOTA_LANDMARKS.length,
  });
}

verify();
