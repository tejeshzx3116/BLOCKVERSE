import * as THREE from 'three';
import { BlockType, EndFrameFacing, EndPortalFrameMeta } from './types';
import { END_BASE_Y, EndPillarSpec, getEndPillars } from './endGen';
import { computeEyeOfEnderDirection } from './endPortal';

/**
 * Structured Ender Guardian AI & Combat State Machine.
 * Kept string-compatible with legacy multiplayer snapshots.
 */
export type GuardianState =
  | 'dormant'
  | 'awakening'
  | 'observing'
  | 'patrolling'
  | 'target_acquisition'
  | 'combat_prep'
  | 'attack_execution'
  | 'recovery'
  | 'energy_weakened'
  | 'enraged'
  | 'dying'
  | 'dead';

export type GuardianAnimState =
  | 'idle'
  | 'walking'
  | 'running'
  | 'flying'
  | 'hovering'
  | 'attack_prep'
  | 'attack_exec'
  | 'recovery'
  | 'stagger'
  | 'enraged'
  | 'death';

export type GuardianAttackKind = 'dive_sweep' | 'claw_slam' | 'energy_shockwave' | 'cosmic_bolt';

/** Backward-compatible type alias for existing callers */
export type DragonPhase = GuardianState;

export interface EndBossSnapshot {
  active: boolean;
  name: string;
  hp: number;
  maxHp: number;
  phase: GuardianState;
  phaseLabel: string;
  shieldsActive: boolean;
  defenseMultiplier: number;
  crystalsAlive: number; // Energy Spheres remaining (name preserved for save/HUD compatibility)
  crystalsTotal: number;
  defeated: boolean;
}

export interface EndBossCallbacks {
  onDamagePlayer?: (amount: number, knockX: number, knockY: number, knockZ: number) => void;
  onCrystalDestroyed?: (index: number, pos: THREE.Vector3) => void;
  onDragonHit?: (hp: number, maxHp: number, pos: THREE.Vector3) => void;
  onDefeated?: (pos: THREE.Vector3) => void;
  onBurstParticles?: (pos: THREE.Vector3, color: string, count: number, speed?: number) => void;
  onSound?: (
    kind:
      | 'awaken'
      | 'roar'
      | 'step'
      | 'wingbeat'
      | 'charge'
      | 'sphere_hit'
      | 'sphere_shutdown'
      | 'attack'
      | 'hit'
      | 'stagger'
      | 'enrage'
      | 'death_start'
      | 'death_boom'
  ) => void;
}

export const GUARDIAN_MAX_HP = 420;
export const DRAGON_MAX_HP = GUARDIAN_MAX_HP;
export const ENERGY_SPHERE_MAX_HP = 2;

export interface GuardianPBRTextureSet {
  scaleMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  sphereShellMap: THREE.CanvasTexture;
  sphereEmissiveMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Pure gameplay helper: calculates damage multiplier based on active Energy Spheres.
 * While Energy Spheres channel power, the Guardian maintains a heavy defensive barrier.
 */
export function computeGuardianDefenseMultiplier(activeSpheres: number, totalSpheres: number): number {
  if (totalSpheres <= 0 || activeSpheres <= 0) return 1.0;
  const ratio = Math.max(0, Math.min(1, activeSpheres / totalSpheres));
  if (ratio >= 0.62) return 0.35; // Heavily shielded (65% reduction)
  if (ratio >= 0.25) return 0.6; // Partially shielded (40% reduction)
  return 0.85; // Nearly exposed (15% reduction)
}

export function getGuardianPhaseLabel(state: GuardianState, shieldsActive: boolean): string {
  switch (state) {
    case 'dormant':
      return 'DORMANT';
    case 'awakening':
      return 'AWAKENING';
    case 'energy_weakened':
      return 'WEAKENED';
    case 'enraged':
      return 'ENRAGED';
    case 'combat_prep':
      return 'CHARGING';
    case 'attack_execution':
      return 'ASSAULT';
    case 'dying':
      return 'DESTABILISING';
    default:
      return shieldsActive ? 'SHIELDED' : 'EXPOSED';
  }
}

/**
 * Extension seam for loading an external GLB/glTF rigged Ender Guardian model
 * if binary assets are added to /public/models/ in the future.
 * Currently no external GLB/glTF binary assets exist in this repository.
 */
export interface ExternalGuardianAssetHook {
  available: boolean;
  expectedPath: string;
}

export const EXTERNAL_GUARDIAN_ASSET_HOOK: ExternalGuardianAssetHook = {
  available: false,
  expectedPath: '/models/ender_guardian.glb',
};

function seededNoise2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates high-detail procedural PBR texture maps (diffuse void scales,
 * tangent-space normal map, roughness variation, metallic trim, and integrated
 * glowing violet energy fissures) sized dynamically for Android Chrome vs Desktop.
 */
function createGuardianPBRTextures(resolution: number): GuardianPBRTextureSet {
  const size = Math.max(128, Math.min(512, resolution));
  const mkCanvas = () => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  };

  const diffC = mkCanvas();
  const normC = mkCanvas();
  const roughC = mkCanvas();
  const metalC = mkCanvas();
  const emisC = mkCanvas();

  const dCtx = diffC.getContext('2d')!;
  const nCtx = normC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const mCtx = metalC.getContext('2d')!;
  const eCtx = emisC.getContext('2d')!;

  const heightField = new Float32Array(size * size);

  // Base deep-black void-infused scales with overlapping plate cadence
  const dImg = dCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const mImg = mCtx.createImageData(size, size);
  const scaleFreq = 16;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const row = Math.floor(v * scaleFreq);
      const su = (u * scaleFreq + (row % 2) * 0.5) % 1;
      const sv = (v * scaleFreq) % 1;
      const dx = su - 0.5;
      const dy = sv - 0.42;
      const dist = Math.hypot(dx * 1.1, dy);
      const plate = Math.max(0, 1 - Math.pow(Math.min(1, dist * 1.85), 2.2));
      const micro = seededNoise2D(x * 0.35, y * 0.35) * 0.14;
      const seam = dist > 0.43 ? 1 : 0;
      const h = Math.max(0, Math.min(1, plate * 0.85 + micro - seam * 0.32));
      heightField[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const shade = 10 + Math.round(h * 26);
      dImg.data[idx] = shade + 3;
      dImg.data[idx + 1] = shade;
      dImg.data[idx + 2] = shade + 12;
      dImg.data[idx + 3] = 255;

      // Obsidian bevels are glossier; inner scale beds rougher
      const roughVal = seam ? 215 : Math.round(145 - plate * 72 + micro * 35);
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = Math.max(30, Math.min(240, roughVal));
      rImg.data[idx + 3] = 255;

      // Subtle metallic sheen along raised scale ridges
      const metalVal = plate > 0.55 ? Math.round(115 + (plate - 0.55) * 180) : 22;
      mImg.data[idx] = mImg.data[idx + 1] = mImg.data[idx + 2] = Math.max(0, Math.min(220, metalVal));
      mImg.data[idx + 3] = 255;
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);

  // Integrated organic glowing violet cracks branching along plate seams
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const carveCrack = (startX: number, startY: number, angle: number, length: number, width: number, depth = 0) => {
    let cx = startX;
    let cy = startY;
    let a = angle;
    const steps = Math.max(4, Math.floor(length / 7));
    for (let i = 0; i < steps; i++) {
      const stepLen = length / steps;
      const nx = cx + Math.cos(a) * stepLen;
      const ny = cy + Math.sin(a) * stepLen;
      // Carve subtle recess into diffuse & heightfield so crack sits physically inside armor
      dCtx.strokeStyle = 'rgba(20, 6, 36, 0.9)';
      dCtx.lineWidth = width * 2.1;
      dCtx.beginPath();
      dCtx.moveTo(cx, cy);
      dCtx.lineTo(nx, ny);
      dCtx.stroke();

      eCtx.strokeStyle = 'rgba(139, 92, 246, 0.45)';
      eCtx.lineWidth = width * 3.1;
      eCtx.lineCap = 'round';
      eCtx.beginPath();
      eCtx.moveTo(cx, cy);
      eCtx.lineTo(nx, ny);
      eCtx.stroke();

      eCtx.strokeStyle = depth === 0 ? '#e9d5ff' : '#c084fc';
      eCtx.lineWidth = Math.max(1, width * 0.95);
      eCtx.beginPath();
      eCtx.moveTo(cx, cy);
      eCtx.lineTo(nx, ny);
      eCtx.stroke();

      if (depth < 2 && i > 1 && i < steps - 1 && seededNoise2D(cx, cy) > 0.66) {
        carveCrack(
          nx,
          ny,
          a + (seededNoise2D(cy, cx) > 0.5 ? 0.65 : -0.65),
          length * 0.52,
          Math.max(1, width * 0.65),
          depth + 1
        );
      }
      cx = nx;
      cy = ny;
      a += (seededNoise2D(cx * 0.1, cy * 0.1) - 0.5) * 0.65;
    }
  };

  for (let i = 0; i < 11; i++) {
    carveCrack(
      seededNoise2D(i * 7.1, 1.3) * size,
      seededNoise2D(2.7, i * 5.9) * size,
      seededNoise2D(i * 3.3, i * 1.9) * Math.PI * 2,
      size * (0.28 + seededNoise2D(i, 4.4) * 0.34),
      size >= 384 ? 2.6 : 1.7
    );
  }

  // Build tangent-space normal map from heightField
  const nImg = nCtx.createImageData(size, size);
  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heightField[y * size + xp] - heightField[y * size + xm]) * strength;
      const dy = (heightField[yp * size + x] - heightField[ym * size + x]) * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, nz);
      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  // Energy Sphere dark cracked shell maps
  const spDiffC = mkCanvas();
  const spEmisC = mkCanvas();
  const spDCtx = spDiffC.getContext('2d')!;
  const spECtx = spEmisC.getContext('2d')!;
  spDCtx.fillStyle = '#07050f';
  spDCtx.fillRect(0, 0, size, size);
  spECtx.fillStyle = '#000000';
  spECtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 16; i++) {
    let x = seededNoise2D(i * 4.2, 9.1) * size;
    let y = seededNoise2D(3.1, i * 8.4) * size;
    let a = seededNoise2D(i, i * 2.7) * Math.PI * 2;
    for (let s = 0; s < 10; s++) {
      const nx = x + Math.cos(a) * (size * 0.08);
      const ny = y + Math.sin(a) * (size * 0.08);
      spECtx.strokeStyle = 'rgba(167, 139, 250, 0.52)';
      spECtx.lineWidth = size >= 384 ? 6 : 3.5;
      spECtx.beginPath();
      spECtx.moveTo(x, y);
      spECtx.lineTo(nx, ny);
      spECtx.stroke();
      spECtx.strokeStyle = '#f3e8ff';
      spECtx.lineWidth = size >= 384 ? 2.1 : 1.3;
      spECtx.beginPath();
      spECtx.moveTo(x, y);
      spECtx.lineTo(nx, ny);
      spECtx.stroke();
      x = nx;
      y = ny;
      a += (seededNoise2D(x, y) - 0.5) * 1.1;
    }
  }

  const makeTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };

  const scaleMap = makeTex(diffC, true);
  const normalMap = makeTex(normC, false);
  const roughnessMap = makeTex(roughC, false);
  const metalnessMap = makeTex(metalC, false);
  const emissiveMap = makeTex(emisC, true);
  const sphereShellMap = makeTex(spDiffC, true);
  const sphereEmissiveMap = makeTex(spEmisC, true);

  return {
    scaleMap,
    normalMap,
    roughnessMap,
    metalnessMap,
    emissiveMap,
    sphereShellMap,
    sphereEmissiveMap,
    dispose: () => {
      scaleMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      metalnessMap.dispose();
      emissiveMap.dispose();
      sphereShellMap.dispose();
      sphereEmissiveMap.dispose();
    },
  };
}

interface LegRig {
  hip: THREE.Group;
  shin: THREE.Group;
  side: -1 | 1;
  isFront: boolean;
}

interface ArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  hand: THREE.Group;
  side: -1 | 1;
}

interface WingRig {
  shoulder: THREE.Group;
  forearm: THREE.Group;
  feathers: THREE.Mesh[];
  side: -1 | 1;
}

function createGuardianRig(tex: GuardianPBRTextureSet): {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  chestCore: THREE.Mesh;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  neckSegments: THREE.Group[];
  tailSegments: THREE.Group[];
  legs: LegRig[];
  arms: ArmRig[];
  leftWing: WingRig;
  rightWing: WingRig;
  shieldAura: THREE.Mesh;
  deathBeams: THREE.Group;
  scaleMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  wingMembraneMat: THREE.MeshStandardMaterial;
  wingVaneMat: THREE.MeshBasicMaterial;
  eyeMat: THREE.MeshBasicMaterial;
  shieldMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  disposables: Array<{ dispose: () => void }>;
} {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  // Colossal scale (~2x Ender Dragon silhouette!)
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const scaleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.scaleMap,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: tex.roughnessMap,
    roughness: 0.82,
    metalnessMap: tex.metalnessMap,
    metalness: 0.35,
    emissive: new THREE.Color(0x9333ea),
    emissiveMap: tex.emissiveMap,
    emissiveIntensity: 1.15,
  });

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x161124,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.34,
    metalness: 0.78,
    emissive: new THREE.Color(0x6b21a8),
    emissiveMap: tex.emissiveMap,
    emissiveIntensity: 0.55,
  });

  const hornMat = new THREE.MeshStandardMaterial({
    color: 0x262038,
    roughness: 0.28,
    metalness: 0.82,
  });

  const wingMembraneMat = new THREE.MeshStandardMaterial({
    color: 0x2a0f4a,
    emissive: new THREE.Color(0x7c3aed),
    emissiveIntensity: 0.95,
    roughness: 0.4,
    metalness: 0.2,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });

  const wingVaneMat = new THREE.MeshBasicMaterial({
    color: 0xc084fc,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xd8b4fe,
    transparent: true,
    opacity: 0.92,
  });
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x8b5cf6,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  disposables.push(scaleMat, armorMat, hornMat, wingMembraneMat, wingVaneMat, eyeMat, coreMat, shieldMat);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const mkMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, castShadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = castShadow;
    return m;
  };

  // --- ENORMOUS MUSCULAR TORSO (facing +Z forward) ---
  const chestGeo = trackGeo(new THREE.BoxGeometry(5.6, 4.4, 5.2));
  const chest = mkMesh(chestGeo, scaleMat);
  chest.position.set(0, 0.55, 1.85);
  bodyGroup.add(chest);

  const abdomenGeo = trackGeo(new THREE.BoxGeometry(4.2, 3.3, 5.6));
  const abdomen = mkMesh(abdomenGeo, scaleMat);
  abdomen.position.set(0, -0.05, -2.55);
  bodyGroup.add(abdomen);

  // Massive obsidian carapace breastplate & dorsal armor
  const breastGeo = trackGeo(new THREE.BoxGeometry(6.0, 2.2, 3.4));
  const breastPlate = mkMesh(breastGeo, armorMat);
  breastPlate.position.set(0, 0.65, 2.95);
  breastPlate.rotation.x = 0.2;
  bodyGroup.add(breastPlate);

  // Shoulder pauldrons framing the independent muscular arms
  const pauldronGeo = trackGeo(new THREE.DodecahedronGeometry(1.9, 0));
  for (const side of [-1, 1] as const) {
    const p = mkMesh(pauldronGeo, armorMat);
    p.position.set(side * 3.4, 2.15, 2.2);
    p.scale.set(1.15, 0.85, 1.25);
    bodyGroup.add(p);
  }

  // Spine dorsal crest plates
  const spineGeo = trackGeo(new THREE.ConeGeometry(0.62, 2.2, 4));
  for (let i = 0; i < 6; i++) {
    const fin = mkMesh(spineGeo, armorMat);
    fin.position.set(0, 3.05 - i * 0.12, 3.4 - i * 1.55);
    fin.rotation.x = -0.35;
    bodyGroup.add(fin);
  }

  // Glowing violet chest fissure core (channels Energy Sphere streams)
  const coreGeo = trackGeo(new THREE.OctahedronGeometry(1.25, 1));
  const chestCore = mkMesh(coreGeo, coreMat, false);
  chestCore.position.set(0, 0.45, 4.45);
  chestCore.scale.set(0.95, 1.25, 0.48);
  bodyGroup.add(chestCore);

  // Protective energy aura around chest when shielded by Energy Spheres
  const auraGeo = trackGeo(new THREE.IcosahedronGeometry(6.8, 1));
  const shieldAura = new THREE.Mesh(auraGeo, shieldMat);
  shieldAura.position.set(0, 0.6, 0.4);
  bodyGroup.add(shieldAura);

  // --- FOUR HEAVY SUPPORTING LEGS ---
  const thighGeo = trackGeo(new THREE.BoxGeometry(1.65, 3.3, 1.9));
  const shinGeo = trackGeo(new THREE.BoxGeometry(1.3, 3.0, 1.4));
  const footGeo = trackGeo(new THREE.BoxGeometry(1.9, 0.8, 2.4));
  const clawGeo = trackGeo(new THREE.ConeGeometry(0.28, 1.15, 4));

  const legs: LegRig[] = [];
  const legDefs: Array<{ x: number; z: number; side: -1 | 1; isFront: boolean }> = [
    { x: -2.95, z: 0.95, side: -1, isFront: true },
    { x: 2.95, z: 0.95, side: 1, isFront: true },
    { x: -2.65, z: -3.75, side: -1, isFront: false },
    { x: 2.65, z: -3.75, side: 1, isFront: false },
  ];
  for (const def of legDefs) {
    const hip = new THREE.Group();
    hip.position.set(def.x, -1.0, def.z);
    bodyGroup.add(hip);

    const thigh = mkMesh(thighGeo, scaleMat);
    thigh.position.set(0, -1.4, 0);
    hip.add(thigh);

    const kneeArmor = mkMesh(trackGeo(new THREE.BoxGeometry(1.75, 0.95, 1.75)), armorMat);
    kneeArmor.position.set(0, -2.85, 0.25);
    hip.add(kneeArmor);

    const shin = new THREE.Group();
    shin.position.set(0, -2.9, 0);
    hip.add(shin);

    const lower = mkMesh(shinGeo, scaleMat);
    lower.position.set(0, -1.4, -0.15);
    shin.add(lower);

    const foot = mkMesh(footGeo, armorMat);
    foot.position.set(0, -2.95, 0.45);
    shin.add(foot);

    for (const cx of [-0.62, 0, 0.62]) {
      const claw = mkMesh(clawGeo, hornMat);
      claw.rotation.x = Math.PI * 0.48;
      claw.position.set(cx, -3.15, 1.85);
      shin.add(claw);
    }

    legs.push({ hip, shin, side: def.side, isFront: def.isFront });
  }

  // --- TWO ADDITIONAL INDEPENDENT MUSCULAR ARMS (6 total limbs!) ---
  const upperArmGeo = trackGeo(new THREE.BoxGeometry(1.45, 3.1, 1.6));
  const forearmGeo = trackGeo(new THREE.BoxGeometry(1.35, 3.3, 1.5));
  const gauntletGeo = trackGeo(new THREE.BoxGeometry(1.8, 1.5, 1.9));
  const armClawGeo = trackGeo(new THREE.ConeGeometry(0.24, 1.35, 4));
  const arms: ArmRig[] = [];

  for (const side of [-1, 1] as const) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 3.85, 1.45, 2.7);
    bodyGroup.add(shoulder);

    const bicep = mkMesh(upperArmGeo, scaleMat);
    bicep.position.set(side * 0.45, -1.1, 0.35);
    bicep.rotation.z = side * 0.25;
    shoulder.add(bicep);

    const elbow = new THREE.Group();
    elbow.position.set(side * 0.9, -2.55, 0.65);
    shoulder.add(elbow);

    const forearm = mkMesh(forearmGeo, armorMat);
    forearm.position.set(0, -1.25, 0.85);
    forearm.rotation.x = -0.58;
    elbow.add(forearm);

    const hand = new THREE.Group();
    hand.position.set(0, -2.4, 1.85);
    elbow.add(hand);

    const palm = mkMesh(gauntletGeo, armorMat);
    hand.add(palm);

    for (const cx of [-0.58, 0, 0.58]) {
      const talon = mkMesh(armClawGeo, eyeMat);
      talon.position.set(cx, -0.35, 1.15);
      talon.rotation.x = Math.PI * 0.44;
      hand.add(talon);
    }

    arms.push({ shoulder, elbow, hand, side });
  }

  // --- THICK ARMORED MULTI-SEGMENT NECK ---
  const neckSegments: THREE.Group[] = [];
  let neckParent: THREE.Object3D = bodyGroup;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 1.55 : 0.42, i === 0 ? 4.15 : 1.55);
    const w = 2.65 - i * 0.16;
    const h = 2.35 - i * 0.12;
    const nBlk = mkMesh(trackGeo(new THREE.BoxGeometry(w, h, 1.85)), scaleMat);
    seg.add(nBlk);
    const collar = mkMesh(trackGeo(new THREE.BoxGeometry(w + 0.35, 0.65, 1.2)), armorMat);
    collar.position.set(0, h * 0.45, 0);
    seg.add(collar);
    neckParent.add(seg);
    neckSegments.push(seg);
    neckParent = seg;
  }

  // --- DISTINCTIVE ARMORED DRAGON-LIKE HEAD, HORNS & GLOWING VIOLET EYES ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.35, 1.75);
  neckParent.add(headGroup);

  const cranium = mkMesh(trackGeo(new THREE.BoxGeometry(3.55, 2.75, 3.6)), scaleMat);
  headGroup.add(cranium);

  const helmPlate = mkMesh(trackGeo(new THREE.BoxGeometry(3.9, 1.1, 3.8)), armorMat);
  helmPlate.position.set(0, 1.25, 0.15);
  headGroup.add(helmPlate);

  const snout = mkMesh(trackGeo(new THREE.BoxGeometry(2.45, 1.35, 2.9)), armorMat);
  snout.position.set(0, -0.05, 2.75);
  headGroup.add(snout);

  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.9, 1.15);
  headGroup.add(jawGroup);
  const jawMesh = mkMesh(trackGeo(new THREE.BoxGeometry(2.35, 0.78, 2.8)), scaleMat);
  jawMesh.position.set(0, -0.25, 1.5);
  jawGroup.add(jawMesh);
  // Inner violet mouth illumination
  const mouthGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 0.25, 2.0)), eyeMat);
  mouthGlow.position.set(0, 0.18, 1.45);
  jawGroup.add(mouthGlow);

  // Bright glowing violet eyes inside recessed obsidian sockets
  for (const side of [-1, 1] as const) {
    const brow = mkMesh(trackGeo(new THREE.BoxGeometry(1.15, 0.42, 0.9)), armorMat);
    brow.position.set(side * 1.18, 0.62, 1.8);
    brow.rotation.z = side * -0.24;
    headGroup.add(brow);

    const eye = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.44, 0.24)), eyeMat);
    eye.position.set(side * 1.15, 0.26, 1.86);
    headGroup.add(eye);

    // Prominent sweeping primary horns
    const mainHorn = mkMesh(trackGeo(new THREE.ConeGeometry(0.46, 3.6, 5)), hornMat);
    mainHorn.position.set(side * 1.45, 2.25, -1.25);
    mainHorn.rotation.x = -0.68;
    mainHorn.rotation.z = side * -0.28;
    headGroup.add(mainHorn);

    // Secondary cheek horns
    const sideHorn = mkMesh(trackGeo(new THREE.ConeGeometry(0.28, 2.0, 4)), armorMat);
    sideHorn.position.set(side * 2.05, 0.2, -0.65);
    sideHorn.rotation.x = -0.95;
    sideHorn.rotation.z = side * -0.62;
    headGroup.add(sideHorn);
  }

  // --- HEAVY LONG 9-SEGMENT ARTICULATED TAIL ---
  const tailSegments: THREE.Group[] = [];
  let tailParent: THREE.Object3D = bodyGroup;
  for (let i = 0; i < 9; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? -0.05 : 0, i === 0 ? -5.15 : -2.05);
    const tScale = 1 - i * 0.08;
    const block = mkMesh(
      trackGeo(new THREE.BoxGeometry(2.6 * tScale, 2.1 * tScale, 2.35)),
      scaleMat
    );
    seg.add(block);
    if (i % 2 === 0 || i === 8) {
      const blade = mkMesh(
        trackGeo(new THREE.ConeGeometry(0.45 * tScale, 1.8 * tScale, 4)),
        i === 8 ? eyeMat : armorMat
      );
      blade.position.set(0, 1.25 * tScale, i === 8 ? -0.8 : 0);
      blade.rotation.x = i === 8 ? -1.1 : -0.4;
      seg.add(blade);
    }
    tailParent.add(seg);
    tailSegments.push(seg);
    tailParent = seg;
  }

  // --- ENORMOUS LAYERED COSMIC-ENERGY WINGS ---
  const buildWing = (side: -1 | 1): WingRig => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 2.65, 2.35, 1.1);
    bodyGroup.add(shoulder);

    // Skeletal humerus spar
    const boneIn = mkMesh(trackGeo(new THREE.BoxGeometry(8.2, 0.9, 1.05)), armorMat);
    boneIn.position.set(side * 4.1, 0, -0.3);
    shoulder.add(boneIn);

    const jointKnob = mkMesh(trackGeo(new THREE.DodecahedronGeometry(0.85, 0)), hornMat);
    jointKnob.position.set(side * 8.2, 0, -0.3);
    shoulder.add(jointKnob);

    // Layered inner energy membrane + glowing ribs
    const innerMem = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(8.1, 5.8, 3, 2)),
      wingMembraneMat
    );
    innerMem.rotation.x = Math.PI * 0.5;
    innerMem.position.set(side * 4.05, -0.05, -3.2);
    shoulder.add(innerMem);

    const innerVane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(7.6, 2.8)),
      wingVaneMat
    );
    innerVane.rotation.x = Math.PI * 0.5;
    innerVane.position.set(side * 3.9, 0.14, -4.4);
    shoulder.add(innerVane);

    // Outer articulated wing forearm + splayed energy finger-spars
    const forearm = new THREE.Group();
    forearm.position.set(side * 8.2, 0, -0.3);
    shoulder.add(forearm);

    const boneOut = mkMesh(trackGeo(new THREE.BoxGeometry(9.6, 0.65, 0.78)), armorMat);
    boneOut.position.set(side * 4.8, 0, -0.5);
    boneOut.rotation.y = side * -0.08;
    forearm.add(boneOut);

    const feathers: THREE.Mesh[] = [];
    for (let f = 0; f < 4; f++) {
      const span = 5.4 + f * 1.15;
      const spar = mkMesh(trackGeo(new THREE.BoxGeometry(0.45, 0.25, span)), hornMat);
      spar.position.set(side * (1.8 + f * 2.2), 0, -span * 0.48 - 0.5);
      spar.rotation.y = side * (0.14 + f * 0.16);
      forearm.add(spar);

      const vane = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(1.45, span * 0.92, 3)),
        f % 2 === 0 ? wingMembraneMat : wingVaneMat
      );
      vane.rotation.x = -Math.PI * 0.5;
      vane.position.set(side * (2.2 + f * 2.25), f % 2 === 0 ? -0.06 : 0.1, -span * 0.56 - 0.4);
      vane.rotation.z = side * (0.14 + f * 0.16);
      forearm.add(vane);
      feathers.push(vane);
    }

    return { shoulder, forearm, feathers, side };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);

  // Death destabilisation rays
  const deathBeams = new THREE.Group();
  deathBeams.visible = false;
  const beamGeo = trackGeo(new THREE.ConeGeometry(2.2, 26, 4, 1, true));
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xd8b4fe,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(beamMat);
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(beamGeo, beamMat);
    b.rotation.set((i * 1.3) % Math.PI, (i * 2.1) % (Math.PI * 2), (i * 0.7) % Math.PI);
    b.translateY(12);
    deathBeams.add(b);
  }
  root.add(deathBeams);

  return {
    root,
    bodyGroup,
    chestCore,
    headGroup,
    jawGroup,
    neckSegments,
    tailSegments,
    legs,
    arms,
    leftWing,
    rightWing,
    shieldAura,
    deathBeams,
    scaleMat,
    armorMat,
    wingMembraneMat,
    wingVaneMat,
    eyeMat,
    shieldMat,
    coreMat,
    disposables,
  };
}

interface EnergySphereEntity {
  spec: EndPillarSpec;
  group: THREE.Group;
  shell: THREE.Mesh;
  core: THREE.Mesh;
  haloRing: THREE.Mesh;
  basePos: THREE.Vector3;
  hp: number;
  alive: boolean;
  hitFlash: number;
  streamBeam: THREE.Mesh;
}

interface CosmicBolt {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
}

export class EndBossManager {
  private readonly scene: THREE.Scene;
  private readonly callbacks: EndBossCallbacks;
  private readonly textures: GuardianPBRTextureSet;
  private readonly rig: ReturnType<typeof createGuardianRig>;
  private readonly spheres: EnergySphereEntity[] = [];
  private readonly sphereDisposables: Array<{ dispose: () => void }> = [];
  private readonly bolts: CosmicBolt[] = [];
  private readonly boltGeo: THREE.SphereGeometry;
  private readonly boltMat: THREE.MeshBasicMaterial;
  private readonly streamGeo: THREE.CylinderGeometry;
  private readonly streamMat: THREE.MeshBasicMaterial;

  public hp = GUARDIAN_MAX_HP;
  public readonly maxHp = GUARDIAN_MAX_HP;
  public phase: GuardianState = 'dormant';
  public animState: GuardianAnimState = 'idle';
  public defeated = false;

  private orbitAngle = 0;
  private phaseTimer = 2.0;
  private activeAttack: GuardianAttackKind = 'dive_sweep';
  private attackCooldown = 0;
  private boltCooldown = 0;
  private deathTimer = 0;
  private deathBoomTick = 0;
  private hurtFlash = 0;
  private staggerTimer = 0;
  private hasAwakened = false;
  private hasEnraged = false;
  private time = 0;
  private stepSoundTimer = 0;
  private wingSoundTimer = 0;

  // Reusable scratch math objects (zero per-frame allocations on Android!)
  private targetPos = new THREE.Vector3(0, END_BASE_Y + 18, -12);
  private diveTarget = new THREE.Vector3();
  private velocity = new THREE.Vector3();
  private tempA = new THREE.Vector3();
  private tempB = new THREE.Vector3();
  private tempMid = new THREE.Vector3();
  private tempDir = new THREE.Vector3();
  private tempHeadWorld = new THREE.Vector3();
  private tempCoreWorld = new THREE.Vector3();
  private tempUp = new THREE.Vector3(0, 1, 0);
  private tempQuat = new THREE.Quaternion();
  private raycasterTmp = new THREE.Vector3();

  private remoteControlled = false;
  private remoteTargetPos = new THREE.Vector3(0, END_BASE_Y + 18, 0);
  private remoteYaw = 0;

  constructor(
    scene: THREE.Scene,
    destroyedSpheres: number[],
    alreadyDefeated: boolean,
    callbacks: EndBossCallbacks = {},
    textureResolution = 256
  ) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.defeated = alreadyDefeated;
    this.phase = alreadyDefeated ? 'dead' : 'dormant';
    this.hp = alreadyDefeated ? 0 : GUARDIAN_MAX_HP;

    this.textures = createGuardianPBRTextures(textureResolution);
    this.rig = createGuardianRig(this.textures);
    this.rig.root.position.set(0, END_BASE_Y + 20, -14);
    this.rig.root.visible = !alreadyDefeated;
    this.scene.add(this.rig.root);

    this.streamGeo = new THREE.CylinderGeometry(0.18, 0.34, 1, 6, 1, true);
    this.streamMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.boltGeo = new THREE.SphereGeometry(0.75, 10, 8);
    this.boltMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
    });

    this.buildEnergySpheres(new Set(destroyedSpheres));
  }

  private buildEnergySpheres(destroyedSet: Set<number>) {
    const shellGeo = new THREE.IcosahedronGeometry(1.55, 1);
    const coreGeo = new THREE.SphereGeometry(0.95, 12, 10);
    const haloGeo = new THREE.TorusGeometry(2.15, 0.08, 6, 24);
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0x0b0816,
      map: this.textures.sphereShellMap,
      emissive: new THREE.Color(0x9333ea),
      emissiveMap: this.textures.sphereEmissiveMap,
      emissiveIntensity: 1.45,
      roughness: 0.36,
      metalness: 0.72,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xf0abfc,
      transparent: true,
      opacity: 0.94,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sphereDisposables.push(shellGeo, coreGeo, haloGeo, shellMat, coreMat, haloMat);

    for (const spec of getEndPillars()) {
      const alive = !this.defeated && !destroyedSet.has(spec.index);
      const group = new THREE.Group();
      const basePos = new THREE.Vector3(spec.x + 0.5, spec.topY + 3.4, spec.z + 0.5);
      group.position.copy(basePos);
      group.visible = alive;

      const shell = new THREE.Mesh(shellGeo, shellMat.clone());
      this.sphereDisposables.push(shell.material as THREE.Material);
      group.add(shell);

      const core = new THREE.Mesh(coreGeo, coreMat);
      group.add(core);

      const haloRing = new THREE.Mesh(haloGeo, haloMat);
      haloRing.rotation.x = Math.PI * 0.35;
      group.add(haloRing);

      const streamBeam = new THREE.Mesh(this.streamGeo, this.streamMat);
      streamBeam.visible = alive;
      this.scene.add(streamBeam);

      this.scene.add(group);
      this.spheres.push({
        spec,
        group,
        shell,
        core,
        haloRing,
        basePos,
        hp: ENERGY_SPHERE_MAX_HP,
        alive,
        hitFlash: 0,
        streamBeam,
      });
    }
  }

  public getActiveSphereCount(): number {
    let alive = 0;
    for (let i = 0; i < this.spheres.length; i++) {
      if (this.spheres[i].alive) alive++;
    }
    return alive;
  }

  public getDefenseMultiplier(): number {
    return computeGuardianDefenseMultiplier(this.getActiveSphereCount(), this.spheres.length);
  }

  public getDestroyedCrystalIndices(): number[] {
    return this.spheres.filter((s) => !s.alive).map((s) => s.spec.index);
  }

  public getDragonPosition(): THREE.Vector3 {
    return this.rig.root.position;
  }

  public getSnapshot(): EndBossSnapshot {
    const alive = this.getActiveSphereCount();
    const defMult = this.getDefenseMultiplier();
    const shieldsActive = alive > 0 && defMult < 1;
    return {
      active: !this.defeated,
      name: 'Ender Guardian',
      hp: Math.max(0, Math.ceil(this.hp)),
      maxHp: this.maxHp,
      phase: this.phase,
      phaseLabel: getGuardianPhaseLabel(this.phase, shieldsActive),
      shieldsActive,
      defenseMultiplier: defMult,
      crystalsAlive: alive,
      crystalsTotal: this.spheres.length,
      defeated: this.defeated,
    };
  }

  public markCrystalDestroyed(index: number, silent = false) {
    const s = this.spheres.find((x) => x.spec.index === index);
    if (!s || !s.alive) return;
    s.alive = false;
    s.hp = 0;
    s.group.visible = false;
    s.streamBeam.visible = false;
    if (!silent) {
      this.callbacks.onBurstParticles?.(s.basePos.clone(), '#c084fc', 28, 10);
      this.callbacks.onBurstParticles?.(s.basePos.clone(), '#f8fafc', 12, 7);
      this.callbacks.onSound?.('sphere_shutdown');
      // Disabling a sphere staggers and weakens the Guardian briefly!
      if (!this.defeated && this.phase !== 'dying' && this.phase !== 'dead') {
        this.staggerTimer = 2.6;
        this.phase = 'energy_weakened';
        this.phaseTimer = 3.6;
        this.callbacks.onSound?.('stagger');
      }
    }
  }

  public applyServerState(state: {
    hp?: number;
    phase?: string;
    defeated?: boolean;
    destroyedCrystals?: number[];
    pos?: { x: number; y: number; z: number };
    yaw?: number;
  }) {
    if (Array.isArray(state.destroyedCrystals)) {
      for (const idx of state.destroyedCrystals) {
        this.markCrystalDestroyed(idx, true);
      }
    }
    if (typeof state.hp === 'number') {
      this.hp = THREE.MathUtils.clamp(state.hp, 0, this.maxHp);
    }
    if (state.phase) {
      this.phase = state.phase as GuardianState;
    }
    if (state.pos) {
      this.remoteControlled = true;
      this.remoteTargetPos.set(state.pos.x, state.pos.y, state.pos.z);
    }
    if (typeof state.yaw === 'number') {
      this.remoteYaw = state.yaw;
    }
    if (state.defeated && !this.defeated) {
      this.defeated = true;
      this.phase = 'dead';
      this.hp = 0;
      this.rig.root.visible = false;
      for (const s of this.spheres) {
        s.alive = false;
        s.group.visible = false;
        s.streamBeam.visible = false;
      }
    }
  }

  private damageSphere(sphere: EnergySphereEntity) {
    sphere.hp = Math.max(0, sphere.hp - 1);
    sphere.hitFlash = 0.28;
    if (sphere.hp <= 0) {
      this.markCrystalDestroyed(sphere.spec.index, false);
      this.callbacks.onCrystalDestroyed?.(sphere.spec.index, sphere.basePos.clone());
      // Feedback jolt damage to the Guardian when an active energy source collapses
      this.damageDragon(18, true);
    } else {
      this.callbacks.onBurstParticles?.(sphere.basePos.clone(), '#c084fc', 12, 6);
      this.callbacks.onSound?.('sphere_hit');
    }
  }

  public tryDestroyCrystal(origin: THREE.Vector3, dir: THREE.Vector3, maxRange: number): boolean {
    if (this.defeated) return false;
    let best: EnergySphereEntity | null = null;
    let bestDist = maxRange;

    for (const s of this.spheres) {
      if (!s.alive) continue;
      this.tempA.subVectors(s.group.position, origin);
      const proj = this.tempA.dot(dir);
      if (proj < 0 || proj > bestDist) continue;
      this.raycasterTmp.copy(origin).addScaledVector(dir, proj);
      const perp = this.raycasterTmp.distanceTo(s.group.position);
      if (perp <= 2.65) {
        best = s;
        bestDist = proj;
      }
    }

    if (!best) return false;
    this.damageSphere(best);
    return true;
  }

  public checkCrystalHitByPoint(point: THREE.Vector3, radius = 2.4): boolean {
    if (this.defeated) return false;
    for (const s of this.spheres) {
      if (!s.alive) continue;
      if (s.group.position.distanceTo(point) <= radius) {
        this.damageSphere(s);
        return true;
      }
    }
    return false;
  }

  public tryDamageDragon(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxRange: number,
    damage: number
  ): boolean {
    if (this.defeated || this.phase === 'dying' || this.phase === 'dead') return false;

    this.rig.headGroup.getWorldPosition(this.tempHeadWorld);
    this.rig.chestCore.getWorldPosition(this.tempCoreWorld);

    const hitTargets: Array<{ p: THREE.Vector3; r: number; mult: number }> = [
      { p: this.tempHeadWorld, r: 3.4, mult: 1.5 },
      { p: this.tempCoreWorld, r: 2.8, mult: 1.35 },
      { p: this.rig.root.position, r: 5.4, mult: 1.0 },
    ];
    let hitMult = 0;
    for (const ht of hitTargets) {
      this.tempA.subVectors(ht.p, origin);
      const proj = this.tempA.dot(dir);
      if (proj < -0.5 || proj > maxRange) continue;
      this.raycasterTmp.copy(origin).addScaledVector(dir, proj);
      if (this.raycasterTmp.distanceTo(ht.p) <= ht.r) {
        hitMult = Math.max(hitMult, ht.mult);
      }
    }
    if (hitMult <= 0) return false;
    this.damageDragon(Math.round(damage * hitMult), false);
    return true;
  }

  public checkDragonHitByPoint(point: THREE.Vector3, radius: number, damage: number): boolean {
    if (this.defeated || this.phase === 'dying' || this.phase === 'dead') return false;
    this.rig.headGroup.getWorldPosition(this.tempHeadWorld);
    if (this.tempHeadWorld.distanceTo(point) <= radius + 3.0) {
      this.damageDragon(Math.round(damage * 1.5), false);
      return true;
    }
    if (this.rig.root.position.distanceTo(point) <= radius + 4.8) {
      this.damageDragon(Math.round(damage), false);
      return true;
    }
    return false;
  }

  public damageDragon(amount: number, fromSphereInterrupt = false) {
    if (this.defeated || this.phase === 'dying' || this.phase === 'dead') return;
    const defMult = fromSphereInterrupt ? 1.0 : this.getDefenseMultiplier();
    const applied = Math.max(1, Math.round(amount * defMult));
    this.hp = Math.max(0, this.hp - applied);
    this.hurtFlash = 0.28;
    const pos = this.rig.root.position.clone();
    this.callbacks.onBurstParticles?.(
      pos,
      fromSphereInterrupt ? '#f8fafc' : defMult < 1 ? '#818cf8' : '#e879f9',
      14,
      7.2
    );
    this.callbacks.onSound?.('hit');
    this.callbacks.onDragonHit?.(this.hp, this.maxHp, pos);

    // Enrage transition below 35% HP
    if (!this.hasEnraged && this.hp > 0 && this.hp <= this.maxHp * 0.35) {
      this.hasEnraged = true;
      this.phase = 'enraged';
      this.phaseTimer = 2.6;
      this.callbacks.onSound?.('enrage');
      this.callbacks.onBurstParticles?.(pos, '#d946ef', 28, 11);
    }

    if (this.hp <= 0) {
      this.phase = 'dying';
      this.animState = 'death';
      this.deathTimer = 3.6;
      this.deathBoomTick = 0;
      this.rig.deathBeams.visible = true;
      for (const s of this.spheres) s.streamBeam.visible = false;
      this.callbacks.onSound?.('death_start');
    }
  }

  private spawnCosmicBolt(playerPos: THREE.Vector3) {
    this.rig.headGroup.getWorldPosition(this.tempHeadWorld);
    this.tempDir.subVectors(playerPos, this.tempHeadWorld).add(this.tempA.set(0, 1.0, 0)).normalize();
    const mesh = new THREE.Mesh(this.boltGeo, this.boltMat);
    mesh.position.copy(this.tempHeadWorld);
    this.scene.add(mesh);
    this.bolts.push({
      mesh,
      pos: this.tempHeadWorld.clone(),
      vel: this.tempDir.clone().multiplyScalar(this.hasEnraged ? 24 : 18),
      age: 0,
    });
    this.callbacks.onSound?.('attack');
  }

  public update(dt: number, playerPos: THREE.Vector3, isAuthority = true) {
    this.time += dt;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.boltCooldown = Math.max(0, this.boltCooldown - dt);
    this.stepSoundTimer = Math.max(0, this.stepSoundTimer - dt);
    this.wingSoundTimer = Math.max(0, this.wingSoundTimer - dt);

    // Update airborne Cosmic Bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.age += dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);
      const hitDist = b.pos.distanceTo(playerPos);
      if (hitDist < 2.1 && this.attackCooldown <= 0) {
        this.attackCooldown = 1.0;
        this.callbacks.onDamagePlayer?.(
          this.hasEnraged ? 11 : 8,
          b.vel.x * 0.45,
          6.5,
          b.vel.z * 0.45
        );
        this.callbacks.onBurstParticles?.(b.pos.clone(), '#c084fc', 12, 6);
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
        continue;
      }
      if (b.age > 4.2) {
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }

    // Update Energy Spheres & live channeling beams to the Guardian core
    this.rig.chestCore.getWorldPosition(this.tempCoreWorld);
    const activeSpheres = this.getActiveSphereCount();
    const energyRatio = this.spheres.length > 0 ? activeSpheres / this.spheres.length : 0;

    for (let i = 0; i < this.spheres.length; i++) {
      const s = this.spheres[i];
      if (!s.alive) {
        s.streamBeam.visible = false;
        continue;
      }
      s.group.position.y = s.basePos.y + Math.sin(this.time * 2.1 + i * 0.85) * 0.45;
      s.shell.rotation.y += dt * 0.85;
      s.shell.rotation.x += dt * 0.42;
      s.core.scale.setScalar(0.92 + Math.sin(this.time * 6.5 + i) * 0.14);
      s.haloRing.rotation.z += dt * 1.4;
      s.haloRing.rotation.y -= dt * 0.7;

      const sMat = s.shell.material as THREE.MeshStandardMaterial;
      if (s.hitFlash > 0) {
        s.hitFlash = Math.max(0, s.hitFlash - dt);
        sMat.emissive.setHex(0xffffff);
        sMat.emissiveIntensity = 3.2;
      } else {
        sMat.emissive.setHex(0x9333ea);
        sMat.emissiveIntensity = 1.2 + Math.sin(this.time * 4.2 + i) * 0.35;
      }

      if (!this.defeated && this.phase !== 'dying' && this.phase !== 'dead') {
        s.streamBeam.visible = true;
        this.tempA.copy(s.group.position);
        this.tempMid.lerpVectors(this.tempA, this.tempCoreWorld, 0.5);
        const beamLen = this.tempA.distanceTo(this.tempCoreWorld);
        s.streamBeam.position.copy(this.tempMid);
        s.streamBeam.scale.set(0.7 + energyRatio * 0.5, beamLen, 0.7 + energyRatio * 0.5);
        this.tempDir.subVectors(this.tempCoreWorld, this.tempA).normalize();
        this.tempQuat.setFromUnitVectors(this.tempUp, this.tempDir);
        s.streamBeam.quaternion.copy(this.tempQuat);
      } else {
        s.streamBeam.visible = false;
      }
    }

    this.streamMat.opacity = 0.34 + Math.sin(this.time * 12) * 0.14 + energyRatio * 0.25;

    if (this.defeated || this.phase === 'dead') {
      this.rig.root.visible = false;
      return;
    }

    // Dynamic violet energy crack pulsing driven by Energy Spheres, enrage, and hurt flash
    const basePulse = 0.55 + energyRatio * 0.95 + (this.hasEnraged ? 0.55 : 0);
    const wave = Math.sin(this.time * (this.hasEnraged ? 7.5 : 3.2)) * 0.28;
    const weakenedDim = this.phase === 'energy_weakened' ? 0.32 : 1.0;

    if (this.hurtFlash > 0) {
      this.hurtFlash = Math.max(0, this.hurtFlash - dt);
      this.rig.scaleMat.emissive.setHex(0xffffff);
      this.rig.scaleMat.emissiveIntensity = 2.4;
      this.rig.armorMat.emissive.setHex(0xf43f5e);
      this.rig.armorMat.emissiveIntensity = 1.3;
    } else {
      this.rig.scaleMat.emissive.setHex(this.hasEnraged ? 0xd946ef : 0x9333ea);
      this.rig.scaleMat.emissiveIntensity = Math.max(0.25, (basePulse + wave) * weakenedDim);
      this.rig.armorMat.emissive.setHex(this.hasEnraged ? 0xc026d3 : 0x6b21a8);
      this.rig.armorMat.emissiveIntensity = Math.max(0.15, (0.35 + energyRatio * 0.45) * weakenedDim);
    }

    this.rig.shieldAura.visible = activeSpheres > 0;
    this.rig.shieldMat.opacity = energyRatio * (0.14 + Math.sin(this.time * 5.0) * 0.04);
    this.rig.shieldAura.rotation.y += dt * 0.35;
    this.rig.chestCore.scale.setScalar(0.95 + Math.sin(this.time * 6.0) * 0.14 + energyRatio * 0.25);

    // Subtle Energy Sphere slow regeneration while multiple spheres remain active
    if (isAuthority && activeSpheres > 0 && this.hp < this.maxHp && this.phase !== 'dying') {
      this.hp = Math.min(this.maxHp, this.hp + dt * activeSpheres * 0.35);
    }

    // Dying destabilisation sequence
    if (this.phase === 'dying') {
      this.deathTimer -= dt;
      this.deathBoomTick -= dt;
      this.rig.root.position.y += dt * 4.2;
      this.rig.root.rotation.y += dt * 1.45;
      this.rig.deathBeams.rotation.y += dt * 2.8;
      if (this.deathBoomTick <= 0) {
        this.deathBoomTick = 0.34;
        this.callbacks.onBurstParticles?.(this.rig.root.position.clone(), '#c084fc', 20, 10);
        this.callbacks.onSound?.('death_boom');
      }
      if (this.deathTimer <= 0) {
        const finalPos = this.rig.root.position.clone();
        this.defeated = true;
        this.phase = 'dead';
        this.rig.root.visible = false;
        this.rig.deathBeams.visible = false;
        this.callbacks.onBurstParticles?.(finalPos, '#f8fafc', 45, 14);
        this.callbacks.onBurstParticles?.(finalPos, '#9333ea', 40, 12);
        this.callbacks.onDefeated?.(finalPos);
      }
      return;
    }

    // Remote client smooth interpolation
    if (!isAuthority && this.remoteControlled) {
      this.rig.root.position.lerp(this.remoteTargetPos, Math.min(1, dt * 8));
      this.rig.root.rotation.y = this.remoteYaw;
      this.applyAnimationPose(dt);
      return;
    }

    // Structured Boss AI State Machine
    this.phaseTimer -= dt;
    const distToPlayer = Math.hypot(
      playerPos.x - this.rig.root.position.x,
      playerPos.z - this.rig.root.position.z
    );

    if (this.staggerTimer > 0) {
      this.staggerTimer -= dt;
      this.animState = 'stagger';
      this.targetPos.set(this.rig.root.position.x, END_BASE_Y + 9, this.rig.root.position.z);
    } else if (this.phase === 'dormant') {
      this.animState = 'idle';
      this.targetPos.set(0, END_BASE_Y + 14, -10);
      if (distToPlayer < 64) {
        this.phase = 'awakening';
        this.phaseTimer = 2.1;
        this.hasAwakened = true;
        this.callbacks.onSound?.('awaken');
        this.callbacks.onBurstParticles?.(this.rig.root.position.clone(), '#a855f7', 30, 10);
      }
    } else if (this.phase === 'awakening') {
      this.animState = 'enraged';
      this.targetPos.set(0, END_BASE_Y + 21, -8);
      if (this.phaseTimer <= 0) {
        this.phase = 'observing';
        this.phaseTimer = 2.4;
      }
    } else if (this.phase === 'observing' || this.phase === 'patrolling') {
      this.animState = 'flying';
      this.orbitAngle += dt * (this.hasEnraged ? 0.56 : 0.36);
      const r = 20 + Math.sin(this.time * 0.45) * 6;
      this.targetPos.set(
        Math.cos(this.orbitAngle) * r,
        END_BASE_Y + 18 + Math.sin(this.time * 0.85) * 5,
        Math.sin(this.orbitAngle) * r
      );
      if (this.phaseTimer <= 0) {
        this.phase = 'target_acquisition';
        this.phaseTimer = 1.1;
      }
    } else if (this.phase === 'target_acquisition') {
      this.animState = 'hovering';
      this.targetPos.set(this.rig.root.position.x, END_BASE_Y + 16, this.rig.root.position.z);
      if (this.phaseTimer <= 0) {
        // Select tactical attack based on distance
        if (distToPlayer > 22) {
          this.activeAttack = Math.random() < 0.55 ? 'cosmic_bolt' : 'dive_sweep';
        } else {
          const roll = Math.random();
          this.activeAttack = roll < 0.38 ? 'claw_slam' : roll < 0.72 ? 'energy_shockwave' : 'dive_sweep';
        }
        this.phase = 'combat_prep';
        this.phaseTimer = this.hasEnraged ? 0.85 : 1.25;
        this.callbacks.onSound?.('charge');
        this.diveTarget.set(
          playerPos.x,
          Math.max(END_BASE_Y + 5.5, playerPos.y + 2.5),
          playerPos.z
        );
      }
    } else if (this.phase === 'combat_prep') {
      this.animState = 'attack_prep';
      this.targetPos.copy(this.rig.root.position);
      if (this.phaseTimer <= 0) {
        this.phase = 'attack_execution';
        this.phaseTimer = this.activeAttack === 'dive_sweep' ? 2.6 : 1.4;
        if (this.activeAttack === 'cosmic_bolt') {
          this.spawnCosmicBolt(playerPos);
        } else if (this.activeAttack === 'energy_shockwave') {
          this.callbacks.onSound?.('attack');
          this.callbacks.onBurstParticles?.(this.rig.root.position.clone(), '#d946ef', 32, 12);
          if (distToPlayer < 16 && this.attackCooldown <= 0) {
            this.attackCooldown = 1.5;
            const kx = (playerPos.x - this.rig.root.position.x) / Math.max(1, distToPlayer);
            const kz = (playerPos.z - this.rig.root.position.z) / Math.max(1, distToPlayer);
            this.callbacks.onDamagePlayer?.(this.hasEnraged ? 12 : 8, kx * 17, 8, kz * 17);
          }
        } else {
          this.callbacks.onSound?.('roar');
        }
      }
    } else if (this.phase === 'attack_execution') {
      this.animState = 'attack_exec';
      if (this.activeAttack === 'dive_sweep' || this.activeAttack === 'claw_slam') {
        this.targetPos.copy(this.diveTarget);
        if (this.rig.root.position.distanceTo(this.diveTarget) < 5.5) {
          this.phase = 'recovery';
          this.phaseTimer = 1.8;
        }
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'recovery';
        this.phaseTimer = this.hasEnraged ? 1.5 : 2.3;
      }
    } else if (this.phase === 'recovery') {
      this.animState = 'recovery';
      this.targetPos.set(0, END_BASE_Y + 9.2, 0);
      if (this.phaseTimer <= 0) {
        this.phase = 'patrolling';
        this.phaseTimer = this.hasEnraged ? 4.2 : 6.0;
      }
    } else if (this.phase === 'energy_weakened') {
      this.animState = 'stagger';
      this.targetPos.set(0, END_BASE_Y + 8.5, 0);
      if (this.phaseTimer <= 0) {
        this.phase = 'patrolling';
        this.phaseTimer = 4.0;
      }
    } else if (this.phase === 'enraged') {
      this.animState = 'enraged';
      this.targetPos.set(0, END_BASE_Y + 21, 0);
      if (this.phaseTimer <= 0) {
        this.phase = 'target_acquisition';
        this.phaseTimer = 0.8;
      }
    }

    // Move smoothly toward targetPos
    const speed =
      this.phase === 'attack_execution'
        ? this.hasEnraged
          ? 24
          : 19
        : this.phase === 'recovery' || this.phase === 'energy_weakened'
          ? 9
          : this.hasEnraged
            ? 17
            : 13.5;
    this.tempDir.subVectors(this.targetPos, this.rig.root.position);
    const dist = this.tempDir.length();
    if (dist > 0.25) {
      this.tempDir.divideScalar(dist);
      this.velocity.lerp(this.tempDir.multiplyScalar(speed), Math.min(1, dt * 3.0));
      this.rig.root.position.addScaledVector(this.velocity, dt);
    }

    // Rotate smoothly toward player when observing/charging, or flight velocity otherwise
    const faceTarget =
      this.phase === 'observing' ||
      this.phase === 'target_acquisition' ||
      this.phase === 'combat_prep' ||
      this.phase === 'dormant';
    if (faceTarget) {
      const targetYaw = Math.atan2(
        playerPos.x - this.rig.root.position.x,
        playerPos.z - this.rig.root.position.z
      );
      let diff = targetYaw - this.rig.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.rig.root.rotation.y += diff * Math.min(1, dt * 3.4);
      this.rig.root.rotation.z = THREE.MathUtils.clamp(-diff * 0.2, -0.25, 0.25);
    } else if (this.velocity.lengthSq() > 0.6) {
      const targetYaw = Math.atan2(this.velocity.x, this.velocity.z);
      let diff = targetYaw - this.rig.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.rig.root.rotation.y += diff * Math.min(1, dt * 4.2);
      this.rig.root.rotation.z = THREE.MathUtils.clamp(-diff * 0.42, -0.38, 0.38);
    }

    // Contact melee hit during dive sweeps & claw slams
    if (this.hasAwakened && this.attackCooldown <= 0 && this.phase !== 'energy_weakened') {
      const dPlayer = this.rig.root.position.distanceTo(playerPos);
      if (dPlayer < 6.5) {
        this.attackCooldown = 1.65;
        const kx = playerPos.x - this.rig.root.position.x;
        const kz = playerPos.z - this.rig.root.position.z;
        const kl = Math.max(0.01, Math.hypot(kx, kz));
        this.callbacks.onDamagePlayer?.(
          this.phase === 'attack_execution' ? (this.hasEnraged ? 13 : 10) : 7,
          (kx / kl) * 16,
          8.0,
          (kz / kl) * 16
        );
      }
    }

    this.applyAnimationPose(dt);
  }

  private applyAnimationPose(dt: number) {
    const t = this.time;
    const isAttackPrep = this.animState === 'attack_prep';
    const isAttackExec = this.animState === 'attack_exec';
    const isStagger = this.animState === 'stagger';
    const isEnraged = this.animState === 'enraged';
    const isGrounded = this.rig.root.position.y <= END_BASE_Y + 10.5;

    // Breathing heave
    this.rig.bodyGroup.position.y = Math.sin(t * 2.2) * (isEnraged ? 0.35 : 0.2);

    // Enormous dual-hinged cosmic wing choreography
    const flapSpeed = isEnraged ? 6.2 : isAttackExec ? 5.6 : isStagger ? 2.4 : isGrounded ? 2.8 : 4.2;
    const flapAmp = isStagger ? 0.28 : isGrounded ? 0.32 : 0.62;
    const flap = Math.sin(t * flapSpeed);
    const fold = isGrounded && !isAttackExec ? -0.35 : 0;
    this.rig.leftWing.shoulder.rotation.z = flap * flapAmp - fold;
    this.rig.rightWing.shoulder.rotation.z = -flap * flapAmp + fold;
    this.rig.leftWing.forearm.rotation.z = flap * flapAmp * 0.58 - 0.16;
    this.rig.rightWing.forearm.rotation.z = -flap * flapAmp * 0.58 + 0.16;

    if (!isGrounded && this.wingSoundTimer <= 0 && flap < -0.92 && this.hasAwakened) {
      this.wingSoundTimer = 0.85;
      this.callbacks.onSound?.('wingbeat');
    }

    // Coordinated 4-leg stride / hover tuck
    for (let i = 0; i < this.rig.legs.length; i++) {
      const leg = this.rig.legs[i];
      if (isGrounded) {
        const stride = Math.sin(t * 3.8 + (leg.isFront ? 0 : Math.PI) + (leg.side < 0 ? 0 : Math.PI));
        leg.hip.rotation.x = stride * 0.38;
        leg.shin.rotation.x = Math.max(0, -stride * 0.35);
      } else {
        leg.hip.rotation.x = (leg.isFront ? -0.45 : -0.62) + Math.sin(t * 2.1 + i) * 0.08;
        leg.shin.rotation.x = 0.42;
      }
    }
    if (isGrounded && this.stepSoundTimer <= 0 && this.velocity.lengthSq() > 4) {
      this.stepSoundTimer = 0.72;
      this.callbacks.onSound?.('step');
    }

    // Independent muscular arms choreography (never mirrors leg stride!)
    for (let i = 0; i < this.rig.arms.length; i++) {
      const arm = this.rig.arms[i];
      if (isAttackPrep || isEnraged) {
        // Raise both muscular arms wide preparing to unleash cosmic shockwave or slam
        arm.shoulder.rotation.x = THREE.MathUtils.lerp(arm.shoulder.rotation.x, -1.35, Math.min(1, dt * 6));
        arm.shoulder.rotation.z = THREE.MathUtils.lerp(arm.shoulder.rotation.z, arm.side * 0.52, Math.min(1, dt * 6));
        arm.elbow.rotation.x = -0.35;
      } else if (isAttackExec) {
        arm.shoulder.rotation.x = THREE.MathUtils.lerp(arm.shoulder.rotation.x, -0.45, Math.min(1, dt * 10));
        arm.shoulder.rotation.z = THREE.MathUtils.lerp(arm.shoulder.rotation.z, arm.side * -0.18, Math.min(1, dt * 10));
        arm.elbow.rotation.x = -0.15;
      } else if (isStagger) {
        arm.shoulder.rotation.x = 0.28 + Math.sin(t * 6) * 0.12;
        arm.shoulder.rotation.z = arm.side * 0.22;
      } else {
        const sway = Math.sin(t * 1.9 + arm.side * 1.1);
        arm.shoulder.rotation.x = THREE.MathUtils.lerp(arm.shoulder.rotation.x, -0.25 + sway * 0.16, Math.min(1, dt * 5));
        arm.shoulder.rotation.z = THREE.MathUtils.lerp(arm.shoulder.rotation.z, arm.side * 0.24, Math.min(1, dt * 5));
        arm.elbow.rotation.x = -0.52 + Math.cos(t * 2.2) * 0.12;
      }
    }

    // Neck & armored head posture
    const jawOpen = isAttackPrep || isEnraged ? 0.45 : isAttackExec ? 0.55 : 0.08 + Math.max(0, Math.sin(t * 2.2)) * 0.16;
    this.rig.jawGroup.rotation.x = THREE.MathUtils.lerp(this.rig.jawGroup.rotation.x, jawOpen, Math.min(1, dt * 8));
    for (let i = 0; i < this.rig.neckSegments.length; i++) {
      this.rig.neckSegments[i].rotation.x =
        (isStagger ? 0.16 : isAttackPrep ? -0.14 : -0.04) + Math.sin(t * 2.4 - i * 0.45) * 0.07;
    }

    // Sweeping heavy 9-segment tail balance
    for (let i = 0; i < this.rig.tailSegments.length; i++) {
      this.rig.tailSegments[i].rotation.y = Math.sin(t * 2.8 - i * 0.48) * (isEnraged ? 0.16 : 0.11);
      this.rig.tailSegments[i].rotation.x = Math.cos(t * 2.2 - i * 0.35) * 0.04;
    }
  }

  public dispose() {
    this.scene.remove(this.rig.root);
    for (const d of this.rig.disposables) d.dispose();
    this.textures.dispose();
    for (const s of this.spheres) {
      this.scene.remove(s.group);
      this.scene.remove(s.streamBeam);
    }
    for (const d of this.sphereDisposables) d.dispose();
    this.streamGeo.dispose();
    this.streamMat.dispose();
    for (const b of this.bolts) this.scene.remove(b.mesh);
    this.bolts.length = 0;
    this.boltGeo.dispose();
    this.boltMat.dispose();
  }
}

/* -------------------------------------------------------------------------- */
/* Flying Eye of Ender 3D Projectile Manager                                  */
/* -------------------------------------------------------------------------- */

interface FlyingEye {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  age: number;
  maxFlight: number;
  hoverTime: number;
  state: 'flying' | 'hovering' | 'dropped';
  willBreak: boolean;
  trailAcc: number;
}

export class EyeOfEnderManager {
  private readonly scene: THREE.Scene;
  private readonly eyes: FlyingEye[] = [];
  private readonly outerGeo: THREE.SphereGeometry;
  private readonly coreGeo: THREE.BoxGeometry;
  private readonly outerMat: THREE.MeshBasicMaterial;
  private readonly coreMat: THREE.MeshBasicMaterial;
  private readonly haloGeo: THREE.RingGeometry;
  private readonly haloMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.outerGeo = new THREE.SphereGeometry(0.24, 10, 8);
    this.coreGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    this.haloGeo = new THREE.RingGeometry(0.26, 0.36, 12);
    this.outerMat = new THREE.MeshBasicMaterial({
      color: 0x14b8a6,
      transparent: true,
      opacity: 0.92,
    });
    this.coreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }

  private createEyeMesh(): THREE.Group {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(this.outerGeo, this.outerMat);
    const core = new THREE.Mesh(this.coreGeo, this.coreMat);
    const halo = new THREE.Mesh(this.haloGeo, this.haloMat);
    g.add(outer, core, halo);
    return g;
  }

  public launchTowardStronghold(
    seed: number,
    origin: THREE.Vector3,
    onTrail?: (pos: THREE.Vector3, color: string) => void
  ): { dir: THREE.Vector3; dist: number; willBreak: boolean } {
    const info = computeEyeOfEnderDirection(seed, origin.x, origin.y, origin.z);
    const dir = new THREE.Vector3(info.dirX, info.dirY, info.dirZ);
    const willBreak = Math.random() < 0.2;
    this.spawnFromDirection(origin, dir, willBreak);
    onTrail?.(origin.clone(), '#2dd4bf');
    return { dir, dist: info.horizontalDist, willBreak };
  }

  public spawnFromDirection(origin: THREE.Vector3, dir: THREE.Vector3, willBreak = false) {
    const mesh = this.createEyeMesh();
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.eyes.push({
      mesh,
      pos: origin.clone(),
      dir: dir.clone().normalize(),
      age: 0,
      maxFlight: 1.55,
      hoverTime: 0.65,
      state: 'flying',
      willBreak,
      trailAcc: 0,
    });
  }

  public update(
    dt: number,
    camQuat: THREE.Quaternion,
    onParticle?: (pos: THREE.Vector3, color: string, count: number, speed?: number) => void,
    onShatter?: (pos: THREE.Vector3) => void
  ) {
    for (let i = this.eyes.length - 1; i >= 0; i--) {
      const e = this.eyes[i];
      e.age += dt;
      e.trailAcc += dt;

      if (e.state === 'flying') {
        const speed = 13.5 * (1 - (e.age / e.maxFlight) * 0.45);
        e.pos.addScaledVector(e.dir, speed * dt);
        e.pos.y += Math.sin(e.age * 3.5) * dt * 1.1;
        if (e.trailAcc >= 0.045) {
          e.trailAcc = 0;
          onParticle?.(e.pos.clone(), Math.random() < 0.5 ? '#2dd4bf' : '#c084fc', 1, 1.2);
        }
        if (e.age >= e.maxFlight) {
          e.state = 'hovering';
          e.age = 0;
        }
      } else if (e.state === 'hovering') {
        e.pos.y += Math.sin(e.age * 9) * dt * 0.45;
        if (e.age >= e.hoverTime) {
          if (e.willBreak) {
            onParticle?.(e.pos.clone(), '#2dd4bf', 18, 5.5);
            onParticle?.(e.pos.clone(), '#a855f7', 12, 4.5);
            onShatter?.(e.pos.clone());
            this.scene.remove(e.mesh);
            this.eyes.splice(i, 1);
            continue;
          } else {
            e.state = 'dropped';
            e.age = 0;
          }
        }
      } else if (e.state === 'dropped') {
        e.pos.y += Math.sin(e.age * 4) * dt * 0.35;
        if (e.age > 35) {
          this.scene.remove(e.mesh);
          this.eyes.splice(i, 1);
          continue;
        }
      }

      e.mesh.position.copy(e.pos);
      e.mesh.children[1].rotation.y += dt * 5;
      e.mesh.children[1].rotation.x += dt * 3;
      e.mesh.children[2].quaternion.copy(camQuat);
    }
  }

  public collectDroppedNear(playerPos: THREE.Vector3, radius = 2.6): number {
    let picked = 0;
    for (let i = this.eyes.length - 1; i >= 0; i--) {
      const e = this.eyes[i];
      if (e.state !== 'dropped') continue;
      if (e.pos.distanceTo(playerPos) <= radius) {
        this.scene.remove(e.mesh);
        this.eyes.splice(i, 1);
        picked++;
      }
    }
    return picked;
  }

  public clear() {
    for (const e of this.eyes) this.scene.remove(e.mesh);
    this.eyes.length = 0;
  }

  public dispose() {
    this.clear();
    this.outerGeo.dispose();
    this.coreGeo.dispose();
    this.haloGeo.dispose();
    this.outerMat.dispose();
    this.coreMat.dispose();
    this.haloMat.dispose();
  }
}

/* -------------------------------------------------------------------------- */
/* Embedded 3D Eye of Ender visuals atop filled Stronghold Portal Frames      */
/* -------------------------------------------------------------------------- */

const FACING_YAW: Record<EndFrameFacing, number> = {
  south: 0,
  north: Math.PI,
  east: Math.PI / 2,
  west: -Math.PI / 2,
};

export class EndPortalFrameVisuals {
  private readonly scene: THREE.Scene;
  private readonly eyeGeo: THREE.BoxGeometry;
  private readonly rimGeo: THREE.BoxGeometry;
  private readonly eyeMat: THREE.MeshBasicMaterial;
  private readonly rimMat: THREE.MeshStandardMaterial;
  private readonly meshes = new Map<string, THREE.Group>();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.eyeGeo = new THREE.BoxGeometry(0.46, 0.22, 0.46);
    this.rimGeo = new THREE.BoxGeometry(0.56, 0.08, 0.56);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0x14b8a6 });
    this.rimMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.2,
    });
  }

  public sync(
    active: boolean,
    frameMap: Map<string, EndPortalFrameMeta>,
    getBlock?: (x: number, y: number, z: number) => BlockType
  ) {
    if (!active) {
      this.clear();
      return;
    }

    const wanted = new Set<string>();
    for (const [key, meta] of frameMap.entries()) {
      if (!meta.hasEye) continue;
      const parts = key.split(',').map(Number);
      if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) continue;
      const [wx, wy, wz] = parts;
      if (getBlock && getBlock(wx, wy, wz) !== BlockType.END_PORTAL_FRAME) continue;
      wanted.add(key);

      if (!this.meshes.has(key)) {
        const g = new THREE.Group();
        const eye = new THREE.Mesh(this.eyeGeo, this.eyeMat);
        eye.position.y = 0.07;
        const rim = new THREE.Mesh(this.rimGeo, this.rimMat);
        g.add(rim, eye);
        g.position.set(wx + 0.5, wy + 0.85, wz + 0.5);
        g.rotation.y = FACING_YAW[meta.facing] ?? 0;
        this.scene.add(g);
        this.meshes.set(key, g);
      }
    }

    for (const [key, g] of this.meshes.entries()) {
      if (!wanted.has(key)) {
        this.scene.remove(g);
        this.meshes.delete(key);
      }
    }
  }

  public clear() {
    for (const g of this.meshes.values()) this.scene.remove(g);
    this.meshes.clear();
  }

  public dispose() {
    this.clear();
    this.eyeGeo.dispose();
    this.rimGeo.dispose();
    this.eyeMat.dispose();
    this.rimMat.dispose();
  }
}
