import catalogJson from '../data/catalog.json';
import { ORBITAL_WASM_BYTES } from '../engine/orbitalKernelBinary';
import type {
  AugmentDef,
  BreakersState,
  CrewSpecialistDef,
  DeltaSave,
  EmergentArcDef,
  MarketItemDef,
  SectorPreview,
  ShipModuleDef,
  TownshipModuleDef,
  Vec3,
} from './types';

export const SHIP_MODULES = catalogJson.shipModules as ShipModuleDef[];
export const SHIP_BLUEPRINT = catalogJson.shipBlueprint;
export const CHARACTER_AUGMENTS = catalogJson.characterAugments as AugmentDef[];
export const TOWNSHIP_MODULES = catalogJson.townshipModules as TownshipModuleDef[];
export const MARKET_ITEMS = catalogJson.marketItems as MarketItemDef[];
export const EMERGENT_ARCS = catalogJson.emergentArcs as EmergentArcDef[];
export const CREW_SPECIALISTS = catalogJson.crewSpecialists as CrewSpecialistDef[];

export const DEFAULT_SEED = '0x7F9A-44C2-E10B-883D';

export const CODEX_CATALOG: Array<{ id: string; title: string; category: string; detail: string }> = [
  { id: 'codex_aegis', title: 'Moon K-47 Aegis', category: 'Body', detail: 'Tidally locked ice-silicate moon ringed by shattered regolith bands and solar-eclipse shadow corridors.' },
  { id: 'codex_borealis', title: 'Gas Giant Borealis', category: 'Body', detail: 'Deep sapphire hydrogen giant anchoring the L2 Lagrange Relay gravitational trough.' },
  { id: 'codex_l2_relay', title: 'L2 Lagrange Relay', category: 'Station', detail: 'Industrial frontier docking ring serving as home habitat, refinery hub, and rescue pod anchor.' },
  { id: 'codex_vault', title: 'Precursor L-Point Vault', category: 'Anomaly', detail: 'Zero-G dark monolith housing three resonant kinetic sockets calibrated for ballast core locking.' },
  { id: 'codex_wreck_cv14', title: 'Colony Barge CV-14', category: 'Derelict', detail: 'Drifting outer-rim freighter fractured along its mid-truss; rich in graded alloy and salvaged microchips.' },
  { id: 'codex_wreck_scout', title: 'Cartographer Probe S-7', category: 'Derelict', detail: 'Early-era telemetry relay lost during a Class-M flare surge.' },
  { id: 'codex_wreck_tanker', title: 'Fuel Hauler Helios-3', category: 'Derelict', detail: 'Ruptured cryo-tanker holding intact alloy bulkheads and backup He-3 canisters.' },
  { id: 'codex_flare_cycle', title: 'Class-M Coronal Surge', category: 'Hazard', detail: 'Periodic solar flare wave elevating exposed radiator temperatures; eclipse shadows block 88% of thermal flux.' },
];

export const DEFAULT_BREAKERS: BreakersState = {
  thrusters: true,
  lifeSupport: true,
  shields: true,
  sensors: true,
  radiators: true,
};

export interface OrbitalWasmExports {
  grav_accel_mag: (mu: number, rSq: number, softSq: number) => number;
  orbital_energy: (vSq: number, mu: number, r: number) => number;
  circular_speed: (mu: number, r: number) => number;
  hash_mix: (seed: number, index: number) => number;
}

let cachedWasm: OrbitalWasmExports | null = null;

/**
 * Pure TypeScript fallback matching src/engine/orbital_kernel.wat identically.
 */
export const fallbackOrbitalKernel: OrbitalWasmExports = {
  grav_accel_mag: (mu, rSq, softSq) => mu / (rSq + softSq),
  orbital_energy: (vSq, mu, r) => 0.5 * vSq - mu / Math.max(r, 1e-6),
  circular_speed: (mu, r) => Math.sqrt(mu / Math.max(r, 1.0)),
  hash_mix: (seed, index) => {
    let x = (seed + Math.imul(index, 0x9e3779b9)) | 0;
    x = Math.imul(x, 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
    return x | 0;
  },
};

export async function loadOrbitalKernel(): Promise<{ kernel: OrbitalWasmExports; wasmActive: boolean }> {
  if (cachedWasm) return { kernel: cachedWasm, wasmActive: true };
  try {
    const result = await WebAssembly.instantiate(ORBITAL_WASM_BYTES);
    const exports = result.instance.exports as unknown as OrbitalWasmExports;
    if (
      typeof exports.grav_accel_mag === 'function' &&
      typeof exports.orbital_energy === 'function' &&
      typeof exports.circular_speed === 'function' &&
      typeof exports.hash_mix === 'function'
    ) {
      cachedWasm = exports;
      return { kernel: exports, wasmActive: true };
    }
  } catch {
    // Graceful offline fallback if runtime disables WebAssembly
  }
  return { kernel: fallbackOrbitalKernel, wasmActive: false };
}

export function hashSeedString(seedKey: string): number {
  const clean = (seedKey || DEFAULT_SEED).trim();
  let h = 2166136261 >>> 0;
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function seededRand(seed: number, index: number, kernel: OrbitalWasmExports = fallbackOrbitalKernel): number {
  const mixed = kernel.hash_mix(seed | 0, index | 0) >>> 0;
  return mixed / 4294967296;
}

export function randomSeedKey(): string {
  const seg = () => Math.floor(Math.random() * 0x10000).toString(16).toUpperCase().padStart(4, '0');
  return `0x${seg()}-${seg()}-${seg()}-${seg()}`;
}

export function generateSectorPreview(seedKey: string): SectorPreview {
  const normalized = (seedKey || DEFAULT_SEED).trim() || DEFAULT_SEED;
  const h = hashSeedString(normalized);
  const solarClasses = ['Class-G', 'Class-M', 'Flare-X', 'Cryo-II'];
  const arc = EMERGENT_ARCS[h % EMERGENT_ARCS.length];
  return {
    seedKey: normalized,
    seedHash: h,
    cluster: arc.cluster,
    arcTitle: arc.title,
    arcId: arc.id,
    arcTrigger: arc.trigger,
    arcClue: arc.clue,
    moonsCount: 8 + (h % 13),
    wrecksCount: 3 + ((h >>> 4) % 9),
    solarClass: solarClasses[(h >>> 8) % solarClasses.length],
    originLabel: 'L2 LAGRANGE RELAY',
  };
}

export function createInitialDeltaSave(seedKey: string = DEFAULT_SEED): DeltaSave {
  return {
    version: 1,
    seedKey: (seedKey || DEFAULT_SEED).trim() || DEFAULT_SEED,
    cycle: 114,
    savedAtIso: new Date().toISOString(),
    salvagedIds: [],
    solvedCoreIds: [],
    installedModuleIds: [],
    unlockedAugmentIds: [],
    builtTownshipIds: ['tm_habitat', 'tm_solar_relay'],
    hiredCrewIds: [],
    decodedRelics: 0,
    codexDiscovered: ['codex_aegis', 'codex_l2_relay'],
    deathWrecks: [],
    alloy: 36,
    chips: 3,
    credits: 320,
    relics: 0,
    fuel: 100,
    hull: 100,
    o2: 100,
    bestEfficiencyDv: 2418,
    audioMode: 'hull',
    muted: false,
    inertialDampeners: true,
    marketSupplyDelta: {},
  };
}

export function computeShipStats(save: DeltaSave) {
  let dryMass = SHIP_BLUEPRINT.dryMassTons;
  let maxHull = 100;
  let thrustMult = 1;
  let powerGen = 46;
  let powerDraw = 0;
  let pingRangeMult = 1;
  let miningYieldMult = 1;
  let deltaVBonus = 0;

  for (const id of save.installedModuleIds) {
    const mod = SHIP_MODULES.find((m) => m.id === id);
    if (!mod) continue;
    dryMass += mod.massTons;
    if (mod.powerDrawKw < 0) powerGen += Math.abs(mod.powerDrawKw);
    else powerDraw += mod.powerDrawKw;
    if (mod.statBonus.thrustMult) thrustMult *= mod.statBonus.thrustMult;
    if (mod.statBonus.powerGenBonus) powerGen += mod.statBonus.powerGenBonus;
    if (mod.statBonus.pingRangeMult) pingRangeMult *= mod.statBonus.pingRangeMult;
    if (mod.statBonus.miningYieldMult) miningYieldMult *= mod.statBonus.miningYieldMult;
    if (mod.statBonus.hullBonus) maxHull += mod.statBonus.hullBonus;
    if (mod.statBonus.deltaVBonus) deltaVBonus += mod.statBonus.deltaVBonus;
  }

  const fuelMass = (SHIP_BLUEPRINT.fuelMassTons * Math.max(0, Math.min(100, save.fuel))) / 100;
  const totalMass = dryMass + fuelMass;
  const g0 = 9.80665;
  const deltaV = totalMass > dryMass
    ? SHIP_BLUEPRINT.ispSeconds * g0 * Math.log(totalMass / dryMass) + deltaVBonus * (save.fuel / 100)
    : 0;

  const hasPilotRcs = save.unlockedAugmentIds.includes('aug_pilot_rcs');
  const hasPilotGtol = save.unlockedAugmentIds.includes('aug_pilot_gtol');
  const hasEngYield = save.unlockedAugmentIds.includes('aug_eng_yield');
  const hasEngCoolant = save.unlockedAugmentIds.includes('aug_eng_coolant');
  const hasXenoTether = save.unlockedAugmentIds.includes('aug_xeno_decode');
  const hasCrewKora = save.hiredCrewIds.includes('crew_kora');
  const hasCrewTala = save.hiredCrewIds.includes('crew_tala');
  const hasCrewDev = save.hiredCrewIds.includes('crew_dev');

  return {
    dryMass,
    fuelMass,
    totalMass,
    maxHull,
    thrustMult: thrustMult * (hasPilotRcs ? 1.2 : 1),
    fuelBurnMult: (hasPilotGtol ? 0.75 : 1) * (hasCrewTala ? 0.88 : 1),
    powerGen,
    powerDraw,
    pingRangeMult,
    miningYieldMult: miningYieldMult * (hasEngYield ? 1.35 : 1) * (hasCrewKora ? 1.15 : 1),
    flareHeatMult: hasEngCoolant ? 0.7 : 1,
    tetherStabMult: hasXenoTether ? 1.4 : 1,
    o2RetentionMult: hasCrewDev ? 0.8 : 1,
    deltaV: Math.round(deltaV),
  };
}

export function computeTownshipStats(save: DeltaSave) {
  let powerNet = 0;
  let o2Net = 0;
  let alloyRate = 0;
  let population = 8;
  let morale = 62;

  for (const id of save.builtTownshipIds) {
    const tm = TOWNSHIP_MODULES.find((m) => m.id === id);
    if (!tm) continue;
    powerNet += tm.powerDeltaKw;
    o2Net += tm.o2Delta;
    alloyRate += tm.alloyRate;
    if (tm.id === 'tm_habitat') { population += 12; morale += 10; }
    if (tm.id === 'tm_hydroponics') morale += 14;
    if (tm.id === 'tm_turret') morale += 6;
  }

  if (save.hiredCrewIds.includes('crew_soren')) {
    o2Net += 12;
    morale += 8;
  }
  if (save.unlockedAugmentIds.includes('aug_xeno_dome')) {
    o2Net += 8;
    morale += 14;
  }

  return {
    powerNet,
    o2Net,
    alloyRate,
    population,
    morale: Math.max(20, Math.min(100, morale)),
  };
}

export function computeMarketPrice(item: MarketItemDef, supplyDelta: number = 0): number {
  const effectiveSupply = Math.max(1, item.supply + supplyDelta);
  let ratio = (item.demand + 10) / (effectiveSupply + 10);
  ratio = Math.max(0.45, Math.min(2.4, ratio));
  return Math.round(item.basePrice * ratio);
}

/**
 * Floating-origin check: returns sector offset shift if player drifts past threshold.
 */
export function floatingOriginShift(pos: Vec3, threshold: number = 500): Vec3 | null {
  if (Math.abs(pos.x) < threshold && Math.abs(pos.y) < threshold && Math.abs(pos.z) < threshold) {
    return null;
  }
  return {
    x: Math.round(pos.x / threshold) * threshold,
    y: Math.round(pos.y / threshold) * threshold,
    z: Math.round(pos.z / threshold) * threshold,
  };
}

/**
 * Computes eclipse shadow factor for a point relative to a moon center and unit sun direction.
 * Returns true if the point lies inside the moon's umbral shadow cylinder.
 */
export function isPointInEclipse(point: Vec3, bodyCenter: Vec3, bodyRadius: number, sunDir: Vec3): boolean {
  const rx = point.x - bodyCenter.x;
  const ry = point.y - bodyCenter.y;
  const rz = point.z - bodyCenter.z;
  const proj = rx * sunDir.x + ry * sunDir.y + rz * sunDir.z;
  if (proj >= 0) return false;
  const px = rx - proj * sunDir.x;
  const py = ry - proj * sunDir.y;
  const pz = rz - proj * sunDir.z;
  const perpSq = px * px + py * py + pz * pz;
  return perpSq < bodyRadius * bodyRadius * 1.04;
}

export function clampDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt < 0) return 0.016;
  return Math.min(rawDt, 0.05);
}

export function parseSaveJson(raw: string | null): DeltaSave | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<DeltaSave>;
    if (typeof parsed.seedKey !== 'string' || !Array.isArray(parsed.salvagedIds)) {
      return null;
    }
    const base = createInitialDeltaSave(parsed.seedKey);
    return {
      ...base,
      ...parsed,
      salvagedIds: Array.from(new Set(parsed.salvagedIds)),
      solvedCoreIds: Array.isArray(parsed.solvedCoreIds) ? Array.from(new Set(parsed.solvedCoreIds)) : [],
      installedModuleIds: Array.isArray(parsed.installedModuleIds) ? Array.from(new Set(parsed.installedModuleIds)) : [],
      unlockedAugmentIds: Array.isArray(parsed.unlockedAugmentIds) ? Array.from(new Set(parsed.unlockedAugmentIds)) : [],
      builtTownshipIds: Array.isArray(parsed.builtTownshipIds) ? Array.from(new Set(parsed.builtTownshipIds)) : base.builtTownshipIds,
      hiredCrewIds: Array.isArray(parsed.hiredCrewIds) ? Array.from(new Set(parsed.hiredCrewIds)) : [],
      codexDiscovered: Array.isArray(parsed.codexDiscovered) ? Array.from(new Set(parsed.codexDiscovered)) : base.codexDiscovered,
      deathWrecks: Array.isArray(parsed.deathWrecks) ? parsed.deathWrecks : [],
      marketSupplyDelta: parsed.marketSupplyDelta && typeof parsed.marketSupplyDelta === 'object' ? parsed.marketSupplyDelta : {},
    };
  } catch {
    return null;
  }
}

export function isSaveSizeHealthy(save: DeltaSave): { bytes: number; healthy: boolean } {
  const bytes = JSON.stringify(save).length;
  return { bytes, healthy: bytes < 64 * 1024 };
}
