import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  BLOCK_DEFS,
  createItemSlot,
  getFuelSeconds,
  getItemDef,
  isBlockClimbable,
  isBlockLiquid,
  isBlockSolid,
} from './blocks';
import { findSmeltRecipe } from './crafting';
import { CreatureManager } from './creatures';
import { EnvironmentSystem } from './environment';
import { MenuShowcaseScene } from './menuShowcase';
import {
  canAccessCreativeCatalogue,
  canBreakBlockInMode,
  computeModeTransitionState,
  getModeCapabilities,
  normalizeGameMode,
  shouldConsumeItem,
  shouldDamageTool,
} from './gameModeRules';
import {
  computeWaterVerticalVelocity,
  findAccessibleWaterExitLedge,
  samplePlayerWaterState,
  WATER_EXIT_AIR_SPEED,
  WATER_EXIT_BOOST_DURATION,
  WATER_GRAVITY,
  WATER_SURFACE_SWIM_SPEED,
  WATER_SWIM_SPEED,
} from './waterPhysics';
import { MobSpeciesId } from './mobs/mobRegistry';
import {
  CHEST_SLOTS_COUNT,
  createEmptyChestSlots,
  createEmptyEquipment,
  createEmptyFurnaceState,
  createStarterInventory,
  createStarterInventoryForMode,
  emptySlot,
  loadSavedWorld,
  normalizeInventory,
  PLAYER_INVENTORY_SIZE,
  saveWorld,
} from './storage';
import { createBlockAtlasTexture, createCrackTextures } from './textures';
import {
  ActiveEffect,
  ArmorSlotType,
  BlockType,
  DamageCause,
  EquipmentState,
  FurnaceState,
  GameMode,
  GameScreen,
  GameSettings,
  HudSnapshot,
  InventorySlot,
  ItemId,
  PotionEffectType,
  WorldSaveData,
} from './types';
import { CHUNK_HEIGHT, VoxelWorld } from './world';

// Module-level reusable math helpers (zero per-frame GC)
const _lookDir = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export type SlotAddress =
  | { kind: 'player'; index: number }
  | { kind: 'equipment'; slot: ArmorSlotType }
  | { kind: 'chest'; index: number }
  | { kind: 'furnace'; slot: 'input' | 'fuel' | 'output' };

interface DebrisParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  life: number;
  maxLife: number;
}

interface DroppedItemEntity {
  id: number;
  slot: InventorySlot;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  pickupDelay: number;
  phase: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onScreenChange: (screen: GameScreen) => void;
  onDamageFlash: () => void;
  onContextLost: (lost: boolean) => void;
  onMenuSceneReady?: () => void;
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
    return false;
  }
}

function getColorForItem(item: ItemId): number {
  if (typeof item === 'number') {
    const map: Partial<Record<BlockType, number>> = {
      [BlockType.GRASS]: 0x559e38,
      [BlockType.DIRT]: 0x855c3c,
      [BlockType.STONE]: 0x7b8087,
      [BlockType.COBBLESTONE]: 0x6f747b,
      [BlockType.SAND]: 0xdfd098,
      [BlockType.RED_SAND]: 0xc86d3b,
      [BlockType.WOOD]: 0x694c2e,
      [BlockType.BIRCH_WOOD]: 0xecebe4,
      [BlockType.SPRUCE_WOOD]: 0x3f2a18,
      [BlockType.CHERRY_WOOD]: 0x592e3b,
      [BlockType.PLANKS]: 0xbc9156,
      [BlockType.LEAVES]: 0x2e6f22,
      [BlockType.TORCH]: 0xf97316,
      [BlockType.LANTERN]: 0xf59e0b,
      [BlockType.CAMPFIRE]: 0xea580c,
      [BlockType.CRAFTING_TABLE]: 0xb9894b,
      [BlockType.FURNACE]: 0x6b7280,
      [BlockType.CHEST]: 0x9c6b36,
      [BlockType.GLASS]: 0xbae6fd,
      [BlockType.SNOW]: 0xf1f5f9,
      [BlockType.ICE]: 0x7dd3fc,
      [BlockType.COAL_ORE]: 0x2c3038,
      [BlockType.IRON_ORE]: 0xd8b295,
      [BlockType.COPPER_ORE]: 0xea580c,
      [BlockType.GOLD_ORE]: 0xf6cc36,
      [BlockType.REDSTONE_ORE]: 0xef4444,
      [BlockType.LAPIS_ORE]: 0x2563eb,
      [BlockType.DIAMOND_ORE]: 0x38bdf8,
      [BlockType.EMERALD_ORE]: 0x10b981,
      [BlockType.CRYSTAL_ORE]: 0xc084fc,
      [BlockType.OBSIDIAN]: 0x221938,
      [BlockType.BRICKS]: 0xa3483b,
      [BlockType.WOOL_WHITE]: 0xf1f5f9,
      [BlockType.WOOL_RED]: 0xdc2626,
      [BlockType.WOOL_BLUE]: 0x2563eb,
      [BlockType.WOOL_GREEN]: 0x16a34a,
      [BlockType.CACTUS]: 0x347d2d,
      [BlockType.PUMPKIN]: 0xea580c,
      [BlockType.MELON]: 0x4d7c0f,
      [BlockType.BED]: 0xdc2626,
      [BlockType.RESPAWN_ANCHOR]: 0xc084fc,
    };
    return map[item as BlockType] ?? 0x94a3b8;
  }
  const def = getItemDef(item);
  if (def?.iconPrimary) {
    return parseInt(def.iconPrimary.slice(1), 16);
  }
  return 0x94a3b8;
}

export class BlockverseEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envMapTex: THREE.Texture | null = null;

  private atlasTexture: THREE.CanvasTexture;
  private crackTextures: THREE.CanvasTexture[];
  private world!: VoxelWorld;
  private env!: EnvironmentSystem;
  private creatures!: CreatureManager;
  private menuShowcase: MenuShowcaseScene | null = null;
  private menuReadyNotified = false;
  public readonly sound = new SoundEngine();

  private screen: GameScreen = 'menu';
  private gameMode: GameMode = 'survival';
  private settings: GameSettings;

  // Selection & mining visuals
  private highlightBox: THREE.LineSegments;
  private crackBox: THREE.Mesh;
  private crackMat: THREE.MeshBasicMaterial;

  // Held viewmodel
  private handPivot: THREE.Group;
  private handMesh: THREE.Mesh;
  private handBlockMesh: THREE.Mesh;
  private handToolMesh: THREE.Group;
  private swingProgress = 0;

  // Instanced block-break debris pool
  private debrisMesh: THREE.InstancedMesh;
  private debrisPool: DebrisParticle[] = [];

  // 3D Dropped collectible items
  private dropsGroup = new THREE.Group();
  private droppedItems: DroppedItemEntity[] = [];
  private nextDropId = 1;
  private sharedDropGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);

  // Persistent world block entities (Chests & Furnaces)
  private chests = new Map<string, InventorySlot[]>();
  private furnaces = new Map<string, FurnaceState>();
  private activeChestPos: string | null = null;
  private activeFurnacePos: string | null = null;
  private spawnOverride: { x: number; y: number; z: number } | null = null;

  // Player state
  private playerPos = new THREE.Vector3(0.5, 24, 0.5);
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private onGround = false;
  private highestYBeforeFall = 24;
  private eyeHeight = 1.62;
  private walkBobPhase = 0;
  private footstepAccum = 0;
  private isGliding = false;
  private isFlying = false;
  private lastSpaceDownMs = 0;

  private health = 20;
  private readonly maxHealth = 20;
  private hunger = 20;
  private readonly maxHunger = 20;
  private oxygen = 10;
  private readonly maxOxygen = 10;
  private oxygenAccum = 0;
  private drownTickAccum = 0;
  private burnTimer = 0;
  private burnTickAccum = 0;
  private deathCause: DamageCause | null = null;
  private deathMessage: string | null = null;
  private elapsedWaterTime = 0;
  private waterExitBoostTimer = 0;
  private waterExitCooldown = 0;

  private hungerDrainAccum = 0;
  private regenAccum = 0;
  private potionRegenAccum = 0;
  private poisonTickAccum = 0;
  private starveAccum = 0;

  private xp = 0;
  private level = 1;
  private activeEffects: ActiveEffect[] = [];

  private inventory: InventorySlot[] = createStarterInventory();
  private equipment: EquipmentState = createEmptyEquipment();
  private selectedHotbar = 0;

  // Mining state
  private miningTargetKey: string | null = null;
  private miningProgress = 0;
  private miningHitSoundTimer = 0;
  private creativeBreakCooldown = 0;
  private placeCooldown = 0;
  private attackCooldown = 0;

  // Controls state
  private keys = new Set<string>();
  private mouseMineDown = false;
  private pointerLocked = false;
  private isDraggingLook = false;
  private dragMoved = false;
  private lastDragX = 0;
  private lastDragY = 0;

  // Touch & Gyroscope inputs
  private joyX = 0;
  private joyY = 0;
  private touchJump = false;
  private touchMine = false;
  private touchCrouch = false;
  private touchFlyUp = false;
  private touchFlyDown = false;
  private lastGyroAlpha: number | null = null;
  private lastGyroBeta: number | null = null;
  private lastGyroGamma: number | null = null;

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private hudEmitAccum = 0;
  private autoSaveAccum = 0;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private menuOrbitAngle = 0;
  private toastMessage: string | null = null;
  private toastTimer = 0;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && initialSettings.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && initialSettings.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyRendererPixelRatio();
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      initialSettings.fov,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.08,
      240
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.up.set(0, 1, 0);
    this.scene.add(this.camera);
    this.scene.add(this.dropsGroup);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMapTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMapTex;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();

    const { texture } = createBlockAtlasTexture();
    this.atlasTexture = texture;
    this.crackTextures = createCrackTextures();

    const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.005, 1.005, 1.005));
    const hlMat = new THREE.LineBasicMaterial({
      color: 0x090d14,
      transparent: true,
      opacity: 0.92,
      depthTest: true,
    });
    this.highlightBox = new THREE.LineSegments(hlGeo, hlMat);
    this.highlightBox.visible = false;
    this.highlightBox.renderOrder = 4;
    this.scene.add(this.highlightBox);

    const crackGeo = new THREE.BoxGeometry(1.01, 1.01, 1.01);
    this.crackMat = new THREE.MeshBasicMaterial({
      map: this.crackTextures[0],
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.crackBox = new THREE.Mesh(crackGeo, this.crackMat);
    this.crackBox.visible = false;
    this.crackBox.renderOrder = 5;
    this.scene.add(this.crackBox);

    // Held viewmodel
    this.handPivot = new THREE.Group();
    this.handPivot.position.set(0.42, -0.36, -0.62);
    this.camera.add(this.handPivot);

    this.handMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.16, 0.44),
      new THREE.MeshStandardMaterial({ color: 0xdcb08a, roughness: 0.78 })
    );
    this.handMesh.rotation.set(0.25, -0.25, 0.1);
    this.handPivot.add(this.handMesh);

    this.handBlockMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 })
    );
    this.handBlockMesh.rotation.set(0.2, 0.55, 0.08);
    this.handBlockMesh.visible = false;
    this.handPivot.add(this.handBlockMesh);

    this.handToolMesh = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.42, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x7c5328, roughness: 0.88 })
    );
    const tip = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.07, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.45 })
    );
    tip.position.set(0, 0.18, 0);
    this.handToolMesh.add(handle, tip);
    this.handToolMesh.rotation.set(-0.35, -0.35, 0.25);
    this.handToolMesh.visible = false;
    this.handPivot.add(this.handToolMesh);

    // Instanced debris particle pool
    const debrisGeo = new THREE.BoxGeometry(0.15, 0.15, 0.15);
    const debrisMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const poolSize = 48;
    this.debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, poolSize);
    this.debrisMesh.frustumCulled = false;
    for (let i = 0; i < poolSize; i++) {
      this.debrisPool.push({
        active: false,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        life: 0,
        maxLife: 0.6,
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, _dummy.matrix);
      this.debrisMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.debrisMesh);

    this.env = new EnvironmentSystem(this.scene, this.settings.quality, this.isSoftwareGl);
    this.env.setWeatherMode(this.settings.weatherMode);
    this.sound.setSettings(this.settings.volume, this.settings.muted);

    const saved = loadSavedWorld();
    if (saved) {
      this.loadWorldFromSave(saved);
    } else {
      this.createNewWorld(Math.floor(Math.random() * 899999 + 100000));
    }

    try {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      this.menuShowcase = new MenuShowcaseScene(
        this.atlasTexture,
        this.envMapTex,
        w / h,
        this.settings.quality,
        this.isSoftwareGl
      );
    } catch {
      this.menuShowcase = null;
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
      if (this.menuShowcase) {
        this.renderer.compile(this.menuShowcase.scene, this.menuShowcase.camera);
      }
    }

    this.bindEvents();
    this.updateHeldVisual();
    this.emitHud();
    this.startLoop();
  }

  private getRenderDistance(): number {
    if (this.settings.quality === 'high') return 4;
    if (this.settings.quality === 'medium') return 3;
    return 2;
  }

  private applyRendererPixelRatio() {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const maxDpr =
      this.settings.quality === 'high' ? 2 : this.settings.quality === 'medium' ? 1.5 : 1.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  }

  public async requestGyroPermission(): Promise<boolean> {
    try {
      const doe = window.DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (doe && typeof doe.requestPermission === 'function') {
        const result = await doe.requestPermission();
        return result === 'granted';
      }
      return true;
    } catch {
      return false;
    }
  }

  public applySettings(next: GameSettings) {
    const gyroChanged = next.gyroscope !== this.settings.gyroscope;
    this.settings = { ...next };
    if (gyroChanged) {
      this.lastGyroAlpha = null;
      this.lastGyroBeta = null;
      this.lastGyroGamma = null;
    }
    this.camera.fov = next.fov;
    this.camera.updateProjectionMatrix();
    this.applyRendererPixelRatio();

    const shadows = !this.isSoftwareGl && next.quality !== 'low';
    this.renderer.shadowMap.enabled = shadows;
    this.env.configureShadowQuality(next.quality);
    this.env.setWeatherMode(next.weatherMode);
    this.menuShowcase?.configureQuality(next.quality, this.isSoftwareGl);
    if (this.world) this.world.setShadowsEnabled(shadows);
    if (this.creatures) {
      this.creatures.setShadowsEnabled(shadows);
      this.creatures.setQuality(next.quality);
    }

    this.sound.setSettings(next.volume, next.muted);
    this.emitHud();
  }

  private clearDrops() {
    for (const d of this.droppedItems) {
      this.dropsGroup.remove(d.mesh);
      (d.mesh.material as THREE.Material).dispose();
    }
    this.droppedItems = [];
  }

  private resetSceneEntities(seed: number, modified?: Array<[string, number]>) {
    this.clearDrops();
    this.chests.clear();
    this.furnaces.clear();
    this.activeChestPos = null;
    this.activeFurnacePos = null;

    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
    }
    if (this.creatures) {
      this.scene.remove(this.creatures.group);
      this.creatures.dispose();
    }

    const shadows = !this.isSoftwareGl && this.settings.quality !== 'low';
    this.world = new VoxelWorld(seed, this.atlasTexture, shadows, modified);
    this.scene.add(this.world.group);

    this.creatures = new CreatureManager();
    this.creatures.setQuality(this.settings.quality);
    this.scene.add(this.creatures.group);
  }

  private syncCameraToPlayer(bobY = 0) {
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(
      this.playerPos.x,
      this.playerPos.y + this.eyeHeight + bobY,
      this.playerPos.z
    );
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(this.camera.rotation);
  }

  public getGameMode(): GameMode {
    return this.gameMode;
  }

  public setGameMode(nextMode: GameMode, showToast = true) {
    const normalized = normalizeGameMode(nextMode);
    if (normalized === this.gameMode) return;

    const transition = computeModeTransitionState({
      fromMode: this.gameMode,
      toMode: normalized,
      playerY: this.playerPos.y,
      isFlying: this.isFlying,
      health: this.health,
      maxHealth: this.maxHealth,
      hunger: this.hunger,
      maxHunger: this.maxHunger,
      oxygen: this.oxygen,
      maxOxygen: this.maxOxygen,
      burnTimer: this.burnTimer,
      activeEffects: this.activeEffects,
    });

    this.gameMode = transition.gameMode;
    this.isFlying = transition.isFlying;
    this.highestYBeforeFall = transition.highestYBeforeFall;
    this.health = transition.health;
    this.hunger = transition.hunger;
    this.oxygen = transition.oxygen;
    this.burnTimer = transition.burnTimer;
    this.activeEffects = transition.activeEffects;

    if (this.gameMode === 'survival') {
      this.touchFlyUp = false;
      this.touchFlyDown = false;
      this.playerVel.y = Math.min(0, this.playerVel.y);
      this.miningProgress = 0;
      this.miningTargetKey = null;
      this.crackBox.visible = false;
    } else {
      this.creatures?.calmHostiles();
      this.deathCause = null;
      this.deathMessage = null;
      this.drownTickAccum = 0;
      this.burnTickAccum = 0;
      this.starveAccum = 0;
    }

    this.saveNow(false);
    if (showToast) {
      this.showToast(
        this.gameMode === 'creative' ? 'Switched to Creative Mode' : 'Switched to Survival Mode'
      );
    } else {
      this.emitHud();
    }
  }

  public toggleFlight(forceState?: boolean) {
    if (!getModeCapabilities(this.gameMode).canFly) {
      this.isFlying = false;
      this.touchFlyUp = false;
      this.touchFlyDown = false;
      return;
    }

    const nextFlying = forceState !== undefined ? forceState : !this.isFlying;
    if (nextFlying === this.isFlying) return;

    if (nextFlying) {
      if (this.creatures.getMountedHorse()) {
        this.creatures.dismountHorse();
      }
      this.isFlying = true;
      this.isGliding = false;
      this.touchCrouch = false;
      if (this.onGround) {
        this.playerVel.y = 3.2;
        this.onGround = false;
      } else {
        this.playerVel.y = Math.max(0, this.playerVel.y);
      }
    } else {
      this.isFlying = false;
      this.touchFlyUp = false;
      this.touchFlyDown = false;
      this.highestYBeforeFall = this.playerPos.y;
      this.playerVel.y = Math.min(0, this.playerVel.y);
    }
    this.emitHud();
  }

  public createNewWorld(seed?: number, mode: GameMode = 'survival') {
    const finalSeed = seed ?? Math.floor(Math.random() * 899999 + 100000);
    this.gameMode = normalizeGameMode(mode);
    this.isFlying = false;
    this.touchFlyUp = false;
    this.touchFlyDown = false;
    this.creativeBreakCooldown = 0;
    this.resetSceneEntities(finalSeed);

    const roughSpawn = this.world.getSpawnPosition();
    this.world.pregenerateAround(roughSpawn, Math.min(2, this.getRenderDistance()));
    const safeSpawn = this.world.findSafeSpawnPosition(roughSpawn.x, roughSpawn.z);

    this.spawnOverride = null;
    this.waterExitBoostTimer = 0;
    this.waterExitCooldown = 0;
    this.playerPos.copy(safeSpawn);
    this.playerVel.set(0, 0, 0);
    this.onGround = true;
    this.highestYBeforeFall = safeSpawn.y;
    // Start facing cleanly forward with level horizontal horizon
    this.yaw = 0;
    this.pitch = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;

    this.health = this.maxHealth;
    this.hunger = this.maxHunger;
    this.oxygen = this.maxOxygen;
    this.burnTimer = 0;
    this.deathCause = null;
    this.deathMessage = null;
    this.xp = 0;
    this.level = 1;
    this.activeEffects = [];
    this.inventory = createStarterInventoryForMode(this.gameMode);
    this.equipment = createEmptyEquipment();
    this.selectedHotbar = 0;

    this.env.timeOfDay = 0.34;
    this.env.dayCount = 1;
    this.env.isRaining = this.settings.weatherMode === 'rain';

    this.world.pregenerateAround(this.playerPos, Math.min(2, this.getRenderDistance()));
    this.creatures.spawnInitial(this.world, this.playerPos, this.env.isNight());
    this.creatures.setShadowsEnabled(!this.isSoftwareGl && this.settings.quality !== 'low');

    this.syncCameraToPlayer(0);
    this.updateHeldVisual();
    this.emitHud();
  }

  public loadWorldFromSave(save: WorldSaveData) {
    this.gameMode = normalizeGameMode(save.gameMode);
    this.isFlying = this.gameMode === 'creative' ? Boolean(save.player.isFlying) : false;
    this.touchFlyUp = false;
    this.touchFlyDown = false;
    this.creativeBreakCooldown = 0;
    this.resetSceneEntities(save.seed, save.modifiedBlocks);

    this.spawnOverride = save.spawnOverride ?? null;
    this.waterExitBoostTimer = 0;
    this.waterExitCooldown = 0;
    this.playerPos.set(save.player.x, save.player.y, save.player.z);
    this.playerVel.set(0, 0, 0);
    this.yaw = Number.isFinite(save.player.yaw) ? save.player.yaw : 0;
    this.pitch = Number.isFinite(save.player.pitch)
      ? THREE.MathUtils.clamp(save.player.pitch, -Math.PI / 2 + 0.05, Math.PI / 2 - 0.05)
      : 0;
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;

    this.health = THREE.MathUtils.clamp(save.player.health ?? 20, 1, this.maxHealth);
    this.hunger = THREE.MathUtils.clamp(save.player.hunger ?? 20, 0, this.maxHunger);
    this.oxygen = this.maxOxygen;
    this.burnTimer = 0;
    this.deathCause = null;
    this.deathMessage = null;
    this.selectedHotbar = THREE.MathUtils.clamp(save.player.selectedHotbar ?? 0, 0, 8);
    this.xp = save.player.xp ?? 0;
    this.level = save.player.level ?? 1;
    this.activeEffects = [];

    this.inventory = normalizeInventory(save.inventory);
    this.equipment = save.equipment
      ? { ...createEmptyEquipment(), ...save.equipment }
      : createEmptyEquipment();

    if (save.chests) {
      for (const [k, slots] of save.chests) {
        const padded = createEmptyChestSlots();
        for (let i = 0; i < Math.min(slots.length, CHEST_SLOTS_COUNT); i++) {
          padded[i] = { ...slots[i] };
        }
        this.chests.set(k, padded);
      }
    }
    if (save.furnaces) {
      for (const [k, f] of save.furnaces) {
        this.furnaces.set(k, {
          ...createEmptyFurnaceState(),
          ...f,
          input: { ...f.input },
          fuel: { ...f.fuel },
          output: { ...f.output },
        });
      }
    }

    this.env.dayCount = save.dayCount ?? 1;
    this.env.timeOfDay = save.timeOfDay ?? 0.34;
    this.env.isRaining = Boolean(save.isRaining);

    this.world.pregenerateAround(this.playerPos, Math.min(2, this.getRenderDistance()));
    // Guarantee loaded position is not stuck inside blocks or fallen into void
    if (
      !Number.isFinite(this.playerPos.x) ||
      !Number.isFinite(this.playerPos.y) ||
      !Number.isFinite(this.playerPos.z) ||
      this.playerPos.y < 2 ||
      this.collidesAt(this.playerPos.x, this.playerPos.y, this.playerPos.z, 1.72)
    ) {
      const recoveredY = this.world.findSafeStandingY(
        this.playerPos.x,
        this.playerPos.z,
        Math.max(2, this.playerPos.y)
      );
      if (recoveredY !== null) {
        this.playerPos.y = recoveredY;
      } else {
        this.playerPos.copy(this.world.findSafeSpawnPosition(this.playerPos.x, this.playerPos.z));
      }
    }
    this.highestYBeforeFall = this.playerPos.y;

    this.creatures.spawnInitial(this.world, this.playerPos, this.env.isNight());
    this.creatures.setShadowsEnabled(!this.isSoftwareGl && this.settings.quality !== 'low');

    this.syncCameraToPlayer(0);
    this.updateHeldVisual();
    this.emitHud();
  }

  public saveNow(showToast = true): boolean {
    const data: WorldSaveData = {
      version: 3,
      gameMode: this.gameMode,
      seed: this.world.seed,
      savedAt: Date.now(),
      dayCount: this.env.dayCount,
      timeOfDay: this.env.timeOfDay,
      isRaining: this.env.isRaining,
      spawnOverride: this.spawnOverride,
      player: {
        x: Number(this.playerPos.x.toFixed(2)),
        y: Number(this.playerPos.y.toFixed(2)),
        z: Number(this.playerPos.z.toFixed(2)),
        yaw: Number(this.yaw.toFixed(3)),
        pitch: Number(this.pitch.toFixed(3)),
        health: Math.round(this.health),
        hunger: Math.round(this.hunger),
        selectedHotbar: this.selectedHotbar,
        xp: this.xp,
        level: this.level,
        isFlying: this.gameMode === 'creative' ? this.isFlying : false,
      },
      inventory: this.inventory.map((s) => ({ ...s })),
      equipment: {
        helmet: { ...this.equipment.helmet },
        chestplate: { ...this.equipment.chestplate },
        leggings: { ...this.equipment.leggings },
        boots: { ...this.equipment.boots },
        shield: { ...this.equipment.shield },
      },
      modifiedBlocks: this.world.exportModifiedBlocks(),
      chests: Array.from(this.chests.entries()).map(([k, arr]) => [k, arr.map((s) => ({ ...s }))]),
      furnaces: Array.from(this.furnaces.entries()).map(([k, f]) => [
        k,
        {
          ...f,
          input: { ...f.input },
          fuel: { ...f.fuel },
          output: { ...f.output },
        },
      ]),
    };
    const ok = saveWorld(data);
    if (ok && showToast) {
      this.showToast('World saved');
    }
    return ok;
  }

  public setScreen(screen: GameScreen) {
    this.screen = screen;
    this.keys.clear();
    this.mouseMineDown = false;
    this.touchMine = false;
    this.touchJump = false;
    this.touchFlyUp = false;
    this.touchFlyDown = false;
    this.joyX = 0;
    this.joyY = 0;
    this.lastGyroAlpha = null;
    this.lastGyroBeta = null;
    this.lastGyroGamma = null;

    if (screen !== 'chest') this.activeChestPos = null;
    if (screen !== 'furnace') this.activeFurnacePos = null;

    if (screen === 'playing') {
      this.sound.unlock();
      this.handPivot.visible = true;
      // Immediately clear any menu orbit lookAt roll and sync level horizon + viewport aspect
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
      this.syncCameraToPlayer(0);
      this.onResize();
    } else {
      this.handPivot.visible = false;
      this.highlightBox.visible = false;
      this.crackBox.visible = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
    this.callbacks.onScreenChange(screen);
    this.emitHud();
  }

  public requestPointerLock() {
    this.sound.unlock();
    try {
      const p = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Fallback drag-look stays active if pointer lock is restricted
    }
  }

  public respawnPlayer() {
    let dest: THREE.Vector3;
    if (this.spawnOverride) {
      const target = new THREE.Vector3(
        this.spawnOverride.x,
        this.spawnOverride.y,
        this.spawnOverride.z
      );
      this.world.pregenerateAround(target, Math.min(2, this.getRenderDistance()));
      const safeY = this.world.findSafeStandingY(target.x, target.z, target.y);
      dest =
        safeY !== null
          ? new THREE.Vector3(target.x, safeY, target.z)
          : this.world.findSafeSpawnPosition(target.x, target.z);
    } else {
      const rough = this.world.getSpawnPosition();
      this.world.pregenerateAround(rough, Math.min(2, this.getRenderDistance()));
      dest = this.world.findSafeSpawnPosition(rough.x, rough.z);
    }

    this.playerPos.copy(dest);
    this.playerVel.set(0, 0, 0);
    this.onGround = true;
    this.isFlying = false;
    this.highestYBeforeFall = this.playerPos.y;
    this.pitch = 0;
    this.targetPitch = 0;
    this.health = this.maxHealth;
    this.hunger = this.maxHunger;
    this.oxygen = this.maxOxygen;
    this.oxygenAccum = 0;
    this.drownTickAccum = 0;
    this.burnTimer = 0;
    this.burnTickAccum = 0;
    this.deathCause = null;
    this.deathMessage = null;
    this.syncCameraToPlayer(0);
    this.setScreen('playing');
    this.showToast(this.spawnOverride ? 'Respawned at saved point' : 'Respawned at surface');
  }

  public selectHotbar(index: number) {
    this.selectedHotbar = ((index % 9) + 9) % 9;
    this.updateHeldVisual();
    this.emitHud();
  }

  // --- Slot Access & Unified Drag/Drop/Split Engine ---
  private getSlotRef(addr: SlotAddress): InventorySlot | null {
    if (addr.kind === 'player') {
      return this.inventory[addr.index] ?? null;
    }
    if (addr.kind === 'equipment') {
      return this.equipment[addr.slot] ?? null;
    }
    if (addr.kind === 'chest' && this.activeChestPos) {
      const arr = this.chests.get(this.activeChestPos);
      return arr ? arr[addr.index] ?? null : null;
    }
    if (addr.kind === 'furnace' && this.activeFurnacePos) {
      const f = this.furnaces.get(this.activeFurnacePos);
      return f ? f[addr.slot] ?? null : null;
    }
    return null;
  }

  private setSlotRef(addr: SlotAddress, next: InventorySlot) {
    if (addr.kind === 'player') {
      this.inventory[addr.index] = next;
    } else if (addr.kind === 'equipment') {
      this.equipment[addr.slot] = next;
    } else if (addr.kind === 'chest' && this.activeChestPos) {
      const arr = this.chests.get(this.activeChestPos);
      if (arr) arr[addr.index] = next;
    } else if (addr.kind === 'furnace' && this.activeFurnacePos) {
      const f = this.furnaces.get(this.activeFurnacePos);
      if (f) f[addr.slot] = next;
    }
  }

  private canPlaceInAddress(addr: SlotAddress, item: ItemId | null): boolean {
    if (item === null) return true;
    const def = getItemDef(item);
    if (!def) return false;
    if (addr.kind === 'equipment') {
      return def.armorSlot === addr.slot;
    }
    if (addr.kind === 'furnace') {
      if (addr.slot === 'output') return false;
      if (addr.slot === 'fuel') return getFuelSeconds(item) > 0;
      return true;
    }
    return true;
  }

  public moveOrSwapSlot(from: SlotAddress, to: SlotAddress, splitHalf = false): boolean {
    if (
      from.kind === to.kind &&
      (('index' in from && 'index' in to && from.index === to.index) ||
        ('slot' in from && 'slot' in to && from.slot === to.slot))
    ) {
      return false;
    }

    const src = this.getSlotRef(from);
    const dst = this.getSlotRef(to);
    if (!src || !dst || src.item === null || src.count <= 0) return false;

    if (!this.canPlaceInAddress(to, src.item)) {
      this.showToast('Item cannot go in that slot');
      return false;
    }

    const def = getItemDef(src.item);
    const maxStack = def?.maxStack ?? 64;

    // Split half into empty or matching target slot
    if (splitHalf && src.count > 1 && (dst.item === null || dst.item === src.item)) {
      const half = Math.ceil(src.count / 2);
      const space = dst.item === null ? maxStack : maxStack - dst.count;
      const transfer = Math.min(half, space);
      if (transfer <= 0) return false;

      if (dst.item === null) {
        this.setSlotRef(to, { item: src.item, count: transfer });
      } else {
        dst.count += transfer;
      }
      src.count -= transfer;
      if (src.count <= 0) this.setSlotRef(from, emptySlot());
      this.updateHeldVisual();
      this.emitHud();
      return true;
    }

    // Merge identical stackable items
    if (dst.item === src.item && maxStack > 1 && dst.count < maxStack) {
      const move = Math.min(maxStack - dst.count, src.count);
      dst.count += move;
      src.count -= move;
      if (src.count <= 0) this.setSlotRef(from, emptySlot());
      this.updateHeldVisual();
      this.emitHud();
      return true;
    }

    // Full swap (verify reverse slot constraint too!)
    if (!this.canPlaceInAddress(from, dst.item)) return false;

    this.setSlotRef(from, { ...dst });
    this.setSlotRef(to, { ...src });
    this.updateHeldVisual();
    this.emitHud();
    return true;
  }

  public quickEquipOrTransfer(addr: SlotAddress): boolean {
    const src = this.getSlotRef(addr);
    if (!src || src.item === null || src.count <= 0) return false;
    const def = getItemDef(src.item);
    if (!def) return false;

    // From equipment/chest/furnace -> player inventory
    if (addr.kind !== 'player') {
      const ok = this.addSlotToInventory({ ...src });
      if (ok) {
        this.setSlotRef(addr, emptySlot());
        this.updateHeldVisual();
        this.emitHud();
      }
      return ok;
    }

    // From player -> active chest or furnace or equipment slot
    if (this.screen === 'chest' && this.activeChestPos) {
      const chest = this.chests.get(this.activeChestPos);
      if (chest) {
        for (let i = 0; i < chest.length; i++) {
          if (chest[i].item === src.item && (def.maxStack ?? 64) > chest[i].count) {
            return this.moveOrSwapSlot(addr, { kind: 'chest', index: i });
          }
        }
        for (let i = 0; i < chest.length; i++) {
          if (chest[i].item === null) {
            return this.moveOrSwapSlot(addr, { kind: 'chest', index: i });
          }
        }
      }
    }

    if (this.screen === 'furnace' && this.activeFurnacePos) {
      if (getFuelSeconds(src.item) > 0 && !findSmeltRecipe(src.item)) {
        return this.moveOrSwapSlot(addr, { kind: 'furnace', slot: 'fuel' });
      }
      if (findSmeltRecipe(src.item)) {
        return this.moveOrSwapSlot(addr, { kind: 'furnace', slot: 'input' });
      }
      if (getFuelSeconds(src.item) > 0) {
        return this.moveOrSwapSlot(addr, { kind: 'furnace', slot: 'fuel' });
      }
    }

    if (def.armorSlot) {
      return this.moveOrSwapSlot(addr, { kind: 'equipment', slot: def.armorSlot });
    }
    return false;
  }

  public takeOneItemFromPlayer(item: ItemId): InventorySlot | null {
    for (let i = 0; i < this.inventory.length; i++) {
      const s = this.inventory[i];
      if (s.item === item && s.count > 0) {
        const taken: InventorySlot = {
          item: s.item,
          count: 1,
          ...(s.durability !== undefined ? { durability: s.durability } : {}),
          ...(s.maxDurability !== undefined ? { maxDurability: s.maxDurability } : {}),
        };
        s.count -= 1;
        if (s.count <= 0) this.inventory[i] = emptySlot();
        this.updateHeldVisual();
        this.emitHud();
        return taken;
      }
    }
    return null;
  }

  public returnSlotToPlayer(slot: InventorySlot) {
    if (!slot.item || slot.count <= 0) return;
    if (!this.addSlotToInventory(slot)) {
      this.spawnDroppedItem(slot, this.playerPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 1.0);
    }
    this.updateHeldVisual();
    this.emitHud();
  }

  public completeGridCraft(item: ItemId, count: number, xpReward = 2) {
    const slot = createItemSlot(item, count);
    if (!this.addSlotToInventory(slot)) {
      this.spawnDroppedItem(slot, this.playerPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 0.8);
    }
    this.addXp(xpReward);
    this.sound.playCraft();
    const def = getItemDef(item);
    this.showToast(`Crafted ${count}x ${def?.name ?? String(item)}`);
    this.updateHeldVisual();
    this.emitHud();
  }

  public giveCreativeItem(item: ItemId, count = 64) {
    // Strictly prevent Creative item granting from leaking into Survival Mode
    if (!canAccessCreativeCatalogue(this.gameMode)) return;
    const def = getItemDef(item);
    if (!def) return;
    const amt = def.maxStack === 1 ? 1 : Math.min(def.maxStack, count);
    const slot = createItemSlot(item, amt);

    // If item already exists in hotbar, refill & select it; else fill an empty hotbar slot first
    const existingHotbarIdx = this.inventory.slice(0, 9).findIndex((s) => s.item === item);
    if (existingHotbarIdx !== -1) {
      this.inventory[existingHotbarIdx] = slot;
      this.selectedHotbar = existingHotbarIdx;
    } else if (!this.addSlotToInventory(slot)) {
      // If full, place directly into currently selected hotbar slot for effortless Creative building
      this.inventory[this.selectedHotbar] = slot;
    }

    this.sound.playCraft();
    this.showToast(`Equipped ${def.name}`);
    this.updateHeldVisual();
    this.emitHud();
  }

  public clearCreativeSlot(slotIdx: number) {
    if (!canAccessCreativeCatalogue(this.gameMode)) return;
    if (slotIdx < 0 || slotIdx >= this.inventory.length) return;
    this.inventory[slotIdx] = emptySlot();
    this.updateHeldVisual();
    this.emitHud();
  }

  public clearCreativeHotbar() {
    if (!canAccessCreativeCatalogue(this.gameMode)) return;
    for (let i = 0; i < 9; i++) {
      this.inventory[i] = emptySlot();
    }
    this.showToast('Cleared hotbar');
    this.updateHeldVisual();
    this.emitHud();
  }

  public dropPlayerSlot(slotIdx: number, dropSingle = false) {
    const slot = this.inventory[slotIdx];
    if (!slot || slot.item === null || slot.count <= 0) return;

    const dropCount = dropSingle ? 1 : slot.count;
    const dropped: InventorySlot = {
      item: slot.item,
      count: dropCount,
      ...(slot.durability !== undefined ? { durability: slot.durability } : {}),
      ...(slot.maxDurability !== undefined ? { maxDurability: slot.maxDurability } : {}),
    };

    slot.count -= dropCount;
    if (slot.count <= 0) this.inventory[slotIdx] = emptySlot();

    this.camera.getWorldDirection(_lookDir);
    const spawnPos = this.camera.position.clone().addScaledVector(_lookDir, 1.15);
    const vel = _lookDir.clone().multiplyScalar(4.8);
    vel.y += 1.6;
    this.spawnDroppedItem(dropped, spawnPos, 1.25, vel);
    this.sound.playPlace('wood');
    this.updateHeldVisual();
    this.emitHud();
  }

  private spawnDroppedItem(
    slot: InventorySlot,
    pos: THREE.Vector3,
    pickupDelay = 0.35,
    vel?: THREE.Vector3
  ) {
    if (!slot.item || slot.count <= 0) return;
    // Cap total dropped items for mobile stability
    if (this.droppedItems.length >= 42) {
      const oldest = this.droppedItems.shift();
      if (oldest) {
        this.dropsGroup.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }

    const mat = new THREE.MeshStandardMaterial({
      color: getColorForItem(slot.item),
      roughness: 0.55,
      metalness: 0.15,
    });
    const mesh = new THREE.Mesh(this.sharedDropGeo, mat);
    mesh.position.copy(pos);
    mesh.castShadow = !this.isSoftwareGl && this.settings.quality !== 'low';
    this.dropsGroup.add(mesh);

    this.droppedItems.push({
      id: this.nextDropId++,
      slot: { ...slot },
      mesh,
      pos: pos.clone(),
      vel:
        vel ??
        new THREE.Vector3(
          (Math.random() - 0.5) * 2.4,
          3.2 + Math.random() * 1.4,
          (Math.random() - 0.5) * 2.4
        ),
      age: 0,
      pickupDelay,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private updateDroppedItems(dt: number) {
    for (let i = this.droppedItems.length - 1; i >= 0; i--) {
      const d = this.droppedItems[i];
      d.age += dt;
      if (d.age > 180) {
        this.dropsGroup.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.droppedItems.splice(i, 1);
        continue;
      }

      // Gravity & simple ground landing
      d.vel.y -= 16 * dt;
      d.pos.x += d.vel.x * dt;
      d.pos.z += d.vel.z * dt;
      d.vel.x *= 0.92;
      d.vel.z *= 0.92;

      const nextY = d.pos.y + d.vel.y * dt;
      const belowBlock = this.world.getBlock(Math.floor(d.pos.x), Math.floor(nextY - 0.15), Math.floor(d.pos.z));
      if (d.vel.y <= 0 && isBlockSolid(belowBlock)) {
        d.pos.y = Math.floor(nextY - 0.15) + 1.18;
        d.vel.y = 0;
      } else {
        d.pos.y = Math.max(1.5, nextY);
      }

      // Magnetic pickup toward player
      if (d.age >= d.pickupDelay) {
        const dx = this.playerPos.x - d.pos.x;
        const dy = this.playerPos.y + 0.9 - d.pos.y;
        const dz = this.playerPos.z - d.pos.z;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (distSq < 2.4 * 2.4) {
          const pull = Math.min(1, dt * 10);
          d.pos.x += dx * pull;
          d.pos.y += dy * pull;
          d.pos.z += dz * pull;
        }
        if (distSq < 0.95 * 0.95) {
          if (this.addSlotToInventory(d.slot)) {
            this.dropsGroup.remove(d.mesh);
            (d.mesh.material as THREE.Material).dispose();
            this.droppedItems.splice(i, 1);
            this.sound.playHit('leaves');
            this.updateHeldVisual();
            this.emitHud();
            continue;
          }
        }
      }

      d.mesh.position.set(d.pos.x, d.pos.y + Math.sin(d.age * 3.4 + d.phase) * 0.08, d.pos.z);
      d.mesh.rotation.y += dt * 2.2;
    }
  }

  public addSlotToInventory(incoming: InventorySlot): boolean {
    if (!incoming.item || incoming.count <= 0) return false;
    const def = getItemDef(incoming.item);
    const maxStack = def?.maxStack ?? 64;
    let remaining = incoming.count;

    if (maxStack > 1) {
      for (const slot of this.inventory) {
        if (slot.item === incoming.item && slot.count < maxStack) {
          const add = Math.min(maxStack - slot.count, remaining);
          slot.count += add;
          remaining -= add;
          if (remaining <= 0) return true;
        }
      }
    }
    for (let i = 0; i < this.inventory.length; i++) {
      if (this.inventory[i].item === null) {
        const add = Math.min(maxStack, remaining);
        this.inventory[i] = {
          item: incoming.item,
          count: add,
          ...(incoming.durability !== undefined ? { durability: incoming.durability } : {}),
          ...(incoming.maxDurability !== undefined ? { maxDurability: incoming.maxDurability } : {}),
        };
        remaining -= add;
        if (remaining <= 0) return true;
      }
    }
    return remaining < incoming.count;
  }

  public addItemToInventory(item: ItemId, count: number): boolean {
    return this.addSlotToInventory(createItemSlot(item, count));
  }

  private addXp(amount: number) {
    if (amount <= 0) return;
    this.xp += amount;
    let needed = this.getXpToNextLevel();
    while (this.xp >= needed) {
      this.xp -= needed;
      this.level += 1;
      needed = this.getXpToNextLevel();
      this.sound.playCraft();
      this.showToast(`Level Up! Level ${this.level}`);
    }
  }

  private getXpToNextLevel(): number {
    return 20 + (this.level - 1) * 14;
  }

  private getArmorDefense(): number {
    let total = 0;
    const parts: ArmorSlotType[] = ['helmet', 'chestplate', 'leggings', 'boots', 'shield'];
    for (const p of parts) {
      const s = this.equipment[p];
      if (s.item) {
        total += getItemDef(s.item)?.armorDefense ?? 0;
      }
    }
    return total;
  }

  private damageEquippedTool(slotIdx: number, amount = 1) {
    if (!shouldDamageTool(this.gameMode)) return;
    const slot = this.inventory[slotIdx];
    if (!slot || !slot.item || slot.maxDurability === undefined) return;
    const nextDur = (slot.durability ?? slot.maxDurability) - amount;
    if (nextDur <= 0) {
      const name = getItemDef(slot.item)?.name ?? 'Tool';
      this.inventory[slotIdx] = emptySlot();
      this.sound.playBreak('stone');
      this.showToast(`${name} broke!`);
      this.updateHeldVisual();
    } else {
      slot.durability = nextDur;
    }
  }

  private damageEquippedArmor() {
    if (!shouldDamageTool(this.gameMode)) return;
    const parts: ArmorSlotType[] = ['helmet', 'chestplate', 'leggings', 'boots', 'shield'];
    for (const p of parts) {
      const s = this.equipment[p];
      if (s.item && s.maxDurability !== undefined) {
        const nextDur = (s.durability ?? s.maxDurability) - 1;
        if (nextDur <= 0) {
          const name = getItemDef(s.item)?.name ?? 'Armour';
          this.equipment[p] = emptySlot();
          this.showToast(`${name} broke!`);
        } else {
          s.durability = nextDur;
        }
      }
    }
  }

  private applyPotionEffect(type: PotionEffectType, duration: number) {
    if (type === 'healing') {
      this.health = Math.min(this.maxHealth, this.health + 10);
      return;
    }
    const labels: Record<PotionEffectType, string> = {
      healing: 'Healing',
      strength: 'Strength',
      speed: 'Swiftness',
      regeneration: 'Regen',
      night_vision: 'Night Sight',
      water_breathing: 'Water Breath',
      fire_resistance: 'Fire Resist',
      slowness: 'Slowness',
      poison: 'Poison',
    };
    const existing = this.activeEffects.find((e) => e.type === type);
    if (existing) {
      existing.remaining = Math.max(existing.remaining, duration);
      existing.duration = Math.max(existing.duration, duration);
    } else {
      this.activeEffects.push({
        type,
        label: labels[type],
        remaining: duration,
        duration,
      });
    }
  }

  private hasEffect(type: PotionEffectType): boolean {
    return this.activeEffects.some((e) => e.type === type && e.remaining > 0);
  }

  public eatSlotItem(slotIdx: number): boolean {
    const slot = this.inventory[slotIdx];
    if (!slot || !slot.item || slot.count <= 0) return false;
    const def = getItemDef(slot.item);
    if (!def || (!def.foodHunger && !def.potionEffect)) return false;

    if (def.foodHunger && !def.potionEffect && this.gameMode === 'survival' && this.hunger >= this.maxHunger && this.health >= this.maxHealth) {
      this.showToast('Already full');
      return false;
    }

    if (def.foodHunger) {
      this.hunger = Math.min(this.maxHunger, this.hunger + def.foodHunger);
      this.health = Math.min(this.maxHealth, this.health + (def.foodHealth ?? 1));
    }
    if (def.potionEffect) {
      this.applyPotionEffect(def.potionEffect, def.potionDuration ?? 30);
    }

    if (shouldConsumeItem(this.gameMode)) {
      slot.count -= 1;
      if (slot.count <= 0) {
        this.inventory[slotIdx] = emptySlot();
      }
    }
    this.sound.playEat();
    this.showToast(`Used ${def.name}`);
    this.updateHeldVisual();
    this.emitHud();
    return true;
  }

  // --- Furnace Background Smelting Loop ---
  private updateFurnaces(dt: number) {
    for (const f of this.furnaces.values()) {
      const recipe = findSmeltRecipe(f.input.item);
      const canOutput =
        recipe &&
        (f.output.item === null ||
          (f.output.item === recipe.output &&
            f.output.count + recipe.outputCount <= (getItemDef(recipe.output)?.maxStack ?? 64)));

      if (f.burnRemaining > 0) {
        f.burnRemaining = Math.max(0, f.burnRemaining - dt);
      }

      // Consume next fuel item if needed and recipe ready
      if (f.burnRemaining <= 0 && recipe && canOutput && f.fuel.item && f.fuel.count > 0) {
        const fuelSecs = getFuelSeconds(f.fuel.item);
        if (fuelSecs > 0) {
          f.burnRemaining = fuelSecs;
          f.burnMax = fuelSecs;
          f.fuel.count -= 1;
          if (f.fuel.count <= 0) f.fuel = emptySlot();
        }
      }

      if (f.burnRemaining > 0 && recipe && canOutput) {
        f.smeltTime = recipe.smeltTime;
        f.smeltProgress += dt;
        if (f.smeltProgress >= recipe.smeltTime) {
          f.smeltProgress = 0;
          f.input.count -= 1;
          if (f.input.count <= 0) f.input = emptySlot();

          if (f.output.item === null) {
            f.output = createItemSlot(recipe.output, recipe.outputCount);
          } else {
            f.output.count += recipe.outputCount;
          }
          this.addXp(recipe.xpReward);
        }
      } else {
        f.smeltProgress = Math.max(0, f.smeltProgress - dt * 2);
      }
    }
  }

  // Mobile Touch Controls API
  public setJoystickInput(x: number, y: number) {
    this.joyX = THREE.MathUtils.clamp(x, -1, 1);
    this.joyY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public addLookDelta(dx: number, dy: number) {
    if (this.screen !== 'playing') return;
    // Responsive touch/drag look with subtle acceleration for quick turns & surgical aiming
    const mag = Math.hypot(dx, dy);
    const accel = 1 + Math.min(0.6, mag / 48);
    const sens = 0.0062 * this.settings.sensitivity * accel;
    this.targetYaw -= dx * sens;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch - dy * sens,
      -Math.PI / 2 + 0.03,
      Math.PI / 2 - 0.03
    );
  }

  public setTouchAction(action: 'jump' | 'mine' | 'crouch' | 'fly_up' | 'fly_down', active: boolean) {
    this.sound.unlock();
    if (action === 'jump') this.touchJump = active;
    if (action === 'mine') {
      this.touchMine = active;
      if (active) this.tryAttackCreature();
    }
    if (action === 'crouch') this.touchCrouch = active;
    if (action === 'fly_up') this.touchFlyUp = active;
    if (action === 'fly_down') this.touchFlyDown = active;
  }

  public triggerPlaceOrUse() {
    if (this.screen !== 'playing') return;
    this.sound.unlock();
    this.performRightClickAction();
  }

  private showToast(msg: string) {
    this.toastMessage = msg;
    this.toastTimer = 2.4;
    this.emitHud();
  }

  private updateHeldVisual() {
    const slot = this.inventory[this.selectedHotbar];
    const def = getItemDef(slot?.item ?? null);

    if (!def) {
      this.handMesh.visible = true;
      this.handBlockMesh.visible = false;
      this.handToolMesh.visible = false;
      return;
    }

    if (def.isBlock && def.blockType !== undefined) {
      this.handMesh.visible = false;
      this.handToolMesh.visible = false;
      this.handBlockMesh.visible = true;
      const mat = this.handBlockMesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(getColorForItem(def.blockType));
    } else if (def.toolCategory || def.specialAction) {
      this.handMesh.visible = false;
      this.handBlockMesh.visible = false;
      this.handToolMesh.visible = true;
      const tip = this.handToolMesh.children[1] as THREE.Mesh;
      const mat = tip.material as THREE.MeshStandardMaterial;
      mat.color.setHex(getColorForItem(def.id));
    } else {
      this.handMesh.visible = true;
      this.handBlockMesh.visible = false;
      this.handToolMesh.visible = false;
    }
  }

  private spawnBlockDebris(pos: THREE.Vector3, blockType: BlockType) {
    const hex = getColorForItem(blockType);
    let spawned = 0;
    for (let i = 0; i < this.debrisPool.length && spawned < 10; i++) {
      const p = this.debrisPool[i];
      if (!p.active) {
        p.active = true;
        p.pos.set(
          pos.x + 0.25 + Math.random() * 0.5,
          pos.y + 0.25 + Math.random() * 0.5,
          pos.z + 0.25 + Math.random() * 0.5
        );
        p.vel.set(
          (Math.random() - 0.5) * 4.5,
          2.2 + Math.random() * 3.0,
          (Math.random() - 0.5) * 4.5
        );
        p.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        p.life = 0;
        p.maxLife = 0.45 + Math.random() * 0.28;
        this.debrisMesh.setColorAt(i, _color.setHex(hex));
        spawned++;
      }
    }
    if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
  }

  private updateDebris(dt: number) {
    let anyChanged = false;
    for (let i = 0; i < this.debrisPool.length; i++) {
      const p = this.debrisPool[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.debrisMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vel.y -= 16 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += dt * 7;
      p.rot.y += dt * 6;
      const s = Math.max(0.01, 1 - p.life / p.maxLife);
      _dummy.position.copy(p.pos);
      _dummy.rotation.copy(p.rot);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyChanged) {
      this.debrisMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private collidesAt(x: number, y: number, z: number, height: number): boolean {
    const hw = 0.28;
    const minX = Math.floor(x - hw);
    const maxX = Math.floor(x + hw);
    const minY = Math.floor(y + 0.001);
    const maxY = Math.floor(y + height - 0.001);
    const minZ = Math.floor(z - hw);
    const maxZ = Math.floor(z + hw);

    for (let bx = minX; bx <= maxX; bx++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        // Guarantee chunk data exists before physics checks so player never falls through unloaded ground
        if (!this.world.isChunkLoadedAt(bx, bz)) {
          this.world.ensureChunkLoadedAt(bx, bz);
        }
        for (let by = minY; by <= maxY; by++) {
          if (isBlockSolid(this.world.getBlock(bx, by, bz))) {
            return true;
          }
        }
      }
    }
    return false;
  }

  private tryAttackCreature(range = 4.2, overrideDmg?: number): boolean {
    if (this.attackCooldown > 0 && overrideDmg === undefined) return false;
    this.camera.getWorldDirection(_lookDir);
    const cHit = this.creatures.raycastCreature(this.camera.position, _lookDir, range);
    if (!cHit) return false;

    const held = getItemDef(this.inventory[this.selectedHotbar]?.item ?? null);
    const strengthBonus = this.hasEffect('strength') ? 5 : 0;
    const dmg = (overrideDmg ?? held?.attackDamage ?? 2) + strengthBonus;
    this.attackCooldown = 0.36;
    this.swingProgress = 1;
    this.sound.playAttack();

    if (overrideDmg === undefined) {
      this.damageEquippedTool(this.selectedHotbar, 1);
    }

    const res = this.creatures.damageCreature(
      cHit.creature,
      dmg,
      this.playerPos,
      this.gameMode === 'survival'
    );
    if (res.killed) {
      for (const drop of res.drops) {
        if (drop.count > 0) {
          this.spawnDroppedItem(
            createItemSlot(drop.item, drop.count),
            cHit.creature.position.clone().add(new THREE.Vector3(0, 0.7, 0)),
            0.25
          );
        }
      }
      this.addXp(res.xp);
      this.showToast(`Defeated ${res.name}`);
      this.emitHud();
    }
    return true;
  }

  private executeSpecialItem(slot: InventorySlot, def: ReturnType<typeof getItemDef>): boolean {
    if (!def?.specialAction) return false;
    this.camera.getWorldDirection(_lookDir);

    switch (def.specialAction) {
      case 'ender_pearl': {
        const hit = this.world.raycastVoxel(this.camera.position, _lookDir, 18);
        const dest = hit
          ? new THREE.Vector3(
              hit.blockPos.x + hit.normal.x + 0.5,
              hit.blockPos.y + hit.normal.y + 0.2,
              hit.blockPos.z + hit.normal.z + 0.5
            )
          : this.camera.position.clone().addScaledVector(_lookDir, 14);
        this.playerPos.copy(dest);
        this.playerVel.set(0, 1.5, 0);
        this.highestYBeforeFall = dest.y;
        if (shouldConsumeItem(this.gameMode)) {
          slot.count -= 1;
          if (slot.count <= 0) this.inventory[this.selectedHotbar] = emptySlot();
        }
        this.sound.playJump();
        this.showToast('Teleported via Void Pearl');
        return true;
      }

      case 'firework_boost': {
        this.playerVel.x += _lookDir.x * 13;
        this.playerVel.y = Math.max(this.playerVel.y + 9.5, 11.5);
        this.playerVel.z += _lookDir.z * 13;
        if (shouldConsumeItem(this.gameMode)) {
          slot.count -= 1;
          if (slot.count <= 0) this.inventory[this.selectedHotbar] = emptySlot();
        }
        this.sound.playAttack();
        this.showToast('Skyrocket Boost!');
        return true;
      }

      case 'xp_bottle': {
        this.addXp(25);
        if (shouldConsumeItem(this.gameMode)) {
          slot.count -= 1;
          if (slot.count <= 0) this.inventory[this.selectedHotbar] = emptySlot();
        }
        this.sound.playCraft();
        this.showToast('+25 Experience');
        return true;
      }

      case 'bow_shot': {
        if (shouldConsumeItem(this.gameMode)) {
          const arrowSlot = this.takeOneItemFromPlayer('arrow');
          if (!arrowSlot) {
            this.showToast('Out of Arrows!');
            return false;
          }
        }
        this.sound.playAttack();
        this.damageEquippedTool(this.selectedHotbar, 1);
        if (!this.tryAttackCreature(26, 11)) {
          this.showToast('Arrow fired');
        }
        return true;
      }

      case 'bomb_throw': {
        const hit = this.world.raycastVoxel(this.camera.position, _lookDir, 12);
        if (!hit) return false;
        const cx = hit.blockPos.x;
        const cy = hit.blockPos.y;
        const cz = hit.blockPos.z;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
              const b = this.world.getBlock(cx + dx, cy + dy, cz + dz);
              const bDef = BLOCK_DEFS[b];
              if (bDef?.breakable && b !== BlockType.OBSIDIAN) {
                this.world.setBlock(cx + dx, cy + dy, cz + dz, BlockType.AIR);
                if (this.gameMode === 'survival' && bDef.dropItem && Math.random() < 0.65) {
                  this.spawnDroppedItem(
                    createItemSlot(bDef.dropItem, 1),
                    new THREE.Vector3(cx + dx + 0.5, cy + dy + 0.5, cz + dz + 0.5),
                    0.3
                  );
                }
              }
            }
          }
        }
        this.spawnBlockDebris(hit.blockPos, BlockType.STONE);
        this.sound.playBreak('stone');
        if (shouldConsumeItem(this.gameMode)) {
          slot.count -= 1;
          if (slot.count <= 0) this.inventory[this.selectedHotbar] = emptySlot();
        }
        this.showToast('Blast Charge detonated');
        return true;
      }

      case 'water_bucket': {
        const hit = this.world.raycastVoxel(this.camera.position, _lookDir, 5.5);
        if (!hit) return false;
        const px = hit.blockPos.x + hit.normal.x;
        const py = hit.blockPos.y + hit.normal.y;
        const pz = hit.blockPos.z + hit.normal.z;
        this.world.setBlock(px, py, pz, BlockType.WATER);
        this.sound.playFootstep('water');
        this.showToast('Poured Water');
        return true;
      }

      case 'flint_steel': {
        const hit = this.world.raycastVoxel(this.camera.position, _lookDir, 5.5);
        if (!hit) return false;
        const px = hit.blockPos.x + hit.normal.x;
        const py = hit.blockPos.y + hit.normal.y;
        const pz = hit.blockPos.z + hit.normal.z;
        this.world.setBlock(px, py, pz, BlockType.CAMPFIRE);
        this.damageEquippedTool(this.selectedHotbar, 1);
        this.sound.playPlace('wood');
        this.showToast('Lit Campfire');
        return true;
      }

      case 'boat_dash': {
        this.playerVel.x += _lookDir.x * 11;
        this.playerVel.z += _lookDir.z * 11;
        this.sound.playFootstep('water');
        this.showToast('Skiff surge!');
        return true;
      }

      case 'spawn_mob':
      case 'spawn_sheep':
      case 'spawn_zombie':
      case 'spawn_spider':
      case 'spawn_undead_zombie': {
        const hit = this.world.raycastVoxel(this.camera.position, _lookDir, 8);
        if (!hit) return false;
        const kind: MobSpeciesId =
          (def.spawnSpecies as MobSpeciesId | undefined) ??
          (def.specialAction === 'spawn_sheep'
            ? 'sheep'
            : def.specialAction === 'spawn_spider'
              ? 'spider'
              : def.specialAction === 'spawn_undead_zombie'
                ? 'undead_zombie'
                : 'undead_zombie');
        const sx = hit.blockPos.x + hit.normal.x + 0.5;
        const sy = hit.blockPos.y + hit.normal.y + 0.2;
        const sz = hit.blockPos.z + hit.normal.z + 0.5;
        const biome = this.world.getBiomeAt(sx, sz);
        const spawned = this.creatures.spawnCreatureAt(kind, sx, sy, sz, { biome });
        if (shouldConsumeItem(this.gameMode)) {
          slot.count -= 1;
          if (slot.count <= 0) this.inventory[this.selectedHotbar] = emptySlot();
        }
        this.sound.playCreatureSound(spawned.profile.soundVoice);
        this.showToast(`Summoned ${spawned.name}`);
        return true;
      }

      default:
        return false;
    }
  }

  private performRightClickAction() {
    if (this.placeCooldown > 0) return;

    // 0. Check interactive creature right in front of crosshair (shear, tame, breed, sit/follow, mount horse)
    this.camera.getWorldDirection(_lookDir);
    const heldSlot = this.inventory[this.selectedHotbar];
    const heldItem = heldSlot && heldSlot.count > 0 ? heldSlot.item : null;
    const creatureHit = this.creatures.raycastCreature(this.camera.position, _lookDir, 4.2);
    if (creatureHit) {
      const iRes = this.creatures.interactWithCreature(creatureHit.creature, heldItem, {
        onCreatureSound: (voice) => this.sound.playCreatureSound(voice),
        onDropItem: (item, count, pos) => this.spawnDroppedItem(createItemSlot(item, count), pos, 0.25),
      });
      if (iRes.handled) {
        if (iRes.consumedItem && shouldConsumeItem(this.gameMode) && heldSlot && heldSlot.count > 0) {
          heldSlot.count -= 1;
          if (heldSlot.count <= 0) this.inventory[this.selectedHotbar] = emptySlot();
        } else if (getItemDef(heldItem)?.toolCategory === 'shears') {
          this.damageEquippedTool(this.selectedHotbar, 1);
        }
        this.placeCooldown = 0.28;
        this.swingProgress = 1;
        if (iRes.toast) this.showToast(iRes.toast);
        this.updateHeldVisual();
        this.emitHud();
        return;
      }
    }

    // 1. Check workstation/interactive block first (unless crouching to place against it)
    const hit = this.world.raycastVoxel(this.camera.position, _lookDir, 5.5);

    if (hit && !this.isCrouching()) {
      const targetDef = BLOCK_DEFS[hit.blockType];
      if (targetDef?.interactive) {
        const posKey = `${hit.blockPos.x},${hit.blockPos.y},${hit.blockPos.z}`;
        this.placeCooldown = 0.25;
        if (targetDef.interactive === 'crafting_table') {
          this.setScreen('crafting_table');
          return;
        }
        if (targetDef.interactive === 'chest') {
          if (!this.chests.has(posKey)) {
            this.chests.set(posKey, createEmptyChestSlots());
          }
          this.activeChestPos = posKey;
          this.setScreen('chest');
          return;
        }
        if (targetDef.interactive === 'furnace') {
          if (!this.furnaces.has(posKey)) {
            this.furnaces.set(posKey, createEmptyFurnaceState());
          }
          this.activeFurnacePos = posKey;
          this.setScreen('furnace');
          return;
        }
        if (targetDef.interactive === 'bed') {
          this.spawnOverride = {
            x: hit.blockPos.x + 0.5,
            y: hit.blockPos.y + 1.2,
            z: hit.blockPos.z + 0.5,
          };
          this.health = Math.min(this.maxHealth, this.health + 6);
          if (this.env.isNight() || this.env.timeOfDay > 0.68) {
            this.env.timeOfDay = 0.28;
            this.env.dayCount += 1;
            this.showToast('Slept until Dawn · Spawn point set');
          } else {
            this.showToast('Rested · Spawn point set');
          }
          this.sound.playCraft();
          this.emitHud();
          return;
        }
        if (targetDef.interactive === 'respawn_anchor') {
          this.spawnOverride = {
            x: hit.blockPos.x + 0.5,
            y: hit.blockPos.y + 1.2,
            z: hit.blockPos.z + 0.5,
          };
          this.sound.playCraft();
          this.showToast('Respawn Anchor bound here');
          return;
        }
      }
    }

    const slot = this.inventory[this.selectedHotbar];
    const def = getItemDef(slot?.item ?? null);
    if (!slot || !def || slot.count <= 0) return;

    // 2. Eat food or drink potion
    if (def.foodHunger || def.potionEffect) {
      if (this.eatSlotItem(this.selectedHotbar)) {
        this.placeCooldown = 0.35;
      }
      return;
    }

    // 3. Special functional items (ender pearl, bow, bomb, firework, bucket, spawn egg)
    if (def.specialAction) {
      if (this.executeSpecialItem(slot, def)) {
        this.placeCooldown = 0.35;
        this.swingProgress = 1;
        this.updateHeldVisual();
        this.emitHud();
      }
      return;
    }

    // 4. Place block on targeted face
    if (!def.isBlock || def.blockType === undefined || !hit) return;

    const px = hit.blockPos.x + hit.normal.x;
    const py = hit.blockPos.y + hit.normal.y;
    const pz = hit.blockPos.z + hit.normal.z;
    if (py < 1 || py >= CHUNK_HEIGHT - 1) return;

    if (isBlockSolid(def.blockType)) {
      const hw = 0.3;
      const pHeight = this.isCrouching() ? 1.35 : 1.72;
      const overlapX = px + 1 > this.playerPos.x - hw && px < this.playerPos.x + hw;
      const overlapY = py + 1 > this.playerPos.y && py < this.playerPos.y + pHeight;
      const overlapZ = pz + 1 > this.playerPos.z - hw && pz < this.playerPos.z + hw;
      if (overlapX && overlapY && overlapZ) return;
    }

    if (this.world.setBlock(px, py, pz, def.blockType)) {
      const posKey = `${px},${py},${pz}`;
      if (def.blockType === BlockType.CHEST && !this.chests.has(posKey)) {
        this.chests.set(posKey, createEmptyChestSlots());
      } else if (def.blockType === BlockType.FURNACE && !this.furnaces.has(posKey)) {
        this.furnaces.set(posKey, createEmptyFurnaceState());
      }

      if (shouldConsumeItem(this.gameMode)) {
        slot.count -= 1;
        if (slot.count <= 0) {
          this.inventory[this.selectedHotbar] = emptySlot();
        }
      }
      this.placeCooldown = this.gameMode === 'creative' ? 0.13 : 0.2;
      this.swingProgress = 1;
      this.sound.playPlace(BLOCK_DEFS[def.blockType].soundGroup);
      this.updateHeldVisual();
      this.emitHud();
    }
  }

  private isCrouching(): boolean {
    if (this.gameMode === 'creative' && this.isFlying) return false;
    return (
      this.keys.has('KeyC') ||
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.touchCrouch
    );
  }

  private isSprinting(): boolean {
    if (this.isCrouching()) return false;
    if (this.gameMode === 'survival' && this.hunger <= 3) return false;
    const movingForward = this.keys.has('KeyW') || this.joyY > 0.82;
    if (this.gameMode === 'creative' && this.isFlying) {
      return movingForward && this.joyY > 0.85;
    }
    return (
      movingForward &&
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.joyY > 0.85)
    );
  }

  private formatDeathMessage(cause: DamageCause, attackerName?: string): string {
    switch (cause) {
      case 'mob':
        return attackerName ? `You were slain by ${attackerName}` : 'You were slain';
      case 'fall':
        return 'You fell from a high place';
      case 'drowning':
        return 'You drowned';
      case 'fire':
        return 'You went up in flames';
      case 'starvation':
        return 'You starved to death';
      case 'void':
        return 'You fell out of the world';
      default:
        return 'You died';
    }
  }

  private damagePlayer(rawAmount: number, cause: DamageCause, attackerName?: string) {
    if (this.screen !== 'playing' || rawAmount <= 0) return;
    if (getModeCapabilities(this.gameMode).invulnerable) return;

    // Armor mitigates physical/mob hits; drowning, starvation, and void bypass armor
    const bypassArmor = cause === 'drowning' || cause === 'starvation' || cause === 'void';
    const defense = bypassArmor ? 0 : this.getArmorDefense();
    const reduction = Math.min(0.75, defense * 0.032);
    const finalDmg = Math.max(1, Math.round(rawAmount * (1 - reduction)));
    if (defense > 0 && cause === 'mob') this.damageEquippedArmor();

    this.health = Math.max(0, this.health - finalDmg);
    this.sound.playHurt();
    this.callbacks.onDamageFlash();

    // Check Totem of Renewal auto-revive
    if (this.health <= 0) {
      const consumedTotem = cause !== 'void' && this.tryConsumeTotem();
      if (consumedTotem) {
        this.health = 12;
        this.burnTimer = 0;
        this.oxygen = this.maxOxygen;
        this.applyPotionEffect('regeneration', 20);
        this.sound.playCraft();
        this.showToast('Totem of Renewal saved you!');
        this.emitHud();
        return;
      }
      this.deathCause = cause;
      this.deathMessage = this.formatDeathMessage(cause, attackerName);
      this.saveNow(false);
      this.setScreen('dead');
    } else {
      this.emitHud();
    }
  }

  private tryConsumeTotem(): boolean {
    if (this.equipment.shield.item === 'totem_undying') {
      this.equipment.shield = emptySlot();
      return true;
    }
    for (let i = 0; i < 9; i++) {
      if (this.inventory[i].item === 'totem_undying') {
        this.inventory[i] = emptySlot();
        this.updateHeldVisual();
        return true;
      }
    }
    return false;
  }

  private updateEffects(dt: number) {
    for (let i = this.activeEffects.length - 1; i >= 0; i--) {
      this.activeEffects[i].remaining -= dt;
      if (this.activeEffects[i].remaining <= 0) {
        this.activeEffects.splice(i, 1);
      }
    }

    // Night Vision brightness boost
    const targetExposure = this.hasEffect('night_vision') ? 1.55 : 1.06;
    this.renderer.toneMappingExposure = THREE.MathUtils.damp(
      this.renderer.toneMappingExposure,
      targetExposure,
      5,
      dt
    );

    // Regeneration potion tick
    if (this.hasEffect('regeneration') && this.health < this.maxHealth) {
      this.potionRegenAccum += dt;
      if (this.potionRegenAccum >= 2.2) {
        this.potionRegenAccum = 0;
        this.health = Math.min(this.maxHealth, this.health + 1);
      }
    }

    // Poison effect tick (authentic Minecraft: ticks down to 1 HP, never lethal alone)
    if (this.hasEffect('poison') && this.health > 1) {
      this.poisonTickAccum += dt;
      if (this.poisonTickAccum >= 1.35) {
        this.poisonTickAccum = 0;
        this.health = Math.max(1, this.health - 1);
        this.sound.playHurt();
        this.callbacks.onDamageFlash();
      }
    } else {
      this.poisonTickAccum = 0;
    }
  }

  private updatePlayer(dt: number) {
    const keyTurnSpeed = 2.0 * this.settings.sensitivity;
    if (this.keys.has('ArrowLeft')) this.targetYaw += keyTurnSpeed * dt;
    if (this.keys.has('ArrowRight')) this.targetYaw -= keyTurnSpeed * dt;
    if (this.keys.has('ArrowUp')) {
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch + keyTurnSpeed * 0.75 * dt,
        -Math.PI / 2 + 0.02,
        Math.PI / 2 - 0.02
      );
    }
    if (this.keys.has('ArrowDown')) {
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch - keyTurnSpeed * 0.75 * dt,
        -Math.PI / 2 + 0.02,
        Math.PI / 2 - 0.02
      );
    }

    // Crisp frame-rate independent angular smoothing (zero roll, responsive on mobile touch)
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 44, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, 44, dt);

    // Ensure immediate chunks around player are always generated before collision runs
    this.world.ensureChunkLoadedAt(this.playerPos.x - 0.6, this.playerPos.z - 0.6);
    this.world.ensureChunkLoadedAt(this.playerPos.x + 0.6, this.playerPos.z + 0.6);

    const wantsCrouch = this.isCrouching();
    const ceilingBlocksStand =
      !wantsCrouch && this.collidesAt(this.playerPos.x, this.playerPos.y, this.playerPos.z, 1.72);
    const crouching = wantsCrouch || ceilingBlocksStand;
    const pHeight = crouching ? 1.32 : 1.72;

    // Anti-stuck recovery: if player ever overlaps a solid block, nudge safely upward out of it
    if (this.collidesAt(this.playerPos.x, this.playerPos.y, this.playerPos.z, pHeight)) {
      const recoveredY = this.world.findSafeStandingY(
        this.playerPos.x,
        this.playerPos.z,
        this.playerPos.y
      );
      if (recoveredY !== null) {
        this.playerPos.y = recoveredY;
        this.playerVel.y = Math.max(0, this.playerVel.y);
      }
    }

    const sprinting = !crouching && this.isSprinting();
    const speedMult =
      (this.hasEffect('speed') ? 1.45 : 1.0) * (this.hasEffect('slowness') ? 0.65 : 1.0);

    let inputForward = 0;
    let inputRight = 0;
    if (this.keys.has('KeyW')) inputForward += 1;
    if (this.keys.has('KeyS')) inputForward -= 1;
    if (this.keys.has('KeyD')) inputRight += 1;
    if (this.keys.has('KeyA')) inputRight -= 1;

    // Smooth radial deadzone for analog virtual joystick
    const joyMag = Math.hypot(this.joyX, this.joyY);
    if (joyMag > 0.12) {
      const scaled = Math.min(1, (joyMag - 0.12) / 0.88);
      inputForward += (this.joyY / joyMag) * scaled;
      inputRight += (this.joyX / joyMag) * scaled;
    }

    const jumpPressed = this.keys.has('Space') || this.touchJump;

    // Mounted Horse Riding (existing movement + jump controls steer horse; Sneak/C dismounts safely)
    const mountedHorse = this.creatures.getMountedHorse();
    if (mountedHorse) {
      if (wantsCrouch) {
        this.creatures.dismountHorse();
        this.playerPos.y = mountedHorse.position.y + 0.25;
        this.highestYBeforeFall = this.playerPos.y;
        this.showToast('Dismounted Horse');
      } else {
        const riderPos = this.creatures.updateMountedHorse(
          dt,
          this.world,
          {
            forward: inputForward,
            right: inputRight,
            yaw: this.yaw,
            jump: jumpPressed,
          },
          (voice) => this.sound.playCreatureSound(voice)
        );
        if (riderPos) {
          this.playerPos.copy(riderPos);
          this.playerVel.set(0, 0, 0);
          this.onGround = mountedHorse.onGround;
          this.highestYBeforeFall = this.playerPos.y;
          this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, 1.48, 10, dt);
          this.syncCameraToPlayer(0);
          return;
        }
      }
    }

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _moveVec.set(0, 0, 0).addScaledVector(_forward, inputForward).addScaledVector(_right, inputRight);
    if (_moveVec.lengthSq() > 1) _moveVec.normalize();

    const bodyBlock = this.world.getBlock(
      Math.floor(this.playerPos.x),
      Math.floor(this.playerPos.y + 0.5),
      Math.floor(this.playerPos.z)
    );
    const waterState = samplePlayerWaterState(
      this.world,
      this.playerPos.x,
      this.playerPos.y,
      this.playerPos.z
    );
    const inWater = waterState.inWater;
    const onLadder = isBlockClimbable(bodyBlock);

    if (this.waterExitBoostTimer > 0) {
      this.waterExitBoostTimer = Math.max(0, this.waterExitBoostTimer - dt);
    }
    if (this.waterExitCooldown > 0) {
      this.waterExitCooldown = Math.max(0, this.waterExitCooldown - dt);
    }

    const flyingActive = this.gameMode === 'creative' && this.isFlying;
    if (flyingActive || onLadder) {
      this.waterExitBoostTimer = 0;
    }

    const hasGlider =
      this.equipment.chestplate.item === 'glider_wings' ||
      this.inventory[this.selectedHotbar]?.item === 'glider_wings';

    this.isGliding =
      !flyingActive && !this.onGround && !inWater && !onLadder && hasGlider && jumpPressed && this.playerVel.y < 0;

    // Detect accessible shoreline when moving toward land & pressing/holding Jump in water
    if (
      !flyingActive &&
      !onLadder &&
      inWater &&
      jumpPressed &&
      this.waterExitCooldown <= 0 &&
      this.waterExitBoostTimer <= 0
    ) {
      const exitLedge = findAccessibleWaterExitLedge(
        this.world,
        (cx, cy, cz, h) => this.collidesAt(cx, cy, cz, h),
        this.playerPos.x,
        this.playerPos.y,
        this.playerPos.z,
        _moveVec.x,
        _moveVec.z,
        pHeight,
        waterState
      );
      if (exitLedge) {
        this.playerVel.y = Math.max(this.playerVel.y, exitLedge.requiredVy);
        this.waterExitBoostTimer = WATER_EXIT_BOOST_DURATION;
        this.waterExitCooldown = 0.28;
        this.onGround = false;
        this.highestYBeforeFall = this.playerPos.y;
        this.sound.playJump();
      }
    }

    const waterExitActive = !flyingActive && !onLadder && this.waterExitBoostTimer > 0;

    const moveSpeed = flyingActive
      ? (sprinting ? 12.6 : 9.8) * speedMult
      : (waterExitActive
          ? WATER_EXIT_AIR_SPEED
          : inWater
            ? waterState.atWaterSurface
              ? WATER_SURFACE_SWIM_SPEED
              : WATER_SWIM_SPEED
            : this.isGliding
              ? 9.5
              : crouching
                ? 2.35
                : sprinting
                  ? 7.2
                  : 4.8) * speedMult;

    const accel = flyingActive
      ? 11.5
      : this.onGround
        ? 14
        : waterExitActive
          ? 10.5
          : inWater
            ? 7.5
            : this.isGliding
              ? 4
              : 4.5;
    this.playerVel.x = THREE.MathUtils.lerp(this.playerVel.x, _moveVec.x * moveSpeed, Math.min(1, dt * accel));
    this.playerVel.z = THREE.MathUtils.lerp(this.playerVel.z, _moveVec.z * moveSpeed, Math.min(1, dt * accel));

    // Flight / Climbing / Water-Exit Arc / Swimming / Gliding / Gravity
    if (flyingActive) {
      this.highestYBeforeFall = this.playerPos.y;
      const ascend = jumpPressed || this.touchFlyUp;
      const descend =
        this.keys.has('ShiftLeft') ||
        this.keys.has('ShiftRight') ||
        this.keys.has('KeyC') ||
        this.keys.has('ControlLeft') ||
        this.keys.has('ControlRight') ||
        this.touchFlyDown ||
        this.touchCrouch;
      const targetVy = ascend && !descend ? 7.8 : descend && !ascend ? -7.8 : 0;
      this.playerVel.y = THREE.MathUtils.lerp(this.playerVel.y, targetVy, Math.min(1, dt * 12));
    } else if (onLadder) {
      this.highestYBeforeFall = this.playerPos.y;
      if (jumpPressed || inputForward > 0.2) {
        this.playerVel.y = 4.2;
      } else if (crouching) {
        this.playerVel.y = 0;
      } else {
        this.playerVel.y = -2.0;
      }
    } else if (waterExitActive) {
      // Smooth natural gravity arc out of water onto shoreline without water drag damping the jump
      this.highestYBeforeFall = this.playerPos.y;
      this.playerVel.y -= WATER_GRAVITY * dt;
      this.playerVel.y = Math.max(this.playerVel.y, -18);
      if (this.playerVel.y <= 0 && inWater) {
        this.waterExitBoostTimer = 0;
      }
    } else if (inWater) {
      this.highestYBeforeFall = this.playerPos.y;
      this.playerVel.y = computeWaterVerticalVelocity(
        this.playerVel.y,
        this.playerPos.y,
        jumpPressed,
        waterState,
        dt
      );
    } else if (this.isGliding) {
      this.highestYBeforeFall = this.playerPos.y;
      this.playerVel.y = Math.max(this.playerVel.y - 4.5 * dt, -2.4);
    } else {
      this.playerVel.y -= 24.5 * dt;
      this.playerVel.y = Math.max(this.playerVel.y, -32);
      if (jumpPressed && this.onGround) {
        this.playerVel.y = 8.4;
        this.onGround = false;
        if (this.gameMode === 'survival') {
          this.hungerDrainAccum += 0.12;
        }
        this.sound.playJump();
      }
    }

    // Sub-stepped axis collision (prevents tunneling through floors/walls at high speed or low mobile FPS)
    const maxMove = Math.max(
      Math.abs(this.playerVel.x * dt),
      Math.abs(this.playerVel.y * dt),
      Math.abs(this.playerVel.z * dt)
    );
    const subSteps = Math.max(1, Math.min(6, Math.ceil(maxMove / 0.22)));
    const stepDt = dt / subSteps;
    const exitIntentVx = _moveVec.x * moveSpeed;
    const exitIntentVz = _moveVec.z * moveSpeed;

    for (let s = 0; s < subSteps; s++) {
      // During a shoreline water-exit arc, keep forward push responsive across substeps so clearing the lip glides onto land
      if (waterExitActive && this.playerVel.y > -2.5) {
        if (Math.abs(exitIntentVx) > 0.1 && Math.abs(this.playerVel.x) < Math.abs(exitIntentVx) * 0.5) {
          this.playerVel.x = exitIntentVx * 0.85;
        }
        if (Math.abs(exitIntentVz) > 0.1 && Math.abs(this.playerVel.z) < Math.abs(exitIntentVz) * 0.5) {
          this.playerVel.z = exitIntentVz * 0.85;
        }
      }

      // X collision
      const nextX = this.playerPos.x + this.playerVel.x * stepDt;
      if (!this.collidesAt(nextX, this.playerPos.y, this.playerPos.z, pHeight)) {
        const safeEdge =
          flyingActive ||
          !crouching ||
          !this.onGround ||
          this.collidesAt(nextX, this.playerPos.y - 0.25, this.playerPos.z, 0.2);
        if (safeEdge) this.playerPos.x = nextX;
        else this.playerVel.x = 0;
      } else {
        this.playerVel.x = 0;
      }

      // Z collision
      const nextZ = this.playerPos.z + this.playerVel.z * stepDt;
      if (!this.collidesAt(this.playerPos.x, this.playerPos.y, nextZ, pHeight)) {
        const safeEdge =
          flyingActive ||
          !crouching ||
          !this.onGround ||
          this.collidesAt(this.playerPos.x, this.playerPos.y - 0.25, nextZ, 0.2);
        if (safeEdge) this.playerPos.z = nextZ;
        else this.playerVel.z = 0;
      } else {
        this.playerVel.z = 0;
      }

      // Y collision
      const wasOnGround = this.onGround;
      const nextY = this.playerPos.y + this.playerVel.y * stepDt;
      if (flyingActive && nextY > CHUNK_HEIGHT + 44) {
        this.playerPos.y = CHUNK_HEIGHT + 44;
        this.playerVel.y = 0;
      } else if (!this.collidesAt(this.playerPos.x, nextY, this.playerPos.z, pHeight)) {
        this.playerPos.y = nextY;
        this.onGround = false;
        if (this.playerPos.y > this.highestYBeforeFall) {
          this.highestYBeforeFall = this.playerPos.y;
        }
      } else {
        if (this.playerVel.y < 0) {
          this.playerPos.y = Math.floor(nextY + 0.001) + 1.001;
          this.onGround = true;
          this.waterExitBoostTimer = 0;
          if (flyingActive) {
            // Landing cleanly onto solid ground exits flight automatically
            this.isFlying = false;
            this.touchFlyDown = false;
          } else if (!wasOnGround && !inWater && !this.isGliding && this.gameMode === 'survival') {
            const fallDist = this.highestYBeforeFall - this.playerPos.y;
            if (fallDist > 4.2) {
              const fallDmg = Math.floor((fallDist - 3.5) * 1.6);
              this.damagePlayer(fallDmg, 'fall');
            }
          }
          this.highestYBeforeFall = this.playerPos.y;
        } else if (this.playerVel.y > 0) {
          const ceilBlockY = Math.floor(nextY + pHeight - 0.001);
          this.playerPos.y = Math.min(this.playerPos.y, ceilBlockY - pHeight - 0.002);
          this.waterExitBoostTimer = 0;
        }
        this.playerVel.y = 0;
      }
    }

    if (this.playerPos.y < 1) {
      if (this.gameMode === 'creative') {
        // Creative Mode void safety: gently lift builder back into safe sky instead of dying
        const surfaceY = this.world.getSurfaceY(
          Math.floor(this.playerPos.x),
          Math.floor(this.playerPos.z)
        );
        this.playerPos.y = Math.max(14, surfaceY + 4);
        this.playerVel.y = 0;
        this.isFlying = true;
        this.highestYBeforeFall = this.playerPos.y;
      } else {
        this.damagePlayer(999, 'void');
        return;
      }
    }

    // Smooth eye height & FOV
    const targetEye = crouching ? 1.24 : 1.62;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 12, dt);

    const targetFov = this.settings.fov + (sprinting || this.isGliding || flyingActive ? 6 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, dt);
      this.camera.updateProjectionMatrix();
    }

    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    let bobY = 0;
    let bobX = 0;
    if (this.onGround && !flyingActive && horizSpeed > 0.5) {
      this.walkBobPhase += dt * horizSpeed * 2.15;
      bobY = Math.sin(this.walkBobPhase) * 0.045;
      bobX = Math.cos(this.walkBobPhase * 0.5) * 0.03;

      this.footstepAccum += dt * horizSpeed;
      if (this.footstepAccum >= 2.2) {
        this.footstepAccum = 0;
        const under = this.world.getBlock(
          Math.floor(this.playerPos.x),
          Math.floor(this.playerPos.y - 0.2),
          Math.floor(this.playerPos.z)
        );
        this.sound.playFootstep(inWater ? 'water' : BLOCK_DEFS[under]?.soundGroup ?? 'grass');
      }
    } else {
      this.footstepAccum = 1.6;
    }

    // Strictly enforce zero camera roll (level horizon, never tilted or diagonal)
    this.syncCameraToPlayer(bobY);

    // Held swing animation
    if (this.swingProgress > 0) {
      this.swingProgress = Math.max(0, this.swingProgress - dt * 4.8);
    }
    const swingSin = Math.sin(this.swingProgress * Math.PI);
    this.handPivot.position.set(
      0.42 + bobX * 0.55 - swingSin * 0.14,
      -0.36 + Math.abs(bobY) * 0.4 - swingSin * 0.09,
      -0.62 - swingSin * 0.15
    );
    this.handPivot.rotation.set(-swingSin * 0.72, swingSin * 0.28, 0);

    // Creative Mode skips drowning, burning, hunger drain, and starvation
    if (this.gameMode === 'creative') {
      this.health = this.maxHealth;
      this.hunger = this.maxHunger;
      this.oxygen = this.maxOxygen;
      this.oxygenAccum = 0;
      this.drownTickAccum = 0;
      this.burnTimer = 0;
      this.burnTickAccum = 0;
      this.hungerDrainAccum = 0;
      this.starveAccum = 0;
      return;
    }

    // Underwater oxygen supply & drowning (Survival Mode)
    const headBlock = this.world.getBlock(
      Math.floor(this.playerPos.x),
      Math.floor(this.playerPos.y + this.eyeHeight),
      Math.floor(this.playerPos.z)
    );
    const headUnderwater = isBlockLiquid(headBlock);

    if (headUnderwater && !this.hasEffect('water_breathing')) {
      if (this.oxygen > 0) {
        this.oxygenAccum += dt;
        if (this.oxygenAccum >= 1.35) {
          this.oxygenAccum = 0;
          this.oxygen = Math.max(0, this.oxygen - 1);
        }
      } else {
        this.drownTickAccum += dt;
        if (this.drownTickAccum >= 1.2) {
          this.drownTickAccum = 0;
          this.sound.playDrownBubble();
          this.damagePlayer(2, 'drowning');
        }
      }
    } else {
      this.drownTickAccum = 0;
      if (this.oxygen < this.maxOxygen) {
        this.oxygenAccum += dt;
        if (this.oxygenAccum >= 0.2) {
          this.oxygenAccum = 0;
          this.oxygen = Math.min(this.maxOxygen, this.oxygen + 1);
        }
      } else {
        this.oxygenAccum = 0;
      }
    }

    // Campfire / fire contact burn hazard (Survival Mode)
    const footBlock = this.world.getBlock(
      Math.floor(this.playerPos.x),
      Math.floor(this.playerPos.y + 0.15),
      Math.floor(this.playerPos.z)
    );
    const belowFootBlock = this.world.getBlock(
      Math.floor(this.playerPos.x),
      Math.floor(this.playerPos.y - 0.12),
      Math.floor(this.playerPos.z)
    );
    if (inWater || headUnderwater) {
      this.burnTimer = 0;
      this.burnTickAccum = 0;
    } else if (footBlock === BlockType.CAMPFIRE || belowFootBlock === BlockType.CAMPFIRE) {
      this.burnTimer = 2.6;
    }

    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      if (!this.hasEffect('fire_resistance')) {
        this.burnTickAccum += dt;
        if (this.burnTickAccum >= 0.95) {
          this.burnTickAccum = 0;
          this.sound.playFireSizzle();
          this.damagePlayer(2, 'fire');
        }
      }
    } else {
      this.burnTickAccum = 0;
    }

    // Survival hunger & regen
    if (horizSpeed > 0.5) {
      this.hungerDrainAccum += dt * (sprinting ? 0.12 : 0.025);
    } else {
      this.hungerDrainAccum += dt * 0.008;
    }
    if (this.hungerDrainAccum >= 1) {
      this.hungerDrainAccum -= 1;
      this.hunger = Math.max(0, this.hunger - 1);
    }

    if (this.hunger >= 16 && this.health < this.maxHealth) {
      this.regenAccum += dt;
      if (this.regenAccum >= 4.0) {
        this.regenAccum = 0;
        this.health = Math.min(this.maxHealth, this.health + 1);
      }
    } else if (this.hunger <= 0) {
      this.starveAccum += dt;
      if (this.starveAccum >= 4.5) {
        this.starveAccum = 0;
        this.damagePlayer(1, 'starvation');
      }
    }
  }

  private updateMiningAndRaycast(dt: number) {
    if (this.placeCooldown > 0) this.placeCooldown -= dt;
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.creativeBreakCooldown > 0) this.creativeBreakCooldown -= dt;

    this.camera.getWorldDirection(_lookDir);
    const hit = this.world.raycastVoxel(this.camera.position, _lookDir, 5.5);

    if (hit) {
      this.highlightBox.visible = true;
      this.highlightBox.position.set(hit.blockPos.x + 0.5, hit.blockPos.y + 0.5, hit.blockPos.z + 0.5);
    } else {
      this.highlightBox.visible = false;
    }

    const miningActive = (this.mouseMineDown && !this.dragMoved) || this.touchMine;
    const def = hit ? BLOCK_DEFS[hit.blockType] : null;

    if (!miningActive) {
      // Allow crisp immediate break on every fresh tap in Creative
      this.creativeBreakCooldown = 0;
    }

    if (
      miningActive &&
      hit &&
      def &&
      canBreakBlockInMode(this.gameMode, hit.blockType, hit.blockPos.y, def.breakable)
    ) {
      // CREATIVE MODE: Instant block breaking with controlled hold repeat & zero drop clutter
      if (getModeCapabilities(this.gameMode).instantBreak) {
        this.miningProgress = 0;
        this.miningTargetKey = null;
        this.crackBox.visible = false;
        if (this.creativeBreakCooldown <= 0) {
          const brokenType = hit.blockType;
          const posKey = `${hit.blockPos.x},${hit.blockPos.y},${hit.blockPos.z}`;
          if (brokenType === BlockType.CHEST) this.chests.delete(posKey);
          if (brokenType === BlockType.FURNACE) this.furnaces.delete(posKey);

          this.world.setBlock(hit.blockPos.x, hit.blockPos.y, hit.blockPos.z, BlockType.AIR);
          this.spawnBlockDebris(hit.blockPos, brokenType);
          this.sound.playBreak(def.soundGroup);
          this.swingProgress = 1;
          this.creativeBreakCooldown = 0.18;
          this.emitHud();
        }
        return;
      }

      // SURVIVAL MODE: Tool-based block breaking duration, crack progression, drops & durability
      const key = `${hit.blockPos.x},${hit.blockPos.y},${hit.blockPos.z}`;
      if (key !== this.miningTargetKey) {
        this.miningTargetKey = key;
        this.miningProgress = 0;
      }

      const heldDef = getItemDef(this.inventory[this.selectedHotbar]?.item ?? null);
      const requiredTier = def.minTier ?? 0;
      const toolMatches = heldDef?.toolCategory === def.preferredTool;
      const toolTier = toolMatches ? heldDef?.tier ?? 0 : 0;
      const meetsTier = requiredTier === 0 || toolTier >= requiredTier;

      let speedMult = 1.0;
      if (toolMatches && heldDef?.miningMultiplier) {
        speedMult = heldDef.miningMultiplier;
      } else if (heldDef?.toolCategory && heldDef.miningMultiplier) {
        speedMult = 1.25;
      }
      if (!meetsTier) {
        speedMult *= 0.35;
      }

      const breakDuration = Math.max(0.12, def.hardness / speedMult);
      this.miningProgress += dt / breakDuration;

      if (this.swingProgress <= 0.05) this.swingProgress = 1;
      this.miningHitSoundTimer -= dt;
      if (this.miningHitSoundTimer <= 0) {
        this.miningHitSoundTimer = 0.22;
        this.sound.playHit(def.soundGroup);
      }

      const stage = Math.min(5, Math.floor(this.miningProgress * 6));
      this.crackMat.map = this.crackTextures[stage];
      this.crackMat.needsUpdate = true;
      this.crackBox.position.set(hit.blockPos.x + 0.5, hit.blockPos.y + 0.5, hit.blockPos.z + 0.5);
      this.crackBox.visible = true;

      if (this.miningProgress >= 1) {
        const brokenType = hit.blockType;
        const posKey = `${hit.blockPos.x},${hit.blockPos.y},${hit.blockPos.z}`;

        // Spill chest or furnace contents cleanly if workstation broken
        if (brokenType === BlockType.CHEST && this.chests.has(posKey)) {
          const chestSlots = this.chests.get(posKey)!;
          for (const cs of chestSlots) {
            if (cs.item && cs.count > 0) {
              this.spawnDroppedItem(cs, hit.blockPos.clone().add(new THREE.Vector3(0.5, 0.6, 0.5)), 0.3);
            }
          }
          this.chests.delete(posKey);
        }
        if (brokenType === BlockType.FURNACE && this.furnaces.has(posKey)) {
          const f = this.furnaces.get(posKey)!;
          for (const fs of [f.input, f.fuel, f.output]) {
            if (fs.item && fs.count > 0) {
              this.spawnDroppedItem(fs, hit.blockPos.clone().add(new THREE.Vector3(0.5, 0.6, 0.5)), 0.3);
            }
          }
          this.furnaces.delete(posKey);
        }

        this.world.setBlock(hit.blockPos.x, hit.blockPos.y, hit.blockPos.z, BlockType.AIR);
        this.spawnBlockDebris(hit.blockPos, brokenType);
        this.sound.playBreak(def.soundGroup);
        this.hungerDrainAccum += 0.08;
        this.damageEquippedTool(this.selectedHotbar, 1);

        if (meetsTier) {
          if (def.dropItem !== null) {
            this.spawnDroppedItem(
              createItemSlot(def.dropItem, def.dropCount ?? 1),
              hit.blockPos.clone().add(new THREE.Vector3(0.5, 0.55, 0.5)),
              0.25
            );
          }
          if (def.xpDrop) this.addXp(def.xpDrop);
          if (brokenType === BlockType.LEAVES && Math.random() < 0.22) {
            this.spawnDroppedItem(
              createItemSlot('apple', 1),
              hit.blockPos.clone().add(new THREE.Vector3(0.5, 0.55, 0.5)),
              0.25
            );
          }
        } else {
          const tierNames = ['', 'Wood', 'Stone', 'Iron', 'Gold', 'Diamond', 'Crystal'];
          this.showToast(`Needs ${tierNames[requiredTier] ?? 'stronger'} Pickaxe to harvest`);
        }

        this.miningProgress = 0;
        this.miningTargetKey = null;
        this.crackBox.visible = false;
        this.updateHeldVisual();
        this.emitHud();
      }
    } else {
      this.miningProgress = 0;
      this.miningTargetKey = null;
      this.crackBox.visible = false;
    }
  }

  private getCompassHeading(): string {
    const deg = (((-this.yaw * 180) / Math.PI) % 360 + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(deg / 45) % 8];
  }

  private emitHud() {
    this.camera.getWorldDirection(_lookDir);
    const blockHit =
      this.screen === 'playing' ? this.world.raycastVoxel(this.camera.position, _lookDir, 5.5) : null;
    const creatureHit =
      this.screen === 'playing'
        ? this.creatures.raycastCreature(this.camera.position, _lookDir, 5.0)
        : null;

    const headBlock = this.world.getBlock(
      Math.floor(this.camera.position.x),
      Math.floor(this.camera.position.y),
      Math.floor(this.camera.position.z)
    );

    const targetDef = blockHit ? BLOCK_DEFS[blockHit.blockType] : null;
    const interactLabels: Record<string, string> = {
      crafting_table: 'Use 3x3 Crafting Table',
      furnace: 'Open Furnace',
      chest: 'Open Storage Chest',
      bed: 'Rest & Set Spawn',
      respawn_anchor: 'Bind Respawn Anchor',
    };

    const activeChestArr = this.activeChestPos ? this.chests.get(this.activeChestPos) ?? null : null;
    const activeFurn = this.activeFurnacePos ? this.furnaces.get(this.activeFurnacePos) ?? null : null;

    this.callbacks.onHudUpdate({
      gameMode: this.gameMode,
      isFlying: this.gameMode === 'creative' && this.isFlying,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      hunger: Math.round(this.hunger),
      maxHunger: this.maxHunger,
      oxygen: Math.ceil(this.oxygen),
      maxOxygen: this.maxOxygen,
      isBurning: this.gameMode === 'survival' && this.burnTimer > 0,
      deathCause: this.deathCause,
      deathMessage: this.deathMessage,
      armorDefense: this.getArmorDefense(),
      xp: this.xp,
      xpToNext: this.getXpToNextLevel(),
      level: this.level,
      selectedHotbar: this.selectedHotbar,
      inventory: this.inventory.map((s) => ({ ...s })),
      equipment: {
        helmet: { ...this.equipment.helmet },
        chestplate: { ...this.equipment.chestplate },
        leggings: { ...this.equipment.leggings },
        boots: { ...this.equipment.boots },
        shield: { ...this.equipment.shield },
      },
      activeEffects: this.activeEffects.map((e) => ({ ...e })),
      position: {
        x: Math.floor(this.playerPos.x),
        y: Math.floor(this.playerPos.y),
        z: Math.floor(this.playerPos.z),
      },
      compassHeading: this.getCompassHeading(),
      biome: this.world.getBiomeAt(this.playerPos.x, this.playerPos.z),
      dayCount: this.env.dayCount,
      timeOfDay: this.env.timeOfDay,
      timeLabel: this.env.getTimeLabel(),
      isRaining: this.env.isRaining,
      isUnderwater: isBlockLiquid(headBlock),
      isCrouching: this.isCrouching(),
      isSprinting: this.isSprinting(),
      isGliding: this.isGliding,
      pointerLocked: this.pointerLocked,
      miningProgress: THREE.MathUtils.clamp(this.miningProgress, 0, 1),
      targetBlockName: targetDef?.name ?? null,
      targetBlockInteractHint: targetDef?.interactive ? interactLabels[targetDef.interactive] ?? null : null,
      targetCreatureName: creatureHit ? creatureHit.creature.name : null,
      targetCreatureHp: creatureHit ? Math.ceil(creatureHit.creature.hp) : null,
      targetCreatureMaxHp: creatureHit ? creatureHit.creature.maxHp : null,
      targetCreatureInteractHint:
        creatureHit && creatureHit.dist <= 4.2
          ? this.creatures.getInteractionHint(
              creatureHit.creature,
              this.inventory[this.selectedHotbar]?.count > 0
                ? this.inventory[this.selectedHotbar].item
                : null
            )
          : null,
      ridingMobName: this.creatures.getMountedHorse()?.name ?? null,
      activeChestPos: this.activeChestPos,
      activeChestSlots: activeChestArr ? activeChestArr.map((s) => ({ ...s })) : null,
      activeFurnacePos: this.activeFurnacePos,
      activeFurnace: activeFurn
        ? {
            ...activeFurn,
            input: { ...activeFurn.input },
            fuel: { ...activeFurn.fuel },
            output: { ...activeFurn.output },
          }
        : null,
      fps: this.currentFps,
      loadedChunks: this.world.getChunkCount(),
      toastMessage: this.toastMessage,
    });
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    this.fpsSamples++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsSamples / this.fpsAccum);
      this.fpsSamples = 0;
      this.fpsAccum = 0;
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }

    const isPlaying = this.screen === 'playing';
    const isWorkstationOpen =
      this.screen === 'furnace' ||
      this.screen === 'chest' ||
      this.screen === 'crafting_table' ||
      this.screen === 'inventory';
    const isMenu = this.screen === 'menu' || this.screen === 'exited';

    // Keep furnaces smelting while playing OR while looking inside the furnace UI
    if (isPlaying || isWorkstationOpen) {
      this.updateFurnaces(dt);
    }

    this.elapsedWaterTime += dt;
    this.world.updateWater(this.elapsedWaterTime);

    if (isMenu) {
      if (this.menuShowcase) {
        this.menuShowcase.update(dt);
      } else {
        this.menuOrbitAngle += dt * 0.12;
        const r = 18;
        const cx = this.playerPos.x + Math.cos(this.menuOrbitAngle) * r;
        const cz = this.playerPos.z + Math.sin(this.menuOrbitAngle) * r;
        this.camera.position.set(cx, this.playerPos.y + 11, cz);
        this.camera.lookAt(this.playerPos.x, this.playerPos.y + 1, this.playerPos.z);
        this.env.update(dt, this.playerPos, this.world.getTorchPositions(), false);
        this.world.updateChunksAround(this.playerPos, Math.min(3, this.getRenderDistance()), 1);
      }
    } else if (isPlaying) {
      this.updateEffects(dt);
      this.updatePlayer(dt);
      this.updateMiningAndRaycast(dt);
      this.updateDebris(dt);
      this.updateDroppedItems(dt);
      this.world.updateChunksAround(
        this.playerPos,
        this.getRenderDistance(),
        this.isSoftwareGl ? 1 : 2
      );
      this.env.update(dt, this.playerPos, this.world.getTorchPositions(), true);
      const heldItem =
        this.inventory[this.selectedHotbar]?.count > 0
          ? this.inventory[this.selectedHotbar].item
          : null;
      this.creatures.update(
        dt,
        this.world,
        this.playerPos,
        this.env.isNight(),
        this.env.isRaining,
        heldItem,
        this.isCrouching(),
        {
          onAttackPlayer: (dmg, src, effect) => {
            this.damagePlayer(dmg, 'mob', src);
            if (effect === 'hunger') {
              this.hunger = Math.max(0, this.hunger - 2);
            } else if (effect === 'slowness') {
              this.applyPotionEffect('slowness', 6);
            } else if (effect === 'poison') {
              this.applyPotionEffect('poison', 6);
            } else if (effect === 'wither') {
              this.applyPotionEffect('poison', 5);
            }
          },
          onCreatureSound: (voice) => this.sound.playCreatureSound(voice),
          onDropItem: (item, count, pos) =>
            this.spawnDroppedItem(createItemSlot(item, count), pos, 0.35),
          onCreeperExplosion: (blastPos, radius, dmg, sourceName) => {
            const cx = Math.floor(blastPos.x);
            const cy = Math.floor(blastPos.y);
            const cz = Math.floor(blastPos.z);
            const rCeil = Math.ceil(radius);
            for (let dx = -rCeil; dx <= rCeil; dx++) {
              for (let dy = -rCeil; dy <= rCeil; dy++) {
                for (let dz = -rCeil; dz <= rCeil; dz++) {
                  if (dx * dx + dy * dy + dz * dz > radius * radius) continue;
                  const bx = cx + dx;
                  const by = cy + dy;
                  const bz = cz + dz;
                  if (by <= 1 || by >= CHUNK_HEIGHT - 1) continue;
                  const b = this.world.getBlock(bx, by, bz);
                  const bDef = BLOCK_DEFS[b];
                  if (bDef?.breakable && b !== BlockType.OBSIDIAN && b !== BlockType.BEDROCK) {
                    this.world.setBlock(bx, by, bz, BlockType.AIR);
                    if (bDef.dropItem && Math.random() < 0.35) {
                      this.spawnDroppedItem(
                        createItemSlot(bDef.dropItem, 1),
                        new THREE.Vector3(bx + 0.5, by + 0.5, bz + 0.5),
                        0.3
                      );
                    }
                  }
                }
              }
            }
            this.spawnBlockDebris(new THREE.Vector3(cx, cy, cz), BlockType.DIRT);
            const pDist = this.playerPos.distanceTo(blastPos);
            if (this.gameMode === 'survival' && pDist < radius + 2.6) {
              const falloff = Math.max(0.25, 1 - pDist / (radius + 2.8));
              const push = this.playerPos.clone().sub(blastPos);
              push.y = 0.55;
              if (push.lengthSq() > 0.001) push.normalize();
              this.playerVel.addScaledVector(push, 10 * falloff);
              this.damagePlayer(Math.max(2, Math.round(dmg * falloff)), 'mob', sourceName);
            }
          },
          onToast: (msg) => this.showToast(msg),
        },
        this.gameMode
      );

      const headBlock = this.world.getBlock(
        Math.floor(this.camera.position.x),
        Math.floor(this.camera.position.y),
        Math.floor(this.camera.position.z)
      );
      this.sound.updateAmbient(this.env.isRaining, isBlockLiquid(headBlock), true);

      this.autoSaveAccum += dt;
      if (this.autoSaveAccum >= 20) {
        this.autoSaveAccum = 0;
        this.saveNow(false);
      }
    } else {
      this.sound.updateAmbient(false, false, false);
    }

    if (isMenu && this.menuShowcase) {
      this.menuShowcase.render(this.renderer);
      if (!this.menuReadyNotified) {
        this.menuReadyNotified = true;
        this.callbacks.onMenuSceneReady?.();
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.085) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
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
  }

  private startLoop() {
    this.lastTime = performance.now();
    this.frameId = requestAnimationFrame(this.tick);
  }

  // Horizon-locked zero-roll gyroscope camera handler
  private onDeviceOrientation = (e: DeviceOrientationEvent) => {
    if (!this.settings.gyroscope || this.screen !== 'playing') return;
    if (e.alpha === null || e.beta === null || e.gamma === null) return;

    if (this.lastGyroAlpha === null || this.lastGyroBeta === null || this.lastGyroGamma === null) {
      this.lastGyroAlpha = e.alpha;
      this.lastGyroBeta = e.beta;
      this.lastGyroGamma = e.gamma;
      return;
    }

    // Wrap-safe delta for compass alpha (0..360)
    let dAlpha = e.alpha - this.lastGyroAlpha;
    if (dAlpha > 180) dAlpha -= 360;
    if (dAlpha < -180) dAlpha += 360;

    const dBeta = e.beta - this.lastGyroBeta;
    const dGamma = e.gamma - this.lastGyroGamma;

    this.lastGyroAlpha = e.alpha;
    this.lastGyroBeta = e.beta;
    this.lastGyroGamma = e.gamma;

    // Ignore wild sensor jumps during orientation switches
    if (Math.abs(dAlpha) > 25 || Math.abs(dBeta) > 25 || Math.abs(dGamma) > 25) return;

    const screenAngle =
      (window.screen?.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0);
    const sens = THREE.MathUtils.degToRad(1) * this.settings.gyroSensitivity;

    // Map pitch cleanly depending on portrait vs landscape-left (90) vs landscape-right (270/-90)
    let pitchDelta = dBeta;
    if (screenAngle === 90) {
      pitchDelta = -dGamma;
    } else if (screenAngle === 270 || screenAngle === -90) {
      pitchDelta = dGamma;
    }

    this.targetYaw += dAlpha * sens;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch + pitchDelta * sens,
      -Math.PI / 2 + 0.02,
      Math.PI / 2 - 0.02
    );
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.menuShowcase?.resize(w, h);
    this.renderer.setSize(w, h);
    this.applyRendererPixelRatio();
  };

  private onOrientationOrFullscreenChange = () => {
    this.onResize();
    window.setTimeout(() => {
      if (!this.disposed) this.onResize();
    }, 150);
    window.setTimeout(() => {
      if (!this.disposed) this.onResize();
    }, 380);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.screen === 'playing') {
        this.saveNow(false);
        this.setScreen('paused');
        return;
      } else if (
        this.screen === 'paused' ||
        this.screen === 'inventory' ||
        this.screen === 'crafting_table' ||
        this.screen === 'furnace' ||
        this.screen === 'chest'
      ) {
        this.setScreen('playing');
        return;
      }
    }

    if (e.code === 'KeyE') {
      if (this.screen === 'playing') {
        this.setScreen('inventory');
        return;
      } else if (
        this.screen === 'inventory' ||
        this.screen === 'crafting_table' ||
        this.screen === 'furnace' ||
        this.screen === 'chest'
      ) {
        this.setScreen('playing');
        return;
      }
    }

    if (this.screen !== 'playing') return;

    this.keys.add(e.code);

    // Double-tap Space to toggle flight in Creative Mode
    if (e.code === 'Space' && this.gameMode === 'creative') {
      const now = performance.now();
      if (now - this.lastSpaceDownMs < 310) {
        this.toggleFlight();
        this.lastSpaceDownMs = 0;
      } else {
        this.lastSpaceDownMs = now;
      }
    }

    if (e.code.startsWith('Digit')) {
      const n = Number(e.code.replace('Digit', ''));
      if (n >= 1 && n <= 9) {
        this.selectHotbar(n - 1);
      }
    }
    if (e.code === 'KeyF') {
      this.performRightClickAction();
    }
    if (e.code === 'KeyQ') {
      this.dropPlayerSlot(this.selectedHotbar, true);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked) {
      this.mouseMineDown = false;
    }
    this.emitHud();
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.screen !== 'playing') return;
    if (this.pointerLocked) {
      const sens = 0.0022 * this.settings.sensitivity;
      this.targetYaw -= e.movementX * sens;
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch - e.movementY * sens,
        -Math.PI / 2 + 0.02,
        Math.PI / 2 - 0.02
      );
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      if (Math.hypot(dx, dy) > 2) this.dragMoved = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.addLookDelta(dx, dy);
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.screen !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;
    this.sound.unlock();

    if (e.button === 0) {
      if (!this.pointerLocked) {
        this.requestPointerLock();
        this.isDraggingLook = true;
        this.dragMoved = false;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
      }
      if (!this.tryAttackCreature()) {
        this.mouseMineDown = true;
      }
    } else if (e.button === 2) {
      this.performRightClickAction();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseMineDown = false;
      this.isDraggingLook = false;
      this.dragMoved = false;
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.screen !== 'playing') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    this.selectHotbar(this.selectedHotbar + dir);
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.screen === 'playing') {
      e.preventDefault();
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = () => {
    this.callbacks.onContextLost(false);
  };

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onOrientationOrFullscreenChange);
    document.addEventListener('fullscreenchange', this.onOrientationOrFullscreenChange);
    window.visualViewport?.addEventListener('resize', this.onResize);
    window.addEventListener('deviceorientation', this.onDeviceOrientation);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: true });
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onOrientationOrFullscreenChange);
    document.removeEventListener('fullscreenchange', this.onOrientationOrFullscreenChange);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    window.removeEventListener('deviceorientation', this.onDeviceOrientation);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.clearDrops();
    this.sharedDropGeo.dispose();
    this.world?.dispose();
    this.creatures?.dispose();
    this.env?.dispose();
    this.menuShowcase?.dispose();
    this.menuShowcase = null;
    this.sound.dispose();

    this.atlasTexture.dispose();
    this.crackTextures.forEach((t) => t.dispose());
    this.envMapTex?.dispose();

    this.highlightBox.geometry.dispose();
    (this.highlightBox.material as THREE.Material).dispose();
    this.crackBox.geometry.dispose();
    this.crackMat.dispose();
    this.debrisMesh.geometry.dispose();
    (this.debrisMesh.material as THREE.Material).dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
