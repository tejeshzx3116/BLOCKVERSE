import * as THREE from 'three';
import { getItemDef, isBlockLiquid, isBlockSolid } from './blocks';
import {
  animateMobRig,
  buildMobRig,
  disposeMobRig,
  MobAnimAction,
  MobRig,
  updateMobRigFace,
} from './mobs/mobModels';
import {
  getAdaptiveMobCap,
  getWoolBlockForSheepColor,
  MOB_PROFILES,
  MobProfile,
  MobSpeciesId,
  pickVariantForSpecies,
} from './mobs/mobRegistry';
import {
  canSpiderSpawnOnSurface,
  findDarkCaveSpiderSpawnPos,
  isCreatureHostileForCompanion,
  isSpiderHostileToPlayer,
  isSpiderSpecies,
  MIN_SPIDER_SPAWN_SPACING,
  shouldClearSpiderDaytimeAggro,
  SPIDER_RETALIATION_SECONDS,
} from './mobs/spiderRules';
import {
  buildTeleportCandidateOffsets,
  ENDERMAN_TELEPORT_COOLDOWN_MAX,
  ENDERMAN_TELEPORT_COOLDOWN_MIN,
  isEndermanTeleportSpotSafe,
  shouldEndermanTeleportOnHit,
} from './mobs/endermanRules';
import { AddonMobDef } from './addons';
import { shouldMobTargetPlayer, shouldSpawnHostileMobs } from './gameModeRules';
import { BiomeType, BlockType, GameMode, GraphicsQuality, ItemId } from './types';
import { CHUNK_HEIGHT, VoxelWorld } from './world';

// Module-level reusable vectors (zero per-frame GC pressure)
const _toPlayer = new THREE.Vector3();
const _rayToCreature = new THREE.Vector3();
const _tmpPos = new THREE.Vector3();
const _dirVec = new THREE.Vector3();

export type CreatureKind = MobSpeciesId;

export interface Creature {
  id: number;
  kind: MobSpeciesId;
  profile: MobProfile;
  name: string;
  variant: string;
  markVariant?: string;
  isBaby: boolean;
  growthTimer: number;
  hostile: boolean;
  tamed: boolean;
  sitting: boolean;
  sleeping: boolean;
  sheared: boolean;
  angryTimer: number;
  fleeTimer: number;
  loveTimer: number;
  breedCooldown: number;
  eggTimer: number;
  woolRegrowTimer: number;
  ramTimer: number;
  ramWindup: number;
  ramCharging: boolean;
  rollTimer: number;
  grazeTimer: number;
  fuseTimer: number;
  fuseHissed: boolean;
  rangedCooldown: number;
  hopTimer: number;
  riderId: number | null;
  mountId: number | null;
  targetCreatureId: number | null;
  tameProgress: number;
  hp: number;
  maxHp: number;
  radius: number;
  height: number;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  moveAngle: number;
  aiTimer: number;
  attackCooldown: number;
  soundTimer: number;
  hurtFlash: number;
  teleportFadeTimer?: number;
  pendingTeleport?: boolean;
  onGround: boolean;
  isClimbing: boolean;
  isBurning: boolean;
  burnTickTimer: number;
  animTime: number;
  action: MobAnimAction;
  rig: MobRig;
  mesh: THREE.Group; // alias to rig.root for engine compatibility
}

export interface CreatureSaveSnapshot {
  kind: MobSpeciesId;
  x: number;
  y: number;
  z: number;
  hp: number;
  variant?: string;
  markVariant?: string;
  isBaby?: boolean;
  tamed?: boolean;
  angryTimer?: number;
}

type ProjectileEffect = 'none' | 'slowness' | 'poison' | 'firebolt' | 'fireball' | 'poison_spit';

interface ArrowProjectile {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  hitRadius: number;
  damage: number;
  sourceName: string;
  effect: ProjectileEffect;
  age: number;
}

interface MobFxParticle {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface CreatureUpdateCallbacks {
  onAttackPlayer: (
    dmg: number,
    sourceName: string,
    effect?: 'hunger' | 'poison' | 'slowness' | 'wither' | 'fire'
  ) => void;
  onCreatureSound: (voice: string) => void;
  onDropItem: (item: ItemId, count: number, pos: THREE.Vector3) => void;
  onCreeperExplosion: (
    pos: THREE.Vector3,
    blastRadius: number,
    damage: number,
    sourceName: string
  ) => void;
  onToast?: (msg: string) => void;
}

export interface CreatureDamageResult {
  killed: boolean;
  drops: Array<{ item: ItemId; count: number }>;
  dropItem: ItemId;
  dropCount: number;
  xp: number;
  name: string;
  teleported?: boolean;
}

export interface CreatureInteractResult {
  handled: boolean;
  consumedItem: boolean;
  toast?: string;
  mountedHorseId?: number;
}

export interface HorseRideInput {
  forward: number;
  right: number;
  yaw: number;
  jump: boolean;
}

export class CreatureManager {
  public readonly group = new THREE.Group();
  private creatures: Creature[] = [];
  private arrows: ArrowProjectile[] = [];
  private fxParticles: MobFxParticle[] = [];
  private nextId = 1;
  private spawnCheckTimer = 0;
  private shadowsEnabled = true;
  private quality: GraphicsQuality = 'medium';
  private mountedHorseId: number | null = null;
  private addonMobs: AddonMobDef[] = [];
  private addonWalkSpeedMult = 1.0;

  private sharedArrowShaftGeo = new THREE.BoxGeometry(0.05, 0.05, 0.62);
  private sharedArrowTipGeo = new THREE.BoxGeometry(0.08, 0.08, 0.14);
  private sharedOrbGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  private sharedFireballGeo = new THREE.BoxGeometry(0.56, 0.56, 0.56);
  private sharedFxGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  private teleportCooldowns = new Map<number, number>();
  private barterCooldowns = new Map<number, number>();
  private structureSpawnTimer = 0;

  public setQuality(quality: GraphicsQuality) {
    this.quality = quality;
  }

  public setAddonMobs(mobs: AddonMobDef[]) {
    this.addonMobs = mobs;
  }

  public setAddonAnimMultipliers(walkSpeedMult: number) {
    this.addonWalkSpeedMult = Math.max(0.7, Math.min(1.6, walkSpeedMult || 1));
  }

  public getQualityCap(): { total: number; passive: number; hostile: number } {
    return getAdaptiveMobCap(this.quality);
  }

  public setShadowsEnabled(enabled: boolean) {
    this.shadowsEnabled = enabled;
    for (const c of this.creatures) {
      c.rig.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = enabled;
        }
      });
    }
  }

  public getCount(): number {
    return this.creatures.length;
  }

  public getAllCreatures(): readonly Creature[] {
    return this.creatures;
  }

  public getMountedHorse(): Creature | null {
    if (this.mountedHorseId === null) return null;
    const h = this.creatures.find((c) => c.id === this.mountedHorseId) ?? null;
    if (!h) this.mountedHorseId = null;
    return h;
  }

  public dismountHorse(): boolean {
    if (this.mountedHorseId === null) return false;
    this.mountedHorseId = null;
    return true;
  }

  public calmHostiles() {
    for (const c of this.creatures) {
      c.angryTimer = 0;
      c.attackCooldown = Math.max(c.attackCooldown, 1.5);
      c.rangedCooldown = Math.max(c.rangedCooldown, 2.0);
      c.fuseTimer = 0;
      c.fuseHissed = false;
      c.ramCharging = false;
      c.ramWindup = 0;
      c.aiTimer = 2 + Math.random() * 2;
      if (c.kind === 'wolf') {
        updateMobRigFace(c.rig, 'wolf', c.variant, 'normal');
      }
    }
    // Remove in-flight hostile projectiles when entering Creative so nothing hits the player
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      this.group.remove(a.mesh);
      a.mesh.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          ((o as THREE.Mesh).material as THREE.Material).dispose();
        }
      });
    }
    this.arrows.length = 0;
  }

  public spawnInitial(
    world: VoxelWorld,
    playerPos: THREE.Vector3,
    isNight = false,
    gameMode: GameMode = 'survival'
  ) {
    this.clear();
    if (world.dimension === 'void') return;
    const allowHostiles = shouldSpawnHostileMobs(gameMode);
    const biome = world.getBiomeAt(playerPos.x, playerPos.z);
    const cap = this.getQualityCap();

    // Guaranteed lively starter ecosystem matching the player's starting biome (no daytime surface spiders)
    const biomeStarters: Record<BiomeType, MobSpeciesId[]> = {
      Plains: ['cow', 'sheep', 'pig', 'chicken', 'horse', 'rabbit', 'cat', 'wolf'],
      Forest: ['deer', 'wolf', 'fox', 'panda', 'sheep', 'pig', 'chicken', 'cat'],
      'Dense Forest': ['deer', 'grizzly_bear', 'wolf', 'fox', 'pig', 'rabbit'],
      Desert: ['camel', 'camel', 'rabbit', 'husk', 'wolf'],
      'Snowy Plains': ['polar_bear', 'snow_owl', 'fox', 'rabbit', 'wolf'],
      'Snowy Mountains': ['goat', 'goat', 'polar_bear', 'snow_owl', 'fox', 'wolf'],
      Jungle: ['jungle_bird', 'jungle_bird', 'ocelot', 'panda', 'chicken', 'rabbit'],
      Swamp: ['swamp_frog', 'swamp_frog', 'pig', 'cat', 'slime_medium'],
      Savanna: ['zebra', 'zebra', 'horse', 'cow', 'sheep', 'chicken', 'rabbit'],
      Taiga: ['deer', 'grizzly_bear', 'wolf', 'fox', 'snow_owl', 'sheep'],
      Ocean: ['crab', 'drowned', 'jungle_bird'],
      'Deep Ocean': ['drowned', 'crab'],
      Beach: ['crab', 'crab', 'jungle_bird', 'chicken', 'cat'],
      River: ['swamp_frog', 'cow', 'chicken', 'sheep', 'drowned', 'pig'],
      Mountains: ['goat', 'goat', 'grizzly_bear', 'sheep', 'wolf', 'cow'],
      Volcano: ['cinder_hound', 'magma_cube_medium', 'wolf'],
      'Lava Fields': ['blaze', 'flarex', 'magma_cube_large', 'ashwalker', 'cinder_strider'],
      'Ashen Wastes': ['blaze', 'ghast', 'gravemaw', 'skeleton', 'ash_wraith'],
      'Ember Forest': ['varkun', 'boarox', 'gravemaw', 'ember_stalker'],
      'Obsidian Highlands': ['blaze', 'flarex', 'kratos', 'ash_wraith'],
      'Sulfur Marshes': ['meglarox', 'gravemaw', 'sulfur_hopper'],
      'Crimson Caverns': ['boarox', 'varkun', 'skeleton', 'crimson_crawler', 'endermen'],
      'Infernal Ocean': ['ashwalker', 'ashwalker', 'abyssal_ray'],
      'Frozen Inferno': ['kratos', 'skeleton', 'endermen', 'frostbound_warden'],
      'Void Expanse': [],
      'The End': ['endermen', 'endermen', 'endermen', 'endermen', 'endermen'],
    };

    const rawList = biomeStarters[biome] ?? biomeStarters.Plains;
    // Strictly exclude ALL hostile mobs (skeletons, zombies, husks, blazes, endermen, etc.) in Creative mode
    const list = allowHostiles
      ? rawList
      : rawList.filter((sp) => MOB_PROFILES[sp]?.disposition !== 'hostile');
    const count = Math.min(cap.passive, list.length);
    for (let i = 0; i < count; i++) {
      const species = list[i];
      const profile = MOB_PROFILES[species];
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 10 + Math.random() * 14;
      const sx = playerPos.x + Math.cos(angle) * dist;
      const sz = playerPos.z + Math.sin(angle) * dist;
      if (world.dimension === 'inferno' && !world.isChunkLoadedAt(sx, sz)) continue;
      const spawnY = this.findSafeSpawnY(world, sx, sz, profile);
      if (spawnY === null) continue;
      const isPolarCub = species === 'polar_bear' && Math.random() < 0.35;
      this.spawnCreatureAt(species, sx, spawnY, sz, { isBaby: isPolarCub, biome });
      // If spawning a Polar Bear adult, give it a companion Cub nearby!
      if (species === 'polar_bear' && !isPolarCub && this.creatures.length < cap.total) {
        this.spawnCreatureAt('polar_bear', sx + 1.8, spawnY, sz + 1.4, { isBaby: true, biome });
      }
    }

    // Only spawn an initial surface Spider if Survival mode, Overworld, and nighttime
    if (
      allowHostiles &&
      world.dimension === 'overworld' &&
      canSpiderSpawnOnSurface(isNight) &&
      this.creatures.length < cap.total
    ) {
      const spAngle = Math.random() * Math.PI * 2;
      const spX = playerPos.x + Math.cos(spAngle) * 20;
      const spZ = playerPos.z + Math.sin(spAngle) * 20;
      const spY = world.getSurfaceY(Math.floor(spX), Math.floor(spZ));
      if (spY > 2 && spY < CHUNK_HEIGHT - 3) {
        this.spawnCreatureAt('spider', spX, spY + 1.05, spZ, { biome });
      }
    }
  }

  public exportInfernoCreatures(): CreatureSaveSnapshot[] {
    const out: CreatureSaveSnapshot[] = [];
    for (const c of this.creatures) {
      out.push({
        kind: c.kind,
        x: c.position.x,
        y: c.position.y,
        z: c.position.z,
        hp: c.hp,
        variant: c.variant,
        markVariant: c.markVariant,
        isBaby: c.isBaby,
        tamed: c.tamed,
        angryTimer: c.angryTimer > 0 ? Math.min(20, c.angryTimer) : 0,
      });
    }
    return out;
  }

  public restoreInfernoCreatures(list: CreatureSaveSnapshot[] | undefined, world: VoxelWorld): number {
    if (!list || list.length === 0) return 0;
    let restored = 0;
    for (const snap of list) {
      if (!MOB_PROFILES[snap.kind]) continue;
      if (!world.isChunkLoadedAt(snap.x, snap.z)) continue;
      const c = this.spawnCreatureAt(snap.kind, snap.x, snap.y, snap.z, {
        variant: snap.variant,
        markVariant: snap.markVariant,
        isBaby: snap.isBaby,
        tamed: snap.tamed,
      });
      c.hp = Math.max(1, Math.min(c.maxHp, snap.hp || c.maxHp));
      c.angryTimer = snap.angryTimer ?? 0;
      restored++;
    }
    return restored;
  }

  private findSafeSpawnY(
    world: VoxelWorld,
    wx: number,
    wz: number,
    profile: MobProfile
  ): number | null {
    const ix = Math.floor(wx);
    const iz = Math.floor(wz);
    if (profile.lavaWalker) {
      for (let y = CHUNK_HEIGHT - 6; y >= 4; y--) {
        const b = world.getBlock(ix, y, iz);
        if (b === BlockType.LAVA) {
          const above = world.getBlock(ix, y + 1, iz);
          if (!isBlockSolid(above)) return y + 1.02;
          return null;
        }
        if (isBlockSolid(b)) {
          const above = world.getBlock(ix, y + 1, iz);
          const head = world.getBlock(ix, y + 2, iz);
          if (!isBlockSolid(above) && !isBlockSolid(head)) return y + 1.04;
          return null;
        }
      }
      return null;
    }
    const sy = world.getSurfaceY(ix, iz);
    if (sy <= 2 || sy >= CHUNK_HEIGHT - 4) return null;
    if (profile.flies) {
      const targetY = Math.min(CHUNK_HEIGHT - 6, sy + (profile.flyHeight ?? 4.5));
      for (let y = Math.floor(targetY); y <= Math.floor(targetY) + 2; y++) {
        if (isBlockSolid(world.getBlock(ix, y, iz))) return null;
      }
      return targetY;
    }
    const blockAtFeet = world.getBlock(ix, sy, iz);
    if (isBlockSolid(blockAtFeet) || isBlockSolid(world.getBlock(ix, sy + 1, iz))) return null;
    if (!profile.aquatic && isBlockLiquid(blockAtFeet)) return null;
    return sy + 1.05;
  }

  public spawnCreatureAt(
    kind: MobSpeciesId,
    x: number,
    y: number,
    z: number,
    opts?: {
      biome?: BiomeType;
      variant?: string;
      markVariant?: string;
      isBaby?: boolean;
      tamed?: boolean;
    }
  ): Creature {
    // True two-entity Spider Jockey pairing!
    if (kind === 'spider_jockey') {
      const spiderMount = this.spawnCreatureAt('spider', x, y, z, { biome: opts?.biome });
      const skelRider = this.spawnCreatureAt('skeleton', x, y + 0.72, z, { biome: opts?.biome });
      spiderMount.riderId = skelRider.id;
      skelRider.mountId = spiderMount.id;
      spiderMount.name = 'Spider Jockey';
      return spiderMount;
    }

    const normalizedKind: MobSpeciesId =
      kind === 'zombie' ? 'undead_zombie' : kind === 'crawler' ? 'cave_spider' : kind;
    const profile = MOB_PROFILES[normalizedKind];
    const biome = opts?.biome ?? 'Plains';
    const picked = pickVariantForSpecies(normalizedKind, biome);
    const variant = opts?.variant ?? picked.variant;
    const markVariant = opts?.markVariant ?? picked.markVariant;
    const isBaby = opts?.isBaby ?? Boolean(profile.isBabyByDefault);

    // Compute Bedrock-accurate HP (Horse 15..30, Weak Panda 10)
    let maxHp = profile.maxHp;
    if (profile.hpRange) {
      const [lo, hi] = profile.hpRange;
      maxHp = lo + Math.floor(Math.random() * (hi - lo + 1));
    }
    if (normalizedKind === 'panda' && variant === 'weak') {
      maxHp = 10;
    }

    const rig = buildMobRig(profile, variant, markVariant, isBaby);
    rig.root.position.set(x, y, z);
    rig.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = this.shadowsEnabled;
      }
    });
    this.group.add(rig.root);

    const scaleMult = isBaby ? profile.babyScale ?? 0.55 : 1.0;
    let displayName = profile.displayName;
    if (isBaby && !profile.isBabyByDefault) {
      displayName = `Baby ${profile.displayName}`;
    } else if (normalizedKind === 'goat' && variant === 'screaming') {
      displayName = 'Screaming Goat';
    } else if (normalizedKind === 'panda' && variant !== 'normal') {
      displayName = `${variant[0].toUpperCase()}${variant.slice(1)} Panda`;
    }

    const creature: Creature = {
      id: this.nextId++,
      kind: normalizedKind,
      profile,
      name: displayName,
      variant,
      markVariant,
      isBaby,
      growthTimer: isBaby && !profile.isBabyByDefault ? 180 : 0,
      hostile: profile.disposition === 'hostile',
      tamed: Boolean(opts?.tamed),
      sitting: false,
      sleeping: false,
      sheared: false,
      angryTimer: 0,
      fleeTimer: 0,
      loveTimer: 0,
      breedCooldown: 0,
      eggTimer: profile.laysEggs ? 45 + Math.random() * 50 : 0,
      woolRegrowTimer: 0,
      ramTimer: profile.ramming ? 6 + Math.random() * 10 : 0,
      ramWindup: 0,
      ramCharging: false,
      rollTimer: 0,
      grazeTimer: 0,
      fuseTimer: 0,
      fuseHissed: false,
      rangedCooldown: profile.rangedAttack ? 1.2 + Math.random() * 0.8 : 0,
      hopTimer: profile.hops ? Math.random() * (profile.hopInterval ?? 0.85) : 0,
      riderId: null,
      mountId: null,
      targetCreatureId: null,
      tameProgress: 0,
      hp: maxHp,
      maxHp,
      radius: profile.radius * scaleMult,
      height: profile.height * scaleMult,
      position: new THREE.Vector3(x, y, z),
      velocity: new THREE.Vector3(),
      yaw: Math.random() * Math.PI * 2,
      moveAngle: Math.random() * Math.PI * 2,
      aiTimer: 1 + Math.random() * 3,
      attackCooldown: 0,
      soundTimer: 4 + Math.random() * 9,
      hurtFlash: 0,
      onGround: false,
      isClimbing: false,
      isBurning: false,
      burnTickTimer: 0,
      animTime: Math.random() * 10,
      action: 'idle',
      rig,
      mesh: rig.root,
    };

    if (creature.tamed) {
      this.applyTamedVisuals(creature);
    }

    this.creatures.push(creature);
    return creature;
  }

  private applyTamedVisuals(c: Creature) {
    if (c.rig.collarMesh) c.rig.collarMesh.visible = true;
    if (c.rig.saddleMesh) c.rig.saddleMesh.visible = true;
    if (c.kind === 'wolf') {
      c.maxHp = 40; // Bedrock 1.21 Armored Paws tamed Wolf HP!
      c.hp = 40;
      c.name = 'Tamed Wolf';
    } else if (c.kind === 'cat') {
      c.name = 'Tamed Cat';
    } else if (c.kind === 'horse') {
      c.name = 'Tamed Horse';
    }
  }

  private spawnFxBurst(pos: THREE.Vector3, hex: number, count: number) {
    for (let i = 0; i < count; i++) {
      if (this.fxParticles.length >= 36) {
        const old = this.fxParticles.shift();
        if (old) {
          this.group.remove(old.mesh);
          (old.mesh.material as THREE.Material).dispose();
        }
      }
      const mat = new THREE.MeshBasicMaterial({ color: hex });
      const mesh = new THREE.Mesh(this.sharedFxGeo, mat);
      const p = pos.clone().add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 0.7,
          0.6 + Math.random() * 0.6,
          (Math.random() - 0.5) * 0.7
        )
      );
      mesh.position.copy(p);
      this.group.add(mesh);
      this.fxParticles.push({
        mesh,
        pos: p,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.6,
          1.2 + Math.random() * 0.8,
          (Math.random() - 0.5) * 0.6
        ),
        life: 0,
        maxLife: 0.9 + Math.random() * 0.5,
      });
    }
  }

  private spawnArrow(
    origin: THREE.Vector3,
    target: THREE.Vector3,
    damage: number,
    sourceName: string,
    effect: ProjectileEffect,
    customSpeed?: number
  ) {
    const arrowGroup = new THREE.Group();
    let gravity = 13.5;
    let hitRadius = 0.65;
    let speed = customSpeed ?? 17.5;
    let dyLead = 0.14;

    if (effect === 'firebolt' || effect === 'fireball' || effect === 'poison_spit') {
      const isFireball = effect === 'fireball';
      const isPoison = effect === 'poison_spit';
      const col = isPoison ? 0x84cc16 : isFireball ? 0xef4444 : 0xf97316;
      const emissiveCol = isPoison ? 0xa3e635 : isFireball ? 0xf59e0b : 0xfef08a;
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: emissiveCol,
        emissiveIntensity: 1.15,
        roughness: 0.2,
      });
      const orb = new THREE.Mesh(isFireball ? this.sharedFireballGeo : this.sharedOrbGeo, mat);
      arrowGroup.add(orb);
      gravity = isPoison ? 6.5 : 0;
      hitRadius = isFireball ? 1.15 : 0.8;
      dyLead = isPoison ? 0.08 : 0;
      speed = customSpeed ?? (isFireball ? 13.0 : isPoison ? 13.5 : 15.5);
    } else {
      const shaftMat = new THREE.MeshStandardMaterial({ color: 0x8b5e34, roughness: 0.8 });
      const tipColor =
        effect === 'poison' ? 0x4ade80 : effect === 'slowness' ? 0x7dd3fc : 0xcbd5e1;
      const tipMat = new THREE.MeshStandardMaterial({
        color: tipColor,
        emissive: effect !== 'none' ? tipColor : 0x000000,
        emissiveIntensity: effect !== 'none' ? 0.45 : 0,
        roughness: 0.4,
      });
      const shaft = new THREE.Mesh(this.sharedArrowShaftGeo, shaftMat);
      const tip = new THREE.Mesh(this.sharedArrowTipGeo, tipMat);
      tip.position.z = 0.34;
      arrowGroup.add(shaft, tip);
    }

    arrowGroup.position.copy(origin);
    this.group.add(arrowGroup);

    const dx = target.x - origin.x;
    const dz = target.z - origin.z;
    const horiz = Math.max(0.5, Math.hypot(dx, dz));
    const dy = target.y - origin.y + horiz * dyLead;
    const vel = new THREE.Vector3(dx, dy, dz).normalize().multiplyScalar(speed);
    arrowGroup.lookAt(origin.x + vel.x, origin.y + vel.y, origin.z + vel.z);

    this.arrows.push({
      mesh: arrowGroup,
      pos: origin.clone(),
      vel,
      gravity,
      hitRadius,
      damage,
      sourceName,
      effect,
      age: 0,
    });
  }

  public getInteractionHint(creature: Creature, heldItem: ItemId | null): string | null {
    const def = getItemDef(heldItem);
    if (creature.profile.barterable && heldItem === 'gold_ingot') {
      return `Give Gold Ingot to Barter (${creature.profile.displayName})`;
    }
    if (creature.kind === 'sheep' && !creature.sheared && !creature.isBaby && def?.toolCategory === 'shears') {
      return 'Shear Wool';
    }
    if (creature.profile.tameItems && !creature.tamed && heldItem !== null && creature.profile.tameItems.includes(heldItem)) {
      return `Tame ${creature.profile.displayName}`;
    }
    if (creature.tamed && (creature.kind === 'wolf' || creature.kind === 'cat') && heldItem === null) {
      return creature.sitting ? `Make ${creature.profile.displayName} Follow` : `Make ${creature.profile.displayName} Sit`;
    }
    if (
      creature.profile.breedItems &&
      !creature.isBaby &&
      creature.breedCooldown <= 0 &&
      heldItem !== null &&
      creature.profile.breedItems.includes(heldItem)
    ) {
      return `Feed / Breed ${creature.profile.displayName}`;
    }
    if (creature.kind === 'horse' && !creature.isBaby && (heldItem === null || creature.tamed)) {
      return creature.tamed ? 'Ride Horse' : 'Mount & Tame Horse';
    }
    return null;
  }

  public interactWithCreature(
    creature: Creature,
    heldItem: ItemId | null,
    callbacks: Pick<CreatureUpdateCallbacks, 'onCreatureSound' | 'onDropItem'>
  ): CreatureInteractResult {
    const def = getItemDef(heldItem);

    // 0. Quick Gold Ingot Bartering with VARKUN
    if (creature.profile.barterable && heldItem === 'gold_ingot') {
      const cd = this.barterCooldowns.get(creature.id) ?? 0;
      if (cd > 0) {
        return { handled: true, consumedItem: false, toast: `${creature.name} is inspecting the last offer...` };
      }
      this.barterCooldowns.set(creature.id, 1.5);
      creature.angryTimer = 0;
      const roll = Math.random();
      let lootItem: ItemId = 'ember_shard';
      let lootCount = 2;
      if (roll < 0.08) {
        lootItem = 'crimson_crystal_shard';
        lootCount = 1;
      } else if (roll < 0.24) {
        lootItem = 'inferno_quartz';
        lootCount = 2 + Math.floor(Math.random() * 2);
      } else if (roll < 0.42) {
        lootItem = 'obsidian_shard';
        lootCount = 1 + Math.floor(Math.random() * 2);
      } else if (roll < 0.58) {
        lootItem = 'magma_cream';
        lootCount = 1 + Math.floor(Math.random() * 2);
      } else if (roll < 0.74) {
        lootItem = 'sulfur_dust';
        lootCount = 2 + Math.floor(Math.random() * 3);
      } else if (roll < 0.88) {
        lootItem = 'rime_shard';
        lootCount = 1 + Math.floor(Math.random() * 2);
      } else {
        lootItem = 'ember_shard';
        lootCount = 2 + Math.floor(Math.random() * 2);
      }
      callbacks.onDropItem(lootItem, lootCount, creature.position.clone().add(new THREE.Vector3(0, 1.0, 0)));
      this.spawnFxBurst(creature.position, 0xfbbf24, 8);
      callbacks.onCreatureSound('tame');
      const label = getItemDef(lootItem)?.name ?? lootItem;
      return {
        handled: true,
        consumedItem: true,
        toast: `${creature.name} traded ${lootCount}x ${label}!`,
      };
    }

    // 1. Shear Sheep
    if (creature.kind === 'sheep' && !creature.sheared && !creature.isBaby && def?.toolCategory === 'shears') {
      creature.sheared = true;
      creature.woolRegrowTimer = 32 + Math.random() * 20;
      if (creature.rig.woolMesh) creature.rig.woolMesh.visible = false;
      updateMobRigFace(creature.rig, 'sheep', creature.variant, 'sheared');
      const woolItem = getWoolBlockForSheepColor(creature.variant);
      const dropCount = 1 + Math.floor(Math.random() * 3);
      callbacks.onDropItem(woolItem, dropCount, creature.position.clone().add(new THREE.Vector3(0, 0.8, 0)));
      callbacks.onCreatureSound('shear');
      return { handled: true, consumedItem: false, toast: `Sheared ${dropCount}x Wool` };
    }

    // 2. Tame Wolf (Bones) or Cat (Raw/Cooked Meat)
    if (
      creature.profile.tameItems &&
      !creature.tamed &&
      heldItem !== null &&
      creature.profile.tameItems.includes(heldItem)
    ) {
      creature.tameProgress += 1;
      const success = creature.tameProgress >= 2 || Math.random() < 0.55;
      if (success) {
        creature.tamed = true;
        creature.angryTimer = 0;
        creature.fleeTimer = 0;
        creature.sitting = false;
        this.applyTamedVisuals(creature);
        updateMobRigFace(creature.rig, creature.kind, creature.variant, 'normal');
        this.spawnFxBurst(creature.position, 0xf43f5e, 7);
        callbacks.onCreatureSound('tame');
        return {
          handled: true,
          consumedItem: true,
          toast: `Tamed ${creature.profile.displayName}!`,
        };
      } else {
        this.spawnFxBurst(creature.position, 0x94a3b8, 4);
        callbacks.onCreatureSound(creature.profile.soundVoice);
        return {
          handled: true,
          consumedItem: true,
          toast: `${creature.profile.displayName} is warming up to you...`,
        };
      }
    }

    // 3. Toggle Sit / Follow for Tamed Wolf or Cat
    if (creature.tamed && (creature.kind === 'wolf' || creature.kind === 'cat') && heldItem === null) {
      creature.sitting = !creature.sitting;
      creature.sleeping = false;
      callbacks.onCreatureSound(creature.profile.soundVoice);
      return {
        handled: true,
        consumedItem: false,
        toast: `${creature.name} is now ${creature.sitting ? 'sitting' : 'following'}`,
      };
    }

    // 4. Feed & Breed (Enter Love Mode + Heal)
    if (
      creature.profile.breedItems &&
      !creature.isBaby &&
      heldItem !== null &&
      creature.profile.breedItems.includes(heldItem)
    ) {
      if (creature.hp < creature.maxHp) {
        creature.hp = Math.min(creature.maxHp, creature.hp + 4);
      }
      if (creature.breedCooldown <= 0) {
        creature.loveTimer = 25;
        this.spawnFxBurst(creature.position, 0xf43f5e, 6);
        callbacks.onCreatureSound('tame');
        // Check for nearby ready mate of same species!
        const mate = this.creatures.find(
          (other) =>
            other.id !== creature.id &&
            other.kind === creature.kind &&
            !other.isBaby &&
            other.loveTimer > 0 &&
            other.position.distanceTo(creature.position) < 8
        );
        if (mate) {
          creature.loveTimer = 0;
          mate.loveTimer = 0;
          creature.breedCooldown = 45;
          mate.breedCooldown = 45;
          const cap = this.getQualityCap();
          if (this.creatures.length < cap.total + 2) {
            const childVariant = Math.random() < 0.5 ? creature.variant : mate.variant;
            const child = this.spawnCreatureAt(
              creature.kind,
              (creature.position.x + mate.position.x) * 0.5,
              creature.position.y + 0.1,
              (creature.position.z + mate.position.z) * 0.5,
              {
                variant: childVariant,
                markVariant: creature.markVariant,
                isBaby: true,
                tamed: creature.tamed && mate.tamed,
              }
            );
            this.spawnFxBurst(child.position, 0xfbbf24, 6);
            return {
              handled: true,
              consumedItem: true,
              toast: `A ${child.name} was born!`,
            };
          }
        }
        return {
          handled: true,
          consumedItem: true,
          toast: `${creature.profile.displayName} entered Love Mode`,
        };
      }
    }

    // 5. Mount & Tame Horse!
    if (creature.kind === 'horse' && !creature.isBaby) {
      if (!creature.tamed) {
        creature.tamed = true;
        this.applyTamedVisuals(creature);
        this.spawnFxBurst(creature.position, 0xf43f5e, 7);
        callbacks.onCreatureSound('tame');
      } else {
        callbacks.onCreatureSound('horse');
      }
      this.mountedHorseId = creature.id;
      return {
        handled: true,
        consumedItem: false,
        mountedHorseId: creature.id,
        toast: 'Riding Horse · Sneak/C to dismount',
      };
    }

    return { handled: false, consumedItem: false };
  }

  public raycastCreature(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number
  ): { creature: Creature; dist: number } | null {
    let best: Creature | null = null;
    let bestDist = maxDist;

    for (const c of this.creatures) {
      if (c.id === this.mountedHorseId) continue;
      _rayToCreature.set(
        c.position.x - origin.x,
        c.position.y + c.height * 0.52 - origin.y,
        c.position.z - origin.z
      );
      const proj = _rayToCreature.dot(dir);
      if (proj < 0.25 || proj > bestDist) continue;

      const perpSq = _rayToCreature.lengthSq() - proj * proj;
      const hitRad = Math.max(0.55, c.radius * 1.45);
      if (perpSq <= hitRad * hitRad) {
        best = c;
        bestDist = proj;
      }
    }

    return best ? { creature: best, dist: bestDist } : null;
  }

  public damageCreature(
    creature: Creature,
    dmg: number,
    attackerPos: THREE.Vector3,
    fromPlayer = true,
    world?: VoxelWorld
  ): CreatureDamageResult {
    creature.hp -= dmg;
    creature.hurtFlash = 0.28;
    creature.sleeping = false;
    creature.sitting = false;

    // Knockback
    _dirVec.subVectors(creature.position, attackerPos);
    _dirVec.y = 0;
    if (_dirVec.lengthSq() > 0.001) {
      _dirVec.normalize();
      creature.velocity.x = _dirVec.x * 5.2;
      creature.velocity.z = _dirVec.z * 5.2;
    }
    creature.velocity.y = 4.2;

    // Reaction AI on damage
    if (creature.profile.disposition === 'passive' && !creature.tamed) {
      creature.fleeTimer = 5.5;
    } else if (fromPlayer && isSpiderSpecies(creature.kind)) {
      // Daytime neutral Spiders & Cave Spiders defend themselves when attacked by the player
      creature.angryTimer = SPIDER_RETALIATION_SECONDS;
    } else if (creature.kind === 'wolf' && !creature.tamed) {
      // Wild Wolf pack anger!
      for (const other of this.creatures) {
        if (other.kind === 'wolf' && !other.tamed && other.position.distanceTo(creature.position) < 16) {
          other.angryTimer = 24;
          updateMobRigFace(other.rig, 'wolf', other.variant, 'angry');
        }
      }
    } else if (creature.profile.socialGroup && fromPlayer) {
      // VARKUN / GRAVEMAW social pack aggro!
      creature.angryTimer = 28;
      for (const other of this.creatures) {
        if (
          other.id !== creature.id &&
          (other.kind === creature.kind ||
            (creature.kind === 'varkun' && other.kind === 'kumbaron')) &&
          other.position.distanceTo(creature.position) < 18
        ) {
          other.angryTimer = 26;
        }
      }
    } else if (creature.kind === 'endermen' && fromPlayer) {
      creature.angryTimer = 35;
      updateMobRigFace(creature.rig, 'endermen', creature.variant, 'angry');
      if (
        creature.hp > 0 &&
        shouldEndermanTeleportOnHit({
          isAlive: true,
          fromPlayer,
          cooldownRemaining: this.teleportCooldowns.get(creature.id) ?? 0,
          roll: Math.random(),
        })
      ) {
        if (world) {
          const didBlink = this.tryTeleportCreature(creature, attackerPos, world);
          if (didBlink) creature.pendingTeleport = false;
        } else {
          creature.pendingTeleport = true;
        }
      }
    } else if (
      creature.kind === 'polar_bear' ||
      (creature.kind === 'panda' && creature.variant === 'aggressive') ||
      creature.kind === 'goat'
    ) {
      creature.angryTimer = 20;
    }

    // Command nearby tamed Wolves to assist player!
    if (!creature.tamed && creature.id !== this.mountedHorseId) {
      for (const w of this.creatures) {
        if (w.kind === 'wolf' && w.tamed && !w.sitting && w.id !== creature.id) {
          w.targetCreatureId = creature.id;
        }
      }
    }

    if (creature.hp <= 0) {
      const drops = this.rollDrops(creature);
      const pos = creature.position.clone();
      const splitCfg = creature.profile.splitOnDeath;

      // Detach Spider Jockey rider/mount cleanly so survivor keeps fighting!
      if (creature.riderId !== null) {
        const rider = this.creatures.find((c) => c.id === creature.riderId);
        if (rider) {
          rider.mountId = null;
          rider.velocity.y = 3.5;
        }
      }
      if (creature.mountId !== null) {
        const mount = this.creatures.find((c) => c.id === creature.mountId);
        if (mount) {
          mount.riderId = null;
          mount.name = mount.profile.displayName;
        }
      }
      if (this.mountedHorseId === creature.id) {
        this.mountedHorseId = null;
      }

      this.removeCreature(creature);

      // Authentic Bedrock Slime & Magma Cube death splitting into 2..4 smaller children!
      if (splitCfg) {
        const count =
          splitCfg.minCount +
          Math.floor(Math.random() * (splitCfg.maxCount - splitCfg.minCount + 1));
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
          const child = this.spawnCreatureAt(
            splitCfg.childSpecies,
            pos.x + Math.cos(ang) * 0.65,
            pos.y + 0.25,
            pos.z + Math.sin(ang) * 0.65
          );
          child.velocity.set(Math.cos(ang) * 3.0, 4.2, Math.sin(ang) * 3.0);
        }
      }

      const primary = drops[0] ?? { item: 'raw_meat' as ItemId, count: 0 };
      return {
        killed: true,
        drops,
        dropItem: primary.item,
        dropCount: primary.count,
        xp: creature.profile.xpReward,
        name: creature.name,
      };
    }

    return {
      killed: false,
      drops: [],
      dropItem: 'raw_meat',
      dropCount: 0,
      xp: 0,
      name: creature.name,
      teleported:
        creature.kind === 'endermen' &&
        ((creature.teleportFadeTimer ?? 0) > 0.22 || Boolean(creature.pendingTeleport)),
    };
  }

  private rollDrops(c: Creature): Array<{ item: ItemId; count: number }> {
    if (c.isBaby && !c.profile.isBabyByDefault) return [];
    const out: Array<{ item: ItemId; count: number }> = [];
    for (const d of c.profile.drops) {
      if (d.chance !== undefined && Math.random() > d.chance) continue;
      const count = d.min + Math.floor(Math.random() * (d.max - d.min + 1));
      if (count <= 0) continue;
      // Match sheep wool color if unsheared
      if (c.kind === 'sheep' && d.item === BlockType.WOOL_WHITE) {
        if (!c.sheared) {
          out.push({ item: getWoolBlockForSheepColor(c.variant), count });
        }
      } else {
        out.push({ item: d.item, count });
      }
    }
    return out;
  }

  private removeCreature(target: Creature) {
    const idx = this.creatures.indexOf(target);
    if (idx !== -1) this.creatures.splice(idx, 1);
    this.group.remove(target.rig.root);
    disposeMobRig(target.rig);
  }

  private isExposedToSunlight(world: VoxelWorld, pos: THREE.Vector3): boolean {
    const bx = Math.floor(pos.x);
    const bz = Math.floor(pos.z);
    const startY = Math.floor(pos.y + 1.5);
    for (let y = startY; y < CHUNK_HEIGHT; y++) {
      if (isBlockSolid(world.getBlock(bx, y, bz))) return false;
    }
    return true;
  }

  private isSolidAt(world: VoxelWorld, x: number, y: number, z: number): boolean {
    return isBlockSolid(world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)));
  }

  /**
   * Steers the player's currently mounted Horse and returns the updated player rider world position.
   */
  public updateMountedHorse(
    dt: number,
    world: VoxelWorld,
    input: HorseRideInput,
    onSound: (voice: string) => void
  ): THREE.Vector3 | null {
    const horse = this.getMountedHorse();
    if (!horse) return null;

    const fwdX = -Math.sin(input.yaw);
    const fwdZ = -Math.cos(input.yaw);
    const rightX = Math.cos(input.yaw);
    const rightZ = -Math.sin(input.yaw);

    const mx = fwdX * input.forward + rightX * input.right;
    const mz = fwdZ * input.forward + rightZ * input.right;
    const mag = Math.hypot(mx, mz);

    const gallopSpeed = 8.4;
    if (mag > 0.08) {
      const nx = mx / mag;
      const nz = mz / mag;
      horse.velocity.x = THREE.MathUtils.lerp(horse.velocity.x, nx * gallopSpeed * Math.min(1, mag), Math.min(1, dt * 10));
      horse.velocity.z = THREE.MathUtils.lerp(horse.velocity.z, nz * gallopSpeed * Math.min(1, mag), Math.min(1, dt * 10));
      horse.yaw = Math.atan2(nx, nz);
      horse.action = 'run';
    } else {
      horse.velocity.x = THREE.MathUtils.lerp(horse.velocity.x, 0, Math.min(1, dt * 10));
      horse.velocity.z = THREE.MathUtils.lerp(horse.velocity.z, 0, Math.min(1, dt * 10));
      horse.action = 'idle';
    }

    if (input.jump && horse.onGround) {
      horse.velocity.y = 11.2; // High Bedrock Horse leap!
      horse.onGround = false;
      onSound('horse');
    }

    this.stepCreaturePhysics(horse, dt, world, true);
    horse.animTime += dt;
    animateMobRig(
      horse.rig,
      horse.profile,
      horse.action,
      horse.animTime,
      Math.hypot(horse.velocity.x, horse.velocity.z) / gallopSpeed,
      horse.velocity.y,
      horse.onGround,
      0,
      horse.hurtFlash,
      dt
    );

    return _tmpPos.set(horse.position.x, horse.position.y + 1.15, horse.position.z);
  }

  private stepCreaturePhysics(
    c: Creature,
    dt: number,
    world: VoxelWorld,
    allowAutoStep: boolean,
    onDropItem?: (item: ItemId, count: number, pos: THREE.Vector3) => void
  ) {
    const feetBlock = world.getBlock(
      Math.floor(c.position.x),
      Math.floor(c.position.y - 0.08),
      Math.floor(c.position.z)
    );
    const bodyBlock = world.getBlock(
      Math.floor(c.position.x),
      Math.floor(c.position.y + 0.35),
      Math.floor(c.position.z)
    );
    const inWater = isBlockLiquid(bodyBlock);
    const onLavaSurface =
      c.profile.lavaWalker && (feetBlock === BlockType.LAVA || bodyBlock === BlockType.LAVA);

    // Flying creatures (FLAREX, GHAST, DRACULA): hover smoothly with zero gravity drop
    if (c.profile.flies) {
      const nextX = c.position.x + c.velocity.x * dt;
      const nextZ = c.position.z + c.velocity.z * dt;
      const blockedX = isBlockSolid(
        world.getBlock(
          Math.floor(nextX + Math.sign(c.velocity.x) * c.radius),
          Math.floor(c.position.y + c.height * 0.4),
          Math.floor(c.position.z)
        )
      );
      const blockedZ = isBlockSolid(
        world.getBlock(
          Math.floor(c.position.x),
          Math.floor(c.position.y + c.height * 0.4),
          Math.floor(nextZ + Math.sign(c.velocity.z) * c.radius)
        )
      );
      if (!blockedX) c.position.x = nextX;
      else {
        c.velocity.x = 0;
        c.moveAngle += 1.5;
      }
      if (!blockedZ) c.position.z = nextZ;
      else {
        c.velocity.z = 0;
        c.moveAngle -= 1.5;
      }
      const nextY = THREE.MathUtils.clamp(c.position.y + c.velocity.y * dt, 4, CHUNK_HEIGHT - 5);
      if (!isBlockSolid(world.getBlock(Math.floor(c.position.x), Math.floor(nextY), Math.floor(c.position.z)))) {
        c.position.y = nextY;
      } else {
        c.velocity.y = 1.6;
      }
      c.onGround = false;
      c.rig.root.position.copy(c.position);
      c.rig.root.rotation.y = c.yaw;
      return;
    }

    // Gravity / Swimming / Lava-Walking / Slow-fall
    if (onLavaSurface) {
      const lavaY = bodyBlock === BlockType.LAVA ? Math.floor(c.position.y + 0.35) : Math.floor(c.position.y - 0.08);
      c.position.y = THREE.MathUtils.lerp(c.position.y, lavaY + 1.001, Math.min(1, dt * 10));
      c.velocity.y = 0;
      c.onGround = true;
    } else if (inWater) {
      if (c.profile.aquatic) {
        c.velocity.y = THREE.MathUtils.lerp(c.velocity.y, 0.2, Math.min(1, dt * 5));
      } else {
        c.velocity.y = THREE.MathUtils.lerp(c.velocity.y, 2.2, Math.min(1, dt * 5));
      }
    } else if (c.isClimbing) {
      c.velocity.y = 3.2;
    } else {
      c.velocity.y -= 22 * dt;
      if (c.profile.slowFall && c.velocity.y < -2.2) {
        c.velocity.y = -2.2;
      } else {
        c.velocity.y = Math.max(c.velocity.y, -26);
      }
    }

    // Horizontal movement & obstacle step / spider wall climb
    const nextX = c.position.x + c.velocity.x * dt;
    const nextZ = c.position.z + c.velocity.z * dt;
    const footY = Math.floor(c.position.y + 0.2);
    const hitBlockX = world.getBlock(
      Math.floor(nextX + Math.sign(c.velocity.x) * c.radius),
      footY,
      Math.floor(c.position.z)
    );
    const hitBlockZ = world.getBlock(
      Math.floor(c.position.x),
      footY,
      Math.floor(nextZ + Math.sign(c.velocity.z) * c.radius)
    );
    const blockedX = isBlockSolid(hitBlockX);
    const blockedZ = isBlockSolid(hitBlockZ);

    c.isClimbing = false;
    if (!blockedX) {
      c.position.x = nextX;
    } else if (c.profile.climbsWalls) {
      c.isClimbing = true;
    } else if (allowAutoStep && c.onGround && !this.isSolidAt(world, nextX, footY + 1, c.position.z)) {
      c.velocity.y = c.kind === 'goat' ? 9.8 : 6.6;
      c.onGround = false;
    } else {
      // Goat horn drop if slamming hard stone/wood during ram charge!
      if (c.ramCharging) {
        if (
          onDropItem &&
          (hitBlockX === BlockType.STONE ||
            hitBlockX === BlockType.WOOD ||
            hitBlockX === BlockType.BIRCH_WOOD ||
            hitBlockX === BlockType.SPRUCE_WOOD)
        ) {
          onDropItem('goat_horn', 1, c.position.clone().add(new THREE.Vector3(0, 0.8, 0)));
        }
        c.ramCharging = false;
        c.action = 'idle';
        c.ramTimer = 14 + Math.random() * 12;
      }
      c.velocity.x = 0;
      c.moveAngle += 1.4;
    }

    if (!blockedZ) {
      c.position.z = nextZ;
    } else if (c.profile.climbsWalls) {
      c.isClimbing = true;
    } else if (allowAutoStep && c.onGround && !this.isSolidAt(world, c.position.x, footY + 1, nextZ)) {
      c.velocity.y = c.kind === 'goat' ? 9.8 : 6.6;
      c.onGround = false;
    } else {
      if (c.ramCharging) {
        if (
          onDropItem &&
          (hitBlockZ === BlockType.STONE ||
            hitBlockZ === BlockType.WOOD ||
            hitBlockZ === BlockType.BIRCH_WOOD ||
            hitBlockZ === BlockType.SPRUCE_WOOD)
        ) {
          onDropItem('goat_horn', 1, c.position.clone().add(new THREE.Vector3(0, 0.8, 0)));
        }
        c.ramCharging = false;
        c.action = 'idle';
        c.ramTimer = 14 + Math.random() * 12;
      }
      c.velocity.z = 0;
      c.moveAngle -= 1.4;
    }

    // Vertical floor & ceiling collision
    const nextY = c.position.y + c.velocity.y * dt;
    const belowSolid = this.isSolidAt(world, c.position.x, nextY - 0.04, c.position.z);
    const headAboveSolid =
      c.velocity.y > 0 &&
      this.isSolidAt(world, c.position.x, nextY + c.height, c.position.z);
    if (c.velocity.y <= 0 && belowSolid) {
      c.position.y = Math.floor(nextY - 0.04) + 1.001;
      c.velocity.y = 0;
      c.onGround = true;
    } else if (headAboveSolid) {
      c.velocity.y = 0;
      c.isClimbing = false;
      c.onGround = false;
    } else {
      c.position.y = Math.max(2, nextY);
      c.onGround = false;
    }

    c.rig.root.position.copy(c.position);
    c.rig.root.rotation.y = c.yaw;
  }

  public update(
    dt: number,
    world: VoxelWorld,
    playerPos: THREE.Vector3,
    isNight: boolean,
    isRaining: boolean,
    heldItem: ItemId | null,
    playerCrouching: boolean,
    callbacks: CreatureUpdateCallbacks,
    gameMode: GameMode = 'survival',
    playerWearsGold = false,
    playerLookDir?: THREE.Vector3
  ) {
    const canTargetPlayer = shouldMobTargetPlayer(gameMode);

    // Tick down transient per-mob cooldowns
    for (const [id, t] of this.teleportCooldowns.entries()) {
      if (t - dt <= 0) this.teleportCooldowns.delete(id);
      else this.teleportCooldowns.set(id, t - dt);
    }
    for (const [id, t] of this.barterCooldowns.entries()) {
      if (t - dt <= 0) this.barterCooldowns.delete(id);
      else this.barterCooldowns.set(id, t - dt);
    }

    // 1. Update FX particles (hearts / smoke)
    for (let i = this.fxParticles.length - 1; i >= 0; i--) {
      const p = this.fxParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.fxParticles.splice(i, 1);
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      const s = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.05, s));
    }

    // 2. Update flying Arrows, Firebolts, Fireballs & Poison Spores
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.age += dt;
      if (a.gravity > 0) a.vel.y -= a.gravity * dt;
      a.pos.addScaledVector(a.vel, dt);
      a.mesh.position.copy(a.pos);
      a.mesh.lookAt(a.pos.x + a.vel.x, a.pos.y + a.vel.y, a.pos.z + a.vel.z);

      const hitPlayer =
        canTargetPlayer &&
        Math.hypot(a.pos.x - playerPos.x, a.pos.z - playerPos.z) < a.hitRadius &&
        a.pos.y >= playerPos.y - 0.1 &&
        a.pos.y <= playerPos.y + 1.85;
      const hitBlock = isBlockSolid(
        world.getBlock(Math.floor(a.pos.x), Math.floor(a.pos.y), Math.floor(a.pos.z))
      );

      if (hitPlayer) {
        const eff =
          a.effect === 'firebolt' || a.effect === 'fireball'
            ? 'fire'
            : a.effect === 'poison_spit'
              ? 'poison'
              : a.effect === 'none'
                ? undefined
                : a.effect;
        callbacks.onAttackPlayer(a.damage, a.sourceName, eff);
      }
      if (hitPlayer || hitBlock || a.age > 3.8) {
        if (a.effect === 'fireball' || a.effect === 'firebolt') {
          this.spawnFxBurst(a.pos, 0xf97316, a.effect === 'fireball' ? 8 : 4);
        } else if (a.effect === 'poison_spit') {
          this.spawnFxBurst(a.pos, 0x84cc16, 5);
        }
        this.group.remove(a.mesh);
        a.mesh.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            ((o as THREE.Mesh).material as THREE.Material).dispose();
          }
        });
        this.arrows.splice(i, 1);
      }
    }

    // 3. Throttled adaptive biome & Inferno structure spawning (strictly respects gameMode)
    this.spawnCheckTimer += dt;
    if (this.spawnCheckTimer >= 2.8) {
      this.spawnCheckTimer = 0;
      this.maintainAdaptiveSpawns(world, playerPos, isNight, gameMode);
    }
    if (world.dimension === 'inferno' && shouldSpawnHostileMobs(gameMode)) {
      this.structureSpawnTimer += dt;
      if (this.structureSpawnTimer >= 5.5) {
        this.structureSpawnTimer = 0;
        this.maintainInfernoStructureSpawns(world, playerPos, gameMode);
      }
    }

    // 4. Update every creature
    for (let i = this.creatures.length - 1; i >= 0; i--) {
      const c = this.creatures[i];
      if (c.id === this.mountedHorseId) continue; // Driven by updateMountedHorse

      c.animTime += dt * this.addonWalkSpeedMult;
      if (c.hurtFlash > 0) c.hurtFlash = Math.max(0, c.hurtFlash - dt);
      if (c.teleportFadeTimer && c.teleportFadeTimer > 0) {
        c.teleportFadeTimer = Math.max(0, c.teleportFadeTimer - dt);
        const tNorm = 1 - Math.min(1, c.teleportFadeTimer / 0.28);
        const eased = 0.25 + 0.75 * (1 - Math.pow(1 - tNorm, 3));
        const baseScale = c.isBaby ? 0.56 : 1;
        c.rig.visualRoot.scale.set(baseScale * eased, baseScale * (1.2 - 0.2 * eased), baseScale * eased);
        if (c.teleportFadeTimer <= 0) {
          c.rig.visualRoot.scale.setScalar(baseScale);
        }
      }
      if (c.pendingTeleport && c.hp > 0) {
        c.pendingTeleport = false;
        if (this.tryTeleportCreature(c, playerPos, world)) {
          callbacks.onCreatureSound('endermen');
        }
      }
      if (c.attackCooldown > 0) c.attackCooldown -= dt;
      if (c.rangedCooldown > 0) c.rangedCooldown -= dt;
      if (c.angryTimer > 0) {
        c.angryTimer -= dt;
        if (c.angryTimer <= 0 && c.kind === 'wolf') {
          updateMobRigFace(c.rig, 'wolf', c.variant, 'normal');
        }
      }
      if (c.fleeTimer > 0) c.fleeTimer -= dt;
      if (c.loveTimer > 0) c.loveTimer -= dt;
      if (c.breedCooldown > 0) c.breedCooldown -= dt;

      // Baby growth timer
      if (c.isBaby && c.growthTimer > 0) {
        c.growthTimer -= dt;
        if (c.growthTimer <= 0) {
          c.isBaby = false;
          c.rig.visualRoot.scale.setScalar(1);
          if (c.rig.head !== c.rig.body) c.rig.head.scale.setScalar(1);
          c.radius = c.profile.radius;
          c.height = c.profile.height;
          c.name = c.profile.displayName;
        }
      }

      // Despawn far untamed creatures to keep Android framerate silky smooth (keep rare DRACULA longer)
      _toPlayer.subVectors(playerPos, c.position);
      const distSq = _toPlayer.x * _toPlayer.x + _toPlayer.z * _toPlayer.z;
      const maxDespawnDist = c.profile.bossRare ? 96 : 58;
      if (distSq > maxDespawnDist * maxDespawnDist && !c.tamed && c.mountId === null && c.riderId === null) {
        this.removeCreature(c);
        continue;
      }
      const dist = Math.sqrt(distSq);

      // Endermen gaze-provocation check
      if (
        canTargetPlayer &&
        c.profile.stareAggro &&
        c.angryTimer <= 0 &&
        dist < 22 &&
        playerLookDir
      ) {
        const vx = c.position.x - playerPos.x;
        const vy = c.position.y + c.height * 0.85 - (playerPos.y + 1.55);
        const vz = c.position.z - playerPos.z;
        const len = Math.max(0.01, Math.hypot(vx, vy, vz));
        const dot = (vx * playerLookDir.x + vy * playerLookDir.y + vz * playerLookDir.z) / len;
        if (dot > 0.965) {
          c.angryTimer = 35;
          updateMobRigFace(c.rig, 'endermen', c.variant, 'angry');
          callbacks.onCreatureSound('endermen');
        }
      }

      // Daytime provoked Spiders & Cave Spiders calm down once the player escapes beyond aggro range
      if (
        isSpiderSpecies(c.kind) &&
        shouldClearSpiderDaytimeAggro({
          isNight,
          angryTimer: c.angryTimer,
          dist,
          detectRange: c.profile.detectRange,
        })
      ) {
        c.angryTimer = 0;
      }

      // Periodic species-specific ambient sounds
      c.soundTimer -= dt;
      if (c.soundTimer <= 0 && dist < 18) {
        c.soundTimer = 7 + Math.random() * 11;
        const voice =
          c.kind === 'goat' && c.variant === 'screaming' ? 'screaming_goat' : c.profile.soundVoice;
        if (voice !== 'creeper_hiss') {
          callbacks.onCreatureSound(voice);
        }
      }

      // Chicken periodic Egg laying
      if (c.profile.laysEggs && !c.isBaby) {
        c.eggTimer -= dt;
        if (c.eggTimer <= 0) {
          c.eggTimer = 55 + Math.random() * 55;
          callbacks.onDropItem('egg', 1, c.position.clone().add(new THREE.Vector3(0, 0.35, 0)));
          if (dist < 14) callbacks.onCreatureSound('egg');
        }
      }

      // Sheared Sheep regrows wool by grazing!
      if (c.kind === 'sheep' && c.sheared) {
        c.woolRegrowTimer -= dt;
        if (c.woolRegrowTimer <= 0) {
          c.sheared = false;
          c.grazeTimer = 2.0;
          if (c.rig.woolMesh) c.rig.woolMesh.visible = true;
          updateMobRigFace(c.rig, 'sheep', c.variant, 'normal');
        }
      }

      // Direct sunlight burning (Zombies, Skeletons, Strays, Bogged, Drowned when on land)
      const inWater = isBlockLiquid(
        world.getBlock(Math.floor(c.position.x), Math.floor(c.position.y + 0.5), Math.floor(c.position.z))
      );
      if (
        c.profile.burnsInSunlight &&
        !isNight &&
        !isRaining &&
        !inWater &&
        this.isExposedToSunlight(world, c.position)
      ) {
        c.isBurning = true;
        if (c.rig.burnFlame) c.rig.burnFlame.visible = true;
        c.burnTickTimer += dt;
        if (c.burnTickTimer >= 1.15) {
          c.burnTickTimer = 0;
          c.hp -= 2;
          c.hurtFlash = 0.2;
          if (c.hp <= 0) {
            const drops = this.rollDrops(c);
            for (const d of drops) {
              callbacks.onDropItem(d.item, d.count, c.position.clone().add(new THREE.Vector3(0, 0.6, 0)));
            }
            this.removeCreature(c);
            continue;
          }
        }
      } else {
        c.isBurning = false;
        if (c.rig.burnFlame) c.rig.burnFlame.visible = false;
      }

      // If this creature is riding a Spider mount (Spider Jockey Skeleton rider!)
      if (c.mountId !== null) {
        const mount = this.creatures.find((m) => m.id === c.mountId);
        if (mount) {
          c.position.set(mount.position.x, mount.position.y + 0.68, mount.position.z);
          c.yaw = canTargetPlayer ? Math.atan2(_toPlayer.x, _toPlayer.z) : mount.yaw;
          c.rig.root.position.copy(c.position);
          c.rig.root.rotation.y = c.yaw;
          c.action = canTargetPlayer && dist < 16 ? 'bow_draw' : 'sit';
          if (canTargetPlayer && dist < 15 && c.rangedCooldown <= 0 && c.profile.rangedAttack) {
            c.rangedCooldown = c.profile.rangedAttack.cooldown;
            const origin = c.position.clone().add(new THREE.Vector3(0, 1.45, 0));
            const target = playerPos.clone().add(new THREE.Vector3(0, 1.1, 0));
            this.spawnArrow(origin, target, c.profile.attackDamage, c.name, c.profile.rangedAttack.arrowEffect);
            callbacks.onCreatureSound('skeleton');
          }
          animateMobRig(c.rig, c.profile, c.action, c.animTime, 0, 0, true, 0, c.hurtFlash, dt);
          continue;
        } else {
          c.mountId = null;
        }
      }

      // =====================================================================
      // GOAL-PRIORITY BEDROCK 1.21 AI DISPATCH
      // =====================================================================
      let desiredVX = 0;
      let desiredVZ = 0;
      c.action = 'idle';

      // A. Creeper Cat-Repel & Fuse-Explosion AI
      if (c.profile.explodeFuse) {
        const nearbyCat = this.creatures.find(
          (other) => other.kind === 'cat' && other.position.distanceTo(c.position) < 8.5
        );
        if (nearbyCat) {
          // Terrified of Cats — cancel fuse & sprint away!
          c.fuseTimer = 0;
          c.fuseHissed = false;
          const fx = c.position.x - nearbyCat.position.x;
          const fz = c.position.z - nearbyCat.position.z;
          const fl = Math.max(0.01, Math.hypot(fx, fz));
          desiredVX = (fx / fl) * c.profile.chaseSpeed * 1.2;
          desiredVZ = (fz / fl) * c.profile.chaseSpeed * 1.2;
          c.yaw = Math.atan2(desiredVX, desiredVZ);
          c.action = 'run';
        } else if (canTargetPlayer && dist < c.profile.detectRange) {
          const cfg = c.profile.explodeFuse;
          if (dist <= cfg.triggerDist || (c.fuseTimer > 0 && dist <= cfg.cancelDist)) {
            if (!c.fuseHissed) {
              c.fuseHissed = true;
              callbacks.onCreatureSound('creeper_hiss');
            }
            c.fuseTimer += dt;
            c.yaw = Math.atan2(_toPlayer.x, _toPlayer.z);
            c.action = 'fuse_swell';
            if (c.fuseTimer >= cfg.fuseSeconds) {
              const blastPos = c.position.clone().add(new THREE.Vector3(0, 0.8, 0));
              const name = c.name;
              callbacks.onCreatureSound('creeper_explode');
              callbacks.onCreeperExplosion(blastPos, cfg.blastRadius, cfg.blastDamage, name);
              this.removeCreature(c);
              continue;
            }
          } else {
            c.fuseTimer = Math.max(0, c.fuseTimer - dt * 2);
            if (c.fuseTimer === 0) c.fuseHissed = false;
            desiredVX = (_toPlayer.x / Math.max(0.01, dist)) * c.profile.chaseSpeed;
            desiredVZ = (_toPlayer.z / Math.max(0.01, dist)) * c.profile.chaseSpeed;
            c.yaw = Math.atan2(desiredVX, desiredVZ);
            c.action = 'walk';
          }
        } else {
          // Calm down & wander naturally when player is in Creative Mode or out of range
          c.fuseTimer = 0;
          c.fuseHissed = false;
          c.aiTimer -= dt;
          if (c.aiTimer <= 0) {
            c.aiTimer = 2.2 + Math.random() * 4.0;
            c.moveAngle += (Math.random() - 0.5) * 2.2;
          }
          if (c.aiTimer > 1.2) {
            desiredVX = Math.sin(c.moveAngle) * c.profile.walkSpeed;
            desiredVZ = Math.cos(c.moveAngle) * c.profile.walkSpeed;
            c.yaw = c.moveAngle;
            c.action = 'walk';
          }
        }
      }
      // B. Tamed Companions (Wolf & Cat)
      else if (c.tamed && (c.kind === 'wolf' || c.kind === 'cat')) {
        if (c.sitting) {
          c.action = c.kind === 'cat' && dist > 3 ? 'sleep' : 'sit';
          updateMobRigFace(c.rig, c.kind, c.variant, c.action === 'sleep' ? 'sleeping' : 'normal');
        } else {
          // Tamed Wolf defends owner against target mob or nearby hostiles!
          let combatTarget: Creature | null = null;
          if (c.kind === 'wolf') {
            if (c.targetCreatureId !== null) {
              combatTarget = this.creatures.find((m) => m.id === c.targetCreatureId) ?? null;
              if (!combatTarget) c.targetCreatureId = null;
            }
            if (!combatTarget) {
              combatTarget =
                this.creatures.find(
                  (m) =>
                    isCreatureHostileForCompanion(m.kind, m.hostile, m.angryTimer, isNight) &&
                    m.kind !== 'creeper' &&
                    m.kind !== 'charged_creeper' &&
                    m.position.distanceTo(playerPos) < 11
                ) ?? null;
            }
          }

          if (combatTarget) {
            const dx = combatTarget.position.x - c.position.x;
            const dz = combatTarget.position.z - c.position.z;
            const d = Math.max(0.01, Math.hypot(dx, dz));
            desiredVX = (dx / d) * c.profile.chaseSpeed;
            desiredVZ = (dz / d) * c.profile.chaseSpeed;
            c.yaw = Math.atan2(dx, dz);
            c.action = 'run';
            if (d < 1.8 && c.attackCooldown <= 0) {
              c.attackCooldown = 0.85;
              callbacks.onCreatureSound('wolf');
              const res = this.damageCreature(combatTarget, 4, c.position, false);
              if (res.killed) {
                for (const drop of res.drops) {
                  callbacks.onDropItem(drop.item, drop.count, combatTarget.position.clone());
                }
                c.targetCreatureId = null;
              }
            }
          } else if (dist > 18) {
            // Soft teleport closer to owner
            c.position.set(playerPos.x + (Math.random() - 0.5) * 3, playerPos.y + 0.2, playerPos.z + (Math.random() - 0.5) * 3);
          } else if (dist > 3.2) {
            desiredVX = (_toPlayer.x / dist) * c.profile.chaseSpeed * 0.85;
            desiredVZ = (_toPlayer.z / dist) * c.profile.chaseSpeed * 0.85;
            c.yaw = Math.atan2(_toPlayer.x, _toPlayer.z);
            c.action = dist > 7 ? 'run' : 'walk';
          }
        }
      }
      // C. Hostile & Provoked Neutral Combat
      else if (
        canTargetPlayer &&
        this.shouldAttackPlayer(c, dist, isNight, playerPos, gameMode, playerWearsGold)
      ) {
        const inv = 1 / Math.max(0.01, dist);
        c.yaw = Math.atan2(_toPlayer.x, _toPlayer.z);

        // Flying creature vertical steering (FLAREX, GHAST, DRACULA)
        if (c.profile.flies) {
          const groundY = world.getSurfaceY(Math.floor(c.position.x), Math.floor(c.position.z));
          const targetFlyY = Math.max(
            groundY + (c.profile.flyHeight ?? 4.5),
            playerPos.y + (c.kind === 'dracula' ? 7.5 : c.kind === 'ghast' ? 6.0 : 2.6)
          );
          c.velocity.y = THREE.MathUtils.clamp((targetFlyY - c.position.y) * 1.4, -3.5, 3.5);
          if (c.kind === 'ghast') {
            updateMobRigFace(c.rig, 'ghast', c.variant, 'angry');
          }
        }

        if (c.profile.rangedAttack) {
          const pref = c.profile.rangedAttack.preferredDist;
          if (dist > pref + 2) {
            desiredVX = _toPlayer.x * inv * c.profile.chaseSpeed;
            desiredVZ = _toPlayer.z * inv * c.profile.chaseSpeed;
          } else if (dist < pref - 2.5) {
            desiredVX = -_toPlayer.x * inv * c.profile.walkSpeed;
            desiredVZ = -_toPlayer.z * inv * c.profile.walkSpeed;
          } else {
            const strafeSign = (c.id % 2 === 0 ? 1 : -1) * Math.sin(c.animTime * 0.7);
            desiredVX = -_toPlayer.z * inv * c.profile.walkSpeed * 0.85 * strafeSign;
            desiredVZ = _toPlayer.x * inv * c.profile.walkSpeed * 0.85 * strafeSign;
          }
          c.action = c.profile.flies ? 'fly' : c.kind === 'skeleton' ? 'bow_draw' : 'run';
          if (dist <= c.profile.attackRange && c.rangedCooldown <= 0) {
            c.rangedCooldown = c.profile.rangedAttack.cooldown;
            const origin = c.position.clone().add(new THREE.Vector3(0, c.height * 0.72, 0));
            const target = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
            this.spawnArrow(
              origin,
              target,
              c.profile.attackDamage,
              c.name,
              c.profile.rangedAttack.arrowEffect,
              c.profile.rangedAttack.projectileSpeed
            );
            callbacks.onCreatureSound(c.profile.soundVoice);
          }
          // Close-range bite for MEGLAROX
          if (c.kind === 'meglarox' && dist < 2.1 && Math.abs(playerPos.y - c.position.y) < 2.2 && c.attackCooldown <= 0) {
            c.attackCooldown = 1.1;
            callbacks.onAttackPlayer(c.profile.attackDamage, c.name, 'poison');
            callbacks.onCreatureSound('meglarox');
          }
        } else if (c.profile.hops) {
          // Slime & MAGMA rhythmic hopping pursuit!
          c.hopTimer -= dt;
          if (c.hopTimer <= 0 && c.onGround) {
            c.hopTimer = c.profile.hopInterval ?? 0.9;
            c.velocity.y = c.profile.hopHeight ?? 6.0;
            c.velocity.x = _toPlayer.x * inv * c.profile.chaseSpeed * 1.45;
            c.velocity.z = _toPlayer.z * inv * c.profile.chaseSpeed * 1.45;
            c.onGround = false;
            if (dist < 15) callbacks.onCreatureSound(c.profile.soundVoice);
          }
          desiredVX = c.onGround ? 0 : c.velocity.x;
          desiredVZ = c.onGround ? 0 : c.velocity.z;
          c.action = 'hop';
          if (dist < c.profile.attackRange && c.profile.attackDamage > 0 && c.attackCooldown <= 0) {
            c.attackCooldown = 0.95;
            callbacks.onAttackPlayer(c.profile.attackDamage, c.name);
          }
        } else if (c.profile.charges && dist < 11.5 && dist > 3.2 && c.ramTimer <= 0) {
          // BOAROX territorial charging lunge!
          desiredVX = _toPlayer.x * inv * c.profile.chaseSpeed * 1.42;
          desiredVZ = _toPlayer.z * inv * c.profile.chaseSpeed * 1.42;
          c.action = 'ram';
          if (dist < 3.6 && c.attackCooldown <= 0) {
            c.ramTimer = 4.2;
            c.attackCooldown = 1.1;
            callbacks.onAttackPlayer(c.profile.attackDamage + 2, c.name);
            callbacks.onCreatureSound('boarox');
          }
        } else {
          if (c.ramTimer > 0) c.ramTimer -= dt;
          desiredVX = _toPlayer.x * inv * c.profile.chaseSpeed;
          desiredVZ = _toPlayer.z * inv * c.profile.chaseSpeed;
          c.action = c.isClimbing ? 'climb' : c.kind === 'polar_bear' && dist < 3.2 ? 'rear_up' : 'run';

          // Spider pounce leap at mid-close range
          if ((c.kind === 'spider' || c.kind === 'cave_spider') && dist > 2.2 && dist < 4.4 && c.onGround && Math.random() < dt * 1.8) {
            c.velocity.y = 5.6;
            c.onGround = false;
            c.action = 'pounce';
          }

          if (dist < c.profile.attackRange && Math.abs(playerPos.y - c.position.y) < 2.4 && c.attackCooldown <= 0) {
            c.attackCooldown = c.kind === 'kumbaron' ? 0.9 : 1.05;
            callbacks.onAttackPlayer(c.profile.attackDamage, c.name, c.profile.attackEffect);
            callbacks.onCreatureSound(c.profile.soundVoice);
          }
        }
      }
      // D. Distinct Passive/Wildlife Personalities (Fox, Rabbit, Panda, Goat, Tempt, Graze, Wander)
      else {
        // 1. Fox daytime curled sleeping & nocturnal hunting!
        if (c.kind === 'fox' && !isNight && c.fleeTimer <= 0 && dist > 4.5) {
          c.sleeping = true;
          c.action = 'sleep';
          updateMobRigFace(c.rig, 'fox', c.variant, 'sleeping');
        } else if (c.kind === 'fox' && c.sleeping) {
          c.sleeping = false;
          updateMobRigFace(c.rig, 'fox', c.variant, 'normal');
        }

        // 2. Worried Panda shivers in rain; Lazy Panda naps; Playful Panda rolls!
        if (c.kind === 'panda' && c.variant === 'lazy' && c.fleeTimer <= 0 && Math.sin(c.animTime * 0.25) > 0.2) {
          c.action = 'sleep';
        } else if (c.kind === 'panda' && c.variant === 'worried' && isRaining) {
          c.action = 'sit';
        } else if (c.kind === 'panda' && c.variant === 'playful' && c.rollTimer > 0) {
          c.rollTimer -= dt;
          desiredVX = Math.sin(c.yaw) * c.profile.walkSpeed * 1.5;
          desiredVZ = Math.cos(c.yaw) * c.profile.walkSpeed * 1.5;
          c.action = 'roll';
        } else if (c.kind === 'panda' && c.variant === 'playful' && Math.random() < dt * 0.14) {
          c.rollTimer = 1.6;
        }
        // 3. Goat periodic Ramming charge!
        else if (canTargetPlayer && c.profile.ramming && !c.isBaby && dist < 11) {
          c.ramTimer -= dt;
          if (c.ramTimer <= 0) {
            if (!c.ramCharging && c.ramWindup <= 0) {
              c.ramWindup = 0.7;
              callbacks.onCreatureSound(c.variant === 'screaming' ? 'screaming_goat' : 'goat');
            }
            if (c.ramWindup > 0) {
              c.ramWindup -= dt;
              c.yaw = Math.atan2(_toPlayer.x, _toPlayer.z);
              c.action = 'ram';
              if (c.ramWindup <= 0) c.ramCharging = true;
            } else {
              c.ramCharging = true;
              const inv = 1 / Math.max(0.01, dist);
              desiredVX = _toPlayer.x * inv * c.profile.chaseSpeed;
              desiredVZ = _toPlayer.z * inv * c.profile.chaseSpeed;
              c.yaw = Math.atan2(desiredVX, desiredVZ);
              c.action = 'ram';
              if (dist < 1.85) {
                callbacks.onAttackPlayer(c.profile.attackDamage, c.name);
                c.ramCharging = false;
                c.ramTimer = c.variant === 'screaming' ? 7 : 15;
                c.action = 'idle';
              }
            }
          }
        }
        // 4. Fleeing (hurt passive animal, or shy Fox/Rabbit/wild Cat when player approaches upright)
        if (
          c.action === 'idle' &&
          (c.fleeTimer > 0 || (c.profile.fleesPlayer && !c.tamed && !playerCrouching && dist < 6.5))
        ) {
          const inv = 1 / Math.max(0.01, dist);
          if (c.profile.hops) {
            c.hopTimer -= dt;
            if (c.hopTimer <= 0 && c.onGround) {
              c.hopTimer = 0.48;
              c.velocity.y = c.profile.hopHeight ?? 5.4;
              c.velocity.x = -_toPlayer.x * inv * c.profile.chaseSpeed;
              c.velocity.z = -_toPlayer.z * inv * c.profile.chaseSpeed;
              c.onGround = false;
            }
            desiredVX = c.onGround ? 0 : c.velocity.x;
            desiredVZ = c.onGround ? 0 : c.velocity.z;
            c.yaw = Math.atan2(-_toPlayer.x, -_toPlayer.z);
            c.action = 'hop';
          } else {
            desiredVX = -_toPlayer.x * inv * c.profile.chaseSpeed;
            desiredVZ = -_toPlayer.z * inv * c.profile.chaseSpeed;
            c.yaw = Math.atan2(desiredVX, desiredVZ);
            c.action = c.kind === 'chicken' ? 'flap' : 'run';
          }
        }
        // 5. Predator-Prey hunting (Nocturnal Fox hunts Chickens/Rabbits; wild Wolf hunts Sheep/Rabbits)
        else if (c.action === 'idle' && c.profile.huntsPrey && (!c.profile.nocturnal || isNight)) {
          const prey = this.creatures.find(
            (other) =>
              other.id !== c.id &&
              c.profile.huntsPrey!.includes(other.kind) &&
              other.position.distanceTo(c.position) < 11
          );
          if (prey) {
            const dx = prey.position.x - c.position.x;
            const dz = prey.position.z - c.position.z;
            const d = Math.max(0.01, Math.hypot(dx, dz));
            desiredVX = (dx / d) * c.profile.chaseSpeed * 0.9;
            desiredVZ = (dz / d) * c.profile.chaseSpeed * 0.9;
            c.yaw = Math.atan2(dx, dz);
            c.action = 'run';
            if (c.kind === 'fox' && d < 3.6 && d > 1.5 && c.onGround) {
              c.velocity.y = 6.2; // Fox pounce arc!
              c.onGround = false;
              c.action = 'pounce';
            }
            if (d < 1.5 && c.attackCooldown <= 0) {
              c.attackCooldown = 1.1;
              const res = this.damageCreature(prey, Math.max(2, c.profile.attackDamage), c.position, false);
              if (res.killed) {
                for (const drop of res.drops) {
                  callbacks.onDropItem(drop.item, drop.count, prey.position.clone());
                }
              }
            }
          }
        }

        // 6. Food Tempting (Animals gently walk toward player holding their favorite food!)
        if (
          c.action === 'idle' &&
          heldItem !== null &&
          c.profile.temptItems &&
          c.profile.temptItems.includes(heldItem) &&
          dist < 10 &&
          dist > 2.2
        ) {
          const inv = 1 / dist;
          desiredVX = _toPlayer.x * inv * c.profile.walkSpeed * 1.15;
          desiredVZ = _toPlayer.z * inv * c.profile.walkSpeed * 1.15;
          c.yaw = Math.atan2(_toPlayer.x, _toPlayer.z);
          c.action = 'walk';
        }

        // 7. Natural Idle, Grazing, Hopping, Flying, or Wandering
        if (c.action === 'idle') {
          c.aiTimer -= dt;
          if (c.aiTimer <= 0) {
            c.aiTimer = 2.0 + Math.random() * 4.2;
            c.moveAngle += (Math.random() - 0.5) * 2.4;
            if ((c.kind === 'cow' || c.kind === 'sheep' || c.kind === 'horse') && Math.random() < 0.32) {
              c.grazeTimer = 2.2;
            }
          }
          if (c.profile.flies) {
            const groundY = world.getSurfaceY(Math.floor(c.position.x), Math.floor(c.position.z));
            const targetFlyY = groundY + (c.profile.flyHeight ?? 4.5) + Math.sin(c.animTime * 1.4) * 1.2;
            c.velocity.y = THREE.MathUtils.clamp((targetFlyY - c.position.y) * 0.9, -2.0, 2.0);
            desiredVX = Math.sin(c.moveAngle) * c.profile.walkSpeed;
            desiredVZ = Math.cos(c.moveAngle) * c.profile.walkSpeed;
            c.yaw = c.moveAngle;
            c.action = 'fly';
            if (c.kind === 'ghast') updateMobRigFace(c.rig, 'ghast', c.variant, 'normal');
          } else if (c.grazeTimer > 0) {
            c.grazeTimer -= dt;
            c.action = 'graze';
          } else if (c.profile.hops) {
            c.hopTimer -= dt;
            if (c.hopTimer <= 0 && c.onGround) {
              c.hopTimer = (c.profile.hopInterval ?? 0.8) * (0.85 + Math.random() * 0.5);
              c.velocity.y = (c.profile.hopHeight ?? 5.0) * 0.85;
              c.velocity.x = Math.sin(c.moveAngle) * c.profile.walkSpeed;
              c.velocity.z = Math.cos(c.moveAngle) * c.profile.walkSpeed;
              c.yaw = c.moveAngle;
              c.onGround = false;
            }
            desiredVX = c.onGround ? 0 : c.velocity.x;
            desiredVZ = c.onGround ? 0 : c.velocity.z;
            c.action = c.onGround ? 'idle' : 'hop';
          } else if (c.aiTimer > 1.2) {
            desiredVX = Math.sin(c.moveAngle) * c.profile.walkSpeed;
            desiredVZ = Math.cos(c.moveAngle) * c.profile.walkSpeed;
            c.yaw = c.moveAngle;
            c.action = inWater ? 'swim' : 'walk';
          }
        }
      }

      // Smooth velocity blending (preserve impulse on hoppers/knockback)
      if (!c.profile.hops || c.onGround) {
        c.velocity.x = THREE.MathUtils.lerp(c.velocity.x, desiredVX, Math.min(1, dt * 7));
        c.velocity.z = THREE.MathUtils.lerp(c.velocity.z, desiredVZ, Math.min(1, dt * 7));
      }

      this.stepCreaturePhysics(c, dt, world, !c.sitting && !c.sleeping, callbacks.onDropItem);

      const speedRatio = Math.hypot(c.velocity.x, c.velocity.z) / Math.max(0.5, c.profile.chaseSpeed);
      const fuseRatio = c.profile.explodeFuse
        ? Math.min(1, c.fuseTimer / c.profile.explodeFuse.fuseSeconds)
        : 0;
      animateMobRig(
        c.rig,
        c.profile,
        c.action,
        c.animTime,
        speedRatio,
        c.velocity.y,
        c.onGround,
        fuseRatio,
        c.hurtFlash,
        dt
      );
    }
  }

  private tryTeleportCreature(
    c: Creature,
    anchorPos: THREE.Vector3,
    world: VoxelWorld
  ): boolean {
    const baseAngle = Math.atan2(c.position.z - anchorPos.z, c.position.x - anchorPos.x);
    const seed = Math.floor(c.id * 9973 + performance.now() * 13);
    const offsets = buildTeleportCandidateOffsets(baseAngle, seed);

    for (const off of offsets) {
      const tx = anchorPos.x + off.dx;
      const tz = anchorPos.z + off.dz;
      const bx = Math.floor(tx);
      const bz = Math.floor(tz);
      const loaded = world.isChunkLoadedAt(tx, tz);
      if (!loaded) continue;

      const ty = this.findSafeSpawnY(world, tx, tz, c.profile);
      if (ty === null) continue;

      const by = Math.floor(ty);
      const support = world.getBlock(bx, by - 1, bz);
      const b0 = world.getBlock(bx, by, bz);
      const b1 = world.getBlock(bx, by + 1, bz);
      const b2 = world.getBlock(bx, by + 2, bz);

      const safe = isEndermanTeleportSpotSafe({
        chunkLoaded: loaded,
        supportSolid: isBlockSolid(support),
        supportIsLiquid: isBlockLiquid(support) || support === BlockType.LAVA || support === BlockType.WATER,
        feetClear: !isBlockSolid(b0) && !isBlockLiquid(b0) && b0 !== BlockType.LAVA,
        torsoClear: !isBlockSolid(b1) && !isBlockLiquid(b1) && b1 !== BlockType.LAVA,
        headClear: !isBlockSolid(b2) && !isBlockLiquid(b2) && b2 !== BlockType.LAVA,
      });

      if (!safe) continue;

      // Departure burst (deep violet + bright magenta warp particles)
      this.spawnFxBurst(c.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x6d28d9, 10);
      this.spawnFxBurst(c.position.clone().add(new THREE.Vector3(0, 1.6, 0)), 0xe879f9, 8);

      c.position.set(bx + 0.5, by, bz + 0.5);
      c.velocity.set(0, 0, 0);
      c.onGround = true;
      c.yaw = Math.atan2(anchorPos.x - c.position.x, anchorPos.z - c.position.z);
      c.rig.root.position.copy(c.position);
      c.rig.root.rotation.y = c.yaw;
      c.teleportFadeTimer = 0.28;

      // Arrival burst + cooldown gate
      this.spawnFxBurst(c.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xa855f7, 10);
      this.spawnFxBurst(c.position.clone().add(new THREE.Vector3(0, 1.8, 0)), 0xf5d0fe, 8);
      const cd =
        ENDERMAN_TELEPORT_COOLDOWN_MIN +
        Math.random() * (ENDERMAN_TELEPORT_COOLDOWN_MAX - ENDERMAN_TELEPORT_COOLDOWN_MIN);
      this.teleportCooldowns.set(c.id, cd);
      return true;
    }

    // No safe spot available: keep Enderman right where it is with a brief retry cooldown
    this.teleportCooldowns.set(c.id, 1.8);
    return false;
  }

  private shouldAttackPlayer(
    c: Creature,
    dist: number,
    isNight: boolean,
    playerPos: THREE.Vector3,
    gameMode: GameMode = 'survival',
    playerWearsGold = false
  ): boolean {
    if (!shouldMobTargetPlayer(gameMode)) return false;
    if (c.tamed || dist > c.profile.detectRange) return false;

    // VARKUN: neutral when player wears gold armor (unless provoked!)
    if (c.profile.goldNeutral) {
      if (c.angryTimer > 0) return true;
      return !playerWearsGold && dist < 13.5;
    }

    // Spiders & Cave Spiders: hostile during world nighttime, neutral during daytime unless provoked
    if (isSpiderSpecies(c.kind)) {
      return isSpiderHostileToPlayer({
        isNight,
        angryTimer: c.angryTimer,
        dist,
        detectRange: c.profile.detectRange,
        gameMode,
      });
    }

    // Polar Bear adult fiercely defends nearby Polar Bear Cubs!
    if (c.kind === 'polar_bear' && !c.isBaby) {
      const cubNearby = this.creatures.some(
        (other) =>
          other.kind === 'polar_bear' &&
          other.isBaby &&
          other.position.distanceTo(playerPos) < 5.5 &&
          other.position.distanceTo(c.position) < 12
      );
      if (cubNearby) return true;
    }

    if (c.angryTimer > 0) return true;
    if (!c.hostile) return false;

    // Standard Zombies attack primarily at night or when provoked/close
    if (c.kind === 'undead_zombie' || c.kind === 'baby_zombie' || c.kind === 'zombie_villager') {
      return isNight || dist < 7.5 || c.hp < c.maxHp;
    }
    return true;
  }

  private hasNearbySpider(x: number, y: number, z: number, minSpacing: number): boolean {
    const minSq = minSpacing * minSpacing;
    for (const c of this.creatures) {
      if (!isSpiderSpecies(c.kind)) continue;
      const dx = c.position.x - x;
      const dy = c.position.y - y;
      const dz = c.position.z - z;
      if (dx * dx + dy * dy + dz * dz < minSq) return true;
    }
    return false;
  }

  private maintainAdaptiveSpawns(
    world: VoxelWorld,
    playerPos: THREE.Vector3,
    isNight: boolean,
    gameMode: GameMode = 'survival'
  ) {
    if (world.dimension === 'void') return;
    const allowHostiles = shouldSpawnHostileMobs(gameMode);
    const cap = this.getQualityCap();
    if (this.creatures.length >= cap.total) return;

    let passiveCount = 0;
    let hostileCount = 0;
    for (const c of this.creatures) {
      if (c.hostile) hostileCount++;
      else passiveCount++;
    }

    const wantHostile =
      allowHostiles &&
      hostileCount < cap.hostile &&
      (isNight ? Math.random() < 0.72 : Math.random() < 0.25);
    const wantPassive = !wantHostile && passiveCount < cap.passive;
    if (!wantHostile && !wantPassive) return;

    // Underground caves in Overworld may spawn Spiders at any time (day or night) in Survival only
    if (
      allowHostiles &&
      world.dimension === 'overworld' &&
      wantHostile &&
      (!isNight ? Math.random() < 0.55 : Math.random() < 0.2)
    ) {
      const cavePos = findDarkCaveSpiderSpawnPos(world, playerPos, world.getTorchPositions(), {
        maxY: CHUNK_HEIGHT,
      });
      if (cavePos && !this.hasNearbySpider(cavePos.x, cavePos.y, cavePos.z, MIN_SPIDER_SPAWN_SPACING)) {
        const caveBiome = world.getBiomeAt(cavePos.x, cavePos.z);
        const spiderSpecies: MobSpeciesId = Math.random() < 0.35 ? 'cave_spider' : 'spider';
        this.spawnCreatureAt(spiderSpecies, cavePos.x, cavePos.y, cavePos.z, { biome: caveBiome });
        return;
      }
    }

    const angle = Math.random() * Math.PI * 2;
    const dist = 18 + Math.random() * 18;
    const sx = playerPos.x + Math.cos(angle) * dist;
    const sz = playerPos.z + Math.sin(angle) * dist;
    if (world.dimension === 'inferno' && !world.isChunkLoadedAt(sx, sz)) return;
    const biome = world.getBiomeAt(sx, sz);

    // Occasional Add-on custom creature spawn matching biome & hostility slot
    if (this.addonMobs.length > 0 && Math.random() < 0.28) {
      const matchingAddon = this.addonMobs.filter(
        (m) => m.biomes.includes(biome) && m.hostile === wantHostile
      );
      if (matchingAddon.length > 0) {
        const picked = matchingAddon[Math.floor(Math.random() * matchingAddon.length)];
        const sy = world.getSurfaceY(Math.floor(sx), Math.floor(sz));
        if (sy > 2 && sy < CHUNK_HEIGHT - 3 && !isBlockLiquid(world.getBlock(Math.floor(sx), sy, Math.floor(sz)))) {
          const speciesId: MobSpeciesId =
            picked.baseSpecies === 'slime' ? 'slime_medium' : picked.baseSpecies;
          const base = this.spawnCreatureAt(speciesId, sx, sy + 1.02, sz, { biome });
          base.name = picked.displayName;
          base.maxHp = picked.maxHp;
          base.hp = picked.maxHp;
          base.hostile = picked.hostile;
          base.rig.visualRoot.scale.multiplyScalar(picked.scale);
          base.radius *= picked.scale;
          base.height *= picked.scale;
          base.profile = {
            ...base.profile,
            displayName: picked.displayName,
            walkSpeed: picked.walkSpeed,
            chaseSpeed: picked.walkSpeed * 1.45,
            attackDamage: picked.attackDamage,
            drops: [{ item: picked.dropItem, min: 1, max: 2, chance: 1 }],
          };
          // Apply custom tint cleanly to cloned mesh materials so base mobs stay untouched
          const tint = new THREE.Color(picked.tintColor);
          base.rig.root.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (mesh.isMesh && mesh.material instanceof THREE.MeshStandardMaterial) {
              const cloned = mesh.material.clone();
              cloned.color.lerp(tint, 0.58);
              mesh.material = cloned;
            }
          });
          return;
        }
      }
    }

    const activeBossCount = this.creatures.filter((c) => c.profile.bossRare).length;
    const candidates = Object.values(MOB_PROFILES).filter((p) => {
      if (!p.naturalSpawn || p.spawnWeight <= 0) return false;
      if (p.bossRare && activeBossCount >= 1) return false;
      const isHostile = p.disposition === 'hostile';
      if (wantHostile && !isHostile) return false;
      if (wantPassive && isHostile) return false;
      if (!p.biomes.includes(biome)) return false;
      if (p.spawnTime === 'night' && !isNight) return false;
      if (p.spawnTime === 'day' && isNight) return false;
      if ((isSpiderSpecies(p.id) || p.id === 'spider_jockey') && !canSpiderSpawnOnSurface(isNight)) {
        return false;
      }
      return true;
    });

    if (candidates.length === 0) {
      // During daytime in Overworld biomes with no daytime surface hostiles, still check dark caves as fallback
      if (world.dimension === 'overworld' && wantHostile && !isNight) {
        const cavePos = findDarkCaveSpiderSpawnPos(world, playerPos, world.getTorchPositions(), {
          maxY: CHUNK_HEIGHT,
        });
        if (cavePos && !this.hasNearbySpider(cavePos.x, cavePos.y, cavePos.z, MIN_SPIDER_SPAWN_SPACING)) {
          const caveBiome = world.getBiomeAt(cavePos.x, cavePos.z);
          const spiderSpecies: MobSpeciesId = Math.random() < 0.35 ? 'cave_spider' : 'spider';
          this.spawnCreatureAt(spiderSpecies, cavePos.x, cavePos.y, cavePos.z, { biome: caveBiome });
        }
      }
      return;
    }

    // Authentic rare Overworld nighttime Enderman spawn so players can hunt Ender Pearls in Overworld too
    if (
      world.dimension === 'overworld' &&
      isNight &&
      wantHostile &&
      Math.random() < 0.12 &&
      !this.creatures.some(
        (c) => c.kind === 'endermen' && c.position.distanceTo(playerPos) < 42
      )
    ) {
      const eY = this.findSafeSpawnY(world, sx, sz, MOB_PROFILES.endermen);
      if (eY !== null) {
        this.spawnCreatureAt('endermen', sx, eY, sz, { biome });
        return;
      }
    }

    let totalWeight = 0;
    for (const p of candidates) totalWeight += p.spawnWeight;
    let roll = Math.random() * totalWeight;
    let chosen = candidates[0];
    for (const p of candidates) {
      roll -= p.spawnWeight;
      if (roll <= 0) {
        chosen = p;
        break;
      }
    }

    const spawnY = this.findSafeSpawnY(world, sx, sz, chosen);
    if (spawnY === null) return;

    // Prevent duplicate/clustered spider spawns when transitioning to night
    if (
      (isSpiderSpecies(chosen.id) || chosen.id === 'spider_jockey') &&
      this.hasNearbySpider(sx, spawnY, sz, MIN_SPIDER_SPAWN_SPACING)
    ) {
      return;
    }

    this.spawnCreatureAt(chosen.id, sx, spawnY, sz, { biome });
  }

  private maintainInfernoStructureSpawns(
    world: VoxelWorld,
    playerPos: THREE.Vector3,
    gameMode: GameMode = 'survival'
  ) {
    if (world.dimension !== 'inferno' || !shouldSpawnHostileMobs(gameMode)) return;
    const cap = this.getQualityCap();
    if (this.creatures.length >= cap.total) return;

    const sites = world.getInfernoStructuresNear(playerPos.x, playerPos.z, 54);
    for (const site of sites) {
      if (this.creatures.length >= cap.total) break;
      if (!world.isChunkLoadedAt(site.anchorX, site.anchorZ)) continue;
      let roster: MobSpeciesId[] = [];
      let localCap = 3;
      switch (site.kind) {
        case 'infernal_fortress':
          roster = ['blaze', 'blaze', 'flarex', 'kratos', 'skeleton'];
          localCap = 4;
          break;
        case 'bastion_ruin':
          roster = ['varkun', 'kumbaron'];
          localCap = 3;
          break;
        case 'fungal_den':
          roster = ['boarox'];
          localCap = 2;
          break;
        case 'abandoned_settlement':
          roster = ['gravemaw'];
          localCap = 3;
          break;
        case 'deep_volcanic_lair':
          roster = ['dracula'];
          localCap = 1;
          break;
        case 'lava_pier':
          roster = ['ashwalker'];
          localCap = 2;
          break;
      }
      const nearby = this.creatures.filter(
        (c) =>
          roster.includes(c.kind) &&
          Math.hypot(c.position.x - site.anchorX, c.position.z - site.anchorZ) < 18
      ).length;
      if (nearby >= localCap) continue;
      if (site.kind === 'deep_volcanic_lair' && this.creatures.some((c) => c.kind === 'dracula')) {
        continue;
      }
      const picked = roster[Math.floor(Math.random() * roster.length)];
      const ox = (Math.random() - 0.5) * 10;
      const oz = (Math.random() - 0.5) * 10;
      const sx = site.anchorX + ox;
      const sz = site.anchorZ + oz;
      if (!world.isChunkLoadedAt(sx, sz)) continue;
      const sy = this.findSafeSpawnY(world, sx, sz, MOB_PROFILES[picked]);
      if (sy !== null) {
        this.spawnCreatureAt(picked, sx, sy, sz, { biome: world.getBiomeAt(sx, sz) });
      }
    }
  }

  public clear() {
    this.mountedHorseId = null;
    for (const c of this.creatures) {
      this.group.remove(c.rig.root);
      disposeMobRig(c.rig);
    }
    this.creatures = [];

    for (const a of this.arrows) {
      this.group.remove(a.mesh);
      a.mesh.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          ((o as THREE.Mesh).material as THREE.Material).dispose();
        }
      });
    }
    this.arrows = [];

    for (const p of this.fxParticles) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.fxParticles = [];
  }

  public dispose() {
    this.clear();
    this.sharedArrowShaftGeo.dispose();
    this.sharedArrowTipGeo.dispose();
    this.sharedOrbGeo.dispose();
    this.sharedFireballGeo.dispose();
    this.sharedFxGeo.dispose();
  }
}
