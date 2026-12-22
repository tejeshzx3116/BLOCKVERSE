import * as THREE from 'three';
import { EndFrameFacing, EndPortalFrameMeta, BlockType } from './types';
import { END_BASE_Y, getEndPillars, EndPillarSpec } from './endGen';
import { computeEyeOfEnderDirection } from './endPortal';

export type DragonPhase = 'orbit' | 'dive' | 'perch' | 'dying' | 'dead';

export interface EndBossSnapshot {
  active: boolean;
  name: string;
  hp: number;
  maxHp: number;
  phase: DragonPhase;
  crystalsAlive: number;
  crystalsTotal: number;
  defeated: boolean;
}

export interface EndBossCallbacks {
  onDamagePlayer?: (amount: number, knockX: number, knockY: number, knockZ: number) => void;
  onCrystalDestroyed?: (index: number, pos: THREE.Vector3) => void;
  onDragonHit?: (hp: number, maxHp: number, pos: THREE.Vector3) => void;
  onDefeated?: (pos: THREE.Vector3) => void;
  onBurstParticles?: (pos: THREE.Vector3, color: string, count: number, speed?: number) => void;
  onSound?: (kind: 'roar' | 'hit' | 'crystal_break' | 'death_start' | 'death_boom') => void;
}

export const DRAGON_MAX_HP = 200;

function createDragonMesh(): {
  root: THREE.Group;
  headGroup: THREE.Group;
  jaw: THREE.Mesh;
  neckSegments: THREE.Group[];
  leftWingInner: THREE.Group;
  leftWingOuter: THREE.Group;
  rightWingInner: THREE.Group;
  rightWingOuter: THREE.Group;
  tailSegments: THREE.Group[];
  flashMats: THREE.MeshStandardMaterial[];
  deathBeams: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
} {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x16111f,
    roughness: 0.72,
    metalness: 0.14,
  });
  const spineMat = new THREE.MeshStandardMaterial({
    color: 0x4c3575,
    roughness: 0.62,
    metalness: 0.18,
  });
  const wingFrameMat = new THREE.MeshStandardMaterial({
    color: 0x261a38,
    roughness: 0.65,
    metalness: 0.15,
  });
  const membraneMat = new THREE.MeshStandardMaterial({
    color: 0x2b1542,
    emissive: 0x1f0a35,
    emissiveIntensity: 0.35,
    roughness: 0.55,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf0abfc });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.5,
    metalness: 0.25,
  });

  disposables.push(bodyMat, spineMat, wingFrameMat, membraneMat, eyeMat, hornMat);
  const flashMats = [bodyMat, spineMat, wingFrameMat, membraneMat];

  const box = (w: number, h: number, d: number, mat: THREE.Material) => {
    const g = new THREE.BoxGeometry(w, h, d);
    disposables.push(g);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    return m;
  };

  // Torso (faces +Z forward)
  const torso = box(2.4, 2.0, 5.2, bodyMat);
  root.add(torso);

  // Cute stylized chunky spine ribs
  for (let i = 0; i < 4; i++) {
    const ridge = box(0.6, 0.75, 0.85, spineMat);
    ridge.position.set(0, 1.3, 1.7 - i * 1.15);
    root.add(ridge);
  }

  // Belly under-plates
  const belly = box(1.8, 0.35, 4.4, spineMat);
  belly.position.set(0, -1.05, 0);
  root.add(belly);

  // 4 tucked claws
  const legPositions: Array<[number, number]> = [
    [-1.15, 1.4],
    [1.15, 1.4],
    [-1.15, -1.6],
    [1.15, -1.6],
  ];
  for (const [lx, lz] of legPositions) {
    const leg = box(0.62, 1.5, 0.75, bodyMat);
    leg.position.set(lx, -1.15, lz);
    leg.rotation.x = lz > 0 ? -0.55 : -0.75;
    root.add(leg);
    const foot = box(0.7, 0.35, 0.9, hornMat);
    foot.position.set(lx, -1.85, lz - 0.35);
    root.add(foot);
  }

  // Articulated 5-segment neck
  const neckSegments: THREE.Group[] = [];
  let neckParent: THREE.Object3D = root;
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 0.25 : 0.06, i === 0 ? 2.6 : 0.88);
    const block = box(0.95, 0.92, 0.96, bodyMat);
    seg.add(block);
    const fin = box(0.28, 0.55, 0.45, spineMat);
    fin.position.set(0, 0.65, 0);
    seg.add(fin);
    neckParent.add(seg);
    neckSegments.push(seg);
    neckParent = seg;
  }

  // Head group attached to last neck segment
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.15, 0.95);
  neckParent.add(headGroup);

  const cranium = box(1.85, 1.5, 1.9, bodyMat);
  headGroup.add(cranium);

  const snout = box(1.25, 0.7, 1.65, bodyMat);
  snout.position.set(0, 0.08, 1.55);
  headGroup.add(snout);

  const jaw = box(1.18, 0.38, 1.55, wingFrameMat);
  jaw.position.set(0, -0.45, 1.48);
  headGroup.add(jaw);

  // Nostril spikes
  for (const sx of [-0.36, 0.36]) {
    const nostril = box(0.22, 0.22, 0.28, spineMat);
    nostril.position.set(sx, 0.48, 2.08);
    headGroup.add(nostril);
  }

  // Glowing magenta eyes
  for (const sx of [-0.62, 0.62]) {
    const eye = box(0.45, 0.26, 0.18, eyeMat);
    eye.position.set(sx, 0.22, 0.94);
    headGroup.add(eye);
  }

  // Twin curved-back horns
  for (const sx of [-0.65, 0.65]) {
    const horn = box(0.32, 0.85, 0.42, hornMat);
    horn.position.set(sx, 1.0, -0.45);
    horn.rotation.x = -0.45;
    headGroup.add(horn);
  }

  // Sweeping 8-segment tail
  const tailSegments: THREE.Group[] = [];
  let tailParent: THREE.Object3D = root;
  for (let i = 0; i < 8; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 0.15 : 0, i === 0 ? -2.6 : -1.0);
    const scale = 1 - i * 0.07;
    const block = box(1.0 * scale, 0.9 * scale, 1.05, bodyMat);
    seg.add(block);
    if (i % 2 === 0) {
      const fin = box(0.28, 0.55 * scale, 0.5, spineMat);
      fin.position.set(0, 0.62 * scale, 0);
      seg.add(fin);
    }
    tailParent.add(seg);
    tailSegments.push(seg);
    tailParent = seg;
  }

  // Huge dual-hinged stylized blocky wings
  const buildWing = (side: -1 | 1) => {
    const inner = new THREE.Group();
    inner.position.set(side * 1.15, 0.68, 0.65);
    root.add(inner);

    const arm = box(4.6, 0.5, 0.55, wingFrameMat);
    arm.position.set(side * 2.3, 0, 0);
    inner.add(arm);

    const innerMem = box(4.4, 0.12, 3.3, membraneMat);
    innerMem.position.set(side * 2.2, -0.04, -1.7);
    inner.add(innerMem);

    const outer = new THREE.Group();
    outer.position.set(side * 4.55, 0, 0);
    inner.add(outer);

    const spar = box(4.8, 0.36, 0.42, wingFrameMat);
    spar.position.set(side * 2.4, 0, -0.2);
    spar.rotation.y = side * 0.08;
    outer.add(spar);

    const outerMem = box(4.6, 0.1, 3.6, membraneMat);
    outerMem.position.set(side * 2.25, -0.03, -1.9);
    outer.add(outerMem);

    return { inner, outer };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);

  // Additive ascending death rays (hidden until dying phase)
  const deathBeams = new THREE.Group();
  deathBeams.visible = false;
  const beamGeo = new THREE.ConeGeometry(1.15, 16, 4, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xe879f9,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(beamGeo, beamMat);
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(beamGeo, beamMat);
    b.position.set(0, 0, 0);
    b.rotation.set(
      (i * 1.3) % Math.PI,
      (i * 2.1) % (Math.PI * 2),
      (i * 0.7) % Math.PI
    );
    b.translateY(8);
    deathBeams.add(b);
  }
  root.add(deathBeams);

  return {
    root,
    headGroup,
    jaw,
    neckSegments,
    leftWingInner: leftWing.inner,
    leftWingOuter: leftWing.outer,
    rightWingInner: rightWing.inner,
    rightWingOuter: rightWing.outer,
    tailSegments,
    flashMats,
    deathBeams,
    disposables,
  };
}

interface CrystalEntity {
  spec: EndPillarSpec;
  group: THREE.Group;
  core: THREE.Mesh;
  outerFrame: THREE.Mesh;
  innerFrame: THREE.Mesh;
  basePos: THREE.Vector3;
  alive: boolean;
}

export class EndBossManager {
  private readonly scene: THREE.Scene;
  private readonly callbacks: EndBossCallbacks;
  private readonly dragon: ReturnType<typeof createDragonMesh>;
  private readonly crystals: CrystalEntity[] = [];
  private readonly crystalDisposables: Array<{ dispose: () => void }> = [];

  private healBeam: THREE.Mesh;
  private healBeamGeo: THREE.CylinderGeometry;
  private healBeamMat: THREE.MeshBasicMaterial;

  public hp = DRAGON_MAX_HP;
  public readonly maxHp = DRAGON_MAX_HP;
  public phase: DragonPhase = 'orbit';
  public defeated = false;

  private orbitAngle = 0;
  private phaseTimer = 11;
  private deathTimer = 0;
  private deathBoomTick = 0;
  private hurtFlash = 0;
  private attackCooldown = 0;
  private time = 0;
  private targetPos = new THREE.Vector3(0, END_BASE_Y + 20, 0);
  private diveTarget = new THREE.Vector3();
  private velocity = new THREE.Vector3();
  private tempA = new THREE.Vector3();
  private tempB = new THREE.Vector3();
  private tempDir = new THREE.Vector3();
  private tempUp = new THREE.Vector3(0, 1, 0);
  private tempQuat = new THREE.Quaternion();
  private raycasterTmp = new THREE.Vector3();

  private remoteControlled = false;
  private remoteTargetPos = new THREE.Vector3(0, END_BASE_Y + 22, 0);
  private remoteYaw = 0;

  constructor(
    scene: THREE.Scene,
    destroyedCrystals: number[],
    alreadyDefeated: boolean,
    callbacks: EndBossCallbacks = {}
  ) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.defeated = alreadyDefeated;
    this.phase = alreadyDefeated ? 'dead' : 'orbit';
    this.hp = alreadyDefeated ? 0 : DRAGON_MAX_HP;

    this.dragon = createDragonMesh();
    this.dragon.root.position.set(0, END_BASE_Y + 24, -22);
    this.dragon.root.visible = !alreadyDefeated;
    this.scene.add(this.dragon.root);

    // Healing beam connecting nearest End Crystal to dragon
    this.healBeamGeo = new THREE.CylinderGeometry(0.18, 0.28, 1, 6, 1, true);
    this.healBeamMat = new THREE.MeshBasicMaterial({
      color: 0xf0abfc,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.healBeam = new THREE.Mesh(this.healBeamGeo, this.healBeamMat);
    this.healBeam.visible = false;
    this.scene.add(this.healBeam);

    this.buildCrystals(new Set(destroyedCrystals));
  }

  private buildCrystals(destroyedSet: Set<number>) {
    const coreGeo = new THREE.OctahedronGeometry(0.85, 0);
    const frameGeo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
    const frameEdges = new THREE.EdgesGeometry(frameGeo);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.92,
    });
    const innerEdgeMat = new THREE.LineBasicMaterial({ color: 0xfef08a });
    const outerEdgeMat = new THREE.LineBasicMaterial({ color: 0xc084fc });
    this.crystalDisposables.push(coreGeo, frameGeo, frameEdges, coreMat, innerEdgeMat, outerEdgeMat);

    for (const spec of getEndPillars()) {
      const alive = !this.defeated && !destroyedSet.has(spec.index);
      const group = new THREE.Group();
      const basePos = new THREE.Vector3(spec.x + 0.5, spec.topY + 2.85, spec.z + 0.5);
      group.position.copy(basePos);
      group.visible = alive;

      const core = new THREE.Mesh(coreGeo, coreMat);
      group.add(core);
      const innerFrame = new THREE.LineSegments(frameEdges, innerEdgeMat) as unknown as THREE.Mesh;
      innerFrame.scale.setScalar(0.92);
      group.add(innerFrame);
      const outerFrame = new THREE.LineSegments(frameEdges, outerEdgeMat) as unknown as THREE.Mesh;
      outerFrame.scale.setScalar(1.18);
      group.add(outerFrame);

      this.scene.add(group);
      this.crystals.push({ spec, group, core, outerFrame, innerFrame, basePos, alive });
    }
  }

  public getDestroyedCrystalIndices(): number[] {
    return this.crystals.filter((c) => !c.alive).map((c) => c.spec.index);
  }

  public getDragonPosition(): THREE.Vector3 {
    return this.dragon.root.position;
  }

  public getSnapshot(): EndBossSnapshot {
    return {
      active: !this.defeated,
      name: 'Ender Dragon',
      hp: Math.max(0, Math.ceil(this.hp)),
      maxHp: this.maxHp,
      phase: this.phase,
      crystalsAlive: this.crystals.filter((c) => c.alive).length,
      crystalsTotal: this.crystals.length,
      defeated: this.defeated,
    };
  }

  public markCrystalDestroyed(index: number, silent = false) {
    const c = this.crystals.find((x) => x.spec.index === index);
    if (!c || !c.alive) return;
    c.alive = false;
    c.group.visible = false;
    if (!silent) {
      this.callbacks.onBurstParticles?.(c.basePos.clone(), '#f0abfc', 26, 9);
      this.callbacks.onBurstParticles?.(c.basePos.clone(), '#fde047', 12, 6);
      this.callbacks.onSound?.('crystal_break');
    }
  }

  public applyServerState(state: {
    hp?: number;
    phase?: DragonPhase;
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
      this.phase = state.phase;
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
      this.dragon.root.visible = false;
      this.healBeam.visible = false;
      for (const c of this.crystals) {
        c.alive = false;
        c.group.visible = false;
      }
    }
  }

  public tryDestroyCrystal(origin: THREE.Vector3, dir: THREE.Vector3, maxRange: number): boolean {
    if (this.defeated) return false;
    let best: CrystalEntity | null = null;
    let bestDist = maxRange;

    for (const c of this.crystals) {
      if (!c.alive) continue;
      this.tempA.subVectors(c.group.position, origin);
      const proj = this.tempA.dot(dir);
      if (proj < 0 || proj > bestDist) continue;
      this.raycasterTmp.copy(origin).addScaledVector(dir, proj);
      const perp = this.raycasterTmp.distanceTo(c.group.position);
      if (perp <= 2.35) {
        best = c;
        bestDist = proj;
      }
    }

    if (!best) return false;
    const wasHealing =
      this.healBeam.visible &&
      best.group.position.distanceTo(this.dragon.root.position) < 42;
    this.markCrystalDestroyed(best.spec.index, false);
    this.callbacks.onCrystalDestroyed?.(best.spec.index, best.basePos.clone());
    if (wasHealing) {
      this.damageDragon(12, true);
    }
    return true;
  }

  public checkCrystalHitByPoint(point: THREE.Vector3, radius = 2.1): boolean {
    if (this.defeated) return false;
    for (const c of this.crystals) {
      if (!c.alive) continue;
      if (c.group.position.distanceTo(point) <= radius) {
        this.markCrystalDestroyed(c.spec.index, false);
        this.callbacks.onCrystalDestroyed?.(c.spec.index, c.basePos.clone());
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

    const headWorld = new THREE.Vector3();
    this.dragon.headGroup.getWorldPosition(headWorld);
    const bodyWorld = this.dragon.root.position;

    // Generous hitbox checking both head and torso for snappy Survival combat feel
    const hitPoints: Array<{ p: THREE.Vector3; r: number; mult: number }> = [
      { p: headWorld, r: 2.8, mult: 1.5 },
      { p: bodyWorld, r: 3.9, mult: 1.0 },
    ];
    let hitMult = 0;
    for (const hp of hitPoints) {
      this.tempA.subVectors(hp.p, origin);
      const proj = this.tempA.dot(dir);
      if (proj < -0.5 || proj > maxRange) continue;
      this.raycasterTmp.copy(origin).addScaledVector(dir, proj);
      if (this.raycasterTmp.distanceTo(hp.p) <= hp.r) {
        hitMult = Math.max(hitMult, hp.mult);
      }
    }
    if (hitMult <= 0) return false;
    this.damageDragon(Math.round(damage * hitMult), false);
    return true;
  }

  public checkDragonHitByPoint(point: THREE.Vector3, radius: number, damage: number): boolean {
    if (this.defeated || this.phase === 'dying' || this.phase === 'dead') return false;
    const headWorld = new THREE.Vector3();
    this.dragon.headGroup.getWorldPosition(headWorld);
    if (headWorld.distanceTo(point) <= radius + 2.4) {
      this.damageDragon(Math.round(damage * 1.5), false);
      return true;
    }
    if (this.dragon.root.position.distanceTo(point) <= radius + 3.4) {
      this.damageDragon(Math.round(damage), false);
      return true;
    }
    return false;
  }

  public damageDragon(amount: number, fromCrystalInterrupt = false) {
    if (this.defeated || this.phase === 'dying' || this.phase === 'dead') return;
    this.hp = Math.max(0, this.hp - Math.max(1, amount));
    this.hurtFlash = 0.28;
    const pos = this.dragon.root.position.clone();
    this.callbacks.onBurstParticles?.(
      pos,
      fromCrystalInterrupt ? '#fde047' : '#e879f9',
      14,
      6.5
    );
    this.callbacks.onSound?.('hit');
    this.callbacks.onDragonHit?.(this.hp, this.maxHp, pos);

    if (this.hp <= 0) {
      this.phase = 'dying';
      this.deathTimer = 3.2;
      this.deathBoomTick = 0;
      this.healBeam.visible = false;
      this.dragon.deathBeams.visible = true;
      this.callbacks.onSound?.('death_start');
    }
  }

  public update(dt: number, playerPos: THREE.Vector3, isAuthority = true) {
    this.time += dt;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);

    // Animate End Crystals continuously
    for (let i = 0; i < this.crystals.length; i++) {
      const c = this.crystals[i];
      if (!c.alive) continue;
      c.group.position.y = c.basePos.y + Math.sin(this.time * 2.2 + i * 0.9) * 0.42;
      c.core.rotation.y += dt * 1.4;
      c.core.rotation.x += dt * 0.8;
      c.innerFrame.rotation.y -= dt * 1.9;
      c.innerFrame.rotation.z += dt * 1.1;
      c.outerFrame.rotation.y += dt * 0.95;
      c.outerFrame.rotation.x -= dt * 0.7;
    }

    if (this.defeated || this.phase === 'dead') {
      this.healBeam.visible = false;
      this.dragon.root.visible = false;
      return;
    }

    // Hurt emissive flash feedback
    if (this.hurtFlash > 0) {
      this.hurtFlash = Math.max(0, this.hurtFlash - dt);
      const em = this.hurtFlash > 0 ? 0xef4444 : 0x000000;
      for (const m of this.dragon.flashMats) {
        m.emissive.setHex(em);
        m.emissiveIntensity = this.hurtFlash > 0 ? 0.85 : m === this.dragon.flashMats[3] ? 0.35 : 0;
      }
    }

    // Dying burst cinematic
    if (this.phase === 'dying') {
      this.deathTimer -= dt;
      this.deathBoomTick -= dt;
      this.dragon.root.position.y += dt * 3.8;
      this.dragon.root.rotation.y += dt * 1.9;
      this.dragon.deathBeams.rotation.y += dt * 2.5;
      if (this.deathBoomTick <= 0) {
        this.deathBoomTick = 0.34;
        this.callbacks.onBurstParticles?.(this.dragon.root.position.clone(), '#e879f9', 18, 9);
        this.callbacks.onSound?.('death_boom');
      }
      if (this.deathTimer <= 0) {
        const finalPos = this.dragon.root.position.clone();
        this.defeated = true;
        this.phase = 'dead';
        this.dragon.root.visible = false;
        this.dragon.deathBeams.visible = false;
        this.healBeam.visible = false;
        this.callbacks.onBurstParticles?.(finalPos, '#f8fafc', 45, 13);
        this.callbacks.onBurstParticles?.(finalPos, '#a855f7', 40, 12);
        this.callbacks.onDefeated?.(finalPos);
      }
      return;
    }

    // Animate flapping wings, undulating neck & sweeping tail
    const flapSpeed = this.phase === 'perch' ? 3.2 : 5.4;
    const flapAmp = this.phase === 'perch' ? 0.42 : 0.68;
    const flap = Math.sin(this.time * flapSpeed);
    this.dragon.leftWingInner.rotation.z = flap * flapAmp;
    this.dragon.rightWingInner.rotation.z = -flap * flapAmp;
    this.dragon.leftWingOuter.rotation.z = flap * flapAmp * 0.65 - 0.14;
    this.dragon.rightWingOuter.rotation.z = -flap * flapAmp * 0.65 + 0.14;
    this.dragon.jaw.rotation.x = 0.14 + Math.max(0, Math.sin(this.time * 2.5)) * 0.24;

    for (let i = 0; i < this.dragon.neckSegments.length; i++) {
      this.dragon.neckSegments[i].rotation.x = Math.sin(this.time * 3.1 - i * 0.45) * 0.08 - 0.05;
    }
    for (let i = 0; i < this.dragon.tailSegments.length; i++) {
      this.dragon.tailSegments[i].rotation.y = Math.sin(this.time * 3.6 - i * 0.52) * 0.11;
      this.dragon.tailSegments[i].rotation.x = Math.cos(this.time * 2.8 - i * 0.38) * 0.05;
    }

    // Update healing beam to nearest alive End Crystal
    let nearestCrystal: CrystalEntity | null = null;
    let nearestDist = 42;
    for (const c of this.crystals) {
      if (!c.alive) continue;
      const d = c.group.position.distanceTo(this.dragon.root.position);
      if (d < nearestDist) {
        nearestDist = d;
        nearestCrystal = c;
      }
    }
    if (nearestCrystal) {
      this.healBeam.visible = true;
      this.tempA.copy(nearestCrystal.group.position);
      this.tempB.copy(this.dragon.root.position);
      const mid = this.tempA.clone().lerp(this.tempB, 0.5);
      const len = this.tempA.distanceTo(this.tempB);
      this.healBeam.position.copy(mid);
      this.healBeam.scale.set(1, len, 1);
      this.tempDir.subVectors(this.tempB, this.tempA).normalize();
      this.tempQuat.setFromUnitVectors(this.tempUp, this.tempDir);
      this.healBeam.quaternion.copy(this.tempQuat);
      this.healBeamMat.opacity = 0.58 + Math.sin(this.time * 18) * 0.2;
      if (isAuthority && this.hp < this.maxHp) {
        this.hp = Math.min(this.maxHp, this.hp + dt * 3.2);
      }
    } else {
      this.healBeam.visible = false;
    }

    // Remote client smooth interpolation
    if (!isAuthority && this.remoteControlled) {
      this.dragon.root.position.lerp(this.remoteTargetPos, Math.min(1, dt * 8));
      this.dragon.root.rotation.y = this.remoteYaw;
      return;
    }

    // AI flight state machine
    this.phaseTimer -= dt;
    if (this.phase === 'orbit') {
      this.orbitAngle += dt * 0.42;
      const r = 24 + Math.sin(this.time * 0.5) * 6;
      this.targetPos.set(
        Math.cos(this.orbitAngle) * r,
        END_BASE_Y + 19 + Math.sin(this.time * 0.9) * 5,
        Math.sin(this.orbitAngle) * r
      );
      if (this.phaseTimer <= 0) {
        if (Math.hypot(playerPos.x, playerPos.z) < 58 && Math.random() < 0.58) {
          this.phase = 'dive';
          this.phaseTimer = 4.6;
          this.diveTarget.set(playerPos.x, Math.max(END_BASE_Y + 3.2, playerPos.y + 1.5), playerPos.z);
          this.callbacks.onSound?.('roar');
        } else {
          this.phase = 'perch';
          this.phaseTimer = 7.2;
        }
      }
    } else if (this.phase === 'dive') {
      this.targetPos.copy(this.diveTarget);
      if (this.dragon.root.position.distanceTo(this.diveTarget) < 5 || this.phaseTimer <= 0) {
        this.phase = 'orbit';
        this.phaseTimer = 8.5 + Math.random() * 4;
      }
    } else if (this.phase === 'perch') {
      this.targetPos.set(0, END_BASE_Y + 5.6, 0);
      if (this.phaseTimer <= 0) {
        this.phase = 'orbit';
        this.phaseTimer = 9 + Math.random() * 4;
        this.callbacks.onSound?.('roar');
      }
    }

    const moveSpeed = this.phase === 'dive' ? 21 : this.phase === 'perch' ? 11 : 15;
    this.tempDir.subVectors(this.targetPos, this.dragon.root.position);
    const dist = this.tempDir.length();
    if (dist > 0.2) {
      this.tempDir.divideScalar(dist);
      this.velocity.lerp(this.tempDir.multiplyScalar(moveSpeed), Math.min(1, dt * 3.0));
      this.dragon.root.position.addScaledVector(this.velocity, dt);
    }

    if (this.velocity.lengthSq() > 0.5) {
      const targetYaw = Math.atan2(this.velocity.x, this.velocity.z);
      let diff = targetYaw - this.dragon.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.dragon.root.rotation.y += diff * Math.min(1, dt * 4.5);
      this.dragon.root.rotation.z = THREE.MathUtils.clamp(-diff * 0.45, -0.4, 0.4);
    }

    // Contact knockback & damage during dives/low passes
    if (this.attackCooldown <= 0) {
      const dPlayer = this.dragon.root.position.distanceTo(playerPos);
      if (dPlayer < 4.9) {
        this.attackCooldown = 1.6;
        const kx = playerPos.x - this.dragon.root.position.x;
        const kz = playerPos.z - this.dragon.root.position.z;
        const kl = Math.max(0.01, Math.hypot(kx, kz));
        this.callbacks.onDamagePlayer?.(
          this.phase === 'dive' ? 9 : 6,
          (kx / kl) * 14,
          7.5,
          (kz / kl) * 14
        );
      }
    }
  }

  public dispose() {
    this.scene.remove(this.dragon.root);
    this.scene.remove(this.healBeam);
    for (const d of this.dragon.disposables) d.dispose();
    this.healBeamGeo.dispose();
    this.healBeamMat.dispose();
    for (const c of this.crystals) this.scene.remove(c.group);
    for (const d of this.crystalDisposables) d.dispose();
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
