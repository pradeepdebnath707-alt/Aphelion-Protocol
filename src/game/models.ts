import * as THREE from 'three';

export interface ProceduralTextures {
  hullColor: THREE.CanvasTexture;
  hullBump: THREE.CanvasTexture;
  moonColor: THREE.CanvasTexture;
  moonBump: THREE.CanvasTexture;
  giantColor: THREE.CanvasTexture;
  hazardColor: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createProceduralTextures(maxAniso: number): ProceduralTextures {
  // 1. Brushed ceramic-titanium hull panel texture + linear bump map
  const [hc, hctx] = makeCanvas(512, 512);
  hctx.fillStyle = '#9EA8B2';
  hctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 64; i++) {
    const shade = 148 + ((i * 19) % 24);
    hctx.fillStyle = `rgba(${shade}, ${shade + 3}, ${shade + 7}, 0.25)`;
    hctx.fillRect(0, i * 8, 512, 4);
  }
  hctx.strokeStyle = '#3B444E';
  hctx.lineWidth = 3;
  for (let x = 0; x <= 512; x += 128) {
    hctx.beginPath();
    hctx.moveTo(x, 0);
    hctx.lineTo(x, 512);
    hctx.stroke();
  }
  for (let y = 0; y <= 512; y += 64) {
    hctx.beginPath();
    hctx.moveTo(0, y);
    hctx.lineTo(512, y);
    hctx.stroke();
  }
  hctx.fillStyle = '#343C45';
  for (let x = 12; x < 512; x += 128) {
    for (let y = 10; y < 512; y += 64) {
      hctx.fillRect(x, y, 4, 4);
      hctx.fillRect(x + 100, y, 4, 4);
    }
  }
  const hullColor = new THREE.CanvasTexture(hc);
  hullColor.colorSpace = THREE.SRGBColorSpace;
  hullColor.wrapS = hullColor.wrapT = THREE.RepeatWrapping;
  hullColor.anisotropy = maxAniso;

  const [hb, hbctx] = makeCanvas(512, 512);
  hbctx.fillStyle = '#808080';
  hbctx.fillRect(0, 0, 512, 512);
  hbctx.strokeStyle = '#1d1d1d';
  hbctx.lineWidth = 4;
  for (let x = 0; x <= 512; x += 128) {
    hbctx.beginPath();
    hbctx.moveTo(x, 0);
    hbctx.lineTo(x, 512);
    hbctx.stroke();
  }
  for (let y = 0; y <= 512; y += 64) {
    hbctx.beginPath();
    hbctx.moveTo(0, y);
    hbctx.lineTo(512, y);
    hbctx.stroke();
  }
  const hullBump = new THREE.CanvasTexture(hb);
  hullBump.wrapS = hullBump.wrapT = THREE.RepeatWrapping;
  hullBump.anisotropy = maxAniso;

  // 2. Ice-silicate ringed moon K-47 Aegis albedo + soft cratered bump map
  const [mc, mctx] = makeCanvas(512, 256);
  const grad = mctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#6F7E8D');
  grad.addColorStop(0.28, '#4D5762');
  grad.addColorStop(0.55, '#3E4650');
  grad.addColorStop(0.8, '#586470');
  grad.addColorStop(1, '#768494');
  mctx.fillStyle = grad;
  mctx.fillRect(0, 0, 512, 256);

  const [mb, mbctx] = makeCanvas(512, 256);
  mbctx.fillStyle = '#808080';
  mbctx.fillRect(0, 0, 512, 256);

  // Deterministic organic maria patches & soft radial craters
  let s = 48151623;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 28; i++) {
    const px = rand() * 512;
    const py = rand() * 256;
    const pr = 22 + rand() * 54;
    const mg = mctx.createRadialGradient(px, py, 2, px, py, pr);
    mg.addColorStop(0, i % 2 === 0 ? 'rgba(30, 38, 48, 0.32)' : 'rgba(130, 148, 166, 0.22)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    mctx.fillStyle = mg;
    mctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
  for (let i = 0; i < 190; i++) {
    const cx = rand() * 512;
    const cy = rand() * 256;
    const r = 2 + rand() * 14;
    const cg = mctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    cg.addColorStop(0, 'rgba(26, 32, 40, 0.38)');
    cg.addColorStop(0.7, 'rgba(42, 50, 60, 0.18)');
    cg.addColorStop(0.9, 'rgba(148, 162, 176, 0.18)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    mctx.fillStyle = cg;
    mctx.beginPath();
    mctx.arc(cx, cy, r, 0, Math.PI * 2);
    mctx.fill();

    const bg = mbctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    bg.addColorStop(0, '#3a3a3a');
    bg.addColorStop(0.78, '#727272');
    bg.addColorStop(0.92, '#b8b8b8');
    bg.addColorStop(1, '#808080');
    mbctx.fillStyle = bg;
    mbctx.beginPath();
    mbctx.arc(cx, cy, r, 0, Math.PI * 2);
    mbctx.fill();
  }
  const moonColor = new THREE.CanvasTexture(mc);
  moonColor.colorSpace = THREE.SRGBColorSpace;
  moonColor.anisotropy = maxAniso;
  const moonBump = new THREE.CanvasTexture(mb);
  moonBump.anisotropy = maxAniso;

  // 3. Banded Gas Giant Borealis texture
  const [gc, gctx] = makeCanvas(512, 256);
  const gGrad = gctx.createLinearGradient(0, 0, 0, 256);
  gGrad.addColorStop(0.0, '#1B2F48');
  gGrad.addColorStop(0.18, '#2C4F6E');
  gGrad.addColorStop(0.32, '#4A7898');
  gGrad.addColorStop(0.45, '#1F3A56');
  gGrad.addColorStop(0.58, '#5C8EA8');
  gGrad.addColorStop(0.75, '#2A4763');
  gGrad.addColorStop(1.0, '#142336');
  gctx.fillStyle = gGrad;
  gctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 40; i++) {
    const y = rand() * 256;
    gctx.fillStyle = i % 2 === 0 ? 'rgba(165, 220, 240, 0.08)' : 'rgba(12, 22, 34, 0.12)';
    gctx.fillRect(0, y, 512, 2 + rand() * 8);
  }
  const giantColor = new THREE.CanvasTexture(gc);
  giantColor.colorSpace = THREE.SRGBColorSpace;
  giantColor.anisotropy = maxAniso;

  // 4. Industrial hazard stripe texture
  const [zc, zctx] = makeCanvas(128, 128);
  zctx.fillStyle = '#F4C95D';
  zctx.fillRect(0, 0, 128, 128);
  zctx.fillStyle = '#1A1F26';
  for (let i = -128; i < 256; i += 32) {
    zctx.beginPath();
    zctx.moveTo(i, 0);
    zctx.lineTo(i + 16, 0);
    zctx.lineTo(i - 112, 128);
    zctx.lineTo(i - 128, 128);
    zctx.closePath();
    zctx.fill();
  }
  const hazardColor = new THREE.CanvasTexture(zc);
  hazardColor.colorSpace = THREE.SRGBColorSpace;
  hazardColor.wrapS = hazardColor.wrapT = THREE.RepeatWrapping;
  hazardColor.anisotropy = maxAniso;

  return {
    hullColor,
    hullBump,
    moonColor,
    moonBump,
    giantColor,
    hazardColor,
    dispose: () => {
      hullColor.dispose();
      hullBump.dispose();
      moonColor.dispose();
      moonBump.dispose();
      giantColor.dispose();
      hazardColor.dispose();
    },
  };
}

export interface ShipRig {
  root: THREE.Group;
  radiatorLeft: THREE.Mesh;
  radiatorRight: THREE.Mesh;
  solarSailWing: THREE.Group;
  radarDome: THREE.Group;
  miningArm: THREE.Group;
  cargoPod: THREE.Mesh;
  thrusterGlow: THREE.Mesh;
  thrusterCoreMat: THREE.MeshStandardMaterial;
  hullFlashMats: THREE.MeshStandardMaterial[];
}

/**
 * Composite 12+ part SSV-09 Cinder player spacecraft with hard-sci-fi NASA-punk silhouette.
 */
export function buildPlayerShip(tex: ProceduralTextures): ShipRig {
  const root = new THREE.Group();

  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.hullColor,
    bumpMap: tex.hullBump,
    bumpScale: 0.04,
    roughness: 0.58,
    metalness: 0.18,
  });

  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x262e38,
    roughness: 0.34,
    metalness: 0.85,
  });

  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.hazardColor,
    roughness: 0.65,
    metalness: 0.1,
  });

  const goldFoilMat = new THREE.MeshStandardMaterial({
    color: 0xf4c95d,
    roughness: 0.22,
    metalness: 0.92,
  });

  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c2c3c,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    emissive: 0x00465c,
    emissiveIntensity: 0.45,
  });

  const thrusterCoreMat = new THREE.MeshStandardMaterial({
    color: 0x00d2ff,
    emissive: 0x00d2ff,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.0,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 1. Primary chamfered fuselage
  const fuseGeo = new THREE.BoxGeometry(1.65, 1.05, 3.8);
  const fuselage = new THREE.Mesh(fuseGeo, ceramicMat);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  root.add(fuselage);

  // 2. Forward cockpit nose cone (tapered octagonal cylinder)
  const noseGeo = new THREE.CylinderGeometry(0.45, 0.95, 1.55, 8);
  noseGeo.rotateX(Math.PI / 2);
  noseGeo.rotateZ(Math.PI / 8);
  const nose = new THREE.Mesh(noseGeo, ceramicMat);
  nose.position.set(0, -0.02, -2.6);
  root.add(nose);

  // 3. Optical cockpit visor canopy
  const visorGeo = new THREE.BoxGeometry(1.18, 0.42, 1.05);
  const visor = new THREE.Mesh(visorGeo, canopyMat);
  visor.position.set(0, 0.44, -1.7);
  visor.rotation.x = 0.34;
  root.add(visor);

  // 4. Outrigger fuel pods (port & starboard)
  const podGeo = new THREE.CylinderGeometry(0.36, 0.36, 2.75, 12);
  podGeo.rotateX(Math.PI / 2);
  const podL = new THREE.Mesh(podGeo, ceramicMat);
  podL.position.set(-1.38, -0.1, 0.35);
  const podR = new THREE.Mesh(podGeo, ceramicMat);
  podR.position.set(1.38, -0.1, 0.35);
  root.add(podL, podR);

  // Hazard collar bands on fuel pods
  const bandGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.34, 12);
  bandGeo.rotateX(Math.PI / 2);
  const bandL = new THREE.Mesh(bandGeo, hazardMat);
  bandL.position.set(-1.38, -0.1, -0.45);
  const bandR = new THREE.Mesh(bandGeo, hazardMat);
  bandR.position.set(1.38, -0.1, -0.45);
  root.add(bandL, bandR);

  // 5. Structural truss struts connecting outriggers
  const strutGeo = new THREE.BoxGeometry(0.75, 0.18, 0.45);
  const strutFL = new THREE.Mesh(strutGeo, gunmetalMat);
  strutFL.position.set(-0.98, -0.08, -0.4);
  const strutFR = new THREE.Mesh(strutGeo, gunmetalMat);
  strutFR.position.set(0.98, -0.08, -0.4);
  const strutBL = new THREE.Mesh(strutGeo, gunmetalMat);
  strutBL.position.set(-0.98, -0.08, 1.05);
  const strutBR = new THREE.Mesh(strutGeo, gunmetalMat);
  strutBR.position.set(0.98, -0.08, 1.05);
  root.add(strutFL, strutFR, strutBL, strutBR);

  // 6. Main thruster bell nozzle (LatheGeometry)
  const lathePts = [
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.28, 0.28),
    new THREE.Vector2(0.56, 0.85),
    new THREE.Vector2(0.66, 1.15),
  ];
  const bellGeo = new THREE.LatheGeometry(lathePts, 16);
  bellGeo.rotateX(Math.PI / 2);
  const bell = new THREE.Mesh(bellGeo, gunmetalMat);
  bell.position.set(0, 0, 1.85);
  root.add(bell);

  // 7. Glowing thruster plasma core & exhaust cone
  const glowGeo = new THREE.ConeGeometry(0.46, 1.65, 12);
  glowGeo.rotateX(Math.PI / 2);
  const thrusterGlow = new THREE.Mesh(glowGeo, thrusterCoreMat);
  thrusterGlow.position.set(0, 0, 3.1);
  root.add(thrusterGlow);

  // 8. Retractable dorsal thermal radiator fins
  const radGeo = new THREE.BoxGeometry(0.08, 1.35, 2.2);
  const radiatorLeft = new THREE.Mesh(radGeo, new THREE.MeshStandardMaterial({
    color: 0x1e2b36,
    emissive: 0xff6b00,
    emissiveIntensity: 0.05,
    roughness: 0.35,
    metalness: 0.72,
  }));
  radiatorLeft.position.set(-0.62, 1.12, 0.55);
  const radiatorRight = radiatorLeft.clone();
  radiatorRight.material = radiatorLeft.material.clone();
  radiatorRight.position.set(0.62, 1.12, 0.55);
  root.add(radiatorLeft, radiatorRight);

  // 9. Navigation running lights (accent detail)
  const navCyan = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x00d2ff })
  );
  navCyan.position.set(1.75, -0.05, -0.95);
  const navAmber = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff9f1c })
  );
  navAmber.position.set(-1.75, -0.05, -0.95);
  root.add(navCyan, navAmber);

  // 10. Upgradeable Deployable Gold-Mylar Solar Sail Wing
  const solarSailWing = new THREE.Group();
  const sailFrame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.06, 1.1), gunmetalMat);
  const sailFoil = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.08, 0.9), goldFoilMat);
  solarSailWing.add(sailFrame, sailFoil);
  solarSailWing.position.set(0, 0.65, 0.9);
  solarSailWing.visible = false;
  root.add(solarSailWing);

  // 11. Upgradeable Phased-Array Radar Dome
  const radarDome = new THREE.Group();
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.55, 8), gunmetalMat);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), ceramicMat);
  dish.position.y = 0.25;
  dish.rotation.x = Math.PI;
  radarDome.add(mast, dish);
  radarDome.position.set(0, 0.76, -0.55);
  radarDome.visible = false;
  root.add(radarDome);

  // 12. Upgradeable Forward Dual-Arc Mining Arm
  const miningArm = new THREE.Group();
  const armBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.3), gunmetalMat);
  const armTip = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.06, 0.3, 8), thrusterCoreMat);
  armTip.rotation.x = Math.PI / 2;
  armTip.position.z = -0.7;
  miningArm.add(armBeam, armTip);
  miningArm.position.set(-1.1, -0.45, -1.75);
  miningArm.visible = false;
  root.add(miningArm);

  // 13. Upgradeable Ventral Cryo-Baffle Cargo Pod
  const cargoPod = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 1.65), hazardMat);
  cargoPod.position.set(0, -0.76, 0.65);
  cargoPod.visible = false;
  root.add(cargoPod);

  return {
    root,
    radiatorLeft,
    radiatorRight,
    solarSailWing,
    radarDome,
    miningArm,
    cargoPod,
    thrusterGlow,
    thrusterCoreMat,
    hullFlashMats: [ceramicMat, gunmetalMat],
  };
}

/**
 * Composite L2 Lagrange Relay Station & Township Outpost.
 */
export function buildRelayStation(tex: ProceduralTextures): {
  group: THREE.Group;
  ring: THREE.Group;
  hydroDome: THREE.Mesh;
  refineryArm: THREE.Group;
  turretMount: THREE.Group;
} {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.hullColor,
    bumpMap: tex.hullBump,
    bumpScale: 0.06,
    roughness: 0.62,
    metalness: 0.25,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x2a333f,
    roughness: 0.36,
    metalness: 0.85,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x18344c,
    roughness: 0.22,
    metalness: 0.78,
    emissive: 0x052438,
    emissiveIntensity: 0.35,
  });

  // Central spine
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 26, 12), metalMat);
  group.add(spine);

  // Habitat torus ring
  const ring = new THREE.Group();
  const torus = new THREE.Mesh(new THREE.TorusGeometry(11.5, 1.55, 12, 32), hullMat);
  ring.add(torus);
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 22.4, 8), metalMat);
    spoke.rotation.z = Math.PI / 2;
    spoke.rotation.y = angle;
    // Wait: torus is in XY plane by default, orient spoke in XY
    spoke.rotation.set(0, 0, angle);
    ring.add(spoke);
  }
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  // Hydroponics bio-dome
  const hydroDome = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x4ae0b5,
      emissive: 0x136f58,
      emissiveIntensity: 0.9,
      roughness: 0.18,
      metalness: 0.1,
    })
  );
  hydroDome.position.set(0, 12.6, 0);
  hydroDome.visible = false;
  group.add(hydroDome);

  // Solar relay arrays
  for (let side of [-1, 1]) {
    const array = new THREE.Mesh(new THREE.BoxGeometry(16, 0.25, 4.2), solarMat);
    array.position.set(side * 10.5, -8.5, 0);
    group.add(array);
  }

  // Refinery module bay
  const refineryArm = new THREE.Group();
  const refBox = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.8, 4.4), new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.hazardColor,
    roughness: 0.65,
    metalness: 0.15,
  }));
  refBox.position.set(0, -14.2, 0);
  refineryArm.add(refBox);
  refineryArm.visible = false;
  group.add(refineryArm);

  // Point-defense turret mount
  const turretMount = new THREE.Group();
  const tBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 1.4, 8), metalMat);
  const tBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), new THREE.MeshBasicMaterial({ color: 0x00d2ff }));
  tBeacon.position.y = 1.2;
  turretMount.add(tBase, tBeacon);
  turretMount.position.set(0, 13.8, 0);
  turretMount.visible = false;
  group.add(turretMount);

  // Docking guide ring beacon
  const beacon = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.18, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x00d2ff })
  );
  beacon.position.set(0, 0, 13.2);
  group.add(beacon);

  return { group, ring, hydroDome, refineryArm, turretMount };
}

/**
 * Composite Precursor Lagrange Vault with 3 magnetic docking sockets.
 */
export function buildPrecursorVault(): {
  group: THREE.Group;
  socketMeshes: THREE.Mesh[];
  socketPositionsLocal: THREE.Vector3[];
} {
  const group = new THREE.Group();
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    roughness: 0.25,
    metalness: 0.88,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf4c95d,
    roughness: 0.28,
    metalness: 0.9,
    emissive: 0x5c3e08,
    emissiveIntensity: 0.45,
  });

  // Outer monolithic ring
  const arch = new THREE.Mesh(new THREE.TorusGeometry(9.5, 1.0, 8, 24), obsidianMat);
  group.add(arch);

  // 3 protruding monolith pylons + docking sockets
  const socketMeshes: THREE.Mesh[] = [];
  const socketPositionsLocal: THREE.Vector3[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const x = Math.cos(a) * 9.5;
    const y = Math.sin(a) * 9.5;

    const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.2, 5.2, 2.2), obsidianMat);
    pylon.position.set(Math.cos(a) * 11.4, Math.sin(a) * 11.4, 0);
    pylon.rotation.z = a - Math.PI / 2;
    group.add(pylon);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 2.4), trimMat);
    trim.position.set(Math.cos(a) * 10.2, Math.sin(a) * 10.2, 0);
    trim.rotation.z = a - Math.PI / 2;
    group.add(trim);

    const socket = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.2, 8, 18),
      new THREE.MeshBasicMaterial({ color: 0xff9f1c })
    );
    socket.position.set(x * 0.72, y * 0.72, 0);
    group.add(socket);
    socketMeshes.push(socket);
    socketPositionsLocal.push(socket.position.clone());
  }

  return { group, socketMeshes, socketPositionsLocal };
}

/**
 * Composite derelict wreck hull with glowing salvage core.
 */
export function buildDerelictWreck(tex: ProceduralTextures, variant: number): { group: THREE.Group; core: THREE.Mesh } {
  const group = new THREE.Group();
  const rustMat = new THREE.MeshStandardMaterial({
    color: variant === 0 ? 0xa69b8d : variant === 1 ? 0x8d9aa8 : 0xb8a38d,
    map: tex.hullColor,
    bumpMap: tex.hullBump,
    bumpScale: 0.08,
    roughness: 0.8,
    metalness: 0.42,
  });
  const trussMat = new THREE.MeshStandardMaterial({
    color: 0x2f353d,
    roughness: 0.55,
    metalness: 0.78,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.hazardColor,
    roughness: 0.75,
    metalness: 0.1,
  });

  // Primary broken hull sections
  const bodyA = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.8, 3.6), rustMat);
  bodyA.position.set(-1.6, 0, 0);
  bodyA.rotation.z = 0.08;
  const bodyB = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 2.8), rustMat);
  bodyB.position.set(2.9, -0.5, 0.6);
  bodyB.rotation.set(0.14, -0.25, -0.22);
  const girder = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.5, 0.5), trussMat);
  girder.position.set(0.5, 1.35, -0.9);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.95, 3.72), hazardMat);
  stripe.position.set(-3.2, 0, 0);

  // Glowing salvageable alloy/microchip core node
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.15, 0),
    new THREE.MeshStandardMaterial({
      color: 0xf4c95d,
      emissive: 0xff9f1c,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.8,
    })
  );
  core.position.set(0.6, 0.35, 1.9);

  group.add(bodyA, bodyB, girder, stripe, core);
  return { group, core };
}
