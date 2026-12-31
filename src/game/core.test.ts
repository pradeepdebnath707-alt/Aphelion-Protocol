import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampDt,
  computeMarketPrice,
  computeShipStats,
  computeTownshipStats,
  createInitialDeltaSave,
  DEFAULT_SEED,
  fallbackOrbitalKernel,
  floatingOriginShift,
  generateSectorPreview,
  hashSeedString,
  isPointInEclipse,
  isSaveSizeHealthy,
  loadOrbitalKernel,
  MARKET_ITEMS,
  parseSaveJson,
} from './rules';

test('deterministic seed generator produces identical previews for identical keys', () => {
  const a = generateSectorPreview(DEFAULT_SEED);
  const b = generateSectorPreview(DEFAULT_SEED);
  assert.deepEqual(a, b);
  assert.ok(a.moonsCount >= 8 && a.moonsCount <= 20);
  assert.ok(a.wrecksCount >= 3 && a.wrecksCount <= 11);
});

test('different seed keys hash differently and remain unsigned 32-bit ints', () => {
  const h1 = hashSeedString('0xAAAA-1111-2222-3333');
  const h2 = hashSeedString('0xBBBB-1111-2222-3333');
  assert.notEqual(h1, h2);
  assert.ok(h1 >= 0 && h1 <= 0xffffffff);
});

test('WebAssembly orbital_kernel.wasm instantiates and matches TS fallback math', async () => {
  const { kernel, wasmActive } = await loadOrbitalKernel();
  assert.equal(wasmActive, true, 'WebAssembly module must instantiate cleanly');

  const gWasm = kernel.grav_accel_mag(220, 400, 360);
  const gTs = fallbackOrbitalKernel.grav_accel_mag(220, 400, 360);
  assert.ok(Math.abs(gWasm - gTs) < 1e-9);

  const eWasm = kernel.orbital_energy(100, 220, 50);
  const eTs = fallbackOrbitalKernel.orbital_energy(100, 220, 50);
  assert.ok(Math.abs(eWasm - eTs) < 1e-9);

  const vWasm = kernel.circular_speed(220, 100);
  const vTs = fallbackOrbitalKernel.circular_speed(220, 100);
  assert.ok(Math.abs(vWasm - vTs) < 1e-9);

  assert.equal(kernel.hash_mix(123456, 7), fallbackOrbitalKernel.hash_mix(123456, 7));
});

test('eclipse shadow cylinder accurately shelters behind moon from sun direction', () => {
  const center = { x: 0, y: 0, z: 0 };
  const sunDir = { x: 1, y: 0, z: 0 };
  assert.equal(isPointInEclipse({ x: -50, y: 0, z: 0 }, center, 20, sunDir), true);
  assert.equal(isPointInEclipse({ x: 50, y: 0, z: 0 }, center, 20, sunDir), false);
  assert.equal(isPointInEclipse({ x: -50, y: 40, z: 0 }, center, 20, sunDir), false);
});

test('floating origin shifts only beyond sector threshold', () => {
  assert.equal(floatingOriginShift({ x: 120, y: -40, z: 250 }, 500), null);
  const shift = floatingOriginShift({ x: 640, y: 12, z: -510 }, 500);
  assert.deepEqual(shift, { x: 500, y: 0, z: -500 });
});

test('ship stats scale delta-v, hull, and power when modular upgrades installed', () => {
  const base = createInitialDeltaSave(DEFAULT_SEED);
  const s0 = computeShipStats(base);
  assert.ok(s0.deltaV > 2000);

  const upgraded = {
    ...base,
    installedModuleIds: ['mod_solar_sail', 'mod_cargo_pod', 'mod_thruster_ion'],
  };
  const s1 = computeShipStats(upgraded);
  assert.ok(s1.powerGen > s0.powerGen);
  assert.equal(s1.maxHull, s0.maxHull + 35);
  assert.ok(s1.thrustMult > s0.thrustMult);
});

test('township stats and economy pricing stay clamped against runaway inflation', () => {
  const save = createInitialDeltaSave(DEFAULT_SEED);
  const t = computeTownshipStats(save);
  assert.ok(t.population >= 20);
  assert.ok(t.morale >= 20 && t.morale <= 100);

  const item = MARKET_ITEMS[0];
  const low = computeMarketPrice(item, 99999);
  const high = computeMarketPrice(item, -99999);
  assert.ok(low >= Math.floor(item.basePrice * 0.45));
  assert.ok(high <= Math.ceil(item.basePrice * 2.4));
});

test('delta-save serialization recovers safely from malformed JSON and stays compact', () => {
  assert.equal(parseSaveJson('{broken json'), null);
  const save = createInitialDeltaSave(DEFAULT_SEED);
  save.salvagedIds.push('wreck_cv14');
  const parsed = parseSaveJson(JSON.stringify(save));
  assert.ok(parsed);
  assert.deepEqual(parsed.salvagedIds, ['wreck_cv14']);
  assert.equal(isSaveSizeHealthy(save).healthy, true);
  assert.equal(clampDt(12.5), 0.05);
});
