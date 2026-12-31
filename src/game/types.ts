export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type AudioMode = 'hull' | 'cinematic';

export type BreakerId = 'thrusters' | 'lifeSupport' | 'shields' | 'sensors' | 'radiators';

export type SystemTab = 'ship' | 'township' | 'skills' | 'nav' | 'arch';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SectorPreview {
  seedKey: string;
  seedHash: number;
  cluster: string;
  arcTitle: string;
  arcId: string;
  arcTrigger: string;
  arcClue: string;
  moonsCount: number;
  wrecksCount: number;
  solarClass: string;
  originLabel: string;
}

export interface BreakersState {
  thrusters: boolean;
  lifeSupport: boolean;
  shields: boolean;
  sensors: boolean;
  radiators: boolean;
}

export interface DeathWreck {
  id: string;
  x: number;
  y: number;
  z: number;
  alloy: number;
  chips: number;
  label: string;
  cycle: number;
}

export interface DeltaSave {
  version: number;
  seedKey: string;
  cycle: number;
  savedAtIso: string;
  salvagedIds: string[];
  solvedCoreIds: string[];
  installedModuleIds: string[];
  unlockedAugmentIds: string[];
  builtTownshipIds: string[];
  hiredCrewIds: string[];
  decodedRelics: number;
  codexDiscovered: string[];
  deathWrecks: DeathWreck[];
  alloy: number;
  chips: number;
  credits: number;
  relics: number;
  fuel: number;
  hull: number;
  o2: number;
  bestEfficiencyDv: number;
  audioMode: AudioMode;
  muted: boolean;
  inertialDampeners: boolean;
  marketSupplyDelta: Record<string, number>;
  playerPos?: Vec3;
  playerVel?: Vec3;
}

export interface Waypoint {
  id: string;
  name: string;
  kind: 'station' | 'wreck' | 'vault' | 'asteroid' | 'moon' | 'recovery';
  x: number;
  y: number;
  z: number;
  distance: number;
  completed?: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  outcome: 'none' | 'victory' | 'defeat';
  seedKey: string;
  cluster: string;
  arcTitle: string;
  arcClue: string;
  cycle: number;
  // Flight telemetry
  speed: number;
  deltaV: number;
  fuelPct: number;
  massTons: number;
  apoapsisKm: number;
  periapsisKm: number;
  altitudeKm: number;
  inEclipse: boolean;
  dampeners: boolean;
  autopilotTargetId: string | null;
  // Survival telemetry
  hull: number;
  maxHull: number;
  o2: number;
  tempC: number;
  powerNetKw: number;
  flareActive: boolean;
  flareWarning: boolean;
  flareCountdown: number;
  radiatorsExtended: boolean;
  // Actions & feedback
  tetherLockedName: string | null;
  tetherTension: number;
  activePrompt: string | null;
  miningTargetName: string | null;
  miningProgress: number;
  pingCooldown: number;
  toast: string | null;
  // Progression & resources
  alloy: number;
  chips: number;
  credits: number;
  relics: number;
  decodedRelics: number;
  vaultCoresLocked: number;
  wrecksSalvaged: number;
  totalWrecks: number;
  discoveredCount: number;
  totalCodex: number;
  // Config
  breakers: BreakersState;
  audioMode: AudioMode;
  muted: boolean;
  wasmActive: boolean;
  waypoints: Waypoint[];
  // Delta save
  save: DeltaSave;
}

export interface ShipModuleDef {
  id: string;
  slot: string;
  name: string;
  role: string;
  massTons: number;
  powerDrawKw: number;
  heatGenKw: number;
  costAlloy: number;
  costChips: number;
  statBonus: {
    thrustMult?: number;
    deltaVBonus?: number;
    powerGenBonus?: number;
    pingRangeMult?: number;
    miningYieldMult?: number;
    hullBonus?: number;
  };
}

export interface AugmentDef {
  id: string;
  tree: string;
  name: string;
  role: string;
  costRelics: number;
  costAlloy: number;
  costChips: number;
}

export interface TownshipModuleDef {
  id: string;
  name: string;
  role: string;
  powerDeltaKw: number;
  o2Delta: number;
  alloyRate: number;
  costAlloy: number;
  costChips: number;
}

export interface MarketItemDef {
  id: string;
  name: string;
  unit: string;
  basePrice: number;
  supply: number;
  demand: number;
}

export interface EmergentArcDef {
  id: string;
  title: string;
  cluster: string;
  trigger: string;
  clue: string;
}

export interface CrewSpecialistDef {
  id: string;
  name: string;
  role: string;
  effect: string;
  hireCredits: number;
}
