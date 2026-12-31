import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import nebulaVert from '../shaders/nebula.vert.glsl?raw';
import nebulaFrag from '../shaders/nebula.frag.glsl?raw';
import atmoVert from '../shaders/atmosphere.vert.glsl?raw';
import atmoFrag from '../shaders/atmosphere.frag.glsl?raw';
import ringVert from '../shaders/ring_eclipse.vert.glsl?raw';
import ringFrag from '../shaders/ring_eclipse.frag.glsl?raw';
import sunVert from '../shaders/solar_corona.vert.glsl?raw';
import sunFrag from '../shaders/solar_corona.frag.glsl?raw';
import { SpaceAudioEngine } from './audio';
import {
  buildDerelictWreck,
  buildPlayerShip,
  buildPrecursorVault,
  buildRelayStation,
  createProceduralTextures,
  type ProceduralTextures,
  type ShipRig,
} from './models';
import {
  CHARACTER_AUGMENTS,
  clampDt,
  CODEX_CATALOG,
  computeMarketPrice,
  computeShipStats,
  computeTownshipStats,
  CREW_SPECIALISTS,
  DEFAULT_BREAKERS,
  fallbackOrbitalKernel,
  generateSectorPreview,
  hashSeedString,
  isPointInEclipse,
  loadOrbitalKernel,
  MARKET_ITEMS,
  seededRand,
  SHIP_MODULES,
  TOWNSHIP_MODULES,
  type OrbitalWasmExports,
} from './rules';
import { persistDeltaSave, resetDeltaSave } from './storage';
import type {
  AudioMode,
  BreakerId,
  BreakersState,
  DeathWreck,
  DeltaSave,
  GamePhase,
  HudSnapshot,
  Waypoint,
} from './types';

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

const MAX_PARTICLES = 160;
const SUN_DIR = new THREE.Vector3(0.76, 0.24, -0.6).normalize();
const MOON_CENTER = new THREE.Vector3(-42, -16, -98);
const MOON_RADIUS = 30;
const STATION_POS = new THREE.Vector3(24, 4, -30);
const VAULT_POS = new THREE.Vector3(-62, 12, -26);

interface ParticleSlot {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

interface SalvageNode {
  id: string;
  name: string;
  kind: 'wreck' | 'asteroid' | 'recovery';
  pos: THREE.Vector3;
  radius: number;
  hp: number;
  maxHp: number;
  alloyReward: number;
  chipReward: number;
  relicReward: number;
  salvaged: boolean;
  mesh?: THREE.Object3D;
  core?: THREE.Mesh;
  codexId?: string;
}

interface BallastCore {
  id: string;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  locked: boolean;
  socketIdx: number;
  mesh: THREE.Mesh;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SpaceEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private isSoftwareGl: boolean;
  private audio = new SpaceAudioEngine();
  private kernel: OrbitalWasmExports = fallbackOrbitalKernel;
  private wasmActive = false;

  // Game state
  private phase: GamePhase = 'title';
  private outcome: 'none' | 'victory' | 'defeat' = 'none';
  private save: DeltaSave;
  private breakers: BreakersState = { ...DEFAULT_BREAKERS };
  private radiatorsExtended = true;
  private dampeners = true;
  private autopilotTargetId: string | null = null;

  // Ship kinematics
  private shipRig: ShipRig;
  private shipPos = new THREE.Vector3(0, 0, 22);
  private shipVel = new THREE.Vector3(0, 0, 0);
  private shipYaw = -0.35;
  private shipPitch = 0.04;
  private hullFlashTimer = 0;

  // Survival & hazard state
  private tempC = 28;
  private flareTimer = 26;
  private flareActive = false;
  private flareWarning = false;
  private flarePlayedCue = false;
  private pingRadius = 0;
  private pingCooldown = 0;
  private pingMesh: THREE.Mesh;
  private hitstopTimer = 0;
  private trauma = 0;
  private elapsed = 0;
  private lastSnapTime = 0;
  private lastSaveTime = 0;
  private toastText: string | null = null;
  private toastTimer = 0;

  // World entities
  private stationRig: ReturnType<typeof buildRelayStation>;
  private vaultRig: ReturnType<typeof buildPrecursorVault>;
  private nebulaMat: THREE.ShaderMaterial;
  private sunMat: THREE.ShaderMaterial;
  private salvageNodes: SalvageNode[] = [];
  private ballastCores: BallastCore[] = [];
  private deathWreckMeshes: THREE.Group[] = [];
  private asteroidMesh!: THREE.InstancedMesh;
  private asteroidOffsets: Array<{ pos: THREE.Vector3; rot: THREE.Euler; scale: number; phase: number }> = [];

  // Beam & tether visuals
  private miningBeam: THREE.Line;
  private tetherBeam: THREE.Line;
  private tetheredCore: BallastCore | null = null;
  private miningTarget: SalvageNode | null = null;

  // Zero-GC particle ring buffer
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Input tracking
  private keys = new Set<string>();
  private pointerDownLeft = false;
  private pointerDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private resizeObserver: ResizeObserver;

  // Loop management
  private frameId = 0;
  private lastFrameMs = 0;
  private disposed = false;

  constructor(container: HTMLElement, initialSave: DeltaSave, autostart: boolean, onSnapshot: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.save = { ...initialSave };
    this.dampeners = initialSave.inertialDampeners;
    this.audio.setMode(initialSave.audioMode);
    this.audio.setMuted(initialSave.muted);

    if (initialSave.playerPos) {
      this.shipPos.set(initialSave.playerPos.x, initialSave.playerPos.y, initialSave.playerPos.z);
    }
    if (initialSave.playerVel) {
      this.shipVel.set(initialSave.playerVel.x, initialSave.playerVel.y, initialSave.playerVel.z);
    }

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090f15);
    this.scene.fog = new THREE.FogExp2(0x090f15, 0.0011);

    // Studio PBR environment reflection (mandatory on every device)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.48;
    pmrem.dispose();

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.2, 950);
    this.renderer.setSize(w, h, false);

    // Procedural textures
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Warm key sun + cool hemisphere space bounce + subtle rim light
    const sunKey = new THREE.DirectionalLight(0xffdca3, 2.2);
    sunKey.position.copy(SUN_DIR).multiplyScalar(220);
    if (!this.isSoftwareGl) {
      sunKey.castShadow = true;
      sunKey.shadow.mapSize.set(1024, 1024);
      sunKey.shadow.camera.near = 20;
      sunKey.shadow.camera.far = 360;
      const d = 80;
      sunKey.shadow.camera.left = -d;
      sunKey.shadow.camera.right = d;
      sunKey.shadow.camera.top = d;
      sunKey.shadow.camera.bottom = -d;
      sunKey.shadow.bias = -0.0005;
      sunKey.shadow.normalBias = 0.02;
    }
    this.scene.add(sunKey);

    const hemi = new THREE.HemisphereLight(0x4f96b8, 0x0f1822, 0.44);
    this.scene.add(hemi);

    const rim = new THREE.DirectionalLight(0x00a8cc, 0.65);
    rim.position.set(-100, -40, 120);
    this.scene.add(rim);

    // 1. Ray-marched FBM Nebula Sky Dome (GLSL)
    this.nebulaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFlare: { value: 0 },
        uSunDir: { value: SUN_DIR.clone() },
        uNebulaCyan: { value: new THREE.Color(0x00d2ff) },
        uNebulaAmber: { value: new THREE.Color(0xff9f1c) },
      },
      vertexShader: nebulaVert,
      fragmentShader: nebulaFrag,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(480, 28, 20), this.nebulaMat);
    this.scene.add(sky);

    // 2. Solar Star with GLSL coronal flare shader
    this.sunMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFlare: { value: 0 },
      },
      vertexShader: sunVert,
      fragmentShader: sunFrag,
    });
    const starMesh = new THREE.Mesh(new THREE.SphereGeometry(18, 24, 24), this.sunMat);
    starMesh.position.copy(SUN_DIR).multiplyScalar(320);
    this.scene.add(starMesh);

    // 3. Ringed Moon K-47 Aegis with GLSL Atmospheric Scattering & Analytic Eclipse Rings
    const moonGroup = new THREE.Group();
    moonGroup.position.copy(MOON_CENTER);
    const moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(MOON_RADIUS, 36, 28),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.moonColor,
        bumpMap: this.textures.moonBump,
        bumpScale: 0.45,
        roughness: 0.9,
        metalness: 0.05,
      })
    );
    moonGroup.add(moonMesh);

    const atmoMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: SUN_DIR.clone() },
        uAtmoColor: { value: new THREE.Color(0x44b8d8) },
        uSunsetColor: { value: new THREE.Color(0xe68c2e) },
        uIntensity: { value: 0.72 },
      },
      vertexShader: atmoVert,
      fragmentShader: atmoFrag,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    });
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(MOON_RADIUS * 1.12, 32, 24), atmoMat);
    moonGroup.add(atmo);

    const ringGeo = new THREE.RingGeometry(MOON_RADIUS * 1.32, MOON_RADIUS * 2.25, 72);
    const ringMat = new THREE.ShaderMaterial({
      uniforms: {
        uInnerRadius: { value: MOON_RADIUS * 1.32 },
        uOuterRadius: { value: MOON_RADIUS * 2.25 },
        uPlanetCenter: { value: MOON_CENTER.clone() },
        uPlanetRadius: { value: MOON_RADIUS },
        uSunDir: { value: SUN_DIR.clone() },
        uColorA: { value: new THREE.Color(0xcad8e6) },
        uColorB: { value: new THREE.Color(0x6e859c) },
      },
      vertexShader: ringVert,
      fragmentShader: ringFrag,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rings = new THREE.Mesh(ringGeo, ringMat);
    rings.rotation.x = Math.PI / 2 - 0.36;
    rings.rotation.y = 0.24;
    moonGroup.add(rings);
    this.scene.add(moonGroup);

    // 4. Distant Gas Giant Borealis
    const giant = new THREE.Mesh(
      new THREE.SphereGeometry(56, 32, 24),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.giantColor,
        roughness: 0.85,
        metalness: 0.05,
      })
    );
    giant.position.set(165, 58, -230);
    this.scene.add(giant);

    // 5. Composite L2 Lagrange Relay Station
    this.stationRig = buildRelayStation(this.textures);
    this.stationRig.group.position.copy(STATION_POS);
    this.scene.add(this.stationRig.group);

    // 6. Composite Precursor Lagrange Vault
    this.vaultRig = buildPrecursorVault();
    this.vaultRig.group.position.copy(VAULT_POS);
    this.vaultRig.group.lookAt(STATION_POS);
    this.scene.add(this.vaultRig.group);

    // 7. Player Spacecraft SSV-09 Cinder
    this.shipRig = buildPlayerShip(this.textures);
    this.shipRig.root.position.copy(this.shipPos);
    this.scene.add(this.shipRig.root);

    // 8. Beams & radar ping wave
    const beamGeo1 = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.miningBeam = new THREE.Line(
      beamGeo1,
      new THREE.LineBasicMaterial({ color: 0xff9f1c, transparent: true, opacity: 0.95 })
    );
    this.miningBeam.visible = false;
    this.scene.add(this.miningBeam);

    const beamGeo2 = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.tetherBeam = new THREE.Line(
      beamGeo2,
      new THREE.LineBasicMaterial({ color: 0x00d2ff, transparent: true, opacity: 0.95 })
    );
    this.tetherBeam.visible = false;
    this.scene.add(this.tetherBeam);

    this.pingMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 16),
      new THREE.MeshBasicMaterial({
        color: 0x00d2ff,
        wireframe: true,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      })
    );
    this.pingMesh.visible = false;
    this.scene.add(this.pingMesh);

    // 9. Zero-GC Pooled Particle Ring Buffer (InstancedMesh)
    const pGeo = new THREE.IcosahedronGeometry(0.18, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(0, -9999, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        size: 1,
        color: new THREE.Color(0x00d2ff),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0x00d2ff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;

    // 10. Populate deterministic sector (asteroids, derelicts, ballast cores, death wrecks)
    this.populateSectorWorld();
    this.syncVisualUpgrades();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind listeners
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Load WebAssembly orbital kernel asynchronously (zero blocking)
    void loadOrbitalKernel().then(({ kernel, wasmActive }) => {
      if (this.disposed) return;
      this.kernel = kernel;
      this.wasmActive = wasmActive;
      this.emitSnapshot(true);
    });

    if (autostart) {
      this.setPhase('playing');
    } else {
      this.setPhase('title');
    }

    this.lastFrameMs = performance.now();
    // Position title camera & render one synchronous initial frame immediately
    if (this.phase === 'title') {
      this.shipRig.root.position.set(1.2, -0.8, 0);
      this.shipRig.root.rotation.set(0.08, -0.62, 0.14);
      this.camera.position.set(9.5, 2.8, 12.2);
      this.camera.lookAt(-12, -3.2, -26);
    } else {
      this.updateCamera(0.2);
    }
    this.renderer.render(this.scene, this.camera);
    this.emitSnapshot(true);
    this.scheduleNextFrame();
  }

  private populateSectorWorld() {
    // Clear existing dynamic objects
    for (const node of this.salvageNodes) {
      if (node.mesh) this.scene.remove(node.mesh);
    }
    this.salvageNodes = [];

    for (const core of this.ballastCores) {
      this.scene.remove(core.mesh);
    }
    this.ballastCores = [];

    for (const dm of this.deathWreckMeshes) {
      this.scene.remove(dm);
    }
    this.deathWreckMeshes = [];

    if (this.asteroidMesh) {
      this.scene.remove(this.asteroidMesh);
      this.asteroidMesh.geometry.dispose();
    }

    const seed = hashSeedString(this.save.seedKey);

    // Asteroid belt (InstancedMesh > 20 items)
    const count = 64;
    const rockGeo = new THREE.DodecahedronGeometry(1.4, 0);
    const posAttr = rockGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const jitter = 0.8 + 0.35 * Math.sin(vx * 3.1 + vy * 2.7 + vz * 1.9);
      posAttr.setXYZ(i, vx * jitter, vy * jitter, vz * jitter);
    }
    rockGeo.computeVertexNormals();

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.12,
    });
    this.asteroidMesh = new THREE.InstancedMesh(rockGeo, rockMat, count);
    this.asteroidOffsets = [];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + seededRand(seed, i * 3 + 1, this.kernel) * 0.2;
      const dist = 56 + seededRand(seed, i * 3 + 2, this.kernel) * 70;
      const y = (seededRand(seed, i * 3 + 3, this.kernel) - 0.5) * 34;
      const pos = new THREE.Vector3(
        MOON_CENTER.x + Math.cos(angle) * dist,
        MOON_CENTER.y + y,
        MOON_CENTER.z + Math.sin(angle) * dist
      );
      const scale = 0.55 + seededRand(seed, i * 7 + 5, this.kernel) * 1.9;
      const rot = new THREE.Euler(
        seededRand(seed, i + 101, this.kernel) * Math.PI,
        seededRand(seed, i + 202, this.kernel) * Math.PI,
        0
      );
      this.asteroidOffsets.push({ pos, rot, scale, phase: i * 0.4 });
      _quat.setFromEuler(rot);
      _scale.set(scale, scale, scale);
      _mat4.compose(pos, _quat, _scale);
      this.asteroidMesh.setMatrixAt(i, _mat4);
      const shade = 0.24 + seededRand(seed, i + 303, this.kernel) * 0.22;
      _color.setRGB(shade * 0.9, shade * 0.94, shade * 1.04);
      this.asteroidMesh.setColorAt(i, _color);
    }
    this.asteroidMesh.instanceMatrix.needsUpdate = true;
    if (this.asteroidMesh.instanceColor) this.asteroidMesh.instanceColor.needsUpdate = true;
    this.asteroidMesh.computeBoundingSphere();
    this.scene.add(this.asteroidMesh);

    // 3 Derelict salvageable wrecks
    const wreckSpecs = [
      { id: 'wreck_cv14', name: 'Colony Barge CV-14', pos: new THREE.Vector3(-24, -4, -10), alloy: 24, chips: 2, relic: 0, codexId: 'codex_wreck_cv14' },
      { id: 'wreck_s7', name: 'Probe S-7', pos: new THREE.Vector3(46, 10, -6), alloy: 18, chips: 3, relic: 0, codexId: 'codex_wreck_scout' },
      { id: 'wreck_helios3', name: 'Hauler Helios-3', pos: new THREE.Vector3(8, -12, -62), alloy: 30, chips: 2, relic: 1, codexId: 'codex_wreck_tanker' },
    ];
    wreckSpecs.forEach((spec, idx) => {
      const salvaged = this.save.salvagedIds.includes(spec.id);
      const built = buildDerelictWreck(this.textures, idx);
      built.group.position.copy(spec.pos);
      built.group.rotation.set(idx * 0.3, idx * 1.1, idx * 0.2);
      built.core.visible = !salvaged;
      this.scene.add(built.group);
      this.salvageNodes.push({
        id: spec.id,
        name: spec.name,
        kind: 'wreck',
        pos: spec.pos.clone(),
        radius: 6.5,
        hp: salvaged ? 0 : 100,
        maxHp: 100,
        alloyReward: spec.alloy,
        chipReward: spec.chips,
        relicReward: spec.relic,
        salvaged,
        mesh: built.group,
        core: built.core,
        codexId: spec.codexId,
      });
    });

    // 3 Precursor Vault Ballast Cores (tether puzzle!)
    const coreOffsets = [
      new THREE.Vector3(14, -4, 15),
      new THREE.Vector3(-12, 7, 17),
      new THREE.Vector3(0, -10, 21),
    ];
    for (let i = 0; i < 3; i++) {
      const id = `vault_core_${i}`;
      const locked = this.save.solvedCoreIds.includes(id);
      const mat = new THREE.MeshStandardMaterial({
        color: locked ? 0x00d2ff : 0xf4c95d,
        emissive: locked ? 0x00d2ff : 0xff9f1c,
        emissiveIntensity: locked ? 1.5 : 0.9,
        roughness: 0.2,
        metalness: 0.85,
      });
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), mat);

      // Compute world position of corresponding vault socket
      const socketWorld = this.vaultRig.socketPositionsLocal[i].clone();
      this.vaultRig.group.updateMatrixWorld(true);
      socketWorld.applyMatrix4(this.vaultRig.group.matrixWorld);

      const startPos = locked
        ? socketWorld
        : VAULT_POS.clone().add(coreOffsets[i]);
      mesh.position.copy(startPos);
      this.scene.add(mesh);

      if (this.vaultRig.socketMeshes[i]) {
        (this.vaultRig.socketMeshes[i].material as THREE.MeshBasicMaterial).color.setHex(locked ? 0x00d2ff : 0xff9f1c);
      }

      this.ballastCores.push({
        id,
        pos: startPos.clone(),
        vel: new THREE.Vector3(),
        locked,
        socketIdx: i,
        mesh,
      });
    }

    // Persistent player death wrecks for wreck-recovery loop
    for (const dw of this.save.deathWrecks) {
      if (this.save.salvagedIds.includes(dw.id)) continue;
      const built = buildDerelictWreck(this.textures, 2);
      built.group.position.set(dw.x, dw.y, dw.z);
      this.scene.add(built.group);
      this.deathWreckMeshes.push(built.group);
      this.salvageNodes.push({
        id: dw.id,
        name: dw.label,
        kind: 'recovery',
        pos: new THREE.Vector3(dw.x, dw.y, dw.z),
        radius: 6,
        hp: 60,
        maxHp: 60,
        alloyReward: dw.alloy,
        chipReward: dw.chips,
        relicReward: 0,
        salvaged: false,
        mesh: built.group,
        core: built.core,
      });
    }
  }

  private syncVisualUpgrades() {
    this.shipRig.solarSailWing.visible = this.save.installedModuleIds.includes('mod_solar_sail');
    this.shipRig.radarDome.visible = this.save.installedModuleIds.includes('mod_radar_dome');
    this.shipRig.miningArm.visible = this.save.installedModuleIds.includes('mod_mining_arm');
    this.shipRig.cargoPod.visible = this.save.installedModuleIds.includes('mod_cargo_pod');

    this.stationRig.hydroDome.visible = this.save.builtTownshipIds.includes('tm_hydroponics');
    this.stationRig.refineryArm.visible = this.save.builtTownshipIds.includes('tm_refinery');
    this.stationRig.turretMount.visible = this.save.builtTownshipIds.includes('tm_turret');
  }

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleWindowBlur);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  private handleContextMenu = (e: MouseEvent) => e.preventDefault();

  private handleWindowBlur = () => {
    this.keys.clear();
    this.pointerDownLeft = false;
    this.pointerDragging = false;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const code = e.code;
    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') {
        this.setPhase('paused');
      } else if (this.phase === 'paused') {
        this.setPhase('playing');
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase !== 'playing') return;

    if (!this.keys.has(code)) {
      if (code === 'KeyR') this.triggerPing();
      if (code === 'KeyG') this.toggleTether();
      if (code === 'KeyZ') this.toggleDampeners();
      if (code === 'KeyX') this.toggleRadiators();
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (e.button === 2) {
      this.toggleTether();
      return;
    }
    this.pointerDownLeft = true;
    this.pointerDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.pointerDragging || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.shipYaw -= dx * 0.0042;
    this.shipPitch = Math.max(-1.1, Math.min(1.1, this.shipPitch - dy * 0.0036));
  };

  private handlePointerUp = () => {
    this.pointerDownLeft = false;
    this.pointerDragging = false;
  };

  private handleResize() {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private setPhase(phase: GamePhase) {
    this.phase = phase;
    document.body.dataset.state = phase;
    if (phase === 'playing') {
      this.audio.unlock();
      this.keys.clear();
      this.pointerDownLeft = false;
      this.pointerDragging = false;
      (document.activeElement as HTMLElement | null)?.blur?.();
    } else {
      this.audio.setThrustLevel(0);
    }
    this.emitSnapshot(true);
  }

  private toast(msg: string, duration = 3.2) {
    this.toastText = msg;
    this.toastTimer = duration;
  }

  private spawnParticle(pos: THREE.Vector3, vel: THREE.Vector3, colorHex: number, size: number, life: number) {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.life = life;
    p.maxLife = life;
    p.size = size;
    p.color.setHex(colorHex);
  }

  private spawnBurst(origin: THREE.Vector3, colorHex: number, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      _v3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      this.spawnParticle(origin, _v3, colorHex, 0.8 + Math.random() * 0.9, 0.45 + Math.random() * 0.5);
    }
  }

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick() {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = clampDt(rawDt);

    this.elapsed += dt;
    this.nebulaMat.uniforms.uTime.value = this.elapsed;
    this.sunMat.uniforms.uTime.value = this.elapsed;

    // Gentle orbital world motion even on title screen
    this.stationRig.ring.rotation.z += dt * 0.14;
    this.vaultRig.group.rotation.z += dt * 0.04;

    if (this.phase === 'title') {
      // Live 3D orbital camera tour past SSV-09 Cinder & ringed moon in eclipse
      const t = this.elapsed * 0.16;
      const orbitX = Math.sin(t) * 2.2 + 9.2;
      const orbitY = Math.sin(t * 0.7) * 0.9 + 2.8;
      const orbitZ = Math.cos(t) * 1.8 + 11.4;
      this.shipRig.root.position.set(1.2, -0.8 + Math.sin(this.elapsed * 0.8) * 0.18, 0);
      this.shipRig.root.rotation.set(0.08, -0.62 + Math.sin(t * 0.5) * 0.06, 0.14);
      this.shipRig.thrusterGlow.scale.set(0.75, 0.75, 0.7 + Math.sin(this.elapsed * 8) * 0.14);
      this.camera.position.set(orbitX, orbitY, orbitZ);
      this.camera.lookAt(-12, -3.2, -26);
    } else if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.stepSimulation(dt);
      }
      this.updateCamera(dt);
      this.updateParticles(dt);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }

    if (this.hullFlashTimer > 0) {
      this.hullFlashTimer -= dt;
      const flash = this.hullFlashTimer > 0 ? 0.8 : 0;
      for (const m of this.shipRig.hullFlashMats) {
        m.emissive.setHex(0xffffff);
        m.emissiveIntensity = flash;
      }
    }

    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    this.renderer.render(this.scene, this.camera);

    if (now - this.lastSnapTime > 120) {
      this.emitSnapshot(false);
      this.lastSnapTime = now;
    }

    if (this.phase === 'playing' && now - this.lastSaveTime > 12000) {
      this.saveCurrentState();
      this.lastSaveTime = now;
    }

    this.scheduleNextFrame();
  }

  private stepSimulation(dt: number) {
    const stats = computeShipStats(this.save);
    const inEclipse = isPointInEclipse(this.shipPos, MOON_CENTER, MOON_RADIUS, SUN_DIR);

    // 1. Solar Flare Cycle
    this.flareTimer -= dt;
    if (this.flareTimer <= 10 && this.flareTimer > 0 && !this.flareActive) {
      if (!this.flarePlayedCue) {
        this.flarePlayedCue = true;
        this.audio.playFlareWarning();
        this.toast('Solar flare incoming — retract radiators [X] or enter eclipse shadow');
      }
      this.flareWarning = true;
    }
    if (this.flareTimer <= 0) {
      this.flareActive = !this.flareActive;
      this.flareWarning = false;
      this.flarePlayedCue = false;
      this.flareTimer = this.flareActive ? 14 : 42;
      if (this.flareActive) {
        this.discoverCodex('codex_flare_cycle');
        this.toast('Class-M solar flare active');
      }
    }
    const targetFlare = this.flareActive ? 1 : this.flareWarning ? 0.35 : 0;
    this.nebulaMat.uniforms.uFlare.value += (targetFlare - this.nebulaMat.uniforms.uFlare.value) * Math.min(1, dt * 3);
    this.sunMat.uniforms.uFlare.value = this.nebulaMat.uniforms.uFlare.value;

    // 2. Thermal, Power & O2 survival simulation
    const radAngle = this.radiatorsExtended ? 0.08 : 1.48;
    this.shipRig.radiatorLeft.rotation.z = THREE.MathUtils.damp(this.shipRig.radiatorLeft.rotation.z, -radAngle, 6, dt);
    this.shipRig.radiatorRight.rotation.z = THREE.MathUtils.damp(this.shipRig.radiatorRight.rotation.z, radAngle, 6, dt);

    const activeDraw =
      (this.breakers.thrusters ? 12 : 0) +
      (this.breakers.lifeSupport ? 10 : 0) +
      (this.breakers.shields ? 10 : 0) +
      (this.breakers.sensors ? 6 : 0) +
      stats.powerDraw;
    const solarMult = inEclipse ? 0.35 : this.flareActive ? 1.5 : 1.0;
    const powerNetKw = Math.round(stats.powerGen * solarMult - activeDraw);

    let heatGain = 0.5;
    if (this.flareActive && !inEclipse) {
      const exposure = this.radiatorsExtended ? 7.4 : 2.1;
      const shieldFactor = this.breakers.shields && powerNetKw >= -5 ? 0.52 : 1.0;
      heatGain += exposure * shieldFactor * stats.flareHeatMult;
    }
    const coolRate = (this.radiatorsExtended ? 0.08 : 0.032) * (inEclipse ? 1.45 : 1.0);
    this.tempC += (heatGain - (this.tempC - 22) * coolRate) * dt;
    this.tempC = Math.max(-18, Math.min(140, this.tempC));

    const radGlow = Math.max(0, Math.min(1.6, (this.tempC - 40) / 55));
    (this.shipRig.radiatorLeft.material as THREE.MeshStandardMaterial).emissiveIntensity = radGlow;
    (this.shipRig.radiatorRight.material as THREE.MeshStandardMaterial).emissiveIntensity = radGlow;

    if (this.tempC > 98) {
      this.applyHullDamage((this.tempC - 98) * 0.25 * dt);
    }

    // O2 loop
    const o2Drain = this.breakers.lifeSupport && powerNetKw >= -12 ? -0.35 : 2.1 * stats.o2RetentionMult;
    this.save.o2 = Math.max(0, Math.min(100, this.save.o2 - o2Drain * dt));

    // Auto-refuel & repair near L2 Lagrange Relay Station
    if (this.shipPos.distanceTo(STATION_POS) < 22) {
      this.save.fuel = Math.min(100, this.save.fuel + dt * 16);
      this.save.o2 = Math.min(100, this.save.o2 + dt * 20);
      this.save.hull = Math.min(stats.maxHull, this.save.hull + dt * 14);
      this.tempC = THREE.MathUtils.damp(this.tempC, 24, 1.5, dt);
    }

    // 3. Ship Orientation & Offline AI Autopilot
    if (this.keys.has('ArrowLeft')) this.shipYaw += dt * 1.65;
    if (this.keys.has('ArrowRight')) this.shipYaw -= dt * 1.65;
    if (this.keys.has('ArrowUp')) this.shipPitch = Math.min(1.1, this.shipPitch + dt * 1.2);
    if (this.keys.has('ArrowDown')) this.shipPitch = Math.max(-1.1, this.shipPitch - dt * 1.2);

    let thrustActive = false;
    let boostActive = false;
    _v1.set(0, 0, 0);

    if (this.autopilotTargetId) {
      const wp = this.getWaypoints().find((w) => w.id === this.autopilotTargetId);
      if (!wp || wp.distance < 13) {
        if (wp) this.toast(`Autopilot arrived at ${wp.name}`);
        this.autopilotTargetId = null;
      } else {
        _v2.set(wp.x, wp.y, wp.z).sub(this.shipPos);
        const targetYaw = Math.atan2(-_v2.x, -_v2.z);
        const horiz = Math.hypot(_v2.x, _v2.z);
        const targetPitch = Math.atan2(_v2.y, Math.max(horiz, 0.001));
        this.shipYaw = THREE.MathUtils.damp(this.shipYaw, targetYaw, 3.2, dt);
        this.shipPitch = THREE.MathUtils.damp(this.shipPitch, targetPitch, 3.2, dt);
        _v1.copy(_v2).normalize().multiplyScalar(wp.distance > 28 ? 1.0 : 0.45);
        thrustActive = true;
      }
    }

    // Build ship basis vectors
    _quat.setFromEuler(new THREE.Euler(this.shipPitch, this.shipYaw, 0, 'YXZ'));
    _fwd.set(0, 0, -1).applyQuaternion(_quat);
    _right.set(1, 0, 0).applyQuaternion(_quat);

    // Manual input overrides autopilot
    const manualFwd = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const manualSide = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const manualVert = (this.keys.has('KeyE') ? 1 : 0) - (this.keys.has('KeyQ') ? 1 : 0);

    if (manualFwd !== 0 || manualSide !== 0 || manualVert !== 0) {
      this.autopilotTargetId = null;
      _v1.set(0, 0, 0);
      _v1.addScaledVector(_fwd, manualFwd);
      _v1.addScaledVector(_right, manualSide * 0.8);
      _v1.addScaledVector(_up, manualVert * 0.75);
      if (_v1.lengthSq() > 1) _v1.normalize();
      thrustActive = true;
    }

    boostActive = thrustActive && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    const hasFuel = this.save.fuel > 0.2;
    const canThrust = this.breakers.thrusters && hasFuel;

    // 4. WebAssembly N-Body Gravity Well Pull (softened via orbital_kernel.wasm!)
    _v2.copy(MOON_CENTER).sub(this.shipPos);
    const rSq = _v2.lengthSq();
    const gMag = this.kernel.grav_accel_mag(220.0, rSq, 360.0);
    _v2.normalize().multiplyScalar(gMag * dt);
    this.shipVel.add(_v2);

    // Apply player thrust
    const accel = (boostActive ? 34 : 18) * stats.thrustMult;
    const tetherMassPenalty = this.tetheredCore ? 0.78 : 1.0;
    if (thrustActive && canThrust) {
      this.shipVel.addScaledVector(_v1, accel * tetherMassPenalty * dt);
      const burn = (boostActive ? 2.4 : 0.75) * stats.fuelBurnMult * dt;
      this.save.fuel = Math.max(0, this.save.fuel - burn);

      // Thruster exhaust particles
      if (Math.random() < (boostActive ? 0.9 : 0.5)) {
        _v3.copy(this.shipPos).addScaledVector(_fwd, -2.9);
        _v2.copy(_fwd).multiplyScalar(-18 - Math.random() * 6);
        this.spawnParticle(_v3, _v2, boostActive ? 0xf4c95d : 0x00d2ff, boostActive ? 1.1 : 0.7, 0.35);
      }
    }

    // Space brake / Inertial dampeners
    if (this.keys.has('Space')) {
      this.shipVel.multiplyScalar(Math.exp(-4.5 * dt));
    } else if (this.dampeners && !thrustActive) {
      this.shipVel.multiplyScalar(Math.exp(-1.65 * dt));
    }

    // Cap maximum safe orbital velocity
    const maxSpeed = boostActive ? 42 : 28;
    if (this.shipVel.length() > maxSpeed) {
      this.shipVel.setLength(maxSpeed);
    }

    this.shipPos.addScaledVector(this.shipVel, dt);

    // Soft boundary keep-in around moon collision
    const moonDist = this.shipPos.distanceTo(MOON_CENTER);
    if (moonDist < MOON_RADIUS + 4.5) {
      _v2.copy(this.shipPos).sub(MOON_CENTER).normalize();
      this.shipPos.copy(MOON_CENTER).addScaledVector(_v2, MOON_RADIUS + 4.6);
      this.shipVel.reflect(_v2).multiplyScalar(0.35);
      this.applyHullDamage(8);
      this.trauma = Math.min(1, this.trauma + 0.55);
      this.audio.playImpact();
    }

    // Update ship visual transform & thruster glow
    this.shipRig.root.position.copy(this.shipPos);
    this.shipRig.root.quaternion.copy(_quat);
    const visualThrust = thrustActive && canThrust ? (boostActive ? 1.6 : 1.0) : 0.25;
    this.shipRig.thrusterGlow.scale.set(
      0.7 + visualThrust * 0.22,
      0.7 + visualThrust * 0.22,
      0.4 + visualThrust * 1.15 + Math.sin(this.elapsed * 24) * 0.1
    );
    this.shipRig.thrusterCoreMat.color.setHex(boostActive ? 0xf4c95d : 0x00d2ff);
    this.shipRig.thrusterCoreMat.emissive.setHex(boostActive ? 0xff9f1c : 0x00d2ff);
    this.audio.setThrustLevel(thrustActive && canThrust ? (boostActive ? 1 : 0.45) : 0);

    // 5. Plasma Cutter / Salvage Mining Beam ([F] or Left Click)
    this.stepMining(dt, stats.miningYieldMult);

    // 6. Magnetic Tether & Precursor Vault Kinetic Puzzle ([G] or Right Click)
    this.stepTetherAndVault(dt, stats.tetherStabMult);

    // 7. Radar Ping Expansion ([R])
    if (this.pingCooldown > 0) this.pingCooldown = Math.max(0, this.pingCooldown - dt);
    if (this.pingMesh.visible) {
      this.pingRadius += dt * 115 * stats.pingRangeMult;
      this.pingMesh.position.copy(this.shipPos);
      this.pingMesh.scale.setScalar(this.pingRadius);
      (this.pingMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.4 - this.pingRadius / 260);
      if (this.pingRadius > 130 * stats.pingRangeMult) {
        this.pingMesh.visible = false;
      }
    }

    // 8. Check death/respawn condition
    if (this.save.hull <= 0 || this.save.o2 <= 0) {
      this.triggerDefeat();
    }

    // 9. Codex proximity discovery
    if (this.shipPos.distanceTo(VAULT_POS) < 32) this.discoverCodex('codex_vault');
    if (this.shipPos.distanceTo(MOON_CENTER) < 62) this.discoverCodex('codex_borealis');
  }

  private stepMining(dt: number, yieldMult: number) {
    const firing = this.keys.has('KeyF') || this.pointerDownLeft;
    let best: SalvageNode | null = null;
    let bestDist = 30;
    for (const node of this.salvageNodes) {
      if (node.salvaged) continue;
      const d = this.shipPos.distanceTo(node.pos);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    this.miningTarget = best;

    if (firing && best) {
      this.miningBeam.visible = true;
      const attr = this.miningBeam.geometry.attributes.position as THREE.BufferAttribute;
      attr.setXYZ(0, this.shipPos.x, this.shipPos.y - 0.3, this.shipPos.z);
      attr.setXYZ(1, best.pos.x, best.pos.y, best.pos.z);
      attr.needsUpdate = true;

      best.hp -= 52 * yieldMult * dt;
      if (Math.random() < 0.45) {
        this.spawnBurst(best.pos, 0xff9f1c, 2, 7);
        this.audio.playMiningTick();
      }
      if (best.hp <= 0) {
        best.salvaged = true;
        best.hp = 0;
        if (best.core) best.core.visible = false;
        if (!this.save.salvagedIds.includes(best.id)) {
          this.save.salvagedIds.push(best.id);
        }
        const alloyGain = Math.round(best.alloyReward * yieldMult);
        this.save.alloy += alloyGain;
        this.save.chips += best.chipReward;
        this.save.relics += best.relicReward;
        if (best.codexId) this.discoverCodex(best.codexId);
        this.hitstopTimer = 0.055;
        this.trauma = Math.min(1, this.trauma + 0.45);
        this.spawnBurst(best.pos, 0xf4c95d, 22, 16);
        this.audio.playSalvageFracture();
        this.toast(`Salvaged ${best.name}: +${alloyGain} Alloy, +${best.chipReward} Chips`);
        this.saveCurrentState();
        this.checkVictory();
      }
    } else {
      this.miningBeam.visible = false;
    }
  }

  private stepTetherAndVault(dt: number, stabMult: number) {
    this.vaultRig.group.updateMatrixWorld(true);

    if (this.tetheredCore && !this.tetheredCore.locked) {
      const targetPos = _v2.copy(this.shipPos).addScaledVector(_fwd, 9.5);
      _v3.copy(targetPos).sub(this.tetheredCore.pos);
      this.tetheredCore.vel.addScaledVector(_v3, 4.8 * stabMult * dt);
      this.tetheredCore.vel.multiplyScalar(Math.exp(-2.8 * dt));
      this.tetheredCore.pos.addScaledVector(this.tetheredCore.vel, dt);
      this.tetheredCore.mesh.position.copy(this.tetheredCore.pos);
      this.tetheredCore.mesh.rotation.y += dt * 1.4;

      this.tetherBeam.visible = true;
      const attr = this.tetherBeam.geometry.attributes.position as THREE.BufferAttribute;
      attr.setXYZ(0, this.shipPos.x, this.shipPos.y, this.shipPos.z);
      attr.setXYZ(1, this.tetheredCore.pos.x, this.tetheredCore.pos.y, this.tetheredCore.pos.z);
      attr.needsUpdate = true;

      // Check lock into any unlocked vault socket
      const socketLocal = this.vaultRig.socketPositionsLocal[this.tetheredCore.socketIdx];
      _v3.copy(socketLocal).applyMatrix4(this.vaultRig.group.matrixWorld);
      if (this.tetheredCore.pos.distanceTo(_v3) < 5.5) {
        this.tetheredCore.locked = true;
        this.tetheredCore.pos.copy(_v3);
        this.tetheredCore.mesh.position.copy(_v3);
        (this.tetheredCore.mesh.material as THREE.MeshStandardMaterial).color.setHex(0x00d2ff);
        (this.tetheredCore.mesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x00d2ff);
        (this.vaultRig.socketMeshes[this.tetheredCore.socketIdx].material as THREE.MeshBasicMaterial).color.setHex(0x00d2ff);
        if (!this.save.solvedCoreIds.includes(this.tetheredCore.id)) {
          this.save.solvedCoreIds.push(this.tetheredCore.id);
        }
        this.save.relics += 1;
        this.save.credits += 150;
        this.tetheredCore = null;
        this.tetherBeam.visible = false;
        this.hitstopTimer = 0.05;
        this.spawnBurst(_v3, 0x00d2ff, 26, 14);
        this.audio.playVaultSocket(this.save.solvedCoreIds.length);
        this.toast(`Vault Socket Locked (${this.save.solvedCoreIds.length}/3) · +1 Relic`);
        this.discoverCodex('codex_vault');
        this.saveCurrentState();
        this.checkVictory();
      }
    } else {
      this.tetherBeam.visible = false;
    }
  }

  private updateCamera(dt: number) {
    // Smooth exponentially damped chase camera behind ship
    _quat.setFromEuler(new THREE.Euler(this.shipPitch, this.shipYaw, 0, 'YXZ'));
    _v1.set(0, 3.6, 11.8).applyQuaternion(_quat).add(this.shipPos);
    const k = 1 - Math.exp(-7.5 * dt);
    this.camera.position.lerp(_v1, k);

    // Subtle decaying trauma shake
    if (this.trauma > 0.001) {
      const mag = this.trauma * this.trauma * 0.45;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
    }

    _v2.set(0, 0.4, -10).applyQuaternion(_quat).add(this.shipPos);
    this.camera.lookAt(_v2);
  }

  private updateParticles(dt: number) {
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      const t = p.life / p.maxLife;
      const s = p.size * t;
      _scale.set(s, s, s);
      _quat.identity();
      _mat4.compose(p.pos, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private applyHullDamage(amount: number) {
    if (amount <= 0) return;
    this.save.hull = Math.max(0, this.save.hull - amount);
    this.hullFlashTimer = 0.07;
  }

  private discoverCodex(id: string) {
    if (!this.save.codexDiscovered.includes(id)) {
      this.save.codexDiscovered.push(id);
    }
  }

  private triggerDefeat() {
    if (this.phase === 'gameover') return;
    const wreck: DeathWreck = {
      id: `death_${Date.now()}`,
      x: Math.round(this.shipPos.x * 10) / 10,
      y: Math.round(this.shipPos.y * 10) / 10,
      z: Math.round(this.shipPos.z * 10) / 10,
      alloy: Math.max(10, Math.round(this.save.alloy * 0.4)),
      chips: Math.max(1, Math.round(this.save.chips * 0.5)),
      label: `Lost SSV-09 Pod #${this.save.deathWrecks.length + 1}`,
      cycle: this.save.cycle,
    };
    this.save.deathWrecks.push(wreck);
    this.outcome = 'defeat';
    this.saveCurrentState();
    this.setPhase('gameover');
  }

  private checkVictory() {
    if (this.save.solvedCoreIds.length >= 3) {
      this.outcome = 'victory';
      this.save.bestEfficiencyDv = Math.min(this.save.bestEfficiencyDv, Math.max(850, computeShipStats(this.save).deltaV));
      this.saveCurrentState();
      this.setPhase('gameover');
    }
  }

  private getWaypoints(): Waypoint[] {
    const list: Waypoint[] = [
      { id: 'station_l2', name: 'L2 Lagrange Relay', kind: 'station', x: STATION_POS.x, y: STATION_POS.y, z: STATION_POS.z, distance: Math.round(this.shipPos.distanceTo(STATION_POS)) },
      { id: 'vault_l2', name: 'Precursor Vault', kind: 'vault', x: VAULT_POS.x, y: VAULT_POS.y, z: VAULT_POS.z, distance: Math.round(this.shipPos.distanceTo(VAULT_POS)), completed: this.save.solvedCoreIds.length >= 3 },
      { id: 'moon_aegis', name: 'K-47 Aegis (Eclipse)', kind: 'moon', x: MOON_CENTER.x, y: MOON_CENTER.y, z: MOON_CENTER.z, distance: Math.round(Math.max(0, this.shipPos.distanceTo(MOON_CENTER) - MOON_RADIUS)) },
    ];
    for (const n of this.salvageNodes) {
      list.push({
        id: n.id,
        name: n.name,
        kind: n.kind,
        x: n.pos.x,
        y: n.pos.y,
        z: n.pos.z,
        distance: Math.round(this.shipPos.distanceTo(n.pos)),
        completed: n.salvaged,
      });
    }
    return list;
  }

  private saveCurrentState() {
    this.save.playerPos = { x: this.shipPos.x, y: this.shipPos.y, z: this.shipPos.z };
    this.save.playerVel = { x: this.shipVel.x, y: this.shipVel.y, z: this.shipVel.z };
    this.save.audioMode = this.audio ? (this.save.audioMode || 'hull') : 'hull';
    this.save.inertialDampeners = this.dampeners;
    void persistDeltaSave(this.save);
  }

  private emitSnapshot(force: boolean) {
    if (!force && this.disposed) return;
    const stats = computeShipStats(this.save);
    const preview = generateSectorPreview(this.save.seedKey);
    const inEclipse = isPointInEclipse(this.shipPos, MOON_CENTER, MOON_RADIUS, SUN_DIR);
    const speed = this.shipVel.length();
    const moonDist = this.shipPos.distanceTo(MOON_CENTER);
    const altKm = Math.max(0, Math.round((moonDist - MOON_RADIUS) * 5.8));
    const energy = this.kernel.orbital_energy(speed * speed, 220.0, Math.max(moonDist, MOON_RADIUS));
    const apoKm = Math.round(altKm + Math.max(24, Math.abs(energy) * 0.42 + speed * 4.5));
    const periKm = Math.max(42, Math.round(altKm * 0.72));

    const activeDraw =
      (this.breakers.thrusters ? 12 : 0) +
      (this.breakers.lifeSupport ? 10 : 0) +
      (this.breakers.shields ? 10 : 0) +
      (this.breakers.sensors ? 6 : 0) +
      stats.powerDraw;
    const powerNetKw = Math.round(stats.powerGen * (inEclipse ? 0.35 : this.flareActive ? 1.5 : 1.0) - activeDraw);

    let prompt: string | null = null;
    if (this.miningTarget && !this.miningTarget.salvaged) {
      prompt = `Hold [F] / Click · Cut ${this.miningTarget.name}`;
    } else if (this.tetheredCore) {
      prompt = `Tow Core to glowing Vault Socket · [G] Release`;
    } else {
      for (const c of this.ballastCores) {
        if (!c.locked && this.shipPos.distanceTo(c.pos) < 22) {
          prompt = `Press [G] / Right Click · Tether Ballast Core`;
          break;
        }
      }
      if (!prompt && this.shipPos.distanceTo(STATION_POS) < 22) {
        prompt = `L2 Relay Docked · Auto-Refuel & Repair Active`;
      }
    }

    const totalWrecks = this.salvageNodes.filter((n) => n.kind === 'wreck').length;
    const wrecksSalvaged = this.salvageNodes.filter((n) => n.kind === 'wreck' && n.salvaged).length;

    const snap: HudSnapshot = {
      phase: this.phase,
      outcome: this.outcome,
      seedKey: this.save.seedKey,
      cluster: preview.cluster,
      arcTitle: preview.arcTitle,
      arcClue: preview.arcClue,
      cycle: this.save.cycle,
      speed: Math.round(speed * 10),
      deltaV: stats.deltaV,
      fuelPct: Math.round(this.save.fuel),
      massTons: Math.round(stats.totalMass * 10) / 10,
      apoapsisKm: apoKm,
      periapsisKm: periKm,
      altitudeKm: altKm,
      inEclipse,
      dampeners: this.dampeners,
      autopilotTargetId: this.autopilotTargetId,
      hull: Math.round(this.save.hull),
      maxHull: stats.maxHull,
      o2: Math.round(this.save.o2),
      tempC: Math.round(this.tempC),
      powerNetKw,
      flareActive: this.flareActive,
      flareWarning: this.flareWarning,
      flareCountdown: Math.max(0, Math.round(this.flareTimer)),
      radiatorsExtended: this.radiatorsExtended,
      tetherLockedName: this.tetheredCore ? `Ballast Core #${this.tetheredCore.socketIdx + 1}` : null,
      tetherTension: this.tetheredCore ? Math.min(100, Math.round(this.shipPos.distanceTo(this.tetheredCore.pos) * 6)) : 0,
      activePrompt: prompt,
      miningTargetName: this.miningTarget ? this.miningTarget.name : null,
      miningProgress: this.miningTarget ? Math.round((1 - this.miningTarget.hp / this.miningTarget.maxHp) * 100) : 0,
      pingCooldown: Math.round(this.pingCooldown * 10) / 10,
      toast: this.toastText,
      alloy: Math.round(this.save.alloy),
      chips: Math.round(this.save.chips),
      credits: Math.round(this.save.credits),
      relics: Math.round(this.save.relics),
      decodedRelics: this.save.decodedRelics,
      vaultCoresLocked: this.save.solvedCoreIds.length,
      wrecksSalvaged,
      totalWrecks,
      discoveredCount: this.save.codexDiscovered.length,
      totalCodex: CODEX_CATALOG.length,
      breakers: { ...this.breakers },
      audioMode: this.save.audioMode,
      muted: this.save.muted,
      wasmActive: this.wasmActive,
      waypoints: this.getWaypoints(),
      save: { ...this.save },
    };

    this.onSnapshot(snap);
  }

  // --- Public UI API ---

  startGame() {
    this.audio.unlock();
    this.audio.playClick();
    this.outcome = 'none';
    this.setPhase('playing');
  }

  setPaused(paused: boolean) {
    this.audio.playClick();
    this.setPhase(paused ? 'paused' : 'playing');
  }

  returnToTitle() {
    this.audio.playClick();
    this.saveCurrentState();
    this.setPhase('title');
  }

  async launchNewSeed(seedKey: string) {
    this.audio.unlock();
    this.audio.playClick();
    this.save = await resetDeltaSave(seedKey);
    this.shipPos.set(0, 0, 22);
    this.shipVel.set(0, 0, 0);
    this.shipYaw = -0.35;
    this.shipPitch = 0.04;
    this.tempC = 28;
    this.tetheredCore = null;
    this.autopilotTargetId = null;
    this.outcome = 'none';
    this.populateSectorWorld();
    this.syncVisualUpgrades();
    this.setPhase('playing');
  }

  respawnAtRelay() {
    this.audio.playClick();
    this.shipPos.set(STATION_POS.x - 10, STATION_POS.y, STATION_POS.z + 18);
    this.shipVel.set(0, 0, 0);
    const stats = computeShipStats(this.save);
    this.save.hull = stats.maxHull;
    this.save.o2 = 100;
    this.save.fuel = 100;
    this.tempC = 26;
    this.outcome = 'none';
    this.populateSectorWorld();
    this.saveCurrentState();
    this.toast('Cloned at L2 Relay · Previous wreck beacon logged for salvage');
    this.setPhase('playing');
  }

  toggleBreaker(id: BreakerId) {
    this.audio.playClick();
    this.breakers[id] = !this.breakers[id];
    if (id === 'radiators') this.radiatorsExtended = this.breakers.radiators;
    this.emitSnapshot(true);
  }

  toggleRadiators() {
    this.audio.playClick();
    this.radiatorsExtended = !this.radiatorsExtended;
    this.breakers.radiators = this.radiatorsExtended;
    this.toast(this.radiatorsExtended ? 'Radiators extended (high cooling)' : 'Radiators retracted (flare protection)');
    this.emitSnapshot(true);
  }

  toggleDampeners() {
    this.audio.playClick();
    this.dampeners = !this.dampeners;
    this.toast(this.dampeners ? 'Inertial dampeners ON' : 'Newtonian drift mode (dampeners OFF)');
    this.emitSnapshot(true);
  }

  toggleTether() {
    if (this.tetheredCore) {
      this.tetheredCore = null;
      this.audio.playTetherLock(false);
      this.toast('Magnetic tether released');
      this.emitSnapshot(true);
      return;
    }
    let nearest: BallastCore | null = null;
    let bestD = 26;
    for (const c of this.ballastCores) {
      if (c.locked) continue;
      const d = this.shipPos.distanceTo(c.pos);
      if (d < bestD) {
        bestD = d;
        nearest = c;
      }
    }
    if (nearest) {
      this.tetheredCore = nearest;
      this.audio.playTetherLock(true);
      this.toast(`Tether locked: Ballast Core #${nearest.socketIdx + 1}`);
    } else {
      this.toast('No ballast core within tether range (26m)');
    }
    this.emitSnapshot(true);
  }

  triggerPing() {
    if (this.pingCooldown > 0 || !this.breakers.sensors) return;
    this.pingRadius = 2;
    this.pingCooldown = 4.0;
    this.pingMesh.visible = true;
    this.audio.playPing();
    this.toast('Active radar ping broadcast');
    this.emitSnapshot(true);
  }

  engageAutopilot(targetId: string | null) {
    this.audio.playClick();
    this.autopilotTargetId = targetId;
    if (targetId) {
      const wp = this.getWaypoints().find((w) => w.id === targetId);
      if (wp) this.toast(`Autopilot plotting burn to ${wp.name}`);
    } else {
      this.toast('Autopilot disengaged');
    }
    this.emitSnapshot(true);
  }

  installModule(id: string) {
    const mod = SHIP_MODULES.find((m) => m.id === id);
    if (!mod || this.save.installedModuleIds.includes(id)) return;
    if (this.save.alloy < mod.costAlloy || this.save.chips < mod.costChips) {
      this.toast('Insufficient Alloy or Microchips');
      return;
    }
    this.save.alloy -= mod.costAlloy;
    this.save.chips -= mod.costChips;
    this.save.installedModuleIds.push(id);
    if (mod.statBonus.hullBonus) this.save.hull += mod.statBonus.hullBonus;
    this.syncVisualUpgrades();
    this.audio.playVaultSocket(1);
    this.toast(`Installed ${mod.name}`);
    this.saveCurrentState();
    this.emitSnapshot(true);
  }

  unlockAugment(id: string) {
    const aug = CHARACTER_AUGMENTS.find((a) => a.id === id);
    if (!aug || this.save.unlockedAugmentIds.includes(id)) return;
    if (this.save.alloy < aug.costAlloy || this.save.chips < aug.costChips || this.save.relics < aug.costRelics) {
      this.toast('Insufficient resources for augment');
      return;
    }
    this.save.alloy -= aug.costAlloy;
    this.save.chips -= aug.costChips;
    this.save.relics -= aug.costRelics;
    this.save.unlockedAugmentIds.push(id);
    this.audio.playVaultSocket(2);
    this.toast(`Unlocked ${aug.name}`);
    this.saveCurrentState();
    this.emitSnapshot(true);
  }

  buildTownshipModule(id: string) {
    const tm = TOWNSHIP_MODULES.find((m) => m.id === id);
    if (!tm || this.save.builtTownshipIds.includes(id)) return;
    if (this.save.alloy < tm.costAlloy || this.save.chips < tm.costChips) {
      this.toast('Insufficient Alloy or Microchips');
      return;
    }
    this.save.alloy -= tm.costAlloy;
    this.save.chips -= tm.costChips;
    this.save.builtTownshipIds.push(id);
    this.syncVisualUpgrades();
    this.audio.playSalvageFracture();
    this.toast(`Constructed ${tm.name} at L2 Relay`);
    this.saveCurrentState();
    this.emitSnapshot(true);
  }

  hireCrew(id: string) {
    const crew = CREW_SPECIALISTS.find((c) => c.id === id);
    if (!crew || this.save.hiredCrewIds.includes(id)) return;
    if (this.save.credits < crew.hireCredits) {
      this.toast('Insufficient Credits');
      return;
    }
    this.save.credits -= crew.hireCredits;
    this.save.hiredCrewIds.push(id);
    this.audio.playClick();
    this.toast(`Recruited ${crew.name} (${crew.role})`);
    this.saveCurrentState();
    this.emitSnapshot(true);
  }

  tradeMarket(itemId: string, dir: 'buy' | 'sell') {
    const item = MARKET_ITEMS.find((m) => m.id === itemId);
    if (!item) return;
    const delta = this.save.marketSupplyDelta[itemId] || 0;
    const price = computeMarketPrice(item, delta);
    if (dir === 'buy') {
      if (this.save.credits < price) {
        this.toast('Insufficient Credits');
        return;
      }
      this.save.credits -= price;
      this.save.marketSupplyDelta[itemId] = delta - 4;
      if (itemId === 'mkt_alloy') this.save.alloy += 10;
      if (itemId === 'mkt_chips') this.save.chips += 1;
      if (itemId === 'mkt_helium3') this.save.fuel = Math.min(100, this.save.fuel + 25);
      if (itemId === 'mkt_bio') this.save.o2 = Math.min(100, this.save.o2 + 30);
      if (itemId === 'mkt_isotopes') this.save.hull = Math.min(computeShipStats(this.save).maxHull, this.save.hull + 30);
      this.toast(`Bought ${item.name} (-${price} cr)`);
    } else {
      if (itemId === 'mkt_alloy' && this.save.alloy >= 10) this.save.alloy -= 10;
      else if (itemId === 'mkt_chips' && this.save.chips >= 1) this.save.chips -= 1;
      else {
        this.toast('Sellable stock available for Alloy (10t) or Chips (1u)');
        return;
      }
      this.save.credits += price;
      this.save.marketSupplyDelta[itemId] = delta + 4;
      this.toast(`Sold ${item.name} (+${price} cr)`);
    }
    this.audio.playClick();
    this.saveCurrentState();
    this.emitSnapshot(true);
  }

  decodeRelic() {
    if (this.save.relics <= this.save.decodedRelics) {
      this.toast('Recover an anomalous relic to scan');
      return;
    }
    this.save.decodedRelics += 1;
    this.save.credits += 120;
    this.save.chips += 2;
    this.audio.playVaultSocket(3);
    this.toast(`Decoded Relic #${this.save.decodedRelics}: +120 cr, +2 Chips`);
    this.saveCurrentState();
    this.emitSnapshot(true);
  }

  setAudioMode(mode: AudioMode) {
    this.save.audioMode = mode;
    this.audio.setMode(mode);
    this.saveCurrentState();
    this.emitSnapshot(true);
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    this.audio.setMuted(this.save.muted);
    this.saveCurrentState();
    this.emitSnapshot(true);
  }

  triggerSave() {
    this.saveCurrentState();
    this.toast('Delta-save written locally');
    this.emitSnapshot(true);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleWindowBlur);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
