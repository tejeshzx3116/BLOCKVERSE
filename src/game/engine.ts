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
import { findSmeltRecipe, matchCraftingGrid } from './crafting';
import { isLightSourceItem, isSupportedOffhandItem } from './creativeCategories';
import { CreatureManager, CreatureSaveSnapshot } from './creatures';
import {
  cloneSlotData,
  computeAnvilResult,
  computeGrindstoneResult,
  generateEnchantOffers,
  getFeatherFallingReduction,
  getFortuneBonusDrops,
  getKnockbackBonus,
  getMeleeEnchantBonus,
  getPowerBowBonus,
  getProtectionReduction,
  hasFlameBow,
  shouldConsumeDurability,
} from './enchantments';
import { DimensionalTravelScene, TravelRenderFrameState } from './dimensionalTravel';
import { VoidDomainScene } from './transitions/voidDomain';
import { InfernoPassageScene } from './transitions/infernoPassage';
import type { DimensionTravelController } from './transitions/types';
import { createHeldItemModel, setItemModelAtlasTexture } from './itemModels3D';
import { EnvironmentSystem } from './environment';
import { MenuShowcaseScene } from './menuShowcase';
import {
  DEFAULT_WARDROBE,
  PlayerAnimState,
  PlayerAppearancePayload,
  toAppearancePayload,
} from './character/cosmeticCatalog';
import { createPlayerModel, PlayerModelHandle } from './character/playerModel';
import type { RemotePlayerSnapshot } from './multiplayer/mpClient';
import {
  breakConnectedPortal,
  findOrCreateReturnPortal,
  findPortalFrame,
  ignitePortalFrame,
  scalePortalCoords,
} from './portal';
import {
  breakConnectedVoidPortal,
  findOrCreateVoidReturnPortal,
  findVoidPortalFrame,
  igniteVoidPortalFrame,
  resolveVoidPortalDestination,
} from './voidPortal';
import { ActivePortalSpec, PortalVisualSystem } from './portalVisuals';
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
  createDefaultStationState,
  dyeItemToBannerColor,
  findSmithingRecipe,
  findThermalRecipe,
  getCompostChance,
  getStonecutterRecipes,
  isBrewingFuel,
  isFurnaceLike,
  tickBrewingStand,
  tickThermalFurnace,
} from './stations';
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
  generateWorldId,
  getNextDefaultWorldName,
  hasCompletedDimensionalTravel,
  loadSavedWorld,
  markDimensionalTravelCompleted,
  normalizeInventory,
  normalizeSlot,
  PLAYER_INVENTORY_SIZE,
  saveWorldById,
} from './storage';
import {
  calculateMiningStats,
  getMiningCrackStage,
  getMiningSlotSignature,
  MiningCalculation,
} from './mining';
import {
  AddonRecord,
  computeActiveAddonHooks,
  loadAllAddons,
} from './addons';
import {
  AutoGraphicsGovernor,
  GRAPHICS_PRESETS,
  resolveInitialQuality,
} from './graphicsProfile';
import {
  compositePackOntoAtlas,
  DEFAULT_PACK_ID,
  getAllTexturePacks,
  TexturePackRecord,
} from './texturePacks';
import {
  createAnimatedWaterTexture,
  createBlockAtlasTexture,
  createCrackTextures,
  setActiveAtlasCanvas,
  syncPaddedAtlasCanvas,
} from './textures';
import {
  ActiveEffect,
  ArmorSlotType,
  BannerColorId,
  BannerPatternId,
  BlockType,
  DamageCause,
  DimensionId,
  EndFrameFacing,
  EndPortalFrameMeta,
  EndProgressionState,
  EquipmentState,
  FurnaceState,
  GameMode,
  GameScreen,
  GameSettings,
  GraphicsQuality,
  HudSnapshot,
  InventorySlot,
  ItemId,
  PortalLinkRecord,
  PotionEffectType,
  StationState,
  StationType,
  VoidProgressionState,
  WorldSaveData,
} from './types';
import {
  END_ARRIVAL_SPAWN,
  END_BASE_Y,
  END_FALL_HAZARD_Y,
  getExitPortalBlocks,
} from './endGen';
import {
  classifyDimensionTrip,
  createDefaultEndState,
  endFrameKey,
  facingFromLookDirection,
  findActivePortalNearRemovedFrame,
  findEndPortalCenterAtVoxel,
  findStrongholdByFrame,
  findValidPortalRingAtFrame,
  getCompletedRingCenterIfAllEyesPresent,
  getSafeEndPortalExitPos,
  isInfernoRoute,
  isRiftVoidRoute,
  isVoidDomainRoute,
  resolveBossArenaExitAnchor,
  resolvePlayerFrameInwardFacing,
  validateStrongholdPortalReady,
} from './endPortal';
import {
  DragonPhase,
  EndBossManager,
  EndPortalFrameVisuals,
  EyeOfEnderManager,
} from './endBoss';
import {
  VOID_FALL_HAZARD_Y,
  VOID_MAIN_SPAWN,
  VOID_OUTER_LOCK_RADIUS,
} from './voidGen';
import { GravitySample, sampleGravityAt } from './voidGravity';
import { CHUNK_HEIGHT, VoxelRaycastHit, VoxelWorld } from './world';

// Module-level reusable math helpers (zero per-frame GC)
const _lookDir = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _gravUp = new THREE.Vector3(0, 1, 0);
const _gravTargetQuat = new THREE.Quaternion();
const _gravLocalLookQuat = new THREE.Quaternion();
const _gravLocalEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _gravCenter = new THREE.Vector3();
const _gravInvAxis = new THREE.Vector3(0, 0, 1);
const _gravFwd = new THREE.Vector3();
const _gravRight = new THREE.Vector3();

function createDefaultVoidState(): VoidProgressionState {
  return {
    guardianDefeated: false,
    guardianEnergy: 100,
    spheres: [
      { id: 0, active: true },
      { id: 1, active: true },
      { id: 2, active: true },
      { id: 3, active: true },
    ],
    outerRegionsUnlocked: false,
  };
}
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
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  pickupDelay: number;
  phase: number;
}

interface WeaponProjectile {
  kind: 'arrow' | 'bolt' | 'trident';
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  age: number;
  returning: boolean;
  flame: boolean;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  maxScale: number;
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
      [BlockType.BLAST_FURNACE]: 0x475569,
      [BlockType.SMOKER]: 0x6b4423,
      [BlockType.STONECUTTER]: 0x94a3b8,
      [BlockType.SMITHING_TABLE]: 0x334155,
      [BlockType.CRAFTER]: 0x64748b,
      [BlockType.ANVIL]: 0x1e293b,
      [BlockType.GRINDSTONE]: 0x9ca3af,
      [BlockType.ENCHANTING_TABLE]: 0x991b1b,
      [BlockType.LOOM]: 0xb45309,
      [BlockType.BREWING_STAND]: 0xc084fc,
      [BlockType.CARTOGRAPHY_TABLE]: 0x78350f,
      [BlockType.COMPOSTER]: 0x7c5328,
      [BlockType.CAULDRON]: 0x334155,
      [BlockType.POLISHED_GRANITE]: 0xa66353,
      [BlockType.POLISHED_DIORITE]: 0xe5e7eb,
      [BlockType.POLISHED_ANDESITE]: 0x8f969e,
      [BlockType.CHISELED_STONE]: 0x80858c,
      [BlockType.CUT_SANDSTONE]: 0xe3c88d,
      [BlockType.SMOOTH_STONE]: 0xa1a5ab,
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
  private atlasCanvas: HTMLCanvasElement;
  private atlasGpuCanvas: HTMLCanvasElement;
  private waterTexture: THREE.CanvasTexture;
  private waterCanvas: HTMLCanvasElement;
  private skyExposureTarget = 1;
  private skyProbeTimer = 0;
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
  private placementPreviewBox: THREE.LineSegments;
  private crackBox: THREE.Mesh;
  private crackMat: THREE.MeshBasicMaterial;

  // Held viewmodel (main hand + left off-hand)
  private handPivot: THREE.Group;
  private handMesh: THREE.Mesh;
  private handBlockMesh: THREE.Mesh;
  private handToolMesh: THREE.Group;
  private handItemContainer = new THREE.Group();
  private handItemKey = '';
  private offhandPivot: THREE.Group;
  private offhandShieldMesh: THREE.Mesh;
  private offhandTorchGroup: THREE.Group;
  private offhandLanternMesh: THREE.Mesh;
  private offhandTotemMesh: THREE.Mesh;
  private swingProgress = 0;

  // V2 weapon combat state & 3D projectiles / shockwaves
  private bowDrawing = false;
  private bowDrawProgress = 0;
  private crossbowLoaded = false;
  private thrownTridentActive = false;
  private spearCharging = false;
  private spearChargeProgress = 0;
  private spearLungeCooldown = 0;
  private spearThrustAnim = 0;
  private weaponProjectiles: WeaponProjectile[] = [];
  private shockwaveRings: ShockwaveRing[] = [];
  private projectilesGroup = new THREE.Group();
  private shockwaveGeo = new THREE.RingGeometry(0.45, 0.72, 24);

  // Instanced block-break debris pool
  private debrisMesh: THREE.InstancedMesh;
  private debrisPool: DebrisParticle[] = [];

  // 3D Dropped collectible items
  private dropsGroup = new THREE.Group();
  private droppedItems: DroppedItemEntity[] = [];
  private nextDropId = 1;
  private sharedDropGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);

  // Multiplayer & 3D character rig (zero impact on offline singleplayer)
  private cameraPerspective: 'first' | 'third' = 'first';
  private thirdPersonDist = 0;
  private localPlayerModel: PlayerModelHandle | null = null;
  private localAppearance: PlayerAppearancePayload = toAppearancePayload(DEFAULT_WARDROBE);
  private remotePlayersGroup = new THREE.Group();
  private remotePlayerMap = new Map<
    string,
    {
      model: PlayerModelHandle;
      targetPos: THREE.Vector3;
      curPos: THREE.Vector3;
      targetYaw: number;
      curYaw: number;
      anim: PlayerAnimState;
      appearanceKey: string;
      connected: boolean;
      speaking: boolean;
      muted: boolean;
      role: string;
      username: string;
    }
  >();
  private remotePlayerSnapshots: RemotePlayerSnapshot[] = [];
  private activeDimension: DimensionId = 'overworld';
  private dimensionData: Record<
    DimensionId,
    {
      modifiedBlocks: Array<[string, number]>;
      chests: Array<[string, InventorySlot[]]>;
      furnaces: Array<[string, FurnaceState]>;
      stations: Array<[string, StationState]>;
      creatures?: CreatureSaveSnapshot[];
      voidState?: VoidProgressionState;
      endState?: EndProgressionState;
    }
  > = {
    overworld: { modifiedBlocks: [], chests: [], furnaces: [], stations: [] },
    inferno: { modifiedBlocks: [], chests: [], furnaces: [], stations: [], creatures: [] },
    void: {
      modifiedBlocks: [],
      chests: [],
      furnaces: [],
      stations: [],
      voidState: createDefaultVoidState(),
    },
    end: {
      modifiedBlocks: [],
      chests: [],
      furnaces: [],
      stations: [],
      endState: createDefaultEndState(),
    },
  };
  private endBoss: EndBossManager | null = null;
  private eyeOfEnder: EyeOfEnderManager | null = null;
  private endFrameVisuals: EndPortalFrameVisuals | null = null;
  private endFrameSyncAccum = 0;
  private endBossMpSyncAccum = 0;
  private endBossAuthority = true;
  private gravitySample: GravitySample = {
    mode: 'normal',
    label: 'Normal Gravity',
    dir: new THREE.Vector3(0, -1, 0),
    strength: 1.0,
  };
  private gravityUpQuat = new THREE.Quaternion();
  private voidGravityElapsed = 0;
  private voidHighestLocalAlt = 0;
  private voidOuterLockedWarn = false;
  private voidOuterWarnToastTimer = 0;
  private portals: PortalLinkRecord[] = [];
  private voidPortals: PortalLinkRecord[] = [];
  private portalVisuals: PortalVisualSystem | null = null;
  private portalVisualSyncAccum = 1;
  private newlyIgnitedPortalIds = new Set<string>();
  private playerPlacedChests = new Set<string>();
  private portalCharge = 0;
  private portalKind: 'inferno' | 'void' | 'end' | null = null;
  private portalCooldown = 0;
  private portalHumTimer = 0;
  private infernoTransitioning = false;
  private travelSession: {
    scene: DimensionTravelController;
    fromDim: DimensionId;
    toDim: DimensionId;
    fromAnchor: { x: number; y: number; z: number; axis: 'x' | 'z' };
    elapsed: number;
    chunksReady: boolean;
    portalResult: {
      portal: PortalLinkRecord;
      spawnPos: { x: number; y: number; z: number };
      created: boolean;
    } | null;
    flightAudio: { update: (speed01: number, progress: number) => void; stop: () => void };
    lastSymbolMilestone: number;
    lastThunderStrike: number;
    enteredMaterialise: boolean;
    destScaled: { x: number; z: number };
    progress: number;
    lastFrameState: TravelRenderFrameState | null;
  } | null = null;
  private travelApproachCamPos = new THREE.Vector3();
  private travelApproachCamLook = new THREE.Vector3();
  private mpWaveTimer = 0;
  private mpHurtTimer = 0;
  private mpHooks: {
    onMove?: (pkt: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      vx: number;
      vy: number;
      vz: number;
      anim: PlayerAnimState;
      sneaking: boolean;
      sprinting: boolean;
      swimming: boolean;
      heldItem: string;
      offhandItem: string;
      dimension: DimensionId;
    }) => void;
    onBlockEdit?: (
      x: number,
      y: number,
      z: number,
      blockId: number,
      action: 'break' | 'place',
      prevBlockId: number,
      dimension: DimensionId
    ) => void;
    onPortalEnter?: (toDim: DimensionId, x: number, y: number, z: number) => void;
    onPortalRegister?: (portal: PortalLinkRecord) => void;
    onEndFrameFill?: (wx: number, wy: number, wz: number, facing: EndFrameFacing) => void;
    onEndPortalLit?: (portalKey: string, centerX: number, centerY: number, centerZ: number) => void;
    onEndCrystalBreak?: (index: number) => void;
    onEndDragonHit?: (hp: number, phase: DragonPhase, pos: { x: number; y: number; z: number }, yaw: number) => void;
    onEndDragonDefeat?: () => void;
    onEndEyeThrow?: (origin: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, willBreak: boolean) => void;
  } | null = null;
  private mpActive = false;

  // Persistent world block entities (Chests, Furnaces & Unified Stations)
  private chests = new Map<string, InventorySlot[]>();
  private furnaces = new Map<string, FurnaceState>();
  private stations = new Map<string, StationState>();
  private activeChestPos: string | null = null;
  private activeFurnacePos: string | null = null;
  private activeStationPos: string | null = null;
  private activeStationType: StationType | null = null;
  private spawnOverride: { x: number; y: number; z: number } | null = null;

  // Player state
  private playerPos = new THREE.Vector3(0.5, 24, 0.5);
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private onGround = false;
  private wasInWater = false;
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
  private savedSurvivalTimeOfDay: number | null = null;
  private savedSurvivalDayCount: number | null = null;
  private savedSurvivalRaining: boolean | null = null;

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
  private miningCanHarvest = true;
  private lastCrackStage = -1;
  private miningCache: {
    key: string;
    slotIdx: number;
    slotSig: string;
    calc: MiningCalculation;
  } | null = null;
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
  private currentWorldId: string | null = null;
  private currentWorldName = 'My World';
  private currentWorldCreatedAt = Date.now();
  private currentWorldThumbnail: string | undefined = undefined;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private resolvedQuality: GraphicsQuality = 'medium';
  private graphicsSummary = 'Auto';
  private graphicsGovernor: AutoGraphicsGovernor;
  private isAndroid = false;
  private ambientProbeTimer = 0;
  private cachedAmbientNearWater = false;
  private cachedAmbientWaterKind: 'none' | 'river' | 'ocean' | 'waterfall' = 'none';
  private cachedAmbientUnderground = false;
  private activeAddons: AddonRecord[] = [];
  private activeAddonBonusOreChance = 0;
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
    this.isAndroid =
      typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent || '');

    const initialResolved = resolveInitialQuality(
      this.settings.graphicsMode,
      this.settings.quality,
      this.isSoftwareGl
    );
    this.resolvedQuality = initialResolved.quality;
    this.graphicsSummary = initialResolved.summary;
    this.graphicsGovernor = new AutoGraphicsGovernor(
      this.resolvedQuality,
      this.isSoftwareGl ? 'low' : this.isAndroid ? 'high' : 'ultra'
    );

    const initPreset = GRAPHICS_PRESETS[this.resolvedQuality];

    this.renderer = new THREE.WebGLRenderer({
      antialias:
        !this.isSoftwareGl &&
        this.resolvedQuality !== 'low' &&
        !(this.isAndroid && this.resolvedQuality === 'medium'),
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = initPreset.exposureBase;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && initPreset.shadowsEnabled;
    this.renderer.shadowMap.type =
      initPreset.shadowSoftness === 'soft' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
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
    this.scene.add(this.remotePlayersGroup);
    this.localPlayerModel = createPlayerModel(this.localAppearance);
    this.localPlayerModel.setNameVisible(false);
    this.localPlayerModel.root.visible = false;
    this.scene.add(this.localPlayerModel.root);
    this.scene.add(this.dropsGroup);
    this.scene.add(this.projectilesGroup);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMapTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMapTex;
    this.scene.environmentIntensity = 0.48;
    pmrem.dispose();

    const { texture, canvas, gpuCanvas } = createBlockAtlasTexture();
    this.atlasTexture = texture;
    this.atlasCanvas = canvas;
    this.atlasGpuCanvas = gpuCanvas;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.atlasTexture.minFilter =
      this.resolvedQuality === 'low'
        ? THREE.NearestMipmapLinearFilter
        : THREE.LinearMipmapLinearFilter;
    this.atlasTexture.anisotropy = Math.min(initPreset.anisotropyLevel, maxAniso);
    setItemModelAtlasTexture(this.atlasTexture);
    const waterTexBundle = createAnimatedWaterTexture();
    this.waterTexture = waterTexBundle.texture;
    this.waterCanvas = waterTexBundle.canvas;
    this.waterTexture.anisotropy = Math.min(initPreset.anisotropyLevel, maxAniso);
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

    const previewGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002));
    const previewMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.48,
      depthTest: true,
    });
    this.placementPreviewBox = new THREE.LineSegments(previewGeo, previewMat);
    this.placementPreviewBox.visible = false;
    this.placementPreviewBox.renderOrder = 4;
    this.scene.add(this.placementPreviewBox);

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
    this.handMesh.renderOrder = 1;
    this.handPivot.add(this.handMesh);

    this.handBlockMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 })
    );
    this.handBlockMesh.rotation.set(0.2, 0.55, 0.08);
    this.handBlockMesh.renderOrder = 1;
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
    this.handPivot.add(this.handItemContainer);

    // Off-hand left viewmodel (shield, torch, lantern, totem)
    this.offhandPivot = new THREE.Group();
    this.offhandPivot.position.set(-0.44, -0.38, -0.62);
    this.offhandPivot.visible = false;
    this.camera.add(this.offhandPivot);

    this.offhandShieldMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.36, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x7c5328, roughness: 0.55, metalness: 0.35 })
    );
    const shieldRim = new THREE.Mesh(
      new THREE.BoxGeometry(0.27, 0.39, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.65 })
    );
    shieldRim.position.set(0, 0, -0.02);
    this.offhandShieldMesh.add(shieldRim);
    this.offhandShieldMesh.rotation.set(0.08, 0.35, -0.08);
    this.offhandShieldMesh.visible = false;
    this.offhandPivot.add(this.offhandShieldMesh);

    this.offhandTorchGroup = new THREE.Group();
    const torchStick = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.34, 0.055),
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 })
    );
    const torchFlame = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.09, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xffd166 })
    );
    torchFlame.position.set(0, 0.2, 0);
    this.offhandTorchGroup.add(torchStick, torchFlame);
    this.offhandTorchGroup.rotation.set(-0.22, 0.15, -0.14);
    this.offhandTorchGroup.visible = false;
    this.offhandPivot.add(this.offhandTorchGroup);

    this.offhandLanternMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.22, 0.16),
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.95,
        roughness: 0.35,
      })
    );
    this.offhandLanternMesh.rotation.set(0.12, 0.3, -0.08);
    this.offhandLanternMesh.visible = false;
    this.offhandPivot.add(this.offhandLanternMesh);

    this.offhandTotemMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.22, 0.05),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xb45309,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.7,
      })
    );
    this.offhandTotemMesh.rotation.set(0.08, 0.35, -0.08);
    this.offhandTotemMesh.visible = false;
    this.offhandPivot.add(this.offhandTotemMesh);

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

    this.env = new EnvironmentSystem(
      this.scene,
      this.resolvedQuality,
      this.isSoftwareGl,
      this.renderer.capabilities.maxTextureSize || 2048
    );
    this.env.setWeatherMode(this.settings.weatherMode);
    this.env.setCloudDetail(this.settings.cloudDetail !== false);
    this.env.onLightningFlash = (intensity, distance) => {
      this.sound.playSynchronizedThunder({
        intensity,
        distance,
        skyExposure: this.skyExposureTarget,
      });
    };
    this.sound.setSettings(
      this.settings.volume,
      this.settings.muted,
      this.settings.musicVolume,
      this.settings.sfxVolume,
      this.settings.ambientVolume ?? 0.72
    );
    this.sound.setCinematicVolume(this.settings.cinematicVolume ?? 0.85);

    const saved = loadSavedWorld();
    if (saved) {
      this.loadWorldFromSave(saved);
    } else {
      // Load an unsaved preview terrain in memory; do NOT write anything until the user creates a world
      this.createNewWorld(Math.floor(Math.random() * 899999 + 100000), 'survival', undefined, false);
    }

    try {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      this.menuShowcase = new MenuShowcaseScene(
        this.atlasTexture,
        this.envMapTex,
        w / h,
        this.resolvedQuality,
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

    // Load persisted offline Texture Pack & Add-ons asynchronously without blocking first paint
    void this.hydrateCustomAssets();
  }

  private getRenderDistance(): number {
    return GRAPHICS_PRESETS[this.resolvedQuality].renderDistance;
  }

  private applyRendererPixelRatio() {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const presetMaxDpr = GRAPHICS_PRESETS[this.resolvedQuality].maxDpr;
    const maxDpr = this.isAndroid ? Math.min(presetMaxDpr, 1.25) : presetMaxDpr;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  }

  private applyResolvedGraphicsTier(tier: GraphicsQuality) {
    this.resolvedQuality = tier;
    const preset = GRAPHICS_PRESETS[tier];
    this.applyRendererPixelRatio();

    const shadows = !this.isSoftwareGl && preset.shadowsEnabled;
    this.renderer.shadowMap.enabled = shadows;
    const desiredType =
      preset.shadowSoftness === 'soft' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (this.renderer.shadowMap.type !== desiredType) {
      this.renderer.shadowMap.type = desiredType;
      this.renderer.shadowMap.needsUpdate = true;
    }

    // Distance-clean filtering & hardware-clamped anisotropy
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const targetAniso = Math.min(preset.anisotropyLevel, maxAniso);
    const targetMinFilter =
      tier === 'low' ? THREE.NearestMipmapLinearFilter : THREE.LinearMipmapLinearFilter;
    if (
      this.atlasTexture.anisotropy !== targetAniso ||
      this.atlasTexture.minFilter !== targetMinFilter
    ) {
      this.atlasTexture.anisotropy = targetAniso;
      this.atlasTexture.minFilter = targetMinFilter;
      this.atlasTexture.needsUpdate = true;
    }
    if (this.waterTexture.anisotropy !== targetAniso) {
      this.waterTexture.anisotropy = targetAniso;
      this.waterTexture.needsUpdate = true;
    }

    this.env?.setMaxGpuTexSize(this.renderer.capabilities.maxTextureSize || 2048);
    this.env?.configureShadowQuality(tier);
    this.env?.setCloudDetail(this.settings.cloudDetail !== false);
    this.menuShowcase?.configureQuality(tier, this.isSoftwareGl);
    if (this.world) {
      this.world.setShadowsEnabled(shadows);
      this.world.setGraphicsOptions({
        aoStrength: preset.aoStrength,
        foliageDetail: this.settings.foliageDetail !== false,
        waterReflections: preset.waterReflection && this.settings.waterReflections !== false,
        animatedWater: preset.waterAnimation && this.settings.animatedWater !== false,
        waterWaves: preset.waterWaves && this.settings.animatedWater !== false,
        waterWaveAmplitude: preset.waterWaveAmplitude,
        waterFresnelStrength: preset.waterFresnelStrength,
        waterOpacity: preset.waterOpacity,
        envMapIntensity: preset.envMapIntensity,
        sunBounceStrength: preset.sunBounceStrength,
      });
    }
    if (this.creatures) {
      this.creatures.setShadowsEnabled(shadows);
      this.creatures.setQuality(tier);
    }
  }

  private async hydrateCustomAssets() {
    try {
      const targetPackId = this.settings.activeTexturePackId || DEFAULT_PACK_ID;
      if (targetPackId !== DEFAULT_PACK_ID) {
        const packs = await getAllTexturePacks();
        const found = packs.find((p) => p.id === targetPackId);
        if (found) {
          await this.applyTexturePack(found, false);
        }
      }
    } catch {
      // Safe fallback to built-in default atlas
    }
    try {
      const addons = await loadAllAddons();
      this.applyAddonsList(addons, false);
    } catch {
      // Safe fallback with zero crashes
    }
  }

  public async applyTexturePack(pack: TexturePackRecord | null, showNotice = true): Promise<void> {
    try {
      const result = await compositePackOntoAtlas(this.atlasCanvas, pack, this.waterCanvas);
      setActiveAtlasCanvas(this.atlasCanvas);
      syncPaddedAtlasCanvas(this.atlasCanvas, this.atlasGpuCanvas);
      this.atlasTexture.needsUpdate = true;
      this.waterTexture.needsUpdate = true;
      this.world?.setFoliageTint(result.foliageTint);
      this.env?.setSkyTint(result.skyTint);
      if (showNotice) {
        const label = pack && pack.id !== DEFAULT_PACK_ID ? pack.name : 'BLOCKVERSE Default';
        const suffix =
          result.failedTiles > 0 ? ` (${result.failedTiles} invalid tile fell back)` : '';
        this.showToast(`Texture pack: ${label}${suffix}`);
      }
      this.emitHud();
    } catch {
      this.showToast('Texture pack failed to apply — kept Default safely.');
    }
  }

  public applyAddonsList(addons: AddonRecord[], showNotice = true): void {
    try {
      this.activeAddons = addons;
      const hooks = computeActiveAddonHooks(addons);
      this.activeAddonBonusOreChance = hooks.rules.bonusOreDropChance;
      this.creatures?.setAddonMobs(hooks.mobs);
      this.creatures?.setAddonAnimMultipliers(hooks.animations.walkSpeedMult);
      this.world?.setAddonStructures(hooks.structures);
      this.sound.setAddonAudioProfile(hooks.audio.pitchMultiplier, hooks.audio.reverbBoost);
      this.env?.setForceFireflies(hooks.rules.fireflyGlow);
      if (showNotice) {
        const count = addons.filter((a) => a.enabled).length;
        this.showToast(`Add-ons synced (${count} active)`);
      }
      this.emitHud();
    } catch {
      this.showToast('An add-on encountered an error and was safely skipped.');
    }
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
    const prevMode = this.settings.graphicsMode;
    this.settings = { ...next };
    if (gyroChanged) {
      this.lastGyroAlpha = null;
      this.lastGyroBeta = null;
      this.lastGyroGamma = null;
    }
    this.camera.fov = next.fov;
    this.camera.updateProjectionMatrix();

    const resolved = resolveInitialQuality(next.graphicsMode, next.quality, this.isSoftwareGl);
    this.graphicsSummary = resolved.summary;
    if (next.graphicsMode !== prevMode || next.graphicsMode === 'manual') {
      this.graphicsGovernor.setTier(resolved.quality, this.isSoftwareGl ? 'low' : 'ultra');
      this.applyResolvedGraphicsTier(resolved.quality);
    } else {
      this.applyResolvedGraphicsTier(this.resolvedQuality);
    }
    this.env.setWeatherMode(next.weatherMode);

    this.sound.setSettings(
      next.volume,
      next.muted,
      next.musicVolume,
      next.sfxVolume,
      next.ambientVolume ?? 0.72
    );
    this.sound.setCinematicVolume(next.cinematicVolume ?? 0.85);
    this.emitHud();
  }

  private clearDrops() {
    for (const d of this.droppedItems) {
      this.dropsGroup.remove(d.mesh);
      if (!d.mesh.userData.isSharedItemModel && d.mesh instanceof THREE.Mesh) {
        (d.mesh.material as THREE.Material).dispose();
      }
    }
    this.droppedItems = [];
    for (const p of this.weaponProjectiles) {
      this.projectilesGroup.remove(p.mesh);
    }
    this.weaponProjectiles = [];
    this.thrownTridentActive = false;
    for (const r of this.shockwaveRings) {
      this.scene.remove(r.mesh);
      r.mat.dispose();
    }
    this.shockwaveRings = [];
  }

  private resetSceneEntities(
    seed: number,
    modified?: Array<[string, number]>,
    dimension: DimensionId = 'overworld'
  ) {
    this.clearDrops();
    this.chests.clear();
    this.furnaces.clear();
    this.stations.clear();
    this.activeChestPos = null;
    this.activeFurnacePos = null;
    this.activeStationPos = null;
    this.activeStationType = null;
    this.activeDimension = dimension;

    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
    }
    if (this.creatures) {
      this.scene.remove(this.creatures.group);
      this.creatures.dispose();
    }

    if (this.endBoss) {
      this.endBoss.dispose();
      this.endBoss = null;
    }
    if (!this.eyeOfEnder) {
      this.eyeOfEnder = new EyeOfEnderManager(this.scene);
    } else {
      this.eyeOfEnder.clear();
    }
    if (!this.endFrameVisuals) {
      this.endFrameVisuals = new EndPortalFrameVisuals(this.scene);
    } else {
      this.endFrameVisuals.clear();
    }
    const portalVisualQuality = {
      graphics: (this.resolvedQuality === 'low' || this.resolvedQuality === 'medium'
        ? this.resolvedQuality
        : 'high') as 'low' | 'medium' | 'high',
      isSoftwareGl: this.isSoftwareGl,
      isAndroid: this.isAndroid,
    };
    if (!this.portalVisuals) {
      this.portalVisuals = new PortalVisualSystem(this.scene, portalVisualQuality);
    } else {
      this.portalVisuals.setQuality(portalVisualQuality);
      this.portalVisuals.clear();
    }
    this.portalVisualSyncAccum = 1;

    const preset = GRAPHICS_PRESETS[this.resolvedQuality];
    const shadows = !this.isSoftwareGl && preset.shadowsEnabled;
    this.world = new VoxelWorld(
      seed,
      this.atlasTexture,
      shadows,
      modified,
      this.waterTexture,
      dimension
    );
    this.world.suppressFlatPortalQuads = true;
    const endState = this.getEndState(seed);
    if (dimension === 'end') {
      this.world.setExitPortalOpen(endState.dragonDefeated);
    }
    this.world.setGraphicsOptions({
      aoStrength: preset.aoStrength,
      foliageDetail: this.settings.foliageDetail !== false,
      waterReflections: preset.waterReflection && this.settings.waterReflections !== false,
      animatedWater: preset.waterAnimation && this.settings.animatedWater !== false,
      waterWaves: preset.waterWaves && this.settings.animatedWater !== false,
      waterWaveAmplitude: preset.waterWaveAmplitude,
      waterFresnelStrength: preset.waterFresnelStrength,
      waterOpacity: preset.waterOpacity,
      envMapIntensity: preset.envMapIntensity,
      sunBounceStrength: preset.sunBounceStrength,
    });
    this.env?.setDimension(dimension);
    this.skyProbeTimer = 0;
    this.scene.add(this.world.group);

    this.creatures = new CreatureManager();
    this.creatures.setQuality(this.resolvedQuality);
    this.scene.add(this.creatures.group);

    if (dimension === 'end') {
      const guardianTexRes =
        this.isAndroid || this.isSoftwareGl || this.resolvedQuality === 'low' ? 256 : 512;
      const crystalQuality =
        this.isSoftwareGl || this.resolvedQuality === 'low'
          ? 'low'
          : this.isAndroid || this.resolvedQuality === 'medium'
            ? 'medium'
            : 'high';
      this.endBoss = new EndBossManager(
        this.scene,
        endState.destroyedCrystals,
        endState.dragonDefeated,
        {
          onDamagePlayer: (amount, kx, ky, kz) => {
            if (this.gameMode === 'survival') {
              this.playerVel.x += kx;
              this.playerVel.y = Math.max(this.playerVel.y, ky);
              this.playerVel.z += kz;
              this.damagePlayer(amount, 'mob', 'Void Guardian');
            }
          },
          onCrystalDestroyed: (index) => {
            const st = this.getEndState(seed);
            if (!st.destroyedCrystals.includes(index)) {
              st.destroyedCrystals.push(index);
              this.dimensionData.end.endState = st;
            }
            if (this.mpActive) {
              this.mpHooks?.onEndCrystalBreak?.(index);
            } else {
              this.saveNow(false);
            }
            this.showToast('Void Eye Crystal shattered!');
            this.emitHud();
          },
          onDragonHit: (hp) => {
            if (this.mpActive && this.endBoss) {
              const p = this.endBoss.getDragonPosition();
              this.mpHooks?.onEndDragonHit?.(hp, this.endBoss.phase, { x: p.x, y: p.y, z: p.z }, 0);
            }
            this.emitHud();
          },
          onDefeated: () => {
            this.handleEnderDragonDefeated();
          },
          onBurstParticles: (pos, color, count, speed) => {
            this.spawnColorBurst(pos, color, count, speed);
          },
          onSound: (kind) => this.sound.playGuardianSound(kind),
        },
        guardianTexRes,
        crystalQuality
      );
    }

    if (this.activeAddons.length > 0) {
      this.applyAddonsList(this.activeAddons, false);
    }
    this.endFrameSyncAccum = 0;
  }

  private getEndState(seedOverride?: number): EndProgressionState {
    if (!this.dimensionData.end.endState) {
      this.dimensionData.end.endState = createDefaultEndState(seedOverride ?? this.world?.seed);
    }
    const es = this.dimensionData.end.endState;
    if (es.portalFrames.length === 0 && (seedOverride !== undefined || this.world?.seed !== undefined)) {
      const def = createDefaultEndState(seedOverride ?? this.world.seed);
      es.portalFrames = def.portalFrames;
    }
    const entry = es.entryPortalAnchor;
    return {
      portalFrames: es.portalFrames.map(([k, v]) => [k, { facing: v.facing, hasEye: Boolean(v.hasEye) }]),
      endPortalActivated: Boolean(es.endPortalActivated),
      activePortalKey: es.activePortalKey ?? null,
      entryPortalAnchor:
        entry && Number.isFinite(entry.x) && Number.isFinite(entry.y) && Number.isFinite(entry.z)
          ? { x: Math.floor(entry.x), y: Math.floor(entry.y), z: Math.floor(entry.z) }
          : null,
      dragonDefeated: Boolean(es.dragonDefeated),
      destroyedCrystals: Array.isArray(es.destroyedCrystals) ? [...es.destroyedCrystals] : [],
      dragonEggCollected: Boolean(es.dragonEggCollected),
    };
  }

  private resolveBossArenaExitResult(): {
    portal: PortalLinkRecord;
    spawnPos: { x: number; y: number; z: number };
    created: boolean;
  } {
    const es = this.getEndState(this.world.seed);
    const worldSpawn = this.world.getSpawnPosition();
    const anchor = resolveBossArenaExitAnchor(es, this.spawnOverride, {
      x: worldSpawn.x,
      y: worldSpawn.y,
      z: worldSpawn.z,
    });
    const targetVec = new THREE.Vector3(anchor.x, anchor.y, anchor.z);
    this.world.pregenerateAround(targetVec, Math.min(2, this.getRenderDistance()));

    let safePos: { x: number; y: number; z: number };
    if (anchor.source === 'entry_portal' || anchor.source === 'active_portal') {
      safePos = getSafeEndPortalExitPos(
        (x, y, z) => this.world.getBlock(x, y, z),
        anchor
      );
    } else if (anchor.source === 'spawn_override') {
      const sy = this.world.findSafeStandingY(anchor.x, anchor.z, anchor.y);
      const v =
        sy !== null
          ? new THREE.Vector3(anchor.x, sy, anchor.z)
          : this.world.findSafeSpawnPosition(anchor.x, anchor.z);
      safePos = { x: v.x, y: v.y, z: v.z };
    } else {
      const v = this.world.findSafeSpawnPosition(anchor.x, anchor.z);
      safePos = { x: v.x, y: v.y, z: v.z };
    }

    return {
      portal: {
        id: `end_return:${Math.floor(anchor.x)},${Math.floor(anchor.y)},${Math.floor(anchor.z)}`,
        dim: 'overworld',
        x: Math.floor(anchor.x),
        y: Math.floor(anchor.y),
        z: Math.floor(anchor.z),
        axis: 'x',
      },
      spawnPos: safePos,
      created: false,
    };
  }

  private getEndFrameMap(): Map<string, EndPortalFrameMeta> {
    const es = this.getEndState(this.world?.seed);
    return new Map<string, EndPortalFrameMeta>(es.portalFrames);
  }

  private setEndFrameMeta(key: string, meta: EndPortalFrameMeta) {
    const es = this.getEndState(this.world?.seed);
    const map = new Map<string, EndPortalFrameMeta>(es.portalFrames);
    map.set(key, meta);
    es.portalFrames = Array.from(map.entries());
    this.dimensionData.end.endState = es;
  }

  private deleteEndFrameMeta(key: string) {
    const es = this.getEndState(this.world?.seed);
    const map = new Map<string, EndPortalFrameMeta>(es.portalFrames);
    if (!map.delete(key)) return;
    es.portalFrames = Array.from(map.entries());
    this.dimensionData.end.endState = es;
  }

  private deactivateBrokenEndPortal(wx: number, wy: number, wz: number) {
    const toClear = findActivePortalNearRemovedFrame(
      wx,
      wy,
      wz,
      (x, y, z) => this.world.getBlock(x, y, z)
    );
    if (toClear.length === 0) return;
    for (const pos of toClear) {
      this.world.setBlock(pos.x, pos.y, pos.z, BlockType.AIR);
      if (this.mpActive) {
        this.mpHooks?.onBlockEdit?.(
          pos.x,
          pos.y,
          pos.z,
          BlockType.AIR,
          'break',
          BlockType.END_PORTAL,
          this.activeDimension
        );
      }
    }
    this.showToast('Void Portal deactivated');
  }

  private handleEnderDragonDefeated() {
    const es = this.getEndState(this.world?.seed);
    if (!es.dragonDefeated) {
      es.dragonDefeated = true;
      this.dimensionData.end.endState = es;
      this.world.setExitPortalOpen(true);
      for (const blk of getExitPortalBlocks()) {
        this.world.setBlock(blk.x, blk.y, blk.z, BlockType.END_PORTAL);
        this.mpHooks?.onBlockEdit?.(
          blk.x,
          blk.y,
          blk.z,
          BlockType.END_PORTAL,
          'place',
          BlockType.AIR,
          'end'
        );
      }
      if (!es.dragonEggCollected) {
        this.world.setBlock(0, END_BASE_Y + 5, 0, BlockType.DRAGON_EGG);
        this.mpHooks?.onBlockEdit?.(
          0,
          END_BASE_Y + 5,
          0,
          BlockType.DRAGON_EGG,
          'place',
          BlockType.AIR,
          'end'
        );
      }
      this.addXp(500);
      this.sound.playEndPortalActivate();
      this.showToast('Void Guardian defeated! Exit Portal & Trophy unlocked!');
      if (this.mpActive) {
        this.mpHooks?.onEndDragonDefeat?.();
      } else {
        this.saveNow(false);
      }
      this.emitHud();
    }
  }

  private spawnColorBurst(pos: THREE.Vector3, hexStr: string, count: number, speed = 5.5) {
    const hex = new THREE.Color(hexStr).getHex();
    let spawned = 0;
    for (let i = 0; i < this.debrisPool.length && spawned < count; i++) {
      const p = this.debrisPool[i];
      if (!p.active) {
        p.active = true;
        p.pos.set(
          pos.x + (Math.random() - 0.5) * 0.45,
          pos.y + (Math.random() - 0.5) * 0.45,
          pos.z + (Math.random() - 0.5) * 0.45
        );
        p.vel.set(
          (Math.random() - 0.5) * speed * 1.4,
          (Math.random() - 0.15) * speed,
          (Math.random() - 0.5) * speed * 1.4
        );
        p.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        p.life = 0;
        p.maxLife = 0.55 + Math.random() * 0.45;
        this.debrisMesh.setColorAt(i, _color.setHex(hex));
        spawned++;
      }
    }
    if (spawned > 0 && this.debrisMesh.instanceColor) {
      this.debrisMesh.instanceColor.needsUpdate = true;
    }
  }

  private activatePortalAt(centerX: number, centerY: number, centerZ: number) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const px = centerX + dx;
        const py = centerY;
        const pz = centerZ + dz;
        this.world.setBlock(px, py, pz, BlockType.END_PORTAL);
        if (this.mpActive) {
          this.mpHooks?.onBlockEdit?.(
            px,
            py,
            pz,
            BlockType.END_PORTAL,
            'place',
            BlockType.AIR,
            this.activeDimension
          );
        }
      }
    }
    const es = this.getEndState(this.world.seed);
    es.endPortalActivated = true;
    es.activePortalKey = endFrameKey(centerX, centerY, centerZ);
    this.dimensionData.end.endState = es;

    const center = new THREE.Vector3(centerX + 0.5, centerY + 1.0, centerZ + 0.5);
    this.spawnColorBurst(center, '#a855f7', 36, 9.5);
    this.spawnColorBurst(center, '#2dd4bf', 24, 7.5);
    this.sound.playEndPortalActivate();
    this.showToast('Void Portal Activated! Step in to enter The Void.');
    if (this.mpActive) {
      this.mpHooks?.onEndPortalLit?.(es.activePortalKey, centerX, centerY, centerZ);
    } else {
      this.saveNow(false);
    }
  }

  private snapshotActiveDimension() {
    this.dimensionData[this.activeDimension] = {
      modifiedBlocks: this.world.exportModifiedBlocks(),
      chests: Array.from(this.chests.entries()).map(([k, arr]) => [
        k,
        arr.map((s) => cloneSlotData(s)),
      ]),
      furnaces: Array.from(this.furnaces.entries()).map(([k, f]) => [
        k,
        {
          ...f,
          input: cloneSlotData(f.input),
          fuel: cloneSlotData(f.fuel),
          output: cloneSlotData(f.output),
        },
      ]),
      stations: Array.from(this.stations.entries()).map(([k, st]) => [
        k,
        JSON.parse(JSON.stringify(st)) as StationState,
      ]),
      creatures:
        this.activeDimension === 'inferno'
          ? this.creatures.exportInfernoCreatures()
          : this.dimensionData[this.activeDimension].creatures,
      voidState:
        this.activeDimension === 'void'
          ? this.getVoidState()
          : this.dimensionData[this.activeDimension].voidState,
      endState:
        this.activeDimension === 'end'
          ? {
              ...this.getEndState(this.world.seed),
              destroyedCrystals: this.endBoss
                ? this.endBoss.getDestroyedCrystalIndices()
                : this.getEndState(this.world.seed).destroyedCrystals,
            }
          : this.dimensionData[this.activeDimension].endState,
    };
  }

  public getVoidState(): VoidProgressionState {
    if (!this.dimensionData.void.voidState) {
      this.dimensionData.void.voidState = createDefaultVoidState();
    }
    const vs = this.dimensionData.void.voidState;
    return {
      guardianDefeated: Boolean(vs.guardianDefeated),
      guardianEnergy: Number.isFinite(vs.guardianEnergy) ? vs.guardianEnergy : 100,
      spheres: Array.isArray(vs.spheres) && vs.spheres.length === 4
        ? vs.spheres.map((s, idx) => ({ id: s?.id ?? idx, active: Boolean(s?.active) }))
        : createDefaultVoidState().spheres,
      outerRegionsUnlocked: Boolean(vs.outerRegionsUnlocked),
    };
  }

  private collidesVoidCenterAt(
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number
  ): boolean {
    if (cy - hy >= CHUNK_HEIGHT) return false;
    const minX = Math.floor(cx - hx);
    const maxX = Math.floor(cx + hx);
    const minY = Math.max(0, Math.floor(cy - hy + 0.001));
    const maxY = Math.min(CHUNK_HEIGHT - 1, Math.floor(cy + hy - 0.001));
    if (minY > maxY) return false;
    const minZ = Math.floor(cz - hz);
    const maxZ = Math.floor(cz + hz);
    const isFlying = this.gameMode === 'creative' && this.isFlying;
    for (let bx = minX; bx <= maxX; bx++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        if (!this.world.isChunkLoadedAt(bx, bz)) {
          if (isFlying) continue;
          this.world.ensureChunkLoadedAt(bx, bz);
        }
        for (let by = minY; by <= maxY; by++) {
          if (isBlockSolid(this.world.getBlock(bx, by, bz))) return true;
        }
      }
    }
    return false;
  }

  private restoreDimensionContainers(dim: DimensionId) {
    const bucket = this.dimensionData[dim];
    this.chests.clear();
    this.furnaces.clear();
    this.stations.clear();
    for (const [k, slots] of bucket.chests) {
      const padded = createEmptyChestSlots();
      for (let i = 0; i < Math.min(slots.length, CHEST_SLOTS_COUNT); i++) {
        padded[i] = normalizeSlot(slots[i]);
      }
      this.chests.set(k, padded);
    }
    for (const [k, f] of bucket.furnaces) {
      this.furnaces.set(k, {
        ...createEmptyFurnaceState(),
        ...f,
        input: normalizeSlot(f.input),
        fuel: normalizeSlot(f.fuel),
        output: normalizeSlot(f.output),
      });
    }
    for (const [k, st] of bucket.stations) {
      if (!st || !st.type) continue;
      if (st.type === 'furnace') {
        this.furnaces.set(k, {
          ...createEmptyFurnaceState(),
          ...st.furnace,
          input: normalizeSlot(st.furnace.input),
          fuel: normalizeSlot(st.furnace.fuel),
          output: normalizeSlot(st.furnace.output),
        });
      } else {
        this.stations.set(k, JSON.parse(JSON.stringify(st)) as StationState);
      }
    }
  }

  private upsertPortalRecord(rec: PortalLinkRecord) {
    const idx = this.portals.findIndex((p) => p.id === rec.id);
    if (idx >= 0) {
      this.portals[idx] = rec;
    } else {
      this.portals.push(rec);
    }
  }

  private upsertVoidPortalRecord(rec: PortalLinkRecord) {
    const idx = this.voidPortals.findIndex((p) => p.id === rec.id);
    if (idx >= 0) {
      this.voidPortals[idx] = rec;
    } else {
      this.voidPortals.push(rec);
    }
  }

  private syncActivePortalVisuals() {
    if (!this.portalVisuals || !this.world) return;
    const specs: ActivePortalSpec[] = [];
    const seenIds = new Set<string>();

    for (const p of this.portals) {
      if (p.dim !== this.activeDimension || seenIds.has(p.id)) continue;
      const frame = findPortalFrame(this.world, p.x, p.y, p.z);
      if (!frame) continue;
      const hasPortalBlock = frame.interiorBlocks.some(
        (b) => this.world.getBlock(b.x, b.y, b.z) === BlockType.INFERNO_PORTAL
      );
      if (!hasPortalBlock) continue;
      seenIds.add(p.id);
      specs.push({
        id: p.id,
        kind: 'inferno',
        dim: p.dim,
        axis: frame.axis,
        minU: frame.minU,
        maxU: frame.maxU,
        minY: frame.minY,
        maxY: frame.maxY,
        fixedCoord: frame.fixedCoord,
        newlyIgnited: this.newlyIgnitedPortalIds.has(p.id),
      });
    }

    for (const p of this.voidPortals) {
      if (p.dim !== this.activeDimension || seenIds.has(p.id)) continue;
      const frame = findVoidPortalFrame(this.world, p.x, p.y, p.z);
      if (!frame) continue;
      const hasPortalBlock = frame.interiorBlocks.some(
        (b) => this.world.getBlock(b.x, b.y, b.z) === BlockType.VOID_PORTAL
      );
      if (!hasPortalBlock) continue;
      seenIds.add(p.id);
      specs.push({
        id: p.id,
        kind: 'void',
        dim: p.dim,
        axis: frame.axis,
        minU: frame.minU,
        maxU: frame.maxU,
        minY: frame.minY,
        maxY: frame.maxY,
        fixedCoord: frame.fixedCoord,
        newlyIgnited: this.newlyIgnitedPortalIds.has(p.id),
      });
    }

    // Fallback discovery: ensure legacy saves or multiplayer portal blocks missing registry entries
    // still mount genuine 3D dimensional gateways instead of rendering invisible.
    const coveredInfernoCells = new Set<string>();
    const coveredVoidCells = new Set<string>();
    for (const spec of specs) {
      for (let u = spec.minU; u <= spec.maxU; u++) {
        for (let y = spec.minY; y <= spec.maxY; y++) {
          const x = spec.axis === 'x' ? u : spec.fixedCoord;
          const z = spec.axis === 'x' ? spec.fixedCoord : u;
          if (spec.kind === 'void') {
            coveredVoidCells.add(`${x},${y},${z}`);
          } else {
            coveredInfernoCells.add(`${x},${y},${z}`);
          }
        }
      }
    }
    const maxDiscoverDistSq = 96 * 96;
    const modEntries = this.world.exportModifiedBlocks();
    for (let i = 0; i < modEntries.length; i++) {
      const [key, blockId] = modEntries[i];
      if (blockId !== BlockType.INFERNO_PORTAL && blockId !== BlockType.VOID_PORTAL) continue;
      const isVoidBlock = blockId === BlockType.VOID_PORTAL;
      const covered = isVoidBlock ? coveredVoidCells : coveredInfernoCells;
      if (covered.has(key)) continue;
      const parts = key.split(',');
      if (parts.length !== 3) continue;
      const bx = Number(parts[0]);
      const by = Number(parts[1]);
      const bz = Number(parts[2]);
      if (!Number.isFinite(bx) || !Number.isFinite(by) || !Number.isFinite(bz)) continue;
      const dx = bx - this.playerPos.x;
      const dz = bz - this.playerPos.z;
      if (dx * dx + dz * dz > maxDiscoverDistSq) continue;

      const frame = isVoidBlock
        ? findVoidPortalFrame(this.world, bx, by, bz)
        : findPortalFrame(this.world, bx, by, bz);
      if (!frame) continue;
      const synthId = `${isVoidBlock ? 'void' : 'inferno'}:auto:${this.activeDimension}:${frame.axis}:${frame.fixedCoord}:${frame.minU}:${frame.minY}`;
      if (seenIds.has(synthId)) continue;
      seenIds.add(synthId);
      for (const cell of frame.interiorBlocks) {
        covered.add(`${cell.x},${cell.y},${cell.z}`);
      }
      specs.push({
        id: synthId,
        kind: isVoidBlock ? 'void' : 'inferno',
        dim: this.activeDimension,
        axis: frame.axis,
        minU: frame.minU,
        maxU: frame.maxU,
        minY: frame.minY,
        maxY: frame.maxY,
        fixedCoord: frame.fixedCoord,
        newlyIgnited: false,
      });
    }

    this.portalVisuals.syncPortals(specs);
    this.newlyIgnitedPortalIds.clear();
  }

  private populateInfernoChestLoot(posKey: string): InventorySlot[] {
    const slots = createEmptyChestSlots();
    // Deterministic hash from world seed + chest position
    let h = (this.world.seed ^ 0x5f3759df) >>> 0;
    for (let i = 0; i < posKey.length; i++) {
      h = Math.imul(h ^ posKey.charCodeAt(i), 16777619) >>> 0;
    }
    const rand = () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const lootTable: Array<{ item: ItemId; min: number; max: number; chance: number }> = [
      { item: 'ember_shard', min: 2, max: 6, chance: 0.78 },
      { item: 'sulfur_dust', min: 2, max: 5, chance: 0.65 },
      { item: 'inferno_quartz', min: 1, max: 4, chance: 0.58 },
      { item: 'crimson_crystal_shard', min: 1, max: 3, chance: 0.45 },
      { item: 'obsidian_shard', min: 2, max: 5, chance: 0.55 },
      { item: BlockType.OBSIDIAN, min: 1, max: 3, chance: 0.35 },
      { item: BlockType.EMBER_LAMP, min: 1, max: 2, chance: 0.3 },
      { item: 'rime_shard', min: 1, max: 2, chance: 0.14 },
      { item: 'gold_ingot', min: 1, max: 3, chance: 0.42 },
      { item: 'iron_ingot', min: 2, max: 4, chance: 0.5 },
      { item: 'cooked_steak', min: 1, max: 3, chance: 0.5 },
      { item: 'inferoid_sword', min: 1, max: 1, chance: 0.08 },
      { item: 'inferoid_spear', min: 1, max: 1, chance: 0.06 },
      { item: 'mace', min: 1, max: 1, chance: 0.1 },
      { item: 'crossbow', min: 1, max: 1, chance: 0.14 },
      { item: 'trident', min: 1, max: 1, chance: 0.07 },
    ];
    let idx = 0;
    for (const entry of lootTable) {
      if (idx >= CHEST_SLOTS_COUNT) break;
      if (rand() <= entry.chance) {
        const count = entry.min + Math.floor(rand() * (entry.max - entry.min + 1));
        const targetSlot = Math.min(CHEST_SLOTS_COUNT - 1, idx + Math.floor(rand() * 2));
        if (slots[targetSlot].count === 0) {
          slots[targetSlot] = createItemSlot(entry.item, count);
        } else {
          slots[idx] = createItemSlot(entry.item, count);
        }
        idx += 2;
      }
    }
    return slots;
  }

  private breakPortalIfConnected(x: number, y: number, z: number, brokenType: BlockType) {
    if (brokenType === BlockType.OBSIDIAN || brokenType === BlockType.INFERNO_PORTAL) {
      const cleared = breakConnectedPortal(this.world, x, y, z);
      if (cleared.length > 0) {
        this.portals = this.portals.filter((rec) => {
          if (rec.dim !== this.activeDimension) return true;
          const dist = Math.hypot(rec.x - x, rec.z - z);
          if (dist > 24) return true;
          const frame = findPortalFrame(this.world, rec.x, rec.y, rec.z);
          return Boolean(
            frame &&
              frame.interiorBlocks.some(
                (b) => this.world.getBlock(b.x, b.y, b.z) === BlockType.INFERNO_PORTAL
              )
          );
        });
        this.syncActivePortalVisuals();
      }
      if (this.mpActive && cleared.length > 0) {
        for (const pos of cleared) {
          this.mpHooks?.onBlockEdit?.(
            pos.x,
            pos.y,
            pos.z,
            BlockType.AIR,
            'break',
            BlockType.INFERNO_PORTAL,
            this.activeDimension
          );
        }
      }
      return;
    }

    if (brokenType === BlockType.RIFT_OBSIDIAN || brokenType === BlockType.VOID_PORTAL) {
      const cleared = breakConnectedVoidPortal(this.world, x, y, z);
      if (cleared.length > 0) {
        this.voidPortals = this.voidPortals.filter((rec) => {
          if (rec.dim !== this.activeDimension) return true;
          const dist = Math.hypot(rec.x - x, rec.z - z);
          if (dist > 24) return true;
          const frame = findVoidPortalFrame(this.world, rec.x, rec.y, rec.z);
          return Boolean(
            frame &&
              frame.interiorBlocks.some(
                (b) => this.world.getBlock(b.x, b.y, b.z) === BlockType.VOID_PORTAL
              )
          );
        });
        this.sound.playVoidPortalBreak();
        this.syncActivePortalVisuals();
      }
      if (this.mpActive && cleared.length > 0) {
        for (const pos of cleared) {
          this.mpHooks?.onBlockEdit?.(
            pos.x,
            pos.y,
            pos.z,
            BlockType.AIR,
            'break',
            BlockType.VOID_PORTAL,
            this.activeDimension
          );
        }
      }
    }
  }

  /**
   * Checks the player's full bounding footprint (feet, torso, head across ±0.26 X/Z)
   * so standing near the edge of an active Inferno or Void portal always registers reliably.
   */
  private detectPortalOverlap(): {
    x: number;
    y: number;
    z: number;
    axis: 'x' | 'z';
    kind: 'inferno' | 'void' | 'end';
  } | null {
    const offsets: ReadonlyArray<[number, number]> = [
      [0, 0],
      [0.26, 0],
      [-0.26, 0],
      [0, 0.26],
      [0, -0.26],
    ];
    const heights = [0.02, 0.15, 0.9, Math.max(1.2, this.eyeHeight)];
    for (const h of heights) {
      const py = Math.floor(this.playerPos.y + h);
      for (const [ox, oz] of offsets) {
        const px = Math.floor(this.playerPos.x + ox);
        const pz = Math.floor(this.playerPos.z + oz);
        const blk = this.world.getBlock(px, py, pz);
        if (blk === BlockType.END_PORTAL) {
          return { x: px, y: py, z: pz, axis: 'x', kind: 'end' };
        }
        if (blk === BlockType.VOID_PORTAL) {
          const hasX =
            this.world.getBlock(px + 1, py, pz) === BlockType.VOID_PORTAL ||
            this.world.getBlock(px - 1, py, pz) === BlockType.VOID_PORTAL ||
            this.world.getBlock(px + 1, py, pz) === BlockType.RIFT_OBSIDIAN ||
            this.world.getBlock(px - 1, py, pz) === BlockType.RIFT_OBSIDIAN;
          return { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z, axis: hasX ? 'x' : 'z', kind: 'void' };
        }
        if (blk === BlockType.INFERNO_PORTAL) {
          const hasX =
            this.world.getBlock(px + 1, py, pz) === BlockType.INFERNO_PORTAL ||
            this.world.getBlock(px - 1, py, pz) === BlockType.INFERNO_PORTAL;
          return { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z, axis: hasX ? 'x' : 'z', kind: 'inferno' };
        }
      }
    }
    return null;
  }

  private transitionDimension(
    targetDim: DimensionId,
    fromAnchor: { x: number; y: number; z: number; axis: 'x' | 'z' }
  ) {
    this.startDimensionalTravel(targetDim, fromAnchor);
  }

  private startDimensionalTravel(
    targetDim: DimensionId,
    fromAnchor: { x: number; y: number; z: number; axis: 'x' | 'z' }
  ) {
    if (this.travelSession || this.infernoTransitioning || targetDim === this.activeDimension) return;
    this.infernoTransitioning = true;

    const fromDim = this.activeDimension;
    const seed = this.world.seed;
    const route = classifyDimensionTrip(fromDim, targetDim);
    const usesVoidDomainScene = isVoidDomainRoute(route);
    const voidDirection: 'enter' | 'exit' =
      route === 'boss_void_enter' || route === 'rift_void_enter' ? 'enter' : 'exit';

    // Capture exact Overworld 3x3 Stronghold/Creative Void Portal center BEFORE swapping worlds
    if (route === 'boss_void_enter') {
      const snapped =
        findEndPortalCenterAtVoxel(fromAnchor.x, fromAnchor.y, fromAnchor.z, (x, y, z) =>
          this.world.getBlock(x, y, z)
        ) ?? {
          x: Math.floor(fromAnchor.x),
          y: Math.floor(fromAnchor.y),
          z: Math.floor(fromAnchor.z),
        };
      const es = this.getEndState(seed);
      es.entryPortalAnchor = snapped;
      this.dimensionData.end.endState = es;
    }

    // 1. Preserve origin dimension edits & containers cleanly (player inventory/stats stay intact)
    this.snapshotActiveDimension();

    // 2. Coordinate destination per isolated dimension route:
    //    - boss_void_enter: fixed arrival dais in The Void boss arena
    //    - boss_void_exit:  exact saved Overworld Stronghold/Creative Void Portal (NEVER Inferno!)
    //    - rift_void_*:     independent Rift Obsidian Void portal resolver
    //    - inferno_*:       independent 1:8 scaled Inferno portal resolver
    const destScaled =
      route === 'boss_void_enter'
        ? { x: Math.floor(END_ARRIVAL_SPAWN.x), z: Math.floor(END_ARRIVAL_SPAWN.z) }
        : route === 'boss_void_exit'
          ? (() => {
              const es = this.getEndState(seed);
              const anchor = resolveBossArenaExitAnchor(es, this.spawnOverride, {
                x: 0,
                y: 48,
                z: 0,
              });
              return { x: Math.floor(anchor.x), z: Math.floor(anchor.z) };
            })()
          : isRiftVoidRoute(route)
            ? (() => {
                if (route === 'rift_void_exit') {
                  const linked = this.voidPortals.find(
                    (p) =>
                      p.dim === 'void' &&
                      p.linkedDim === 'overworld' &&
                      Number.isFinite(p.linkedX) &&
                      Number.isFinite(p.linkedZ) &&
                      Math.hypot(p.x - fromAnchor.x, p.z - fromAnchor.z) <= 28
                  );
                  if (linked) {
                    return resolveVoidPortalDestination(fromAnchor, fromDim, targetDim, {
                      x: linked.linkedX!,
                      z: linked.linkedZ!,
                    });
                  }
                }
                return resolveVoidPortalDestination(fromAnchor, fromDim, targetDim);
              })()
            : scalePortalCoords(fromAnchor.x, fromAnchor.z, fromDim, targetDim);

    // 3. Swap VoxelWorld & restore target dimension container state
    const targetBucket = this.dimensionData[targetDim];
    this.resetSceneEntities(seed, targetBucket.modifiedBlocks, targetDim);
    this.restoreDimensionContainers(targetDim);

    // Clear active inputs and mining so movement never fights the cinematic
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.portalCharge = 0;
    this.portalKind = null;
    this.portalCooldown = 2.8;
    this.portalHumTimer = 0;
    this.waterExitBoostTimer = 0;
    this.waterExitCooldown = 0;
    this.burnTimer = 0;
    this.resetMiningState();
    this.handPivot.visible = false;
    this.offhandPivot.visible = false;
    this.highlightBox.visible = false;
    this.placementPreviewBox.visible = false;
    if (this.localPlayerModel) this.localPlayerModel.root.visible = false;

    // ONLY Inferno -> Overworld uses the fast Inferno return path.
    // Both Stronghold Boss-Arena Void exits AND Rift Void exits play the full 9s reversed Void Domain tunnel!
    if (route === 'inferno_exit') {
      this.world.pregenerateAround(
        new THREE.Vector3(destScaled.x, 48, destScaled.z),
        Math.min(2, this.getRenderDistance())
      );
      const result = findOrCreateReturnPortal(
        this.world,
        'overworld',
        destScaled.x,
        destScaled.z,
        fromAnchor.axis,
        this.portals,
        { dim: fromDim, x: fromAnchor.x, y: fromAnchor.y, z: fromAnchor.z }
      );
      this.finalizePortalArrival('overworld', fromDim, fromAnchor, result);
      return;
    }

    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);

    try {
      const travelQuality = {
        intensity: this.settings.cinematicEffects ?? 'full',
        graphics: this.resolvedQuality,
        isSoftwareGl: this.isSoftwareGl,
      };
      const travelScene: DimensionTravelController = usesVoidDomainScene
        ? new VoidDomainScene(this.localAppearance, w / h, travelQuality, voidDirection)
        : route === 'inferno_enter'
          ? new InfernoPassageScene(this.localAppearance, w / h, travelQuality)
          : new DimensionalTravelScene(targetDim, this.localAppearance, w / h, travelQuality);

      this.sound.setCinematicVolume(this.settings.cinematicVolume ?? 0.85);
      if (usesVoidDomainScene) {
        this.sound.playVoidDomainBuildup(voidDirection);
      } else {
        this.sound.playCinematicBuildup(targetDim);
      }
      const flightAudio = usesVoidDomainScene
        ? this.sound.startVoidDomainAudio(voidDirection)
        : this.sound.startCinematicFlightLoop(targetDim);

      this.travelSession = {
        scene: travelScene,
        fromDim,
        toDim: targetDim,
        fromAnchor,
        elapsed: 0,
        chunksReady: false,
        portalResult: null,
        flightAudio,
        lastSymbolMilestone: 0,
        lastThunderStrike: 0,
        enteredMaterialise: false,
        destScaled,
        progress: 0,
        lastFrameState: null,
      };
      this.emitHud();
    } catch {
      // Safe fallback if the 3D travel scene ever fails to initialize — strictly isolated by route
      if (route === 'boss_void_enter') {
        this.world.pregenerateAround(END_ARRIVAL_SPAWN, Math.min(2, this.getRenderDistance()));
        this.finalizePortalArrival(targetDim, fromDim, fromAnchor, {
          portal: {
            id: 'end:spawn',
            dim: 'end',
            x: Math.floor(END_ARRIVAL_SPAWN.x),
            y: Math.floor(END_ARRIVAL_SPAWN.y),
            z: Math.floor(END_ARRIVAL_SPAWN.z),
            axis: 'x',
          },
          spawnPos: { x: END_ARRIVAL_SPAWN.x, y: END_ARRIVAL_SPAWN.y, z: END_ARRIVAL_SPAWN.z },
          created: false,
        });
      } else if (route === 'boss_void_exit') {
        const result = this.resolveBossArenaExitResult();
        this.finalizePortalArrival(targetDim, fromDim, fromAnchor, result);
      } else if (isRiftVoidRoute(route)) {
        this.world.pregenerateAround(
          new THREE.Vector3(destScaled.x, 48, destScaled.z),
          Math.min(2, this.getRenderDistance())
        );
        const result = findOrCreateVoidReturnPortal(
          this.world,
          targetDim === 'void' ? 'void' : 'overworld',
          destScaled.x,
          destScaled.z,
          fromAnchor.axis,
          this.voidPortals,
          { dim: fromDim, x: fromAnchor.x, y: fromAnchor.y, z: fromAnchor.z }
        );
        this.finalizePortalArrival(targetDim, fromDim, fromAnchor, result);
      } else {
        this.world.pregenerateAround(
          new THREE.Vector3(destScaled.x, 48, destScaled.z),
          Math.min(2, this.getRenderDistance())
        );
        const result = findOrCreateReturnPortal(
          this.world,
          targetDim,
          destScaled.x,
          destScaled.z,
          fromAnchor.axis,
          this.portals,
          { dim: fromDim, x: fromAnchor.x, y: fromAnchor.y, z: fromAnchor.z }
        );
        this.finalizePortalArrival(targetDim, fromDim, fromAnchor, result);
      }
    }
  }

  private finalizePortalArrival(
    targetDim: DimensionId,
    fromDim: DimensionId,
    fromAnchor: { x: number; y: number; z: number; axis: 'x' | 'z' },
    result: { portal: PortalLinkRecord; spawnPos: { x: number; y: number; z: number }; created: boolean }
  ) {
    const route = classifyDimensionTrip(fromDim, targetDim);
    // Strict registry isolation: Boss-Arena Void ('end') NEVER writes to Inferno `portals` or Rift `voidPortals`
    if (isRiftVoidRoute(route)) {
      this.upsertVoidPortalRecord(result.portal);
      const originId = `${fromDim}:${Math.floor(fromAnchor.x)},${Math.floor(fromAnchor.y)},${Math.floor(fromAnchor.z)}`;
      const existingOrigin = this.voidPortals.find((p) => p.id === originId);
      if (existingOrigin) {
        existingOrigin.linkedDim = targetDim;
        existingOrigin.linkedX = result.portal.x;
        existingOrigin.linkedY = result.portal.y;
        existingOrigin.linkedZ = result.portal.z;
      }
    } else if (isInfernoRoute(route)) {
      this.upsertPortalRecord(result.portal);
      const originId = `${fromDim}:${Math.floor(fromAnchor.x)},${Math.floor(fromAnchor.y)},${Math.floor(fromAnchor.z)}`;
      const existingOrigin = this.portals.find((p) => p.id === originId);
      if (existingOrigin) {
        existingOrigin.linkedDim = targetDim;
        existingOrigin.linkedX = result.portal.x;
        existingOrigin.linkedY = result.portal.y;
        existingOrigin.linkedZ = result.portal.z;
      }
    }

    this.playerPos.set(result.spawnPos.x, result.spawnPos.y, result.spawnPos.z);
    this.playerVel.set(0, 0, 0);
    this.onGround = true;
    this.highestYBeforeFall = this.playerPos.y;
    this.portalCharge = 0;
    this.portalKind = null;
    this.portalCooldown = 2.8;
    this.portalHumTimer = 0;

    // Ensure real chunk geometry is snapped to exact gameplay coordinates
    this.world.group.visible = true;
    this.world.setMaterialisationWave(1, 0, 0, false);
    this.world.pregenerateAround(this.playerPos, Math.min(2, this.getRenderDistance()));
    this.world.group.updateMatrixWorld(true);
    this.portalVisualSyncAccum = 1;
    this.syncActivePortalVisuals();
    this.env.setDimension(targetDim);
    this.env.update(0, this.playerPos, this.world.getTorchPositions(), this.gameMode === 'survival');
    if (targetDim === 'inferno' && this.dimensionData.inferno.creatures?.length) {
      const restored = this.creatures.restoreInfernoCreatures(
        this.dimensionData.inferno.creatures,
        this.world
      );
      if (restored === 0) {
        this.creatures.spawnInitial(this.world, this.playerPos, this.env.isNight(), this.gameMode);
      }
    } else {
      this.creatures.spawnInitial(this.world, this.playerPos, this.env.isNight(), this.gameMode);
    }
    this.creatures.setShadowsEnabled(!this.isSoftwareGl && this.resolvedQuality !== 'low');
    if (this.remotePlayerSnapshots.length > 0) {
      for (const [, entry] of this.remotePlayerMap) {
        const snap = this.remotePlayerSnapshots.find((s) => s.username === entry.username);
        entry.model.root.visible = Boolean(
          snap && snap.connected && (snap.dimension || 'overworld') === this.activeDimension
        );
      }
    }

    this.renderer.autoClear = true;
    this.camera.fov = this.settings.fov;
    this.camera.updateProjectionMatrix();
    this.handPivot.visible = this.cameraPerspective === 'first';
    this.updateHeldVisual();
    if (this.localPlayerModel) {
      this.localPlayerModel.root.visible = this.cameraPerspective === 'third';
    }
    this.syncCameraToPlayer(0, 0.016);
    this.infernoTransitioning = false;

    this.showToast(
      targetDim === 'inferno'
        ? 'Entered the INFERNO dimension'
        : targetDim === 'end'
          ? 'Entered THE VOID'
          : targetDim === 'void'
            ? 'Entered THE VOID'
            : 'Returned to the Overworld'
    );

    if (this.mpActive) {
      this.mpHooks?.onPortalEnter?.(targetDim, this.playerPos.x, this.playerPos.y, this.playerPos.z);
      if (result.created) {
        this.mpHooks?.onPortalRegister?.(result.portal);
        const targetEdits = this.world.exportModifiedBlocks();
        for (const [k, v] of targetEdits) {
          const [bx, by, bz] = k.split(',').map(Number);
          if (
            Number.isFinite(bx) &&
            Number.isFinite(by) &&
            Number.isFinite(bz) &&
            Math.hypot(bx - result.portal.x, bz - result.portal.z) <= 6
          ) {
            this.mpHooks?.onBlockEdit?.(bx, by, bz, v, v === 0 ? 'break' : 'place', 0, targetDim);
          }
        }
      }
    } else {
      this.saveNow(false);
    }
    this.emitHud();
  }

  private finishDimensionalTravel() {
    const session = this.travelSession;
    if (!session) return;
    this.travelSession = null;

    try {
      session.flightAudio.stop();
    } catch {
      // Ignore audio stop errors
    }
    this.sound.playCinematicArrival(session.toDim);
    markDimensionalTravelCompleted();

    // Ensure portal result exists even if finishing early via fallback
    let result = session.portalResult;
    if (!result) {
      const route = classifyDimensionTrip(session.fromDim, session.toDim);
      if (route === 'boss_void_enter') {
        this.world.pregenerateAround(END_ARRIVAL_SPAWN, Math.min(2, this.getRenderDistance()));
        result = {
          portal: {
            id: 'end:spawn',
            dim: 'end',
            x: Math.floor(END_ARRIVAL_SPAWN.x),
            y: Math.floor(END_ARRIVAL_SPAWN.y),
            z: Math.floor(END_ARRIVAL_SPAWN.z),
            axis: 'x',
          },
          spawnPos: { x: END_ARRIVAL_SPAWN.x, y: END_ARRIVAL_SPAWN.y, z: END_ARRIVAL_SPAWN.z },
          created: false,
        };
      } else if (route === 'boss_void_exit') {
        result = this.resolveBossArenaExitResult();
      } else if (isRiftVoidRoute(route)) {
        this.world.pregenerateAround(
          new THREE.Vector3(session.destScaled.x, 48, session.destScaled.z),
          Math.min(2, this.getRenderDistance())
        );
        result = findOrCreateVoidReturnPortal(
          this.world,
          session.toDim === 'void' ? 'void' : 'overworld',
          session.destScaled.x,
          session.destScaled.z,
          session.fromAnchor.axis,
          this.voidPortals,
          {
            dim: session.fromDim,
            x: session.fromAnchor.x,
            y: session.fromAnchor.y,
            z: session.fromAnchor.z,
          }
        );
      } else {
        this.world.pregenerateAround(
          new THREE.Vector3(session.destScaled.x, 48, session.destScaled.z),
          Math.min(2, this.getRenderDistance())
        );
        result = findOrCreateReturnPortal(
          this.world,
          session.toDim,
          session.destScaled.x,
          session.destScaled.z,
          session.fromAnchor.axis,
          this.portals,
          {
            dim: session.fromDim,
            x: session.fromAnchor.x,
            y: session.fromAnchor.y,
            z: session.fromAnchor.z,
          }
        );
      }
    }

    session.scene.dispose();
    this.finalizePortalArrival(session.toDim, session.fromDim, session.fromAnchor, result);
  }

  /**
   * Skips the active cinematic ONLY after the player has completed at least one
   * full journey and the destination chunks have finished streaming.
   */
  public skipDimensionalTravel() {
    if (!this.travelSession) return;
    if (!hasCompletedDimensionalTravel() || !this.travelSession.chunksReady) return;
    this.finishDimensionalTravel();
  }

  private syncCameraToPlayer(bobY = 0, dt = 1 / 60) {
    const inVoidAnomaly =
      this.activeDimension === 'void' &&
      (this.gravitySample.mode !== 'normal' || Math.abs(this.gravityUpQuat.w) < 0.9999);

    if (inVoidAnomaly) {
      _gravUp.set(0, 1, 0).applyQuaternion(this.gravityUpQuat).normalize();
      this.camera.up.copy(_gravUp);
      const centerOffset = 0.9;
      const eyeOffset = this.eyeHeight - centerOffset + bobY;
      _gravCenter.set(
        this.playerPos.x,
        this.playerPos.y + centerOffset,
        this.playerPos.z
      );
      _gravLocalEuler.set(this.pitch, this.yaw, 0, 'YXZ');
      _gravLocalLookQuat.setFromEuler(_gravLocalEuler);
      this.camera.quaternion.copy(this.gravityUpQuat).multiply(_gravLocalLookQuat);

      const targetDist = this.cameraPerspective === 'third' ? 3.8 : 0;
      this.thirdPersonDist = THREE.MathUtils.damp(this.thirdPersonDist, targetDist, 14, dt);
      if (this.thirdPersonDist > 0.15) {
        _gravFwd.set(0, 0, 1).applyQuaternion(this.camera.quaternion);
        this.camera.position
          .copy(_gravCenter)
          .addScaledVector(_gravUp, eyeOffset + 0.25)
          .addScaledVector(_gravFwd, this.thirdPersonDist);
        if (this.localPlayerModel) {
          this.localPlayerModel.root.visible = true;
          this.localPlayerModel.root.position.copy(this.playerPos);
          this.localPlayerModel.root.quaternion.copy(this.gravityUpQuat);
          this.localPlayerModel.root.rotateY(this.yaw + Math.PI);
        }
        this.handPivot.visible = false;
        this.offhandPivot.visible = false;
      } else {
        this.camera.position.copy(_gravCenter).addScaledVector(_gravUp, eyeOffset);
        if (this.localPlayerModel) this.localPlayerModel.root.visible = false;
        if (this.screen === 'playing') {
          this.handPivot.visible = true;
          this.offhandPivot.visible = true;
        }
      }
      return;
    }

    this.camera.up.set(0, 1, 0);
    const eyeY = this.playerPos.y + this.eyeHeight + bobY;
    const targetDist = this.cameraPerspective === 'third' ? 3.8 : 0;
    this.thirdPersonDist = THREE.MathUtils.damp(this.thirdPersonDist, targetDist, 14, dt);

    if (this.thirdPersonDist > 0.15) {
      // Cast backwards from eye pivot to prevent camera clipping through walls
      const dirX = Math.sin(this.yaw) * Math.cos(this.pitch);
      const dirY = -Math.sin(this.pitch);
      const dirZ = Math.cos(this.yaw) * Math.cos(this.pitch);
      let safeDist = this.thirdPersonDist;
      const steps = 10;
      for (let i = 1; i <= steps; i++) {
        const d = (this.thirdPersonDist * i) / steps;
        const sx = Math.floor(this.playerPos.x + dirX * d);
        const sy = Math.floor(eyeY + 0.18 + dirY * d);
        const sz = Math.floor(this.playerPos.z + dirZ * d);
        const blk = this.world?.getBlock(sx, sy, sz) ?? BlockType.AIR;
        if (blk !== BlockType.AIR && isBlockSolid(blk)) {
          safeDist = Math.max(0.55, d - 0.35);
          break;
        }
      }
      this.camera.position.set(
        this.playerPos.x + dirX * safeDist,
        eyeY + 0.25 + dirY * safeDist,
        this.playerPos.z + dirZ * safeDist
      );
      if (this.localPlayerModel) {
        this.localPlayerModel.root.visible = true;
        this.localPlayerModel.root.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
        this.localPlayerModel.root.quaternion.setFromEuler(new THREE.Euler(0, this.yaw + Math.PI, 0));
      }
      this.handPivot.visible = false;
      this.offhandPivot.visible = false;
    } else {
      this.camera.position.set(this.playerPos.x, eyeY, this.playerPos.z);
      if (this.localPlayerModel) this.localPlayerModel.root.visible = false;
      if (this.screen === 'playing') {
        this.handPivot.visible = true;
        this.offhandPivot.visible = true;
      }
    }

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
      this.resetMiningState();
      // Restore Survival's day/night cycle cleanly (default to crisp morning if world started in Creative)
      this.env.timeOfDay = this.savedSurvivalTimeOfDay ?? 0.34;
      if (this.savedSurvivalDayCount !== null) {
        this.env.dayCount = this.savedSurvivalDayCount;
      }
      if (this.savedSurvivalRaining !== null) {
        this.env.isRaining = this.savedSurvivalRaining;
      } else {
        this.env.isRaining = this.settings.weatherMode === 'rain';
      }
      this.savedSurvivalTimeOfDay = null;
      this.savedSurvivalDayCount = null;
      this.savedSurvivalRaining = null;
      this.env.update(0, this.playerPos, this.world.getTorchPositions(), false);
    } else {
      // Preserve Survival's current time/weather so switching back never breaks it
      this.savedSurvivalTimeOfDay = this.env.timeOfDay;
      this.savedSurvivalDayCount = this.env.dayCount;
      this.savedSurvivalRaining = this.env.isRaining;
      this.env.timeOfDay = EnvironmentSystem.CREATIVE_MIDDAY_TIME;
      if (this.settings.weatherMode === 'dynamic') {
        this.env.isRaining = false;
      }
      this.env.update(0, this.playerPos, this.world.getTorchPositions(), false);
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

  public createNewWorld(
    seed?: number,
    mode: GameMode = 'survival',
    customName?: string,
    assignSaveId = true
  ) {
    const finalSeed = seed ?? Math.floor(Math.random() * 899999 + 100000);
    const now = Date.now();
    this.currentWorldId = assignSaveId ? generateWorldId() : null;
    this.currentWorldName =
      customName?.trim() || (assignSaveId ? getNextDefaultWorldName() : 'Preview World');
    this.currentWorldCreatedAt = now;
    this.currentWorldThumbnail = undefined;
    this.gameMode = normalizeGameMode(mode);
    this.isFlying = false;
    this.touchFlyUp = false;
    this.touchFlyDown = false;
    this.creativeBreakCooldown = 0;
    this.dimensionData = {
      overworld: { modifiedBlocks: [], chests: [], furnaces: [], stations: [] },
      inferno: { modifiedBlocks: [], chests: [], furnaces: [], stations: [] },
      void: {
        modifiedBlocks: [],
        chests: [],
        furnaces: [],
        stations: [],
        voidState: createDefaultVoidState(),
      },
      end: {
        modifiedBlocks: [],
        chests: [],
        furnaces: [],
        stations: [],
        endState: createDefaultEndState(finalSeed),
      },
    };
    this.gravityUpQuat.identity();
    this.voidGravityElapsed = 0;
    this.voidOuterLockedWarn = false;
    this.portals = [];
    this.voidPortals = [];
    this.newlyIgnitedPortalIds.clear();
    this.playerPlacedChests.clear();
    this.portalCharge = 0;
    this.portalKind = null;
    this.portalCooldown = 0;
    this.resetSceneEntities(finalSeed, undefined, 'overworld');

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

    this.savedSurvivalTimeOfDay = null;
    this.savedSurvivalDayCount = null;
    this.savedSurvivalRaining = null;
    this.env.timeOfDay =
      this.gameMode === 'creative' ? EnvironmentSystem.CREATIVE_MIDDAY_TIME : 0.34;
    this.env.dayCount = 1;
    this.env.isRaining = this.settings.weatherMode === 'rain';

    this.world.pregenerateAround(this.playerPos, Math.min(2, this.getRenderDistance()));
    this.env.update(0, this.playerPos, this.world.getTorchPositions(), false);
    this.creatures.spawnInitial(this.world, this.playerPos, this.env.isNight(), this.gameMode);
    this.creatures.setShadowsEnabled(!this.isSoftwareGl && this.resolvedQuality !== 'low');

    this.syncCameraToPlayer(0);
    this.updateHeldVisual();
    this.emitHud();
  }

  public loadWorldFromSave(save: WorldSaveData) {
    const now = Date.now();
    this.currentWorldId = save.id?.trim() || generateWorldId();
    this.currentWorldName = save.name?.trim() || 'My World';
    this.currentWorldCreatedAt = Number.isFinite(save.createdAt) ? save.createdAt! : save.savedAt || now;
    this.currentWorldThumbnail = save.thumbnail;
    if (save.worldSettings?.weatherMode) {
      this.env.setWeatherMode(save.worldSettings.weatherMode);
    }
    this.gameMode = normalizeGameMode(save.gameMode);
    this.isFlying = this.gameMode === 'creative' ? Boolean(save.player.isFlying) : false;
    this.touchFlyUp = false;
    this.touchFlyDown = false;
    this.creativeBreakCooldown = 0;
    this.portalCharge = 0;
    this.portalKind = null;
    this.portalCooldown = 0;
    this.playerPlacedChests.clear();

    this.dimensionData = {
      overworld: {
        modifiedBlocks: Array.isArray(save.modifiedBlocks) ? save.modifiedBlocks : [],
        chests: Array.isArray(save.chests) ? save.chests : [],
        furnaces: Array.isArray(save.furnaces) ? save.furnaces : [],
        stations: Array.isArray(save.stations) ? save.stations : [],
      },
      inferno: {
        modifiedBlocks: Array.isArray(save.inferno?.modifiedBlocks)
          ? save.inferno!.modifiedBlocks
          : [],
        chests: Array.isArray(save.inferno?.chests) ? save.inferno!.chests : [],
        furnaces: Array.isArray(save.inferno?.furnaces) ? save.inferno!.furnaces : [],
        stations: Array.isArray(save.inferno?.stations) ? save.inferno!.stations : [],
        creatures: Array.isArray(save.inferno?.creatures)
          ? (save.inferno!.creatures as CreatureSaveSnapshot[])
          : [],
      },
      void: {
        modifiedBlocks: Array.isArray(save.void?.modifiedBlocks)
          ? save.void!.modifiedBlocks
          : [],
        chests: Array.isArray(save.void?.chests) ? save.void!.chests : [],
        furnaces: Array.isArray(save.void?.furnaces) ? save.void!.furnaces : [],
        stations: Array.isArray(save.void?.stations) ? save.void!.stations : [],
        voidState: save.void?.voidState
          ? {
              guardianDefeated: Boolean(save.void.voidState.guardianDefeated),
              guardianEnergy: Number.isFinite(save.void.voidState.guardianEnergy)
                ? save.void.voidState.guardianEnergy
                : 100,
              spheres:
                Array.isArray(save.void.voidState.spheres) &&
                save.void.voidState.spheres.length === 4
                  ? save.void.voidState.spheres.map((s, idx) => ({
                      id: s?.id ?? idx,
                      active: Boolean(s?.active),
                    }))
                  : createDefaultVoidState().spheres,
              outerRegionsUnlocked: Boolean(save.void.voidState.outerRegionsUnlocked),
            }
          : createDefaultVoidState(),
      },
      end: {
        modifiedBlocks: Array.isArray(save.end?.modifiedBlocks)
          ? save.end!.modifiedBlocks
          : [],
        chests: Array.isArray(save.end?.chests) ? save.end!.chests : [],
        furnaces: Array.isArray(save.end?.furnaces) ? save.end!.furnaces : [],
        stations: Array.isArray(save.end?.stations) ? save.end!.stations : [],
        endState: save.end?.endState
          ? {
              portalFrames: Array.isArray(save.end.endState.portalFrames)
                ? save.end.endState.portalFrames
                : createDefaultEndState(save.seed).portalFrames,
              endPortalActivated: Boolean(save.end.endState.endPortalActivated),
              activePortalKey: save.end.endState.activePortalKey ?? null,
              entryPortalAnchor:
                save.end.endState.entryPortalAnchor &&
                Number.isFinite(save.end.endState.entryPortalAnchor.x) &&
                Number.isFinite(save.end.endState.entryPortalAnchor.y) &&
                Number.isFinite(save.end.endState.entryPortalAnchor.z)
                  ? {
                      x: Math.floor(save.end.endState.entryPortalAnchor.x),
                      y: Math.floor(save.end.endState.entryPortalAnchor.y),
                      z: Math.floor(save.end.endState.entryPortalAnchor.z),
                    }
                  : null,
              dragonDefeated: Boolean(save.end.endState.dragonDefeated),
              destroyedCrystals: Array.isArray(save.end.endState.destroyedCrystals)
                ? [...save.end.endState.destroyedCrystals]
                : [],
              dragonEggCollected: Boolean(save.end.endState.dragonEggCollected),
            }
          : createDefaultEndState(save.seed),
      },
    };
    this.gravityUpQuat.identity();
    this.voidGravityElapsed = 0;
    this.voidOuterLockedWarn = false;
    this.portals = Array.isArray(save.portals) ? [...save.portals] : [];
    this.voidPortals = Array.isArray(save.voidPortals) ? [...save.voidPortals] : [];
    this.newlyIgnitedPortalIds.clear();
    const savedDim: DimensionId =
      save.dimension === 'end'
        ? 'end'
        : save.dimension === 'void'
          ? 'void'
          : save.dimension === 'inferno'
            ? 'inferno'
            : 'overworld';
    this.resetSceneEntities(
      save.seed,
      this.dimensionData[savedDim].modifiedBlocks,
      savedDim
    );
    this.restoreDimensionContainers(savedDim);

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
      ? {
          helmet: normalizeSlot(save.equipment.helmet),
          chestplate: normalizeSlot(save.equipment.chestplate),
          leggings: normalizeSlot(save.equipment.leggings),
          boots: normalizeSlot(save.equipment.boots),
          shield: normalizeSlot(save.equipment.shield),
          offhand: normalizeSlot(save.equipment.offhand),
        }
      : createEmptyEquipment();

    this.env.dayCount = save.dayCount ?? 1;
    if (this.gameMode === 'creative') {
      this.savedSurvivalTimeOfDay =
        typeof save.timeOfDay === 'number' && Number.isFinite(save.timeOfDay)
          ? save.timeOfDay
          : 0.34;
      this.savedSurvivalDayCount = save.dayCount ?? 1;
      this.savedSurvivalRaining = Boolean(save.isRaining);
      this.env.timeOfDay = EnvironmentSystem.CREATIVE_MIDDAY_TIME;
      this.env.isRaining = this.settings.weatherMode === 'rain';
    } else {
      this.savedSurvivalTimeOfDay = null;
      this.savedSurvivalDayCount = null;
      this.savedSurvivalRaining = null;
      this.env.timeOfDay = save.timeOfDay ?? 0.34;
      this.env.isRaining = Boolean(save.isRaining);
    }

    this.world.pregenerateAround(this.playerPos, Math.min(2, this.getRenderDistance()));
    // Preserve underground world coordinates on load; only fall back to surface if truly corrupt/void
    const invalidCoords =
      !Number.isFinite(this.playerPos.x) ||
      !Number.isFinite(this.playerPos.y) ||
      !Number.isFinite(this.playerPos.z) ||
      this.playerPos.y < 0;
    if (invalidCoords) {
      const safeX = Number.isFinite(this.playerPos.x) ? this.playerPos.x : 0.5;
      const safeZ = Number.isFinite(this.playerPos.z) ? this.playerPos.z : 0.5;
      this.playerPos.copy(this.world.findSafeSpawnPosition(safeX, safeZ));
    } else if (this.collidesAt(this.playerPos.x, this.playerPos.y, this.playerPos.z, 1.72)) {
      if (!this.collidesAt(this.playerPos.x, this.playerPos.y, this.playerPos.z, 1.32)) {
        // Fits safely while crouching under a low underground ceiling
      } else {
        const localAdjusted = this.tryLocalDepenetrate(1.32);
        if (!localAdjusted) {
          const nearY = this.world.findSafeStandingY(
            this.playerPos.x,
            this.playerPos.z,
            Math.max(1, this.playerPos.y),
            false
          );
          if (nearY !== null) {
            this.playerPos.y = nearY;
          }
        }
      }
    }
    this.highestYBeforeFall = this.playerPos.y;

    this.env.update(0, this.playerPos, this.world.getTorchPositions(), false);
    if (savedDim === 'inferno' && this.dimensionData.inferno.creatures?.length) {
      const restored = this.creatures.restoreInfernoCreatures(
        this.dimensionData.inferno.creatures,
        this.world
      );
      if (restored === 0) {
        this.creatures.spawnInitial(this.world, this.playerPos, this.env.isNight(), this.gameMode);
      }
    } else {
      this.creatures.spawnInitial(this.world, this.playerPos, this.env.isNight(), this.gameMode);
    }
    this.creatures.setShadowsEnabled(!this.isSoftwareGl && this.resolvedQuality !== 'low');

    this.syncCameraToPlayer(0);
    this.updateHeldVisual();
    this.emitHud();
  }

  public getCurrentWorldId(): string | null {
    return this.currentWorldId;
  }

  private captureThumbnail(): string | undefined {
    if (this.isSoftwareGl || this.screen === 'menu' || this.screen === 'exited') {
      return this.currentWorldThumbnail;
    }
    try {
      const src = this.renderer.domElement;
      if (!src || src.width === 0 || src.height === 0) return this.currentWorldThumbnail;
      const thumb = document.createElement('canvas');
      thumb.width = 160;
      thumb.height = 90;
      const ctx = thumb.getContext('2d');
      if (!ctx) return this.currentWorldThumbnail;
      ctx.drawImage(src, 0, 0, thumb.width, thumb.height);
      const url = thumb.toDataURL('image/jpeg', 0.68);
      if (url && url.startsWith('data:image/jpeg')) {
        this.currentWorldThumbnail = url;
      }
    } catch {
      // Non-fatal; keep previous thumbnail or SVG fallback
    }
    return this.currentWorldThumbnail;
  }

  public saveNow(showToast = true): boolean {
    // Refuse to save if no world has been created/loaded yet (prevents overwriting saves from menu)
    if (!this.currentWorldId) {
      return false;
    }
    const now = Date.now();
    const thumbnail =
      this.screen === 'playing' || this.screen === 'paused'
        ? this.captureThumbnail()
        : this.currentWorldThumbnail;
    // Always flush active dimension into dimensionData so saving in Inferno never overwrites Overworld
    this.snapshotActiveDimension();
    const ow = this.dimensionData.overworld;
    const inf = this.dimensionData.inferno;

    const data: WorldSaveData = {
      version: 6,
      id: this.currentWorldId,
      name: this.currentWorldName,
      createdAt: this.currentWorldCreatedAt,
      lastPlayedAt: now,
      thumbnail,
      worldSettings: {
        weatherMode: this.settings.weatherMode,
      },
      gameMode: this.gameMode,
      seed: this.world.seed,
      savedAt: now,
      dayCount:
        this.gameMode === 'creative' && this.savedSurvivalDayCount !== null
          ? this.savedSurvivalDayCount
          : this.env.dayCount,
      timeOfDay:
        this.gameMode === 'creative'
          ? this.savedSurvivalTimeOfDay ?? EnvironmentSystem.CREATIVE_MIDDAY_TIME
          : this.env.timeOfDay,
      isRaining:
        this.gameMode === 'creative' && this.savedSurvivalRaining !== null
          ? this.savedSurvivalRaining
          : this.env.isRaining,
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
      inventory: this.inventory.map((s) => cloneSlotData(s)),
      equipment: {
        helmet: cloneSlotData(this.equipment.helmet),
        chestplate: cloneSlotData(this.equipment.chestplate),
        leggings: cloneSlotData(this.equipment.leggings),
        boots: cloneSlotData(this.equipment.boots),
        shield: cloneSlotData(this.equipment.shield),
        offhand: cloneSlotData(this.equipment.offhand),
      },
      modifiedBlocks: ow.modifiedBlocks,
      chests: ow.chests,
      furnaces: ow.furnaces,
      stations: ow.stations,
      dimension: this.activeDimension,
      inferno: {
        modifiedBlocks: inf.modifiedBlocks,
        chests: inf.chests,
        furnaces: inf.furnaces,
        stations: inf.stations,
        creatures: inf.creatures,
      },
      void: {
        modifiedBlocks: this.dimensionData.void.modifiedBlocks,
        chests: this.dimensionData.void.chests,
        furnaces: this.dimensionData.void.furnaces,
        stations: this.dimensionData.void.stations,
        voidState: this.getVoidState(),
      },
      end: {
        modifiedBlocks: this.dimensionData.end.modifiedBlocks,
        chests: this.dimensionData.end.chests,
        furnaces: this.dimensionData.end.furnaces,
        stations: this.dimensionData.end.stations,
        endState: this.getEndState(this.world.seed),
      },
      portals: this.portals.map((p) => ({ ...p })),
      voidPortals: this.voidPortals.map((p) => ({ ...p })),
    };
    const res = saveWorldById(data);
    if (res.ok && showToast) {
      this.showToast(res.backend === 'idb' ? 'World saved (backup storage)' : 'World saved');
    } else if (!res.ok && showToast) {
      this.showToast(res.error || 'Could not save world');
    }
    return res.ok;
  }

  public setScreen(screen: GameScreen) {
    if (screen === 'chest' && this.screen !== 'chest') {
      this.sound.playChestOpen();
    } else if (screen !== 'chest' && this.screen === 'chest') {
      this.sound.playChestClose();
    }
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
    if (screen !== 'station') {
      this.activeStationPos = null;
      this.activeStationType = null;
    }

    if (screen === 'playing') {
      this.sound.unlock();
      this.handPivot.visible = true;
      this.updateHeldVisual();
      // Immediately clear any menu orbit lookAt roll and sync level horizon + viewport aspect
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
      this.syncCameraToPlayer(0);
      this.onResize();
    } else {
      this.handPivot.visible = false;
      this.offhandPivot.visible = false;
      this.highlightBox.visible = false;
      this.resetMiningState();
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
    if ((this.activeDimension === 'inferno' || this.activeDimension === 'end') && !this.spawnOverride) {
      this.snapshotActiveDimension();
      const ow = this.dimensionData.overworld;
      this.resetSceneEntities(this.world.seed, ow.modifiedBlocks, 'overworld');
      this.restoreDimensionContainers('overworld');
      this.portalCharge = 0;
      this.portalKind = null;
      this.portalCooldown = 1.5;
    }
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
    this.env?.setDimension(this.activeDimension);
    this.syncCameraToPlayer(0);
    if (this.mpActive) {
      this.mpHooks?.onPortalEnter?.(
        this.activeDimension,
        this.playerPos.x,
        this.playerPos.y,
        this.playerPos.z
      );
    }
    this.setScreen('playing');
    this.showToast(this.spawnOverride ? 'Respawned at saved point' : 'Respawned at surface');
  }

  public selectHotbar(index: number) {
    this.selectedHotbar = ((index % 9) + 9) % 9;
    this.spearCharging = false;
    this.spearChargeProgress = 0;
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
      const prev = this.equipment[addr.slot]?.item;
      this.equipment[addr.slot] = next;
      if (next.item && next.item !== prev) {
        this.sound.playEquipArmor();
      }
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
      if (addr.slot === 'offhand') {
        return isSupportedOffhandItem(item);
      }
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
        const splitClone = cloneSlotData(src);
        splitClone.count = transfer;
        this.setSlotRef(to, splitClone);
      } else {
        dst.count += transfer;
      }
      src.count -= transfer;
      if (src.count <= 0) this.setSlotRef(from, emptySlot());
      this.updateHeldVisual();
      this.emitHud();
      return true;
    }

    // Merge identical stackable items (never merge items with different enchantments/custom metadata)
    const sameMeta =
      !src.enchantments?.length &&
      !dst.enchantments?.length &&
      !src.customName &&
      !dst.customName &&
      !src.bannerData &&
      !dst.bannerData &&
      !src.mapData &&
      !dst.mapData;
    if (dst.item === src.item && maxStack > 1 && dst.count < maxStack && sameMeta) {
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

    this.setSlotRef(from, cloneSlotData(dst));
    this.setSlotRef(to, cloneSlotData(src));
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
      const ok = this.addSlotToInventory(cloneSlotData(src));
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
      // If shield slot is occupied and item is a supported off-hand item, equip into off-hand
      if (
        def.armorSlot === 'shield' &&
        this.equipment.shield.item !== null &&
        this.equipment.offhand.item === null
      ) {
        return this.moveOrSwapSlot(addr, { kind: 'equipment', slot: 'offhand' });
      }
      return this.moveOrSwapSlot(addr, { kind: 'equipment', slot: def.armorSlot });
    }
    if (isSupportedOffhandItem(src.item)) {
      return this.moveOrSwapSlot(addr, { kind: 'equipment', slot: 'offhand' });
    }
    return false;
  }

  public takeOneItemFromPlayer(item: ItemId): InventorySlot | null {
    for (let i = 0; i < this.inventory.length; i++) {
      const s = this.inventory[i];
      if (s.item === item && s.count > 0) {
        const taken = cloneSlotData(s);
        taken.count = 1;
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

  public giveCreativeItemToSlot(item: ItemId, slotIdx: number, count = 64) {
    if (!canAccessCreativeCatalogue(this.gameMode)) return;
    if (slotIdx < 0 || slotIdx >= this.inventory.length) return;
    const def = getItemDef(item);
    if (!def) return;
    const amt = def.maxStack === 1 ? 1 : Math.min(def.maxStack, count);
    this.inventory[slotIdx] = createItemSlot(item, amt);
    if (slotIdx < 9) this.selectedHotbar = slotIdx;
    this.sound.playCraft();
    this.showToast(`Placed ${def.name}`);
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

  public clearCreativeRow(rowIndex: number) {
    if (!canAccessCreativeCatalogue(this.gameMode)) return;
    if (rowIndex < 0 || rowIndex > 3) return;
    const start = rowIndex * 9;
    const end = Math.min(this.inventory.length, start + 9);
    for (let i = start; i < end; i++) {
      this.inventory[i] = emptySlot();
    }
    this.showToast(rowIndex === 0 ? 'Cleared hotbar row' : `Cleared row ${rowIndex}`);
    this.updateHeldVisual();
    this.emitHud();
  }

  public clearCreativeHotbar() {
    this.clearCreativeRow(0);
  }

  public swapOffhandWithSlot(slotIdx: number): boolean {
    if (slotIdx < 0 || slotIdx >= this.inventory.length) return false;
    const src = this.inventory[slotIdx];
    const curOff = this.equipment.offhand;
    if (src.item !== null && !isSupportedOffhandItem(src.item)) {
      this.showToast('Off-hand supports Shields, Torches, Lanterns, or Totems');
      return false;
    }
    if (src.item === null && curOff.item === null) return false;
    this.inventory[slotIdx] = cloneSlotData(curOff);
    this.equipment.offhand = cloneSlotData(src);
    this.sound.playEquipArmor();
    this.updateHeldVisual();
    this.emitHud();
    return true;
  }

  public dropPlayerSlot(slotIdx: number, dropSingle = false) {
    const slot = this.inventory[slotIdx];
    if (!slot || slot.item === null || slot.count <= 0) return;

    const dropCount = dropSingle ? 1 : slot.count;
    const dropped = cloneSlotData(slot);
    dropped.count = dropCount;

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
        if (!oldest.mesh.userData.isSharedItemModel && oldest.mesh instanceof THREE.Mesh) {
          (oldest.mesh.material as THREE.Material).dispose();
        }
      }
    }

    const mesh = createHeldItemModel(slot.item, 'drop');
    mesh.position.copy(pos);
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
        if (!d.mesh.userData.isSharedItemModel && d.mesh instanceof THREE.Mesh) {
          (d.mesh.material as THREE.Material).dispose();
        }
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
            if (!d.mesh.userData.isSharedItemModel && d.mesh instanceof THREE.Mesh) {
              (d.mesh.material as THREE.Material).dispose();
            }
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

    const hasUniqueMeta =
      Boolean(incoming.enchantments?.length) ||
      Boolean(incoming.customName) ||
      Boolean(incoming.bannerData) ||
      Boolean(incoming.mapData);

    if (maxStack > 1 && !hasUniqueMeta) {
      for (const slot of this.inventory) {
        const slotHasMeta =
          Boolean(slot.enchantments?.length) ||
          Boolean(slot.customName) ||
          Boolean(slot.bannerData) ||
          Boolean(slot.mapData);
        if (slot.item === incoming.item && slot.count < maxStack && !slotHasMeta) {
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
        const cloned = cloneSlotData(incoming);
        cloned.count = add;
        this.inventory[i] = cloned;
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
      this.sound.playLevelUp();
      this.showToast(`Level Up! Level ${this.level}`);
    }
  }

  private getXpToNextLevel(): number {
    return 20 + (this.level - 1) * 14;
  }

  private getArmorDefense(): number {
    let total = 0;
    const parts: ArmorSlotType[] = ['helmet', 'chestplate', 'leggings', 'boots', 'shield', 'offhand'];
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
    if (!shouldConsumeDurability(slot)) return;
    const nextDur = (slot.durability ?? slot.maxDurability) - amount;
    if (nextDur <= 0) {
      const name = slot.customName ?? getItemDef(slot.item)?.name ?? 'Tool';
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
    const parts: ArmorSlotType[] = ['helmet', 'chestplate', 'leggings', 'boots', 'shield', 'offhand'];
    for (const p of parts) {
      const s = this.equipment[p];
      if (s.item && s.maxDurability !== undefined) {
        if (!shouldConsumeDurability(s)) continue;
        const nextDur = (s.durability ?? s.maxDurability) - 1;
        if (nextDur <= 0) {
          const name = s.customName ?? getItemDef(s.item)?.name ?? 'Armour';
          this.equipment[p] = emptySlot();
          this.showToast(`${name} broke!`);
          if (p === 'offhand') this.updateHeldVisual();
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

  // --- Unified Station Background Ticking (Furnaces, Blast Furnace, Smoker, Campfire, Brewing Stand, Crafter) ---
  private isAdjToRedstoneLamp(posKey: string): boolean {
    const parts = posKey.split(',').map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return false;
    const [x, y, z] = parts;
    const dirs = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    for (const [dx, dy, dz] of dirs) {
      if (this.world.getBlock(x + dx, y + dy, z + dz) === BlockType.REDSTONE_LAMP) {
        return true;
      }
    }
    return false;
  }

  private updateFurnaces(dt: number) {
    // 1. Classic Furnaces
    for (const f of this.furnaces.values()) {
      const prevOut = f.output.count;
      const recipe = findThermalRecipe('furnace', f.input.item);
      tickThermalFurnace('furnace', f, dt);
      if (recipe && f.output.count > prevOut) {
        this.addXp(recipe.xpReward);
      }
    }

    // 2. Unified Stations
    for (const [posKey, st] of this.stations.entries()) {
      if (st.type === 'blast_furnace' || st.type === 'smoker') {
        const prevOut = st.furnace.output.count;
        const recipe = findThermalRecipe(st.type, st.furnace.input.item);
        tickThermalFurnace(st.type, st.furnace, dt);
        if (recipe && st.furnace.output.count > prevOut) {
          this.addXp(recipe.xpReward);
        }
      } else if (st.type === 'campfire') {
        for (const cSlot of st.slots) {
          if (!cSlot.slot.item || cSlot.slot.count <= 0) {
            cSlot.cookProgress = 0;
            continue;
          }
          const recipe = findThermalRecipe('campfire', cSlot.slot.item);
          if (!recipe) {
            cSlot.cookProgress = 0;
            continue;
          }
          cSlot.cookTime = recipe.smeltTime;
          cSlot.cookProgress += dt;
          if (cSlot.cookProgress >= cSlot.cookTime) {
            cSlot.cookProgress = 0;
            cSlot.slot = createItemSlot(recipe.output, recipe.outputCount);
            this.addXp(recipe.xpReward);
          }
        }
      } else if (st.type === 'brewing_stand') {
        if (tickBrewingStand(st.brewing, dt)) {
          this.sound.playBrew();
        }
      } else if (st.type === 'crafter') {
        const powered = this.isAdjToRedstoneLamp(posKey);
        if (powered && !st.crafter.lastPowered) {
          this.runCrafterOnce(posKey, st, false);
        }
        st.crafter.lastPowered = powered;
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
    const itemId = slot && slot.count > 0 ? slot.item : null;
    const def = getItemDef(itemId);

    // Sync third-person character held item model
    this.localPlayerModel?.setHeldItem(itemId, this.crossbowLoaded);

    if (!def || itemId === null) {
      this.handMesh.visible = true;
      this.handBlockMesh.visible = false;
      this.handToolMesh.visible = false;
      this.handItemContainer.visible = false;
      if (this.bowDrawing) {
        this.bowDrawing = false;
        this.bowDrawProgress = 0;
      }
      return;
    }

    const nextKey = `${String(itemId)}:${this.crossbowLoaded ? 1 : 0}`;
    if (nextKey !== this.handItemKey) {
      this.handItemKey = nextKey;
      while (this.handItemContainer.children.length > 0) {
        this.handItemContainer.remove(this.handItemContainer.children[0]);
      }
      const model = createHeldItemModel(itemId, 'first', { crossbowLoaded: this.crossbowLoaded });
      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.renderOrder = 1;
        }
      });
      this.handItemContainer.add(model);
      if (itemId !== 'hunter_bow') {
        this.bowDrawing = false;
        this.bowDrawProgress = 0;
      }
      if (def.toolCategory !== 'spear') {
        this.spearCharging = false;
        this.spearChargeProgress = 0;
      }
    }

    this.handMesh.visible = false;
    this.handBlockMesh.visible = false;
    this.handToolMesh.visible = false;
    this.handItemContainer.visible = true;

    // Sync left off-hand viewmodel
    const offItem = this.equipment.offhand.item;
    if (this.screen === 'playing' && offItem !== null && this.equipment.offhand.count > 0) {
      const offDef = getItemDef(offItem);
      const isTorch = offItem === BlockType.TORCH;
      const isLantern = offItem === BlockType.LANTERN;
      const isTotem = offItem === 'totem_undying';
      const isShield = offDef?.armorSlot === 'shield' && !isTotem;
      this.offhandTorchGroup.visible = isTorch;
      this.offhandLanternMesh.visible = isLantern;
      this.offhandTotemMesh.visible = isTotem;
      this.offhandShieldMesh.visible = isShield;
      this.offhandPivot.visible = isTorch || isLantern || isTotem || isShield;
    } else {
      this.offhandPivot.visible = false;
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
    // High-altitude flight short-circuit: zero solid blocks exist above CHUNK_HEIGHT - 1
    if (y >= CHUNK_HEIGHT) return false;

    const hw = 0.28;
    const minX = Math.floor(x - hw);
    const maxX = Math.floor(x + hw);
    const minY = Math.max(0, Math.floor(y + 0.001));
    const maxY = Math.min(CHUNK_HEIGHT - 1, Math.floor(y + height - 0.001));
    if (minY > maxY) return false;
    const minZ = Math.floor(z - hw);
    const maxZ = Math.floor(z + hw);
    const isFlying = this.gameMode === 'creative' && this.isFlying;

    for (let bx = minX; bx <= maxX; bx++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        // Guarantee chunk data exists before ground/survival physics so player never falls through unloaded ground.
        // While flying fast in Creative, avoid synchronous chunk-gen stalls on distant/unloaded air columns.
        if (!this.world.isChunkLoadedAt(bx, bz)) {
          if (isFlying) continue;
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

  /**
   * Finds the exact highest top surface of any solid block intersecting the player's
   * horizontal footprint below/at `maxTopY`, preventing floating-point snap-ups into ceilings.
   */
  private findSupportTopAt(
    x: number,
    nextY: number,
    z: number,
    height: number,
    maxTopY: number
  ): number | null {
    const hw = 0.28;
    const minX = Math.floor(x - hw);
    const maxX = Math.floor(x + hw);
    const minY = Math.floor(nextY + 0.001);
    const maxY = Math.floor(nextY + height - 0.001);
    const minZ = Math.floor(z - hw);
    const maxZ = Math.floor(z + hw);

    let bestTop: number | null = null;
    for (let bx = minX; bx <= maxX; bx++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let by = minY; by <= maxY; by++) {
          if (isBlockSolid(this.world.getBlock(bx, by, bz))) {
            const top = by + 1;
            if (top <= maxTopY && (bestTop === null || top > bestTop)) {
              bestTop = top;
            }
          }
        }
      }
    }
    return bestTop;
  }

  /**
   * Finds the exact lowest bottom face of any solid block overlapping the player's head
   * at or above `minBottomY`, preventing ceiling hits from pushing the player downward through floors.
   */
  private findCeilingBottomAt(
    x: number,
    nextY: number,
    z: number,
    height: number,
    minBottomY: number
  ): number | null {
    const hw = 0.28;
    const minX = Math.floor(x - hw);
    const maxX = Math.floor(x + hw);
    const minY = Math.floor(nextY + 0.001);
    const maxY = Math.floor(nextY + height - 0.001);
    const minZ = Math.floor(z - hw);
    const maxZ = Math.floor(z + hw);

    let bestBottom: number | null = null;
    for (let bx = minX; bx <= maxX; bx++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let by = minY; by <= maxY; by++) {
          if (isBlockSolid(this.world.getBlock(bx, by, bz))) {
            if (by >= minBottomY && (bestBottom === null || by < bestBottom)) {
              bestBottom = by;
            }
          }
        }
      }
    }
    return bestBottom;
  }

  /**
   * Strictly local anti-stuck nudge that keeps underground coordinates intact and
   * NEVER teleports the player to the surface grassland.
   */
  private tryLocalDepenetrate(height: number): boolean {
    const x = this.playerPos.x;
    const y = this.playerPos.y;
    const z = this.playerPos.z;

    // 1. Nudge slightly toward the current block center (fixes minor tunnel wall corner grazes)
    const cx = Math.floor(x) + 0.5;
    const cz = Math.floor(z) + 0.5;
    if (Math.hypot(cx - x, cz - z) <= 0.45) {
      if (!this.collidesAt(cx, y, z, height)) {
        this.playerPos.x = cx;
        return true;
      }
      if (!this.collidesAt(x, y, cz, height)) {
        this.playerPos.z = cz;
        return true;
      }
      if (!this.collidesAt(cx, y, cz, height)) {
        this.playerPos.x = cx;
        this.playerPos.z = cz;
        return true;
      }
    }

    // 2. Try tiny cardinal horizontal nudges away from overlapping side blocks
    const nudges = [0.08, 0.18, 0.3];
    const dirs: Array<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const d of nudges) {
      for (const [dx, dz] of dirs) {
        const nx = x + dx * d;
        const nz = z + dz * d;
        if (!this.collidesAt(nx, y, nz, height)) {
          this.playerPos.x = nx;
          this.playerPos.z = nz;
          return true;
        }
      }
    }

    // 3. Try small local upward lift (strictly <= 1.05 blocks — never jumps to surface)
    for (let dy = 0.05; dy <= 1.05; dy += 0.1) {
      const ny = y + dy;
      if (!this.collidesAt(x, ny, z, height)) {
        this.playerPos.y = ny;
        this.playerVel.y = Math.max(0, this.playerVel.y);
        return true;
      }
    }

    return false;
  }

  private spawnShockwaveRing(pos: THREE.Vector3, colorHex = 0x38bdf8, maxScale = 4.5) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.set(pos.x, pos.y + 0.14, pos.z);
    this.scene.add(mesh);
    this.shockwaveRings.push({ mesh, mat, age: 0, maxAge: 0.48, maxScale });
  }

  private launchWeaponProjectile(
    kind: 'arrow' | 'bolt' | 'trident',
    dir: THREE.Vector3,
    speed: number,
    damage: number,
    flame = false
  ) {
    const itemId: ItemId = kind === 'trident' ? 'trident' : 'arrow';
    const mesh = createHeldItemModel(itemId, 'drop');
    const origin = this.camera.position.clone().addScaledVector(dir, 0.7);
    mesh.position.copy(origin);
    mesh.scale.setScalar(kind === 'trident' ? 1.15 : 0.9);
    mesh.lookAt(origin.clone().add(dir));
    this.projectilesGroup.add(mesh);
    this.weaponProjectiles.push({
      kind,
      mesh,
      pos: origin,
      vel: dir.clone().normalize().multiplyScalar(speed),
      damage,
      age: 0,
      returning: false,
      flame,
    });
    if (kind === 'trident') {
      this.thrownTridentActive = true;
    }
  }

  private fireBowShot(slot: InventorySlot, charge01: number): boolean {
    if (shouldConsumeItem(this.gameMode)) {
      const arrowSlot = this.takeOneItemFromPlayer('arrow');
      if (!arrowSlot) {
        this.showToast('Out of Arrows!');
        return false;
      }
    }
    const powerScale = 0.4 + Math.max(0, Math.min(1, charge01)) * 0.6;
    const powerBonus = getPowerBowBonus(slot);
    const flame = hasFlameBow(slot);
    const speed = 22 + 20 * powerScale;
    const dmg = Math.round((10 + powerBonus + (flame ? 3 : 0)) * powerScale);
    this.camera.getWorldDirection(_lookDir);
    this.launchWeaponProjectile('arrow', _lookDir, speed, Math.max(4, dmg), flame);
    this.sound.playBowShoot();
    this.damageEquippedTool(this.selectedHotbar, 1);
    this.showToast(flame ? 'Flaming Arrow fired' : charge01 >= 0.85 ? 'Full-draw Arrow!' : 'Arrow fired');
    return true;
  }

  private updateProjectilesAndRings(dt: number) {
    // Update shockwave rings
    for (let i = this.shockwaveRings.length - 1; i >= 0; i--) {
      const r = this.shockwaveRings[i];
      r.age += dt;
      const t = Math.min(1, r.age / r.maxAge);
      const ease = 1 - Math.pow(1 - t, 2.4);
      r.mesh.scale.setScalar(0.6 + ease * r.maxScale);
      r.mat.opacity = (1 - t) * 0.85;
      if (t >= 1) {
        this.scene.remove(r.mesh);
        r.mat.dispose();
        this.shockwaveRings.splice(i, 1);
      }
    }

    // Update 3D weapon projectiles (arrows, crossbow bolts, returning tridents)
    for (let i = this.weaponProjectiles.length - 1; i >= 0; i--) {
      const p = this.weaponProjectiles[i];
      p.age += dt;

      // Auto-recall trident failsafe so thrown tridents always return safely
      if (p.kind === 'trident' && !p.returning && p.age > 1.35) {
        p.returning = true;
      }

      if (p.returning) {
        const target = this.playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
        const toPlayer = target.sub(p.pos);
        const dist = toPlayer.length();
        if (dist < 1.3 || p.age > 4.5) {
          this.projectilesGroup.remove(p.mesh);
          this.weaponProjectiles.splice(i, 1);
          this.thrownTridentActive = false;
          continue;
        }
        toPlayer.normalize();
        p.pos.addScaledVector(toPlayer, 28 * dt);
        p.mesh.position.copy(p.pos);
        p.mesh.rotation.x += dt * 16;
        continue;
      }

      const gravity = p.kind === 'bolt' ? 3.5 : p.kind === 'trident' ? 12 : 16;
      p.vel.y -= gravity * dt;
      const stepVec = p.vel.clone().multiplyScalar(dt);
      const stepDist = stepVec.length();
      const stepDir = stepDist > 0.0001 ? stepVec.clone().divideScalar(stepDist) : new THREE.Vector3(0, 0, -1);

      // Creature hit check
      const cHit = this.creatures.raycastCreature(p.pos, stepDir, Math.max(0.9, stepDist + 0.35));
      if (cHit) {
        const res = this.creatures.damageCreature(
          cHit.creature,
          p.damage,
          this.playerPos,
          this.gameMode === 'survival',
          this.world
        );
        if (res.teleported) {
          this.sound.playCreatureSound('endermen');
        }
        if (p.kind === 'trident') {
          this.sound.playTridentHit();
          p.returning = true;
        } else {
          this.sound.playSwordHit();
          this.projectilesGroup.remove(p.mesh);
          this.weaponProjectiles.splice(i, 1);
        }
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
        continue;
      }

      // World block hit check
      const wHit = this.world.raycastVoxel(p.pos, stepDir, Math.max(0.5, stepDist + 0.15));
      if (wHit) {
        if (p.kind === 'trident') {
          this.sound.playTridentHit();
          p.returning = true;
        } else {
          this.sound.playHit('stone');
          this.projectilesGroup.remove(p.mesh);
          this.weaponProjectiles.splice(i, 1);
        }
        continue;
      }

      p.pos.add(stepVec);
      p.mesh.position.copy(p.pos);
      if (p.kind === 'trident') {
        p.mesh.lookAt(p.pos.clone().add(p.vel));
        p.mesh.rotateZ(dt * 12);
      } else {
        p.mesh.lookAt(p.pos.clone().add(p.vel));
      }

      if (p.age > 5.0) {
        this.projectilesGroup.remove(p.mesh);
        this.weaponProjectiles.splice(i, 1);
        if (p.kind === 'trident') this.thrownTridentActive = false;
      }
    }
  }

  private tryAttackCreature(range = 4.2, overrideDmg?: number): boolean {
    if (this.attackCooldown > 0 && overrideDmg === undefined) return false;
    this.camera.getWorldDirection(_lookDir);

    const heldSlot = this.inventory[this.selectedHotbar];
    const held = getItemDef(heldSlot?.item ?? null);
    const isTrident = held?.toolCategory === 'trident';
    const isMace = held?.toolCategory === 'mace';
    const isSpear = held?.toolCategory === 'spear';
    const effectiveRange =
      overrideDmg === undefined ? (isTrident ? 4.9 : isSpear ? 4.8 : range) : range;

    // Check End Crystals and Ender Guardian first when inside The End
    if (this.activeDimension === 'end' && this.endBoss && !this.endBoss.defeated) {
      const strengthBonus = this.hasEffect('strength') ? 5 : 0;
      const dmg = (overrideDmg ?? held?.attackDamage ?? 2) + strengthBonus;
      if (this.endBoss.tryDestroyCrystal(this.camera.position, _lookDir, Math.max(effectiveRange, 7.2))) {
        this.attackCooldown = 0.32;
        this.swingProgress = 1;
        this.sound.playAttack();
        return true;
      }
      if (this.endBoss.tryDamageDragon(this.camera.position, _lookDir, Math.max(effectiveRange, 6.2), dmg)) {
        this.attackCooldown = isMace ? 0.72 : 0.36;
        this.swingProgress = 1;
        this.sound.playAttack();
        if (overrideDmg === undefined) {
          this.sound.playSwordHit();
          this.damageEquippedTool(this.selectedHotbar, 1);
        }
        return true;
      }
    }

    const cHit = this.creatures.raycastCreature(this.camera.position, _lookDir, effectiveRange);
    if (!cHit) return false;

    const strengthBonus = this.hasEffect('strength') ? 5 : 0;
    const isUndead =
      Boolean(cHit.creature.profile.burnsInSunlight) ||
      cHit.creature.kind.includes('zombie') ||
      cHit.creature.kind.includes('skeleton');
    const enchantBonus =
      overrideDmg === undefined ? getMeleeEnchantBonus(heldSlot, isUndead) : 0;

    // Mace falling Smash Attack!
    let smashBonus = 0;
    let triggeredSmash = false;
    if (overrideDmg === undefined && isMace && !this.onGround) {
      const fallDist = this.highestYBeforeFall - this.playerPos.y;
      if (fallDist >= 1.5) {
        smashBonus = Math.min(40, fallDist * 4.2);
        triggeredSmash = true;
        this.highestYBeforeFall = this.playerPos.y;
        this.playerVel.y = Math.max(this.playerVel.y, 4.2);
      }
    }

    const dmg = (overrideDmg ?? held?.attackDamage ?? 2) + strengthBonus + enchantBonus + smashBonus;
    this.attackCooldown = isMace ? 0.72 : isTrident ? 0.44 : isSpear ? 0.42 : 0.36;
    if (isSpear) {
      this.spearThrustAnim = 1;
    } else {
      this.swingProgress = 1;
    }

    if (triggeredSmash) {
      this.sound.playMaceSmash(smashBonus / 14);
      this.spawnShockwaveRing(cHit.creature.position, 0x38bdf8, 4.8);
      this.showToast(`SMASH! (+${Math.round(smashBonus)} dmg)`);
    } else if (isMace) {
      this.sound.playMaceSwing();
    } else {
      this.sound.playAttack();
    }

    if (overrideDmg === undefined) {
      this.sound.playSwordHit();
      this.damageEquippedTool(this.selectedHotbar, 1);
    }

    const res = this.creatures.damageCreature(
      cHit.creature,
      dmg,
      this.playerPos,
      this.gameMode === 'survival',
      this.world
    );
    if (res.teleported) {
      this.sound.playCreatureSound('endermen');
    }
    // Apply Knockback enchantment push (Spear thrust & Mace Smash knockback)
    if (overrideDmg === undefined) {
      const kb = getKnockbackBonus(heldSlot) + (triggeredSmash ? 6.5 : 0);
      if (isSpear) {
        cHit.creature.velocity.x += _lookDir.x * 3.8;
        cHit.creature.velocity.z += _lookDir.z * 3.8;
      }
      if (kb > 0) {
        const dx = cHit.creature.position.x - this.playerPos.x;
        const dz = cHit.creature.position.z - this.playerPos.z;
        const len = Math.hypot(dx, dz) || 1;
        cHit.creature.velocity.x += (dx / len) * kb;
        cHit.creature.velocity.z += (dz / len) * kb;
        if (triggeredSmash) {
          cHit.creature.velocity.y = Math.max(cHit.creature.velocity.y, 4.5);
        }
      }
    }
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
        this.showToast('Teleported via Ender Pearl');
        return true;
      }

      case 'eye_of_ender': {
        if (this.activeDimension !== 'overworld') {
          this.showToast('Eyes of Ender only track Strongholds in the Overworld');
          return false;
        }
        if (!this.eyeOfEnder) {
          this.eyeOfEnder = new EyeOfEnderManager(this.scene);
        }
        const launchOrigin = this.camera.position.clone().addScaledVector(_lookDir, 0.8);
        const launched = this.eyeOfEnder.launchTowardStronghold(this.world.seed, launchOrigin);
        if (shouldConsumeItem(this.gameMode)) {
          slot.count -= 1;
          if (slot.count <= 0) this.inventory[this.selectedHotbar] = emptySlot();
        }
        this.sound.playEyeThrow();
        if (this.mpActive) {
          this.mpHooks?.onEndEyeThrow?.(
            { x: launchOrigin.x, y: launchOrigin.y, z: launchOrigin.z },
            { x: launched.dir.x, y: launched.dir.y, z: launched.dir.z },
            launched.willBreak
          );
        }
        this.showToast(
          launched.dist < 18
            ? 'Stronghold Void Portal is directly below!'
            : `Eye flies toward Stronghold (~${Math.round(launched.dist)}m)`
        );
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
        return this.fireBowShot(slot, 0.85);
      }

      case 'crossbow_action': {
        if (!this.crossbowLoaded) {
          if (shouldConsumeItem(this.gameMode)) {
            const arrowSlot = this.takeOneItemFromPlayer('arrow');
            if (!arrowSlot) {
              this.showToast('Need an Arrow to load Crossbow!');
              return false;
            }
          }
          this.crossbowLoaded = true;
          this.sound.playCrossbowLoad();
          this.updateHeldVisual();
          this.showToast('Crossbow loaded');
          return true;
        }
        this.crossbowLoaded = false;
        const powerBonus = getPowerBowBonus(slot);
        this.launchWeaponProjectile('bolt', _lookDir, 44, 14 + powerBonus, hasFlameBow(slot));
        this.sound.playCrossbowShoot();
        this.damageEquippedTool(this.selectedHotbar, 1);
        this.updateHeldVisual();
        this.showToast('Bolt fired!');
        return true;
      }

      case 'trident_action': {
        if (this.thrownTridentActive) {
          this.showToast('Trident returning...');
          return false;
        }
        this.launchWeaponProjectile('trident', _lookDir, 28, 13, false);
        this.sound.playTridentThrow();
        this.damageEquippedTool(this.selectedHotbar, 1);
        this.showToast('Trident hurled!');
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
        this.sound.playWaterPour();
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

      case 'ignite_portal': {
        const hit = this.world.raycastVoxel(this.camera.position, _lookDir, 6.0);
        if (!hit) return false;
        const px = hit.blockPos.x + hit.normal.x;
        const py = hit.blockPos.y + hit.normal.y;
        const pz = hit.blockPos.z + hit.normal.z;
        const frame = ignitePortalFrame(this.world, px, py, pz);
        if (!frame) {
          this.showToast('Build a rectangular Obsidian frame (min 2×3 opening)');
          return false;
        }
        const rec: PortalLinkRecord = {
          id: `${this.activeDimension}:${Math.floor(frame.centerX)},${Math.floor(frame.centerY)},${Math.floor(frame.centerZ)}`,
          dim: this.activeDimension,
          x: frame.centerX,
          y: frame.centerY,
          z: frame.centerZ,
          axis: frame.axis,
        };
        this.upsertPortalRecord(rec);
        this.newlyIgnitedPortalIds.add(rec.id);
        this.syncActivePortalVisuals();
        if (this.mpActive) {
          for (const pos of frame.interiorBlocks) {
            this.mpHooks?.onBlockEdit?.(
              pos.x,
              pos.y,
              pos.z,
              BlockType.INFERNO_PORTAL,
              'place',
              BlockType.AIR,
              this.activeDimension
            );
          }
          this.mpHooks?.onPortalRegister?.(rec);
        }
        this.damageEquippedTool(this.selectedHotbar, 1);
        this.sound.playPortalIgnite();
        this.showToast('Inferno Portal ignited!');
        return true;
      }

      case 'ignite_void_portal': {
        if (this.activeDimension !== 'overworld' && this.activeDimension !== 'void') {
          this.showToast('Void Portals can only be ignited in the Overworld or the Void');
          return false;
        }
        const hit = this.world.raycastVoxel(this.camera.position, _lookDir, 6.0);
        if (!hit) return false;
        const replacingFlora = this.isReplaceableVegetation(hit.blockType);
        const px = replacingFlora ? hit.blockPos.x : hit.blockPos.x + hit.normal.x;
        const py = replacingFlora ? hit.blockPos.y : hit.blockPos.y + hit.normal.y;
        const pz = replacingFlora ? hit.blockPos.z : hit.blockPos.z + hit.normal.z;
        const frame = igniteVoidPortalFrame(this.world, px, py, pz);
        if (!frame) {
          this.showToast('Build a rectangular Rift Obsidian frame (min 2×3 opening)');
          return false;
        }
        const rec: PortalLinkRecord = {
          id: `${this.activeDimension}:${Math.floor(frame.centerX)},${Math.floor(frame.centerY)},${Math.floor(frame.centerZ)}`,
          dim: this.activeDimension,
          x: frame.centerX,
          y: frame.centerY,
          z: frame.centerZ,
          axis: frame.axis,
        };
        this.upsertVoidPortalRecord(rec);
        this.newlyIgnitedPortalIds.add(rec.id);
        this.syncActivePortalVisuals();
        if (this.mpActive) {
          for (const pos of frame.interiorBlocks) {
            this.mpHooks?.onBlockEdit?.(
              pos.x,
              pos.y,
              pos.z,
              BlockType.VOID_PORTAL,
              'place',
              BlockType.AIR,
              this.activeDimension
            );
          }
          this.mpHooks?.onPortalRegister?.(rec);
        }
        this.damageEquippedTool(this.selectedHotbar, 1);
        this.sound.playVoidPortalIgnite();
        this.showToast('Void Portal ignited!');
        return true;
      }

      case 'boat_dash': {
        this.playerVel.x += _lookDir.x * 11;
        this.playerVel.z += _lookDir.z * 11;
        this.sound.playWaterSplash();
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

  private isReplaceableVegetation(blockType: BlockType): boolean {
    return (
      blockType === BlockType.TALL_GRASS ||
      blockType === BlockType.FERN ||
      blockType === BlockType.WILDFLOWER ||
      blockType === BlockType.DEAD_BUSH ||
      blockType === BlockType.ASH_SHRUB ||
      blockType === BlockType.INFERNAL_FLOWER ||
      blockType === BlockType.FROST_FERN
    );
  }

  private getPlacementTarget(
    hit: VoxelRaycastHit
  ): { x: number; y: number; z: number; replacedFlora: boolean } | null {
    // Placing against short replaceable vegetation replaces it directly on top of the grass block
    // rather than floating a block in mid-air or breaking the grass underneath.
    if (this.isReplaceableVegetation(hit.blockType)) {
      const px = hit.blockPos.x;
      const py = hit.blockPos.y;
      const pz = hit.blockPos.z;
      if (py < 1 || py >= CHUNK_HEIGHT - 1) return null;
      return { x: px, y: py, z: pz, replacedFlora: true };
    }
    // Guard against zero-length raycast normal when the camera origin sits inside a solid voxel
    if (hit.normal.lengthSq() === 0) return null;
    const px = hit.blockPos.x + hit.normal.x;
    const py = hit.blockPos.y + hit.normal.y;
    const pz = hit.blockPos.z + hit.normal.z;
    if (py < 1 || py >= CHUNK_HEIGHT - 1) return null;
    return { x: px, y: py, z: pz, replacedFlora: false };
  }

  private doesBlockOverlapPlayer(px: number, py: number, pz: number): boolean {
    const hw = 0.3;
    const pHeight = this.isCrouching() ? 1.35 : 1.72;
    return (
      px + 1 > this.playerPos.x - hw &&
      px < this.playerPos.x + hw &&
      py + 1 > this.playerPos.y &&
      py < this.playerPos.y + pHeight &&
      pz + 1 > this.playerPos.z - hw &&
      pz < this.playerPos.z + hw
    );
  }

  private executeSpearLunge(charge: number) {
    if (this.spearLungeCooldown > 0) return;
    const heldSlot = this.inventory[this.selectedHotbar];
    const held = getItemDef(heldSlot?.item ?? null);
    if (!held || held.toolCategory !== 'spear') return;

    const c = Math.max(0.25, Math.min(1, charge));
    this.camera.getWorldDirection(_lookDir);
    const fx = _lookDir.x;
    const fz = _lookDir.z;
    const hLen = Math.hypot(fx, fz) || 1;
    const lungeSpeed = 10.5 * (0.65 + 0.5 * c);
    this.playerVel.x = (fx / hLen) * lungeSpeed;
    this.playerVel.z = (fz / hLen) * lungeSpeed;
    if (this.onGround && !this.isFlying) {
      this.playerVel.y = Math.max(this.playerVel.y, 2.2 + 1.4 * c);
      this.onGround = false;
    }

    this.spearThrustAnim = 1;
    this.spearLungeCooldown = 0.85;
    this.attackCooldown = 0.45;
    this.sound.playAttack();

    const baseDmg = held.attackDamage ?? 8;
    const lungeDmg = Math.round(baseDmg + baseDmg * (0.45 + 0.55 * c));
    const cHit = this.creatures.raycastCreature(this.camera.position, _lookDir, 5.2);
    if (cHit) {
      this.sound.playSwordHit();
      const res = this.creatures.damageCreature(
        cHit.creature,
        lungeDmg,
        this.playerPos,
        this.gameMode === 'survival',
        this.world
      );
      cHit.creature.velocity.x += (fx / hLen) * (5.2 + 3.2 * c);
      cHit.creature.velocity.z += (fz / hLen) * (5.2 + 3.2 * c);
      cHit.creature.velocity.y = Math.max(cHit.creature.velocity.y, 2.6);
      this.spawnShockwaveRing(cHit.creature.position, 0xf97316, 2.6);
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
      }
      this.damageEquippedTool(this.selectedHotbar, 2);
      this.showToast(`SPEAR LUNGE! (${lungeDmg} dmg)`);
    } else {
      this.damageEquippedTool(this.selectedHotbar, 1);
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
            if (this.activeDimension === 'inferno' && !this.playerPlacedChests.has(posKey)) {
              this.chests.set(posKey, this.populateInfernoChestLoot(posKey));
            } else {
              this.chests.set(posKey, createEmptyChestSlots());
            }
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
          if (this.gameMode === 'survival' && (this.env.isNight() || this.env.timeOfDay > 0.68)) {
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
        // All 13 new functional utility & crafting stations + Campfire
        const stationType = targetDef.interactive as StationType;
        if (stationType === 'cauldron') {
          const st = this.ensureStationAt(posKey, 'cauldron');
          if (st && st.type === 'cauldron') {
            if (heldItem === 'water_bucket' && st.level < 3) {
              st.liquid = 'water';
              st.level = 3;
              this.sound.playWaterPour();
              this.showToast('Filled Cauldron (3/3)');
              this.emitHud();
              return;
            }
            if (heldItem === 'glass_bottle' && st.liquid === 'water' && st.level > 0) {
              if (shouldConsumeItem(this.gameMode) && heldSlot && heldSlot.count > 0) {
                heldSlot.count -= 1;
                if (heldSlot.count <= 0) this.inventory[this.selectedHotbar] = emptySlot();
              }
              this.returnSlotToPlayer(createItemSlot('water_bottle', 1));
              st.level -= 1;
              if (st.level <= 0) {
                st.level = 0;
                st.liquid = 'empty';
              }
              this.sound.playWaterPour();
              this.showToast('Filled Water Bottle');
              this.emitHud();
              return;
            }
            if (heldItem === 'water_bottle' && st.level < 3) {
              if (shouldConsumeItem(this.gameMode) && heldSlot && heldSlot.count > 0) {
                heldSlot.count -= 1;
                if (heldSlot.count <= 0) this.inventory[this.selectedHotbar] = emptySlot();
              }
              this.returnSlotToPlayer(createItemSlot('glass_bottle', 1));
              st.liquid = 'water';
              st.level += 1;
              this.sound.playWaterPour();
              this.showToast(`Cauldron Water (${st.level}/3)`);
              this.emitHud();
              return;
            }
          }
        }
        this.ensureStationAt(posKey, stationType);
        this.activeStationPos = posKey;
        this.activeStationType = stationType;
        this.setScreen('station');
        return;
      }
    }

    const slot = this.inventory[this.selectedHotbar];
    const def = getItemDef(slot?.item ?? null);

    // 1b. End Portal Frame socketing (works for both Stronghold & Creative player-built 3x3 portals)
    if (hit && hit.blockType === BlockType.END_PORTAL_FRAME) {
      const fKey = endFrameKey(hit.blockPos.x, hit.blockPos.y, hit.blockPos.z);
      const found = findStrongholdByFrame(
        this.world.seed,
        hit.blockPos.x,
        hit.blockPos.y,
        hit.blockPos.z
      );
      const frameMap = this.getEndFrameMap();
      const existing = frameMap.get(fKey);
      const facing: EndFrameFacing =
        existing?.facing ??
        found?.slot.facing ??
        resolvePlayerFrameInwardFacing(
          hit.blockPos.x,
          hit.blockPos.y,
          hit.blockPos.z,
          (x, y, z) => this.world.getBlock(x, y, z),
          facingFromLookDirection(_lookDir.x, _lookDir.z)
        );

      const orientRingAndActivate = (
        centerX: number,
        centerY: number,
        centerZ: number,
        slots: Array<{ key: string; wx: number; wy: number; wz: number; facing: EndFrameFacing }>
      ) => {
        for (const s of slots) {
          this.setEndFrameMeta(s.key, { facing: s.facing, hasEye: true });
          if (this.mpActive) {
            this.mpHooks?.onEndFrameFill?.(s.wx, s.wy, s.wz, s.facing);
          }
        }
        this.endFrameSyncAccum = 1;
        this.activatePortalAt(centerX, centerY, centerZ);
      };

      if (existing?.hasEye) {
        const completed = getCompletedRingCenterIfAllEyesPresent(
          hit.blockPos.x,
          hit.blockPos.y,
          hit.blockPos.z,
          (x, y, z) => this.world.getBlock(x, y, z),
          frameMap
        );
        if (completed) {
          const alreadyLit =
            this.world.getBlock(completed.centerX, completed.centerY, completed.centerZ) ===
            BlockType.END_PORTAL;
          if (!alreadyLit) {
            orientRingAndActivate(
              completed.centerX,
              completed.centerY,
              completed.centerZ,
              completed.slots
            );
            this.placeCooldown = 0.24;
            this.swingProgress = 1;
            this.emitHud();
            return;
          }
        }
        this.placeCooldown = 0.2;
        this.showToast('This Void Portal Frame already holds an Eye of Ender');
        return;
      }
      if (slot?.item === 'eye_of_ender' && slot.count > 0) {
        this.setEndFrameMeta(fKey, { facing, hasEye: true });
        if (shouldConsumeItem(this.gameMode)) {
          slot.count -= 1;
          if (slot.count <= 0) this.inventory[this.selectedHotbar] = emptySlot();
        }
        this.endFrameSyncAccum = 1; // force instant visual refresh
        const newMap = this.getEndFrameMap();
        const ringCheck = findValidPortalRingAtFrame(
          hit.blockPos.x,
          hit.blockPos.y,
          hit.blockPos.z,
          (x, y, z) => this.world.getBlock(x, y, z),
          newMap
        );
        const strongholdCheck = found
          ? validateStrongholdPortalReady(
              found.site,
              (x, y, z) => this.world.getBlock(x, y, z),
              newMap
            )
          : null;
        const completedAnyFacing =
          !ringCheck.ready && !strongholdCheck?.ready
            ? getCompletedRingCenterIfAllEyesPresent(
                hit.blockPos.x,
                hit.blockPos.y,
                hit.blockPos.z,
                (x, y, z) => this.world.getBlock(x, y, z),
                newMap
              )
            : null;
        const ready = ringCheck.ready || Boolean(strongholdCheck?.ready) || Boolean(completedAnyFacing);
        const targetCenter = ringCheck.ready
          ? { x: ringCheck.centerX, y: ringCheck.centerY, z: ringCheck.centerZ }
          : completedAnyFacing
            ? {
                x: completedAnyFacing.centerX,
                y: completedAnyFacing.centerY,
                z: completedAnyFacing.centerZ,
              }
            : found
              ? { x: found.site.centerX, y: found.site.centerY, z: found.site.centerZ }
              : null;
        const displayCount = Math.max(
          ringCheck.eyeCount,
          ringCheck.filledCount,
          strongholdCheck?.filledCount ?? 0,
          1
        );
        this.sound.playEndFrameFill(displayCount);
        this.spawnColorBurst(
          new THREE.Vector3(hit.blockPos.x + 0.5, hit.blockPos.y + 0.95, hit.blockPos.z + 0.5),
          '#2dd4bf',
          10,
          3.8
        );
        if (this.mpActive && !completedAnyFacing) {
          this.mpHooks?.onEndFrameFill?.(hit.blockPos.x, hit.blockPos.y, hit.blockPos.z, facing);
        }
        if (ready && targetCenter) {
          if (completedAnyFacing) {
            orientRingAndActivate(
              completedAnyFacing.centerX,
              completedAnyFacing.centerY,
              completedAnyFacing.centerZ,
              completedAnyFacing.slots
            );
          } else {
            this.activatePortalAt(targetCenter.x, targetCenter.y, targetCenter.z);
          }
        } else {
          this.showToast(`Inserted Eye of Ender (${displayCount}/12)`);
          if (!this.mpActive) this.saveNow(false);
        }
        this.placeCooldown = 0.24;
        this.swingProgress = 1;
        this.updateHeldVisual();
        this.emitHud();
        return;
      } else if (def?.blockType !== BlockType.END_PORTAL_FRAME || this.gameMode !== 'creative') {
        this.placeCooldown = 0.24;
        this.showToast('Insert an Eye of Ender into this frame');
        return;
      }
      // In Creative mode while holding another End Portal Frame, allow placing directly against it!
    }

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

    // 4. Place block on targeted face (End Portal Frame placement restricted strictly to Creative mode)
    if (!def.isBlock || def.blockType === undefined || !hit) return;
    if (def.blockType === BlockType.END_PORTAL_FRAME && this.gameMode !== 'creative') {
      this.showToast('Void Portal Frames can only be placed in Creative mode');
      return;
    }

    const target = this.getPlacementTarget(hit);
    if (!target) return;
    const { x: px, y: py, z: pz, replacedFlora } = target;
    const prevBlock = replacedFlora ? hit.blockType : BlockType.AIR;

    if (isBlockSolid(def.blockType) && this.doesBlockOverlapPlayer(px, py, pz)) return;

    if (this.world.setBlock(px, py, pz, def.blockType)) {
      const posKey = `${px},${py},${pz}`;
      if (def.blockType === BlockType.CHEST && !this.chests.has(posKey)) {
        this.chests.set(posKey, createEmptyChestSlots());
        this.playerPlacedChests.add(posKey);
      } else if (def.blockType === BlockType.FURNACE && !this.furnaces.has(posKey)) {
        this.furnaces.set(posKey, createEmptyFurnaceState());
      } else if (def.blockType === BlockType.END_PORTAL_FRAME) {
        // Snap newly placed End Portal Frames inward when building a 3x3 ring; otherwise face back toward player
        const facing = resolvePlayerFrameInwardFacing(
          px,
          py,
          pz,
          (x, y, z) => this.world.getBlock(x, y, z),
          facingFromLookDirection(_lookDir.x, _lookDir.z)
        );
        this.setEndFrameMeta(posKey, { facing, hasEye: false });
        this.endFrameSyncAccum = 1;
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
      this.mpHooks?.onBlockEdit?.(
        px,
        py,
        pz,
        def.blockType,
        'place',
        prevBlock,
        this.activeDimension
      );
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

    // Armor + Protection enchantment mitigate physical/mob hits; drowning, starvation, and void bypass armor
    const bypassArmor = cause === 'drowning' || cause === 'starvation' || cause === 'void';
    const defense = bypassArmor ? 0 : this.getArmorDefense();
    const baseRed = Math.min(0.75, defense * 0.032);
    const protRed = bypassArmor ? 0 : getProtectionReduction(this.equipment);
    const reduction = Math.min(0.82, baseRed + (1 - baseRed) * protRed);
    const finalDmg = Math.max(1, Math.round(rawAmount * (1 - reduction)));
    if (defense > 0 && cause === 'mob') {
      this.damageEquippedArmor();
      const hasShield =
        getItemDef(this.equipment.shield.item)?.armorSlot === 'shield' ||
        getItemDef(this.equipment.offhand.item)?.armorSlot === 'shield';
      if (hasShield) this.sound.playShieldBlock();
    }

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
    if (this.equipment.offhand.item === 'totem_undying') {
      this.equipment.offhand = emptySlot();
      this.updateHeldVisual();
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

    // Night Vision brightness boost + gentle underwater / cave exposure adaptation
    const preset = GRAPHICS_PRESETS[this.resolvedQuality];
    const uwDim = this.env.currentUnderwaterBlend * 0.11;
    const targetExposure = this.hasEffect('night_vision')
      ? 1.58
      : preset.exposureBase * (1 - uwDim);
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

    // Ensure all 4 corners around the player are generated before ground collision runs.
    // Skip synchronous generation during Creative flight (streamed smoothly by updateChunksAround).
    const isFlyingNow = this.gameMode === 'creative' && this.isFlying;
    if (!isFlyingNow && this.playerPos.y < CHUNK_HEIGHT) {
      this.world.ensureChunkLoadedAt(this.playerPos.x - 0.6, this.playerPos.z - 0.6);
      this.world.ensureChunkLoadedAt(this.playerPos.x + 0.6, this.playerPos.z - 0.6);
      this.world.ensureChunkLoadedAt(this.playerPos.x - 0.6, this.playerPos.z + 0.6);
      this.world.ensureChunkLoadedAt(this.playerPos.x + 0.6, this.playerPos.z + 0.6);
    }

    const wantsCrouch = this.isCrouching();
    const ceilingBlocksStand =
      !wantsCrouch && this.collidesAt(this.playerPos.x, this.playerPos.y, this.playerPos.z, 1.72);
    const crouching = wantsCrouch || ceilingBlocksStand;
    const pHeight = crouching ? 1.32 : 1.72;

    // Strictly local anti-stuck recovery: never teleports underground players to the surface
    if (this.collidesAt(this.playerPos.x, this.playerPos.y, this.playerPos.z, pHeight)) {
      this.tryLocalDepenetrate(pHeight);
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
          this.syncCameraToPlayer(0, dt);
          return;
        }
      }
    }

    // Sample Void 6-mode gravity anomaly region & smoothly slerp camera roll quaternion
    if (this.activeDimension === 'void') {
      this.voidGravityElapsed += dt;
      this.voidOuterWarnToastTimer = Math.max(0, this.voidOuterWarnToastTimer - dt);
      sampleGravityAt(
        this.activeDimension,
        this.playerPos.x,
        this.playerPos.y + pHeight * 0.5,
        this.playerPos.z,
        this.voidGravityElapsed,
        this.gravitySample
      );
      _gravUp.copy(this.gravitySample.dir).negate().normalize();
      if (_gravUp.dot(_worldUp) < -0.999) {
        _gravTargetQuat.setFromAxisAngle(_gravInvAxis, Math.PI);
      } else {
        _gravTargetQuat.setFromUnitVectors(_worldUp, _gravUp);
      }
      this.gravityUpQuat.slerp(_gravTargetQuat, 1 - Math.exp(-6.5 * dt));

      // Enforce outer mega-world exploration lock before Void Guardian is defeated
      const distOrigin = Math.hypot(this.playerPos.x, this.playerPos.z);
      if (!this.getVoidState().outerRegionsUnlocked && distOrigin > VOID_OUTER_LOCK_RADIUS) {
        const pull = VOID_OUTER_LOCK_RADIUS / distOrigin;
        this.playerPos.x *= pull;
        this.playerPos.z *= pull;
        this.voidOuterLockedWarn = true;
        if (this.voidOuterWarnToastTimer <= 0) {
          this.showToast('Outer Void regions are sealed until the Void Guardian falls.');
          this.voidOuterWarnToastTimer = 4.5;
        }
      } else {
        this.voidOuterLockedWarn = distOrigin > VOID_OUTER_LOCK_RADIUS - 18 && !this.getVoidState().outerRegionsUnlocked;
      }
    } else if (this.gravitySample.mode !== 'normal') {
      this.gravitySample.mode = 'normal';
      this.gravitySample.label = 'Normal Gravity';
      this.gravitySample.dir.set(0, -1, 0);
      this.gravitySample.strength = 1.0;
      this.gravitySample.unstableCountdown = undefined;
      this.gravityUpQuat.identity();
      this.voidOuterLockedWarn = false;
    }

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _moveVec.set(0, 0, 0).addScaledVector(_forward, inputForward).addScaledVector(_right, inputRight);
    if (_moveVec.lengthSq() > 1) _moveVec.normalize();

    // Non-vertical Void gravity anomaly physics (Inverted / Sideways / Unstable / Ancient)
    const flyingQuick = this.gameMode === 'creative' && this.isFlying;
    const isNonVerticalVoid =
      this.activeDimension === 'void' &&
      !flyingQuick &&
      (this.gravitySample.mode === 'inverted' ||
        this.gravitySample.mode === 'sideways' ||
        this.gravitySample.mode === 'unstable' ||
        this.gravitySample.mode === 'ancient');

    if (isNonVerticalVoid) {
      _gravUp.copy(this.gravitySample.dir).negate().normalize();
      _gravFwd.copy(_forward).applyQuaternion(this.gravityUpQuat);
      _gravFwd.addScaledVector(_gravUp, -_gravFwd.dot(_gravUp));
      if (_gravFwd.lengthSq() < 0.001) _gravFwd.set(0, 0, -1);
      else _gravFwd.normalize();
      _gravRight.crossVectors(_gravFwd, _gravUp).normalize();

      _moveVec
        .set(0, 0, 0)
        .addScaledVector(_gravFwd, inputForward)
        .addScaledVector(_gravRight, inputRight);
      if (_moveVec.lengthSq() > 1) _moveVec.normalize();

      const anomSpeed = (crouching ? 2.35 : sprinting ? 7.2 : 4.8) * speedMult;
      const vertVel = this.playerVel.dot(_gravUp);
      const horizVelX = this.playerVel.x - _gravUp.x * vertVel;
      const horizVelY = this.playerVel.y - _gravUp.y * vertVel;
      const horizVelZ = this.playerVel.z - _gravUp.z * vertVel;
      const accelAnom = this.onGround ? 14 : 5;
      let newVx = THREE.MathUtils.damp(horizVelX, _moveVec.x * anomSpeed, accelAnom, dt);
      let newVy = THREE.MathUtils.damp(horizVelY, _moveVec.y * anomSpeed, accelAnom, dt);
      let newVz = THREE.MathUtils.damp(horizVelZ, _moveVec.z * anomSpeed, accelAnom, dt);

      let nextVert = Math.max(-32, vertVel - 24.5 * this.gravitySample.strength * dt);
      if (jumpPressed && this.onGround) {
        nextVert = 8.4;
        this.onGround = false;
        this.sound.playJump();
      }
      this.playerVel.set(
        newVx + _gravUp.x * nextVert,
        newVy + _gravUp.y * nextVert,
        newVz + _gravUp.z * nextVert
      );

      // Symmetric centered half-extents oriented along dominant gravity axis
      const ax = Math.abs(_gravUp.x);
      const ay = Math.abs(_gravUp.y);
      const az = Math.abs(_gravUp.z);
      const hx = ax > 0.65 ? 0.62 : 0.28;
      const hy = ay > 0.65 ? 0.62 : 0.28;
      const hz = az > 0.65 ? 0.62 : 0.28;

      const cX = this.playerPos.x;
      const cY = this.playerPos.y + 0.9;
      const cZ = this.playerPos.z;
      _gravCenter.set(cX, cY, cZ);

      const wasGrounded = this.onGround;
      this.onGround = false;
      const maxMoveA = Math.max(
        Math.abs(this.playerVel.x * dt),
        Math.abs(this.playerVel.y * dt),
        Math.abs(this.playerVel.z * dt)
      );
      const stepsA = Math.max(1, Math.min(6, Math.ceil(maxMoveA / 0.22)));
      const sDt = dt / stepsA;

      for (let s = 0; s < stepsA; s++) {
        // X
        const nx = _gravCenter.x + this.playerVel.x * sDt;
        if (!this.collidesVoidCenterAt(nx, _gravCenter.y, _gravCenter.z, hx, hy, hz)) {
          const edgeOk =
            !crouching ||
            !wasGrounded ||
            this.collidesVoidCenterAt(
              nx + this.gravitySample.dir.x * 0.28,
              _gravCenter.y + this.gravitySample.dir.y * 0.28,
              _gravCenter.z + this.gravitySample.dir.z * 0.28,
              hx,
              hy,
              hz
            );
          if (edgeOk) _gravCenter.x = nx;
          else this.playerVel.x = 0;
        } else {
          if (this.playerVel.x * this.gravitySample.dir.x > 0.05) this.onGround = true;
          this.playerVel.x = 0;
        }
        // Y
        const ny = _gravCenter.y + this.playerVel.y * sDt;
        if (!this.collidesVoidCenterAt(_gravCenter.x, ny, _gravCenter.z, hx, hy, hz)) {
          const edgeOk =
            !crouching ||
            !wasGrounded ||
            this.collidesVoidCenterAt(
              _gravCenter.x + this.gravitySample.dir.x * 0.28,
              ny + this.gravitySample.dir.y * 0.28,
              _gravCenter.z + this.gravitySample.dir.z * 0.28,
              hx,
              hy,
              hz
            );
          if (edgeOk) _gravCenter.y = ny;
          else this.playerVel.y = 0;
        } else {
          if (this.playerVel.y * this.gravitySample.dir.y > 0.05) this.onGround = true;
          this.playerVel.y = 0;
        }
        // Z
        const nz = _gravCenter.z + this.playerVel.z * sDt;
        if (!this.collidesVoidCenterAt(_gravCenter.x, _gravCenter.y, nz, hx, hy, hz)) {
          const edgeOk =
            !crouching ||
            !wasGrounded ||
            this.collidesVoidCenterAt(
              _gravCenter.x + this.gravitySample.dir.x * 0.28,
              _gravCenter.y + this.gravitySample.dir.y * 0.28,
              nz + this.gravitySample.dir.z * 0.28,
              hx,
              hy,
              hz
            );
          if (edgeOk) _gravCenter.z = nz;
          else this.playerVel.z = 0;
        } else {
          if (this.playerVel.z * this.gravitySample.dir.z > 0.05) this.onGround = true;
          this.playerVel.z = 0;
        }
      }

      const curAlt = _gravCenter.dot(_gravUp);
      if (this.onGround && !wasGrounded) {
        const fDist = this.voidHighestLocalAlt - curAlt;
        if (fDist > 1.35) this.sound.playLand(Math.min(0.75, 0.28 + fDist * 0.08));
        if (this.gameMode === 'survival' && fDist > 4.6) {
          const rawFall = Math.floor((fDist - 3.8) * 1.4);
          const featherRed = getFeatherFallingReduction(this.equipment);
          this.damagePlayer(Math.max(1, Math.round(rawFall * (1 - featherRed))), 'fall');
        }
        this.voidHighestLocalAlt = curAlt;
      } else if (!this.onGround && curAlt > this.voidHighestLocalAlt) {
        this.voidHighestLocalAlt = curAlt;
      }

      this.playerPos.set(_gravCenter.x, _gravCenter.y - 0.9, _gravCenter.z);
      if (this.playerPos.y < VOID_FALL_HAZARD_Y) {
        if (this.gameMode === 'creative') {
          this.playerPos.copy(VOID_MAIN_SPAWN);
          this.playerVel.set(0, 0, 0);
          this.isFlying = true;
        } else {
          this.damagePlayer(999, 'void');
          return;
        }
      }
      const targetEye = crouching ? 1.24 : 1.62;
      this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 12, dt);
      this.syncCameraToPlayer(0, dt);
      return;
    }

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
    if (inWater && !this.wasInWater) {
      this.sound.playWaterSplash();
    }
    this.wasInWater = inWater;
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
    // Frame-rate independent exponential velocity damping (prevents lurching during frame-time variation)
    this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, _moveVec.x * moveSpeed, accel, dt);
    this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, _moveVec.z * moveSpeed, accel, dt);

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
      this.playerVel.y = THREE.MathUtils.damp(this.playerVel.y, targetVy, 12, dt);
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
      const gravMult = this.activeDimension === 'void' ? this.gravitySample.strength : 1.0;
      this.playerVel.y -= 24.5 * gravMult * dt;
      this.playerVel.y = Math.max(this.playerVel.y, gravMult < 0.7 ? -18 : -32);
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
          const supportTop = this.findSupportTopAt(
            this.playerPos.x,
            nextY,
            this.playerPos.z,
            pHeight,
            this.playerPos.y + 0.05
          );
          if (supportTop !== null) {
            this.playerPos.y = supportTop + 0.001;
          }
          this.onGround = true;
          this.waterExitBoostTimer = 0;
          if (flyingActive) {
            const activelyDescending =
              this.keys.has('ShiftLeft') ||
              this.keys.has('ShiftRight') ||
              this.keys.has('KeyC') ||
              this.keys.has('ControlLeft') ||
              this.keys.has('ControlRight') ||
              this.touchFlyDown ||
              this.touchCrouch;
            if (activelyDescending) {
              // Deliberate descent onto solid ground exits flight cleanly; skimming hills stays airborne
              this.isFlying = false;
              this.touchFlyDown = false;
            }
          } else if (!wasOnGround && !inWater && !this.isGliding) {
            const fallDist = this.highestYBeforeFall - this.playerPos.y;
            if (fallDist > 1.35) {
              this.sound.playLand(Math.min(0.75, 0.28 + fallDist * 0.08));
            }
            if (this.gameMode === 'survival' && fallDist > 4.2) {
              const rawFall = Math.floor((fallDist - 3.5) * 1.6);
              const featherRed = getFeatherFallingReduction(this.equipment);
              const fallDmg = Math.max(1, Math.round(rawFall * (1 - featherRed)));
              this.damagePlayer(fallDmg, 'fall');
            }
          }
          this.highestYBeforeFall = this.playerPos.y;
        } else if (this.playerVel.y > 0) {
          const ceilBlockY = this.findCeilingBottomAt(
            this.playerPos.x,
            nextY,
            this.playerPos.z,
            pHeight,
            this.playerPos.y + pHeight - 0.05
          );
          if (ceilBlockY !== null) {
            this.playerPos.y = Math.min(this.playerPos.y, ceilBlockY - pHeight - 0.002);
          }
          this.waterExitBoostTimer = 0;
        }
        this.playerVel.y = 0;
      }
    }

    // Only treat truly falling below bedrock (y < -1) as void — or abyss thresholds in Void / End
    const fallHazardY =
      this.activeDimension === 'void'
        ? VOID_FALL_HAZARD_Y
        : this.activeDimension === 'end'
          ? END_FALL_HAZARD_Y
          : -1;
    if (this.playerPos.y < fallHazardY) {
      if (this.gameMode === 'creative') {
        if (this.activeDimension === 'void') {
          this.playerPos.copy(VOID_MAIN_SPAWN);
        } else if (this.activeDimension === 'end') {
          this.playerPos.copy(END_ARRIVAL_SPAWN);
        } else {
          const surfaceY = this.world.getSurfaceY(
            Math.floor(this.playerPos.x),
            Math.floor(this.playerPos.z)
          );
          this.playerPos.y = Math.max(14, surfaceY + 4);
        }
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
    this.syncCameraToPlayer(bobY, dt);

    // Held swing & V2 bow draw / spear thrust / weapon pose animation
    if (this.swingProgress > 0) {
      this.swingProgress = Math.max(0, this.swingProgress - dt * 4.8);
    }
    if (this.spearLungeCooldown > 0) {
      this.spearLungeCooldown = Math.max(0, this.spearLungeCooldown - dt);
    }
    if (this.spearThrustAnim > 0) {
      this.spearThrustAnim = Math.max(0, this.spearThrustAnim - dt * 5.2);
    }
    if (this.spearCharging) {
      this.spearChargeProgress = Math.min(1, this.spearChargeProgress + dt / 0.55);
    }
    if (this.bowDrawing) {
      this.bowDrawProgress = Math.min(1, this.bowDrawProgress + dt / 0.75);
      // Animate live bowstring pullback & nocked arrow visibility
      const bowRoot = this.handItemContainer.children[0];
      const arrowMesh = bowRoot?.getObjectByName('bowArrow');
      const sUp = bowRoot?.getObjectByName('bowStringUpper');
      const sLo = bowRoot?.getObjectByName('bowStringLower');
      if (arrowMesh) {
        arrowMesh.visible = true;
        arrowMesh.position.z = -0.14 * this.bowDrawProgress;
      }
      if (sUp) {
        sUp.position.z = -0.145 - 0.1 * this.bowDrawProgress;
        sUp.rotation.x = 0.42 * this.bowDrawProgress;
      }
      if (sLo) {
        sLo.position.z = -0.145 - 0.1 * this.bowDrawProgress;
        sLo.rotation.x = -0.42 * this.bowDrawProgress;
      }
    }
    const swingSin = Math.sin(this.swingProgress * Math.PI);
    const thrustSin = Math.sin(this.spearThrustAnim * Math.PI);
    const drawBack = this.bowDrawing ? this.bowDrawProgress : 0;
    const spearPull = this.spearCharging ? this.spearChargeProgress : 0;
    this.handPivot.position.set(
      0.42 + bobX * 0.55 - swingSin * 0.14 - drawBack * 0.14 - thrustSin * 0.04,
      -0.36 + Math.abs(bobY) * 0.4 - swingSin * 0.09 + drawBack * 0.08 + spearPull * 0.09,
      -0.62 - swingSin * 0.15 + drawBack * 0.14 + spearPull * 0.22 - thrustSin * 0.34
    );
    this.handPivot.rotation.set(
      -swingSin * 0.72 + drawBack * 0.08 + spearPull * 0.24 - thrustSin * 0.18,
      swingSin * 0.28 + drawBack * 0.14,
      0
    );
    this.offhandPivot.position.set(-0.44 - bobX * 0.35, -0.38 + Math.abs(bobY) * 0.35, -0.62);

    // Physical Obsidian Portal detection runs for BOTH Survival AND Creative modes
    // (must sit above the Creative Mode survival-vitals early return!).
    if (this.portalCooldown > 0) {
      this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    }
    const portalHit = this.detectPortalOverlap();
    if (portalHit && this.portalCooldown <= 0 && !this.infernoTransitioning && !this.travelSession) {
      this.portalKind = portalHit.kind;
      this.portalHumTimer -= dt;
      if (this.portalHumTimer <= 0) {
        this.portalHumTimer = 1.05;
        if (portalHit.kind === 'void') {
          this.sound.playVoidPortalHum();
        } else {
          this.sound.playPortalHum();
        }
      }
      this.portalCharge = Math.min(1, this.portalCharge + dt / 0.35);
      if (this.portalCharge >= 1) {
        const targetDim: DimensionId =
          portalHit.kind === 'end'
            ? this.activeDimension === 'end'
              ? 'overworld'
              : 'end'
            : portalHit.kind === 'void'
              ? this.activeDimension === 'void'
                ? 'overworld'
                : 'void'
              : this.activeDimension === 'overworld'
                ? 'inferno'
                : 'overworld';
        this.startDimensionalTravel(targetDim, portalHit);
        return;
      }
    } else if (this.portalCharge > 0) {
      this.portalCharge = Math.max(0, this.portalCharge - dt * 1.8);
      if (this.portalCharge <= 0.01) {
        this.portalKind = null;
      }
    } else if (this.portalKind !== null) {
      this.portalKind = null;
    }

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

    // Underwater oxygen supply & drowning (Survival Mode — water only, not lava)
    const headBlock = this.world.getBlock(
      Math.floor(this.playerPos.x),
      Math.floor(this.playerPos.y + this.eyeHeight),
      Math.floor(this.playerPos.z)
    );
    const headUnderwater = headBlock === BlockType.WATER;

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

    // Campfire, lava, and magma contact burn hazards (Survival Mode)
    const footBlock = this.world.getBlock(
      Math.floor(this.playerPos.x),
      Math.floor(this.playerPos.y + 0.15),
      Math.floor(this.playerPos.z)
    );
    const bodyBlockHazard = this.world.getBlock(
      Math.floor(this.playerPos.x),
      Math.floor(this.playerPos.y + 0.85),
      Math.floor(this.playerPos.z)
    );
    const belowFootBlock = this.world.getBlock(
      Math.floor(this.playerPos.x),
      Math.floor(this.playerPos.y - 0.12),
      Math.floor(this.playerPos.z)
    );
    const inLava =
      footBlock === BlockType.LAVA ||
      bodyBlockHazard === BlockType.LAVA ||
      headBlock === BlockType.LAVA;
    const inRealWater =
      !inLava && (footBlock === BlockType.WATER || headUnderwater);
    if (inLava) {
      this.burnTimer = 4.2;
      if (!this.hasEffect('fire_resistance') && this.burnTickAccum >= 0.45) {
        this.burnTickAccum = 0;
        this.sound.playFireSizzle();
        this.damagePlayer(4, 'fire');
      }
    } else if (inRealWater) {
      this.burnTimer = 0;
      this.burnTickAccum = 0;
    } else if (footBlock === BlockType.CAMPFIRE || belowFootBlock === BlockType.CAMPFIRE) {
      this.burnTimer = 2.6;
    } else if (belowFootBlock === BlockType.MAGMA && !this.isCrouching()) {
      this.burnTimer = Math.max(this.burnTimer, 1.4);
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

    // Portal detection now runs above the Creative early return for both modes.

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

      const heldSlot = this.inventory[this.selectedHotbar];
      const heldDef = getItemDef(heldSlot && heldSlot.count > 0 ? heldSlot.item : null);
      if (heldDef?.isBlock && heldDef.blockType !== undefined) {
        const previewTarget = this.getPlacementTarget(hit);
        const canPlaceHere =
          previewTarget !== null &&
          !(isBlockSolid(heldDef.blockType) && this.doesBlockOverlapPlayer(previewTarget.x, previewTarget.y, previewTarget.z));
        if (canPlaceHere && previewTarget) {
          this.placementPreviewBox.visible = true;
          this.placementPreviewBox.position.set(
            previewTarget.x + 0.5,
            previewTarget.y + 0.5,
            previewTarget.z + 0.5
          );
        } else {
          this.placementPreviewBox.visible = false;
        }
      } else {
        this.placementPreviewBox.visible = false;
      }
    } else {
      this.highlightBox.visible = false;
      this.placementPreviewBox.visible = false;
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
        this.resetMiningState();
        if (this.creativeBreakCooldown <= 0) {
          const brokenType = hit.blockType;
          const posKey = `${hit.blockPos.x},${hit.blockPos.y},${hit.blockPos.z}`;
          if (brokenType === BlockType.CHEST) this.chests.delete(posKey);
          if (brokenType === BlockType.FURNACE) this.furnaces.delete(posKey);
          this.stations.delete(posKey);

          this.world.setBlock(hit.blockPos.x, hit.blockPos.y, hit.blockPos.z, BlockType.AIR);
          this.mpHooks?.onBlockEdit?.(
            hit.blockPos.x,
            hit.blockPos.y,
            hit.blockPos.z,
            BlockType.AIR,
            'break',
            brokenType,
            this.activeDimension
          );
          if (brokenType === BlockType.END_PORTAL_FRAME) {
            this.deleteEndFrameMeta(posKey);
            this.endFrameSyncAccum = 1;
          }
          this.breakPortalIfConnected(hit.blockPos.x, hit.blockPos.y, hit.blockPos.z, brokenType);
          if (brokenType === BlockType.END_PORTAL_FRAME) {
            this.deactivateBrokenEndPortal(hit.blockPos.x, hit.blockPos.y, hit.blockPos.z);
          }
          this.spawnBlockDebris(hit.blockPos, brokenType);
          this.sound.playBreak(def.soundGroup);
          this.swingProgress = 1;
          this.creativeBreakCooldown = 0.18;
          this.emitHud();
        }
        return;
      }

      // SURVIVAL MODE: Independent hardness, strict tool effectiveness, cached duration, 10-stage cracks
      const key = `${hit.blockPos.x},${hit.blockPos.y},${hit.blockPos.z}`;
      const heldSlot = this.inventory[this.selectedHotbar];
      const slotSig = getMiningSlotSignature(heldSlot);

      let calc: MiningCalculation;
      if (
        this.miningCache &&
        this.miningCache.key === key &&
        this.miningCache.slotIdx === this.selectedHotbar &&
        this.miningCache.slotSig === slotSig
      ) {
        calc = this.miningCache.calc;
      } else {
        // Switching target or active tool resets progress cleanly to stay strictly accurate
        this.miningTargetKey = key;
        this.miningProgress = 0;
        this.lastCrackStage = -1;
        const heldDef = getItemDef(heldSlot?.item ?? null);
        calc = calculateMiningStats(def, heldDef, heldSlot);
        this.miningCache = {
          key,
          slotIdx: this.selectedHotbar,
          slotSig,
          calc,
        };
      }

      this.miningCanHarvest = calc.canHarvest;
      this.miningProgress += dt / calc.breakDuration;

      if (this.swingProgress <= 0.05) this.swingProgress = 1;
      this.miningHitSoundTimer -= dt;
      if (this.miningHitSoundTimer <= 0) {
        this.miningHitSoundTimer = 0.22;
        this.sound.playHit(def.soundGroup);
      }

      const stage = getMiningCrackStage(this.miningProgress);
      if (stage !== this.lastCrackStage) {
        this.lastCrackStage = stage;
        this.crackMat.map = this.crackTextures[stage];
      }
      this.crackBox.position.set(hit.blockPos.x + 0.5, hit.blockPos.y + 0.5, hit.blockPos.z + 0.5);
      this.crackBox.visible = true;

      if (this.miningProgress >= 1) {
        const brokenType = hit.blockType;
        const posKey = `${hit.blockPos.x},${hit.blockPos.y},${hit.blockPos.z}`;

        // Spill chest, furnace, or station contents cleanly if workstation broken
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
        if (this.stations.has(posKey)) {
          this.spillStationContents(posKey, hit.blockPos);
          this.stations.delete(posKey);
        }

        this.world.setBlock(hit.blockPos.x, hit.blockPos.y, hit.blockPos.z, BlockType.AIR);
        this.mpHooks?.onBlockEdit?.(
          hit.blockPos.x,
          hit.blockPos.y,
          hit.blockPos.z,
          BlockType.AIR,
          'break',
          brokenType,
          this.activeDimension
        );
        if (brokenType === BlockType.DRAGON_EGG) {
          const es = this.getEndState(this.world.seed);
          es.dragonEggCollected = true;
          this.dimensionData.end.endState = es;
          this.showToast('Collected the Dragon Egg trophy!');
        }
        this.breakPortalIfConnected(hit.blockPos.x, hit.blockPos.y, hit.blockPos.z, brokenType);
        this.spawnBlockDebris(hit.blockPos, brokenType);
        this.sound.playBreak(def.soundGroup);
        this.hungerDrainAccum += 0.08;
        this.damageEquippedTool(this.selectedHotbar, 1);

        if (calc.canHarvest) {
          if (def.dropItem !== null) {
            const isOreBlock =
              brokenType === BlockType.COAL_ORE ||
              brokenType === BlockType.IRON_ORE ||
              brokenType === BlockType.COPPER_ORE ||
              brokenType === BlockType.GOLD_ORE ||
              brokenType === BlockType.REDSTONE_ORE ||
              brokenType === BlockType.LAPIS_ORE ||
              brokenType === BlockType.DIAMOND_ORE ||
              brokenType === BlockType.EMERALD_ORE ||
              brokenType === BlockType.CRYSTAL_ORE;
            const addonBonus =
              isOreBlock &&
              this.activeAddonBonusOreChance > 0 &&
              Math.random() < this.activeAddonBonusOreChance
                ? 1
                : 0;
            const bonus =
              (isOreBlock ? getFortuneBonusDrops(this.inventory[this.selectedHotbar]) : 0) +
              addonBonus;
            this.spawnDroppedItem(
              createItemSlot(def.dropItem, (def.dropCount ?? 1) + bonus),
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
          const toolLabel =
            def.preferredTool === 'pickaxe'
              ? 'Pickaxe'
              : def.preferredTool === 'axe'
                ? 'Axe'
                : def.preferredTool === 'shovel'
                  ? 'Shovel'
                  : def.preferredTool === 'hoe'
                    ? 'Hoe'
                    : 'Tool';
          const tierLabel = calc.requiredTier > 0 ? `${tierNames[calc.requiredTier] ?? 'Stronger'} ` : '';
          this.showToast(`Needs ${tierLabel}${toolLabel} to harvest`);
        }

        this.resetMiningState();
        this.updateHeldVisual();
        this.emitHud();
      }
    } else {
      this.resetMiningState();
    }
  }

  private resetMiningState() {
    this.miningProgress = 0;
    this.miningTargetKey = null;
    this.miningCanHarvest = true;
    this.lastCrackStage = -1;
    this.miningCache = null;
    this.miningHitSoundTimer = 0;
    this.crackBox.visible = false;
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
      crafting_table: 'Use 3×3 Crafting Table',
      furnace: 'Open Furnace',
      blast_furnace: 'Open Blast Furnace',
      smoker: 'Open Smoker',
      campfire: 'Cook on Campfire',
      stonecutter: 'Open Stonecutter',
      smithing_table: 'Open Smithing Table',
      crafter: 'Open Crafter',
      anvil: 'Open Anvil',
      grindstone: 'Open Grindstone',
      enchanting_table: 'Open Enchanting Table',
      loom: 'Open Loom',
      brewing_stand: 'Open Brewing Stand',
      cartography_table: 'Open Cartography Table',
      composter: 'Use Composter',
      cauldron: 'Use Cauldron',
      chest: 'Open Storage Chest',
      bed: 'Rest & Set Spawn',
      respawn_anchor: 'Bind Respawn Anchor',
    };

    const activeChestArr = this.activeChestPos ? this.chests.get(this.activeChestPos) ?? null : null;
    const activeFurn = this.activeFurnacePos ? this.furnaces.get(this.activeFurnacePos) ?? null : null;
    const activeSt = this.activeStationPos ? this.stations.get(this.activeStationPos) ?? null : null;
    const bookshelfCount =
      this.activeStationType === 'enchanting_table' && this.activeStationPos
        ? this.countNearbyBookshelves(this.activeStationPos)
        : 0;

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
      inventory: this.inventory.map((s) => cloneSlotData(s)),
      equipment: {
        helmet: cloneSlotData(this.equipment.helmet),
        chestplate: cloneSlotData(this.equipment.chestplate),
        leggings: cloneSlotData(this.equipment.leggings),
        boots: cloneSlotData(this.equipment.boots),
        shield: cloneSlotData(this.equipment.shield),
        offhand: cloneSlotData(this.equipment.offhand),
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
      miningCanHarvest: this.miningCanHarvest,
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
      activeChestSlots: activeChestArr ? activeChestArr.map((s) => cloneSlotData(s)) : null,
      activeFurnacePos: this.activeFurnacePos,
      activeFurnace: activeFurn
        ? {
            ...activeFurn,
            input: cloneSlotData(activeFurn.input),
            fuel: cloneSlotData(activeFurn.fuel),
            output: cloneSlotData(activeFurn.output),
          }
        : null,
      activeStationPos: this.activeStationPos,
      activeStationType: this.activeStationType,
      activeStation: activeSt ? (JSON.parse(JSON.stringify(activeSt)) as StationState) : null,
      activeBookshelfCount: bookshelfCount,
      fps: this.currentFps,
      resolvedQuality: this.resolvedQuality,
      graphicsSummary: this.graphicsSummary,
      loadedChunks: this.world.getChunkCount(),
      dimension: this.activeDimension,
      portalProgress: THREE.MathUtils.clamp(this.portalCharge, 0, 1),
      portalKind: this.portalCharge > 0.01 ? this.portalKind : null,
      cinematicActive: Boolean(this.travelSession),
      cinematicCanSkip: Boolean(
        this.travelSession && hasCompletedDimensionalTravel() && this.travelSession.chunksReady
      ),
      cinematicDest: this.travelSession?.toDim ?? null,
      cinematicProgress: this.travelSession?.progress ?? 0,
      gravityMode: this.activeDimension === 'void' ? this.gravitySample.mode : undefined,
      gravityLabel: this.activeDimension === 'void' ? this.gravitySample.label : undefined,
      unstableCountdown:
        this.activeDimension === 'void' ? this.gravitySample.unstableCountdown : undefined,
      voidOuterLockedWarn: this.activeDimension === 'void' ? this.voidOuterLockedWarn : false,
      endBoss: this.activeDimension === 'end' ? this.endBoss?.getSnapshot() ?? null : null,
      weaponCharge: this.bowDrawing ? THREE.MathUtils.clamp(this.bowDrawProgress, 0, 1) : 0,
      crossbowLoaded: this.crossbowLoaded,
      weaponActionKind:
        this.inventory[this.selectedHotbar]?.item === 'hunter_bow'
          ? 'bow'
          : this.inventory[this.selectedHotbar]?.item === 'crossbow'
            ? 'crossbow'
            : this.inventory[this.selectedHotbar]?.item === 'trident'
              ? 'trident'
              : this.inventory[this.selectedHotbar]?.item === 'mace'
                ? 'mace'
                : null,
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
      this.screen === 'station' ||
      this.screen === 'inventory';
    const isMenu = this.screen === 'menu' || this.screen === 'exited';

    // Keep furnaces & timed stations ticking while playing OR while inside any workstation UI
    if (isPlaying || isWorkstationOpen) {
      this.updateFurnaces(dt);
    }

    if (isPlaying && this.settings.graphicsMode === 'auto' && !this.isSoftwareGl) {
      const nextAuto = this.graphicsGovernor.tick(dt, this.currentFps, true);
      if (nextAuto && nextAuto !== this.resolvedQuality) {
        this.applyResolvedGraphicsTier(nextAuto);
        this.showToast(`Auto Graphics → ${GRAPHICS_PRESETS[nextAuto].label}`);
      }
    }

    this.elapsedWaterTime += dt;
    this.world.updateWater(
      this.elapsedWaterTime,
      this.env.currentDayFactor,
      this.env.isRaining,
      this.env.currentSunColor,
      this.env.currentSkyColor,
      this.env.currentSunDir,
      this.env.currentUnderwaterBlend,
      this.env.currentSkyExposure
    );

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
        this.env.update(dt, this.playerPos, this.world.getTorchPositions(), false, 1, 0, false);
        this.world.updateChunksAround(this.playerPos, Math.min(3, this.getRenderDistance()), 1);
      }
    } else if (isPlaying && this.travelSession) {
      const session = this.travelSession;
      try {
        session.elapsed += dt;

        const sessionRoute = classifyDimensionTrip(session.fromDim, session.toDim);
        const isVoidTravel = isVoidDomainRoute(sessionRoute);
        const voidDir: 'enter' | 'exit' =
          sessionRoute === 'boss_void_enter' || sessionRoute === 'rift_void_enter' ? 'enter' : 'exit';

        // Staged non-blocking destination chunk generation during Act I–III
        if (!session.chunksReady) {
          const step = this.world.stepPregenerateAround(
            new THREE.Vector3(session.destScaled.x, 48, session.destScaled.z),
            Math.min(2, this.getRenderDistance()),
            this.isSoftwareGl ? 1 : 2
          );
          if (step.done) {
            const result =
              sessionRoute === 'boss_void_enter'
                ? {
                    portal: {
                      id: 'end:spawn',
                      dim: 'end' as DimensionId,
                      x: Math.floor(END_ARRIVAL_SPAWN.x),
                      y: Math.floor(END_ARRIVAL_SPAWN.y),
                      z: Math.floor(END_ARRIVAL_SPAWN.z),
                      axis: 'x' as const,
                    },
                    spawnPos: { x: END_ARRIVAL_SPAWN.x, y: END_ARRIVAL_SPAWN.y, z: END_ARRIVAL_SPAWN.z },
                    created: false,
                  }
                : sessionRoute === 'boss_void_exit'
                  ? this.resolveBossArenaExitResult()
                  : isRiftVoidRoute(sessionRoute)
                    ? findOrCreateVoidReturnPortal(
                        this.world,
                        session.toDim === 'void' ? 'void' : 'overworld',
                        session.destScaled.x,
                        session.destScaled.z,
                        session.fromAnchor.axis,
                        this.voidPortals,
                        {
                          dim: session.fromDim,
                          x: session.fromAnchor.x,
                          y: session.fromAnchor.y,
                          z: session.fromAnchor.z,
                        }
                      )
                    : findOrCreateReturnPortal(
                        this.world,
                        session.toDim,
                        session.destScaled.x,
                        session.destScaled.z,
                        session.fromAnchor.axis,
                        this.portals,
                        {
                          dim: session.fromDim,
                          x: session.fromAnchor.x,
                          y: session.fromAnchor.y,
                          z: session.fromAnchor.z,
                        }
                      );
            session.portalResult = result;
            this.playerPos.set(result.spawnPos.x, result.spawnPos.y, result.spawnPos.z);
            this.world.group.visible = true;
            this.world.pregenerateAround(this.playerPos, Math.min(2, this.getRenderDistance()));
            this.world.setMaterialisationWave(1, 0, 0, false);
            this.env.setDimension(session.toDim);
            this.env.update(
              0,
              this.playerPos,
              this.world.getTorchPositions(),
              this.gameMode === 'survival'
            );
            session.chunksReady = true;
            this.emitHud();
          }
        }

        const state = session.scene.update(session.elapsed, dt, !session.chunksReady);
        session.progress = state.progress;
        session.lastFrameState = state;
        session.flightAudio.update(state.speed01, state.progress);

        if (state.symbolPulseIndex > session.lastSymbolMilestone) {
          session.lastSymbolMilestone = state.symbolPulseIndex;
          if (isVoidTravel && state.symbolPulseIndex === 2) {
            this.sound.playVoidHorizonBoom(voidDir);
          } else {
            this.sound.playCinematicSymbolChime(isVoidTravel ? 'void' : session.toDim);
          }
        }
        if (
          !isVoidTravel &&
          session.toDim === 'end' &&
          (state.thunderStrikeIndex ?? 0) > session.lastThunderStrike
        ) {
          session.lastThunderStrike = state.thunderStrikeIndex ?? 0;
          const strikeIntensity =
            state.progress >= 0.86 ? 1.2 : 0.78 + state.speed01 * 0.25;
          this.sound.playCosmicThunderStrike(strikeIntensity);
        }
        if (state.enteredMaterialise && !session.enteredMaterialise) {
          session.enteredMaterialise = true;
          if (isVoidTravel) {
            this.sound.playVoidDomainReveal(voidDir);
          } else {
            this.sound.playCinematicMaterialise(session.toDim);
          }
        }

        if (state.worldVisible && session.chunksReady && session.portalResult) {
          const sp = session.portalResult.spawnPos;
          const revealP = Math.max(0.08, state.worldReveal01);
          this.world.setMaterialisationWave(revealP, sp.x, sp.z, true);
          this.env.update(
            dt,
            this.playerPos,
            this.world.getTorchPositions(),
            this.gameMode === 'survival'
          );
          const ease = 1 - Math.pow(1 - state.worldReveal01, 2.2);
          const backX = Math.sin(this.yaw);
          const backZ = Math.cos(this.yaw);
          if (isVoidTravel) {
            // Straight-axis horizontal glide emerging directly out of the black-hole gateway center
            const approachDist = THREE.MathUtils.lerp(7.2, 0.0, ease);
            this.travelApproachCamPos.set(
              sp.x + backX * approachDist,
              sp.y + this.eyeHeight,
              sp.z + backZ * approachDist
            );
            this.travelApproachCamLook.set(
              sp.x - backX * 8,
              sp.y + this.eyeHeight - 0.12,
              sp.z - backZ * 8
            );
            this.camera.fov = THREE.MathUtils.lerp(74, this.settings.fov, ease);
          } else {
            // Smooth aerial descent approaching the real safe arrival platform & portal
            const approachDist = THREE.MathUtils.lerp(24, 1.2, ease);
            const approachY = THREE.MathUtils.lerp(sp.y + 18, sp.y + this.eyeHeight, ease);
            this.travelApproachCamPos.set(
              sp.x + backX * approachDist,
              approachY,
              sp.z + backZ * approachDist
            );
            this.travelApproachCamLook.set(
              sp.x - backX * 4,
              sp.y + THREE.MathUtils.lerp(2.2, this.eyeHeight - 0.15, ease),
              sp.z - backZ * 4
            );
            this.camera.fov = THREE.MathUtils.lerp(76, this.settings.fov, ease);
          }
          this.camera.position.copy(this.travelApproachCamPos);
          this.camera.lookAt(this.travelApproachCamLook);
          this.camera.updateProjectionMatrix();
        }

        if (
          (state.progress >= 1 && session.chunksReady) ||
          session.elapsed >= session.scene.duration + 4.5
        ) {
          this.finishDimensionalTravel();
        }
      } catch {
        this.finishDimensionalTravel();
      }
    } else if (isPlaying) {
      this.updateEffects(dt);
      this.updatePlayer(dt);
      this.updateMiningAndRaycast(dt);
      this.updateDebris(dt);
      this.updateDroppedItems(dt);
      this.updateProjectilesAndRings(dt);
      this.world.updateChunksAround(
        this.playerPos,
        this.getRenderDistance(),
        this.isSoftwareGl || this.isAndroid ? 1 : 2,
        this.playerVel,
        this.isAndroid ? 4.5 : undefined
      );

      // Throttled sky-exposure probe (~10 Hz) for smooth cave & indoor lighting
      this.skyProbeTimer -= dt;
      if (this.skyProbeTimer <= 0) {
        this.skyProbeTimer = 0.1;
        this.skyExposureTarget = this.world.sampleSkyExposure(
          this.camera.position.x,
          this.camera.position.y,
          this.camera.position.z
        );
      }
      const headBlockNow = this.world.getBlock(
        Math.floor(this.camera.position.x),
        Math.floor(this.camera.position.y),
        Math.floor(this.camera.position.z)
      );
      const underwaterTarget = headBlockNow === BlockType.WATER ? 1 : 0;
      const currentBiome = this.world.getBiomeAt(
        Math.floor(this.playerPos.x),
        Math.floor(this.playerPos.z)
      );

      const heldItem =
        this.inventory[this.selectedHotbar]?.count > 0
          ? this.inventory[this.selectedHotbar].item
          : null;
      const offhandItem =
        this.equipment.offhand?.count > 0 ? this.equipment.offhand.item : null;
      const heldLightActive =
        isLightSourceItem(heldItem) || isLightSourceItem(offhandItem);

      this.env.update(
        dt,
        this.playerPos,
        this.world.getTorchPositions(),
        this.gameMode === 'survival',
        this.skyExposureTarget,
        underwaterTarget,
        heldLightActive,
        currentBiome
      );
      const eq = this.equipment;
      const playerWearsGold = [eq.helmet, eq.chestplate, eq.leggings, eq.boots].some(
        (s) => typeof s?.item === 'string' && s.item.includes('gold')
      );
      const lookDir = this.camera.getWorldDirection(_lookDir);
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
            } else if (effect === 'fire' && this.gameMode === 'survival') {
              this.burnTimer = Math.max(this.burnTimer, 3.2);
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
        this.gameMode,
        playerWearsGold,
        lookDir
      );

      // Update Ender Dragon boss, End Crystals, healing beam & flying Eyes of Ender
      if (this.activeDimension === 'end' && this.endBoss) {
        this.endBoss.update(dt, this.playerPos, this.endBossAuthority);
        if (this.mpActive && this.endBossAuthority && !this.endBoss.defeated) {
          this.endBossMpSyncAccum += dt;
          if (this.endBossMpSyncAccum >= 0.2) {
            this.endBossMpSyncAccum = 0;
            const p = this.endBoss.getDragonPosition();
            this.mpHooks?.onEndDragonHit?.(
              this.endBoss.hp,
              this.endBoss.phase,
              { x: p.x, y: p.y, z: p.z },
              0
            );
          }
        }
      }
      if (this.eyeOfEnder) {
        this.eyeOfEnder.update(
          dt,
          this.camera.quaternion,
          (pos, color, count, speed) => this.spawnColorBurst(pos, color, count, speed),
          () => {
            this.sound.playEyeShatter();
            this.showToast('The Eye of Ender shattered!');
          }
        );
        const pickedEyes = this.eyeOfEnder.collectDroppedNear(this.playerPos, 2.8);
        if (pickedEyes > 0) {
          this.returnSlotToPlayer(createItemSlot('eye_of_ender', pickedEyes));
          this.sound.playCraft();
          this.showToast(`Recovered Eye of Ender (×${pickedEyes})`);
          this.emitHud();
        }
      }
      if (this.endFrameVisuals) {
        this.endFrameSyncAccum += dt;
        if (this.endFrameSyncAccum >= 0.45) {
          this.endFrameSyncAccum = 0;
          this.endFrameVisuals.sync(
            true,
            this.getEndFrameMap(),
            (x, y, z) => this.world.getBlock(x, y, z)
          );
        }
      }
      if (this.portalVisuals) {
        this.portalVisualSyncAccum += dt;
        if (this.portalVisualSyncAccum >= 0.6) {
          this.portalVisualSyncAccum = 0;
          this.syncActivePortalVisuals();
        }
        this.portalVisuals.update(
          dt,
          this.camera.position,
          this.portalKind === 'inferno' || this.portalKind === 'void' ? this.portalKind : null,
          this.portalCharge
        );
      }

      const px = Math.floor(this.camera.position.x);
      const py = Math.floor(this.camera.position.y);
      const pz = Math.floor(this.camera.position.z);
      const headBlock = headBlockNow;
      const skyExposure = this.env.currentSkyExposure;
      this.ambientProbeTimer -= dt;
      if (this.ambientProbeTimer <= 0) {
        this.ambientProbeTimer = 0.25;
        const terrainH = this.world.getTerrainHeight(px, pz);
        this.cachedAmbientUnderground = skyExposure < 0.35 || py <= terrainH - 7;
        let waterHits = 0;
        if (this.world.getBlock(px + 3, py - 1, pz) === BlockType.WATER) waterHits++;
        if (this.world.getBlock(px - 3, py - 1, pz) === BlockType.WATER) waterHits++;
        if (this.world.getBlock(px, py - 1, pz + 3) === BlockType.WATER) waterHits++;
        if (this.world.getBlock(px, py - 1, pz - 3) === BlockType.WATER) waterHits++;
        if (this.world.getBlock(px + 5, py - 1, pz) === BlockType.WATER) waterHits++;
        if (this.world.getBlock(px - 5, py - 1, pz) === BlockType.WATER) waterHits++;
        this.cachedAmbientNearWater = waterHits > 0;
        const hasWaterfall =
          this.cachedAmbientNearWater &&
          ((this.world.getBlock(px + 3, py + 2, pz) === BlockType.WATER &&
            this.world.getBlock(px + 3, py + 1, pz) === BlockType.WATER) ||
            (this.world.getBlock(px - 3, py + 2, pz) === BlockType.WATER &&
              this.world.getBlock(px - 3, py + 1, pz) === BlockType.WATER) ||
            (this.world.getBlock(px, py + 2, pz + 3) === BlockType.WATER &&
              this.world.getBlock(px, py + 1, pz + 3) === BlockType.WATER) ||
            (this.world.getBlock(px, py + 2, pz - 3) === BlockType.WATER &&
              this.world.getBlock(px, py + 1, pz - 3) === BlockType.WATER));
        this.cachedAmbientWaterKind = hasWaterfall
          ? 'waterfall'
          : waterHits >= 4
            ? 'ocean'
            : this.cachedAmbientNearWater
              ? 'river'
              : 'none';
      }
      this.sound.updateAmbient(this.env.isRaining, headBlock === BlockType.WATER, true, {
        isNight: this.env.isNight(),
        timeOfDay: this.env.timeOfDay,
        isUnderground: this.cachedAmbientUnderground,
        nearWater: this.cachedAmbientNearWater,
        waterKind: this.cachedAmbientWaterKind,
        biome: currentBiome,
        skyExposure,
      });

      this.autoSaveAccum += dt;
      if (this.autoSaveAccum >= 15) {
        this.autoSaveAccum = 0;
        if (!this.mpActive) {
          this.saveNow(false);
        }
      }

      // Animate local 3D model (visible in 3rd-person) and emit throttled multiplayer state
      if (this.mpWaveTimer > 0) this.mpWaveTimer = Math.max(0, this.mpWaveTimer - dt);
      if (this.mpHurtTimer > 0) this.mpHurtTimer = Math.max(0, this.mpHurtTimer - dt);
      const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      const isSwim = headBlock === BlockType.WATER;
      const localAnim = this.computeLocalAnimState(horizSpeed, isSwim);
      this.localPlayerModel?.updateAnimation(dt, localAnim, Math.max(0.7, horizSpeed / 4.2));
      this.updateRemotePlayers(dt);

      if (this.mpActive && this.mpHooks?.onMove) {
        const heldSlot = this.inventory[this.selectedHotbar];
        this.mpHooks.onMove({
          x: this.playerPos.x,
          y: this.playerPos.y,
          z: this.playerPos.z,
          yaw: this.yaw,
          pitch: this.pitch,
          vx: this.playerVel.x,
          vy: this.playerVel.y,
          vz: this.playerVel.z,
          anim: localAnim,
          sneaking: this.isCrouching(),
          sprinting: this.isSprinting(),
          swimming: isSwim,
          heldItem: heldSlot?.item !== null && heldSlot?.item !== undefined ? String(heldSlot.item) : '',
          offhandItem: this.equipment.offhand.item !== null ? String(this.equipment.offhand.item) : '',
          dimension: this.activeDimension,
        });
      }
    } else {
      this.sound.updateAmbient(false, false, false, {
        isNight: false,
        timeOfDay: 0.5,
        isUnderground: false,
        nearWater: false,
      });
    }

    if (isMenu && this.menuShowcase) {
      this.menuShowcase.render(this.renderer);
      if (!this.menuReadyNotified) {
        this.menuReadyNotified = true;
        this.callbacks.onMenuSceneReady?.();
      }
    } else if (this.travelSession) {
      const session = this.travelSession;
      const st = session.lastFrameState;
      if (st?.worldVisible && session.chunksReady && session.portalResult) {
        // Dual-pass: Render the ACTUAL live destination VoxelWorld assembling radially,
        // then clearDepth() and layer the flying hero & glowing Reality Fracture on top!
        this.renderer.autoClear = false;
        this.renderer.clear(true, true, true);
        this.renderer.render(this.scene, this.camera);
        this.renderer.clearDepth();
        session.scene.setWorldBehindVisible(true, st.worldReveal01);
        this.renderer.render(session.scene.scene, session.scene.camera);
        this.renderer.autoClear = true;
      } else {
        this.renderer.autoClear = true;
        session.scene.setWorldBehindVisible(false, 0);
        this.renderer.render(session.scene.scene, session.scene.camera);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitAccum += rawDt;
    const hudInterval = this.miningProgress > 0 ? 0.05 : 0.085;
    if (this.hudEmitAccum >= hudInterval) {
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
    this.travelSession?.scene.resize(w / h);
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

    if (this.travelSession) {
      if (
        (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') &&
        hasCompletedDimensionalTravel() &&
        this.travelSession.chunksReady
      ) {
        this.skipDimensionalTravel();
      }
      return;
    }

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
        this.screen === 'chest' ||
        this.screen === 'station'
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
        this.screen === 'chest' ||
        this.screen === 'station'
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
      const heldSlot = this.inventory[this.selectedHotbar];
      const heldDef = getItemDef(heldSlot?.item ?? null);
      if (heldSlot?.item === 'hunter_bow') {
        this.bowDrawing = true;
        this.bowDrawProgress = 0;
        this.sound.playBowDraw();
      } else if (heldDef?.toolCategory === 'spear' && this.spearLungeCooldown <= 0) {
        this.camera.getWorldDirection(_lookDir);
        const hitBlock = this.world.raycastVoxel(this.camera.position, _lookDir, 5.5);
        const targetIsInteractive =
          hitBlock && !this.isCrouching() && Boolean(BLOCK_DEFS[hitBlock.blockType]?.interactive);
        if (targetIsInteractive) {
          this.performRightClickAction();
        } else {
          this.spearCharging = true;
          this.spearChargeProgress = 0;
        }
      } else {
        this.performRightClickAction();
      }
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseMineDown = false;
      this.isDraggingLook = false;
      this.dragMoved = false;
    } else if (e.button === 2 && this.bowDrawing) {
      const charge = Math.max(0.25, this.bowDrawProgress);
      this.bowDrawing = false;
      this.bowDrawProgress = 0;
      const heldSlot = this.inventory[this.selectedHotbar];
      if (heldSlot?.item === 'hunter_bow') {
        this.fireBowShot(heldSlot, charge);
        this.updateHeldVisual();
        this.emitHud();
      }
    } else if (e.button === 2 && this.spearCharging) {
      const charge = this.spearChargeProgress;
      this.spearCharging = false;
      this.spearChargeProgress = 0;
      this.executeSpearLunge(charge);
      this.updateHeldVisual();
      this.emitHud();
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

  private onEmergencySave = () => {
    if (this.currentWorldId && this.screen !== 'menu' && this.screen !== 'exited') {
      this.saveNow(false);
    }
  };

  private onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      this.onEmergencySave();
    }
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
    window.addEventListener('pagehide', this.onEmergencySave);
    window.addEventListener('beforeunload', this.onEmergencySave);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: true });
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  public dispose() {
    this.onEmergencySave();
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
    window.removeEventListener('pagehide', this.onEmergencySave);
    window.removeEventListener('beforeunload', this.onEmergencySave);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.clearDrops();
    this.clearRemotePlayers();
    this.localPlayerModel?.dispose();
    this.localPlayerModel = null;
    this.sharedDropGeo.dispose();
    this.shockwaveGeo.dispose();
    this.world?.dispose();
    this.creatures?.dispose();
    this.endBoss?.dispose();
    this.endBoss = null;
    this.eyeOfEnder?.dispose();
    this.eyeOfEnder = null;
    this.endFrameVisuals?.dispose();
    this.endFrameVisuals = null;
    this.portalVisuals?.dispose();
    this.portalVisuals = null;
    this.env?.dispose();
    if (this.travelSession) {
      try {
        this.travelSession.flightAudio.stop();
      } catch {
        // Ignore
      }
      this.travelSession.scene.dispose();
      this.travelSession = null;
      this.renderer.autoClear = true;
    }
    this.menuShowcase?.dispose();
    this.menuShowcase = null;
    this.sound.dispose();

    setItemModelAtlasTexture(null);
    this.atlasTexture.dispose();
    this.waterTexture.dispose();
    this.crackTextures.forEach((t) => t.dispose());
    this.envMapTex?.dispose();

    this.highlightBox.geometry.dispose();
    (this.highlightBox.material as THREE.Material).dispose();
    this.placementPreviewBox.geometry.dispose();
    (this.placementPreviewBox.material as THREE.Material).dispose();
    this.crackBox.geometry.dispose();
    this.crackMat.dispose();
    this.debrisMesh.geometry.dispose();
    (this.debrisMesh.material as THREE.Material).dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ==========================================================
  // UNIFIED CRAFTING & UTILITY STATIONS (ALL 16 STATIONS)
  // ==========================================================

  private ensureStationAt(posKey: string, type: StationType): StationState | null {
    const existing = this.stations.get(posKey);
    if (existing && existing.type === type) return existing;
    const hash = posKey.split(',').reduce((acc, n) => acc * 31 + (Number(n) | 0), 17);
    const created = createDefaultStationState(type, Math.abs(hash) + 1);
    if (created) this.stations.set(posKey, created);
    return created;
  }

  private spillStationContents(posKey: string, blockPos: THREE.Vector3) {
    const st = this.stations.get(posKey);
    if (!st) return;
    const dropPos = blockPos.clone().add(new THREE.Vector3(0.5, 0.6, 0.5));
    const spill = (s: InventorySlot | undefined) => {
      if (s && s.item && s.count > 0) {
        this.spawnDroppedItem(cloneSlotData(s), dropPos, 0.3);
      }
    };
    switch (st.type) {
      case 'furnace':
      case 'blast_furnace':
      case 'smoker':
        spill(st.furnace.input);
        spill(st.furnace.fuel);
        spill(st.furnace.output);
        break;
      case 'campfire':
        for (const c of st.slots) spill(c.slot);
        break;
      case 'crafter':
        for (const g of st.crafter.grid) spill(g);
        spill(st.crafter.output);
        break;
      case 'anvil':
        spill(st.left);
        spill(st.right);
        break;
      case 'grindstone':
        spill(st.top);
        spill(st.bottom);
        break;
      case 'enchanting_table':
        spill(st.item);
        spill(st.lapis);
        break;
      case 'loom':
        spill(st.banner);
        spill(st.dye);
        break;
      case 'brewing_stand':
        spill(st.brewing.ingredient);
        spill(st.brewing.fuel);
        for (const b of st.brewing.bottles) spill(b);
        break;
      case 'cartography_table':
        spill(st.mapSlot);
        spill(st.extraSlot);
        break;
      case 'composter':
        if (st.hasBoneMeal) spill(createItemSlot('bone_meal', 1));
        break;
      default:
        break;
    }
  }

  public countNearbyBookshelves(posKey: string): number {
    const parts = posKey.split(',').map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return 0;
    const [bx, by, bz] = parts;
    let count = 0;
    for (let dy = 0; dy <= 1; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          if (Math.abs(dx) < 2 && Math.abs(dz) < 2) continue;
          if (this.world.getBlock(bx + dx, by + dy, bz + dz) === BlockType.BOOKSHELF) {
            count++;
          }
        }
      }
    }
    return Math.min(15, count);
  }

  /** Samples real live terrain biomes and elevations from the active world seed for Cartography maps. */
  public sampleMapPixels(
    centerX: number,
    centerZ: number,
    scale: number,
    size = 32
  ): string[] {
    const colors: string[] = [];
    const half = Math.floor(size / 2);
    const biomePalette: Record<string, [number, number, number]> = {
      plains: [106, 168, 79],
      forest: [56, 118, 49],
      desert: [224, 198, 128],
      snow: [226, 232, 240],
      mountains: [120, 128, 138],
      ocean: [43, 108, 176],
      jungle: [46, 139, 64],
      swamp: [79, 109, 71],
      savanna: [179, 166, 78],
      mesa: [189, 104, 65],
    };
    for (let iz = 0; iz < size; iz++) {
      for (let ix = 0; ix < size; ix++) {
        const wx = Math.floor(centerX + (ix - half) * scale);
        const wz = Math.floor(centerZ + (iz - half) * scale);
        const h = this.world.getTerrainHeight(wx, wz);
        if (h <= 62) {
          const depthShade = Math.max(0.6, Math.min(1.0, 1 - (62 - h) * 0.04));
          const r = Math.round(35 * depthShade);
          const g = Math.round(115 * depthShade);
          const b = Math.round(196 * depthShade);
          colors.push(`rgb(${r},${g},${b})`);
        } else {
          const biome = String(this.world.getBiomeAt(wx, wz));
          const base = biomePalette[biome] ?? [106, 168, 79];
          const elevShade = Math.max(0.72, Math.min(1.22, 0.85 + (h - 62) * 0.015));
          const r = Math.min(255, Math.round(base[0] * elevShade));
          const g = Math.min(255, Math.round(base[1] * elevShade));
          const b = Math.min(255, Math.round(base[2] * elevShade));
          colors.push(`rgb(${r},${g},${b})`);
        }
      }
    }
    return colors;
  }

  private getActiveStation(): StationState | null {
    if (!this.activeStationPos) return null;
    return this.stations.get(this.activeStationPos) ?? null;
  }

  private getStationSlotRef(st: StationState, key: string): InventorySlot | null {
    if (isFurnaceLike(st.type) && (st.type === 'blast_furnace' || st.type === 'smoker')) {
      if (key === 'furnace_in') return st.furnace.input;
      if (key === 'furnace_fuel') return st.furnace.fuel;
      if (key === 'furnace_out') return st.furnace.output;
    }
    if (st.type === 'campfire' && key.startsWith('camp_')) {
      const idx = Number(key.slice(5));
      return st.slots[idx]?.slot ?? null;
    }
    if (st.type === 'crafter') {
      if (key.startsWith('craft_')) {
        const sub = key.slice(6);
        if (sub === 'out') return st.crafter.output;
        const idx = Number(sub);
        return st.crafter.grid[idx] ?? null;
      }
    }
    if (st.type === 'anvil') {
      if (key === 'anvil_left') return st.left;
      if (key === 'anvil_right') return st.right;
    }
    if (st.type === 'grindstone') {
      if (key === 'grind_top') return st.top;
      if (key === 'grind_bottom') return st.bottom;
    }
    if (st.type === 'enchanting_table') {
      if (key === 'ench_item') return st.item;
      if (key === 'ench_lapis') return st.lapis;
    }
    if (st.type === 'loom') {
      if (key === 'loom_banner') return st.banner;
      if (key === 'loom_dye') return st.dye;
    }
    if (st.type === 'brewing_stand') {
      if (key === 'brew_ing') return st.brewing.ingredient;
      if (key === 'brew_fuel') return st.brewing.fuel;
      if (key.startsWith('brew_bot_')) {
        const idx = Number(key.slice(9));
        return st.brewing.bottles[idx] ?? null;
      }
    }
    if (st.type === 'cartography_table') {
      if (key === 'cart_map') return st.mapSlot;
      if (key === 'cart_extra') return st.extraSlot;
    }
    return null;
  }

  private setStationSlotRef(st: StationState, key: string, next: InventorySlot) {
    if (st.type === 'blast_furnace' || st.type === 'smoker') {
      if (key === 'furnace_in') st.furnace.input = next;
      else if (key === 'furnace_fuel') st.furnace.fuel = next;
      else if (key === 'furnace_out') st.furnace.output = next;
    } else if (st.type === 'campfire' && key.startsWith('camp_')) {
      const idx = Number(key.slice(5));
      if (st.slots[idx]) {
        st.slots[idx].slot = next;
        st.slots[idx].cookProgress = 0;
      }
    } else if (st.type === 'crafter' && key.startsWith('craft_')) {
      const sub = key.slice(6);
      if (sub === 'out') st.crafter.output = next;
      else {
        const idx = Number(sub);
        if (idx >= 0 && idx < 9) st.crafter.grid[idx] = next;
      }
    } else if (st.type === 'anvil') {
      if (key === 'anvil_left') st.left = next;
      else if (key === 'anvil_right') st.right = next;
    } else if (st.type === 'grindstone') {
      if (key === 'grind_top') st.top = next;
      else if (key === 'grind_bottom') st.bottom = next;
    } else if (st.type === 'enchanting_table') {
      if (key === 'ench_item') st.item = next;
      else if (key === 'ench_lapis') st.lapis = next;
    } else if (st.type === 'loom') {
      if (key === 'loom_banner') st.banner = next;
      else if (key === 'loom_dye') st.dye = next;
    } else if (st.type === 'brewing_stand') {
      if (key === 'brew_ing') st.brewing.ingredient = next;
      else if (key === 'brew_fuel') st.brewing.fuel = next;
      else if (key.startsWith('brew_bot_')) {
        const idx = Number(key.slice(9));
        if (idx >= 0 && idx < 3) st.brewing.bottles[idx] = next;
      }
    } else if (st.type === 'cartography_table') {
      if (key === 'cart_map') st.mapSlot = next;
      else if (key === 'cart_extra') st.extraSlot = next;
    }
  }

  private validateStationSlotInput(st: StationState, key: string, item: ItemId | null): string | null {
    if (item === null) return null;
    if (st.type === 'blast_furnace') {
      if (key === 'furnace_out') return 'Output slot is take-only';
      if (key === 'furnace_fuel') return getFuelSeconds(item) > 0 ? null : 'Needs burnable fuel';
      if (key === 'furnace_in') return findThermalRecipe('blast_furnace', item) ? null : 'Blast Furnace only smelts ores & metals';
    }
    if (st.type === 'smoker') {
      if (key === 'furnace_out') return 'Output slot is take-only';
      if (key === 'furnace_fuel') return getFuelSeconds(item) > 0 ? null : 'Needs burnable fuel';
      if (key === 'furnace_in') return findThermalRecipe('smoker', item) ? null : 'Smoker only cooks eligible food';
    }
    if (st.type === 'campfire') {
      return findThermalRecipe('campfire', item) ? null : 'Campfire only cooks raw food';
    }
    if (st.type === 'crafter' && key === 'craft_out') return 'Output slot is take-only';
    if (st.type === 'enchanting_table' && key === 'ench_lapis') {
      return item === 'lapis_lazuli' ? null : 'Requires Lapis Lazuli';
    }
    if (st.type === 'loom') {
      if (key === 'loom_banner') return item === 'banner' ? null : 'Place a Banner here';
      if (key === 'loom_dye') return dyeItemToBannerColor(item) ? null : 'Requires dye material (wool, redstone, lapis, etc.)';
    }
    if (st.type === 'brewing_stand') {
      if (key === 'brew_fuel') return isBrewingFuel(item) > 0 ? null : 'Needs Ember Catalyst or Coal';
      if (key.startsWith('brew_bot_')) {
        return item === 'water_bottle' || String(item).startsWith('potion_') ? null : 'Place Water Bottles or Potions here';
      }
    }
    return null;
  }

  public stationPlaceFromPlayer(playerSlotIdx: number, stationKey: string, splitHalf = false): boolean {
    const st = this.getActiveStation();
    if (!st) return false;
    const src = this.inventory[playerSlotIdx];
    const dst = this.getStationSlotRef(st, stationKey);
    if (!src || !dst || !src.item || src.count <= 0) return false;

    const err = this.validateStationSlotInput(st, stationKey, src.item);
    if (err) {
      this.showToast(err);
      this.emitHud();
      return false;
    }

    // Campfire cooks 1 raw item per position
    const isCamp = st.type === 'campfire';
    const isSingleOnly = isCamp || (st.type === 'brewing_stand' && stationKey.startsWith('brew_bot_'));
    const maxTarget = isSingleOnly ? 1 : (getItemDef(src.item)?.maxStack ?? 64);

    if (dst.item === null) {
      const amount = isSingleOnly ? 1 : splitHalf && src.count > 1 ? Math.ceil(src.count / 2) : Math.min(maxTarget, src.count);
      const put = cloneSlotData(src);
      put.count = amount;
      this.setStationSlotRef(st, stationKey, put);
      src.count -= amount;
      if (src.count <= 0) this.inventory[playerSlotIdx] = emptySlot();
    } else if (
      dst.item === src.item &&
      !isSingleOnly &&
      !src.enchantments?.length &&
      !dst.enchantments?.length &&
      !src.customName &&
      !dst.customName &&
      dst.count < maxTarget
    ) {
      const want = splitHalf && src.count > 1 ? Math.ceil(src.count / 2) : src.count;
      const move = Math.min(maxTarget - dst.count, want);
      dst.count += move;
      src.count -= move;
      if (src.count <= 0) this.inventory[playerSlotIdx] = emptySlot();
    } else {
      // Swap cleanly
      const prev = cloneSlotData(dst);
      const put = cloneSlotData(src);
      if (isSingleOnly && src.count > 1) {
        this.showToast('This slot holds 1 item');
        return false;
      }
      this.setStationSlotRef(st, stationKey, put);
      this.inventory[playerSlotIdx] = prev;
    }

    this.sound.playClick();
    this.updateHeldVisual();
    this.emitHud();
    return true;
  }

  public stationTakeToPlayer(stationKey: string): boolean {
    const st = this.getActiveStation();
    if (!st) return false;
    const slot = this.getStationSlotRef(st, stationKey);
    if (!slot || !slot.item || slot.count <= 0) return false;
    if (this.addSlotToInventory(cloneSlotData(slot))) {
      this.setStationSlotRef(st, stationKey, emptySlot());
      this.sound.playClick();
      this.updateHeldVisual();
      this.emitHud();
      return true;
    }
    this.showToast('Inventory is full');
    return false;
  }

  public stationSwapInternal(fromKey: string, toKey: string): boolean {
    if (fromKey === toKey) return false;
    const st = this.getActiveStation();
    if (!st) return false;
    const src = this.getStationSlotRef(st, fromKey);
    const dst = this.getStationSlotRef(st, toKey);
    if (!src || !dst || !src.item || src.count <= 0) return false;
    const err = this.validateStationSlotInput(st, toKey, src.item);
    if (err) {
      this.showToast(err);
      return false;
    }
    this.setStationSlotRef(st, fromKey, cloneSlotData(dst));
    this.setStationSlotRef(st, toKey, cloneSlotData(src));
    this.sound.playClick();
    this.emitHud();
    return true;
  }

  public selectStonecutterRecipe(playerSlotIdx: number, recipeId: string): boolean {
    const slot = this.inventory[playerSlotIdx];
    if (!slot || !slot.item || slot.count <= 0) return false;
    const recipe = getStonecutterRecipes(slot.item).find((r) => r.id === recipeId);
    if (!recipe) {
      this.showToast('Incompatible material');
      return false;
    }
    if (shouldConsumeItem(this.gameMode)) {
      slot.count -= 1;
      if (slot.count <= 0) this.inventory[playerSlotIdx] = emptySlot();
    }
    this.returnSlotToPlayer(createItemSlot(recipe.output, recipe.count));
    this.sound.playStonecutter();
    this.showToast(`Cut ${recipe.count}× ${recipe.label}`);
    this.emitHud();
    return true;
  }

  public confirmSmithing(templateIdx: number, baseIdx: number, matIdx: number): boolean {
    const tSlot = this.inventory[templateIdx];
    const bSlot = this.inventory[baseIdx];
    const mSlot = this.inventory[matIdx];
    if (!tSlot?.item || !bSlot?.item || !mSlot?.item) {
      this.showToast('Fill Template, Base Gear, and Material');
      return false;
    }
    const recipe = findSmithingRecipe(tSlot.item, bSlot.item, mSlot.item);
    if (!recipe) {
      this.showToast('Invalid smithing upgrade combination');
      return false;
    }
    const upgraded = createItemSlot(recipe.output, 1);
    // Preserve enchantments, prior work penalty, custom name, and durability ratio!
    if (bSlot.enchantments?.length) {
      upgraded.enchantments = bSlot.enchantments.map((e) => ({ ...e }));
    }
    if (bSlot.priorWorkCost) upgraded.priorWorkCost = bSlot.priorWorkCost;
    if (bSlot.customName) upgraded.customName = bSlot.customName;
    if (bSlot.maxDurability && bSlot.durability !== undefined && upgraded.maxDurability) {
      const ratio = Math.max(0.1, bSlot.durability / bSlot.maxDurability);
      upgraded.durability = Math.max(1, Math.round(upgraded.maxDurability * ratio));
    }

    if (shouldConsumeItem(this.gameMode)) {
      tSlot.count -= 1;
      if (tSlot.count <= 0) this.inventory[templateIdx] = emptySlot();
      bSlot.count -= 1;
      if (bSlot.count <= 0) this.inventory[baseIdx] = emptySlot();
      mSlot.count -= 1;
      if (mSlot.count <= 0) this.inventory[matIdx] = emptySlot();
    }
    this.returnSlotToPlayer(upgraded);
    this.sound.playSmithing();
    this.showToast(`Upgraded to ${recipe.label}!`);
    this.emitHud();
    return true;
  }

  public toggleCrafterLock(idx: number): boolean {
    const st = this.getActiveStation();
    if (!st || st.type !== 'crafter' || idx < 0 || idx >= 9) return false;
    st.crafter.locked[idx] = !st.crafter.locked[idx];
    this.sound.playClick();
    this.emitHud();
    return true;
  }

  private runCrafterOnce(posKey: string, st: Extract<StationState, { type: 'crafter' }>, notify: boolean): boolean {
    const matched = matchCraftingGrid(st.crafter.grid, 3);
    if (!matched) {
      if (notify) this.showToast('No matching 3×3 recipe');
      return false;
    }
    const out = st.crafter.output;
    if (
      out.item !== null &&
      (out.item !== matched.output.item || out.count + matched.output.count > 64)
    ) {
      if (notify) this.showToast('Crafter output slot is full');
      return false;
    }
    for (let i = 0; i < 9; i++) {
      const g = st.crafter.grid[i];
      if (g.item !== null && g.count > 0) {
        g.count -= 1;
        if (g.count <= 0) st.crafter.grid[i] = emptySlot();
      }
    }
    if (out.item === null) {
      st.crafter.output = createItemSlot(matched.output.item, matched.output.count);
    } else {
      out.count += matched.output.count;
    }
    if (notify) {
      this.sound.playCraft();
      this.showToast(
        `Crafted ${matched.output.count}× ${getItemDef(matched.output.item)?.name ?? 'Item'}`
      );
    }
    return true;
  }

  public triggerCrafter(): boolean {
    const st = this.getActiveStation();
    if (!st || !this.activeStationPos || st.type !== 'crafter') return false;
    const ok = this.runCrafterOnce(this.activeStationPos, st, true);
    this.emitHud();
    return ok;
  }

  public confirmAnvil(renameText: string): boolean {
    const st = this.getActiveStation();
    if (!st || st.type !== 'anvil') return false;
    const res = computeAnvilResult(st.left, st.right, renameText);
    if (!res.valid) {
      this.showToast(res.reason ?? 'Invalid anvil operation');
      return false;
    }
    if (this.gameMode === 'survival' && this.level < res.xpCost) {
      this.showToast(`Needs Level ${res.xpCost}`);
      return false;
    }
    if (this.gameMode === 'survival') {
      this.level = Math.max(1, this.level - res.xpCost);
    }
    st.left = emptySlot();
    if (res.rightConsumeCount > 0 && st.right.item) {
      st.right.count -= res.rightConsumeCount;
      if (st.right.count <= 0) st.right = emptySlot();
    }
    this.returnSlotToPlayer(res.output);
    this.sound.playAnvil();
    this.showToast('Anvil forge complete!');
    this.emitHud();
    return true;
  }

  public confirmGrindstone(): boolean {
    const st = this.getActiveStation();
    if (!st || st.type !== 'grindstone') return false;
    const res = computeGrindstoneResult(st.top, st.bottom);
    if (!res.valid) {
      this.showToast(res.reason ?? 'Invalid grindstone operation');
      return false;
    }
    st.top = emptySlot();
    st.bottom = emptySlot();
    this.returnSlotToPlayer(res.output);
    if (res.xpRefund > 0) this.addXp(res.xpRefund);
    this.sound.playGrindstone();
    this.showToast(res.xpRefund > 0 ? `Disenchanted · +${res.xpRefund} XP` : 'Gear repaired');
    this.emitHud();
    return true;
  }

  public confirmEnchant(offerIndex: number): boolean {
    const st = this.getActiveStation();
    if (!st || !this.activeStationPos || st.type !== 'enchanting_table') return false;
    const shelves = this.countNearbyBookshelves(this.activeStationPos);
    const offers = generateEnchantOffers(st.seed, shelves, st.item.item);
    const offer = offers[offerIndex];
    if (!offer || !st.item.item) {
      this.showToast('Select a valid enchantment offer');
      return false;
    }
    if (st.item.enchantments && st.item.enchantments.length > 0 && st.item.item !== 'enchanted_book') {
      this.showToast('Item is already enchanted');
      return false;
    }
    if (this.gameMode === 'survival') {
      if (this.level < offer.xpLevelCost) {
        this.showToast(`Needs Level ${offer.xpLevelCost}`);
        return false;
      }
      if (st.lapis.item !== 'lapis_lazuli' || st.lapis.count < offer.lapisCost) {
        this.showToast(`Needs ${offer.lapisCost} Lapis Lazuli`);
        return false;
      }
      this.level = Math.max(1, this.level - (offerIndex + 1));
      st.lapis.count -= offer.lapisCost;
      if (st.lapis.count <= 0) st.lapis = emptySlot();
    }
    const nextEnch = [
      { id: offer.id, level: offer.level },
      ...(offer.extraEnchants ?? []),
    ];
    st.item.enchantments = nextEnch;
    st.seed = (st.seed * 1664525 + 1013904223) >>> 0 || 1;
    this.sound.playEnchant();
    this.showToast('Item enchanted!');
    this.emitHud();
    return true;
  }

  public confirmLoom(pattern: BannerPatternId, color: BannerColorId): boolean {
    const st = this.getActiveStation();
    if (!st || st.type !== 'loom') return false;
    if (st.banner.item !== 'banner') {
      this.showToast('Place a Banner in the Banner slot');
      return false;
    }
    const dyeColor = dyeItemToBannerColor(st.dye.item);
    const useColor = dyeColor ?? color;
    if (!dyeColor && this.gameMode === 'survival') {
      this.showToast('Add a dye item (wool, redstone, lapis, etc.)');
      return false;
    }
    const existing = st.banner.bannerData ?? { baseColor: 'white', layers: [] };
    if (existing.layers.length >= 6) {
      this.showToast('Banner has maximum 6 pattern layers');
      return false;
    }
    st.banner.bannerData = {
      baseColor: existing.baseColor,
      layers: [...existing.layers, { pattern, color: useColor }],
    };
    if (shouldConsumeItem(this.gameMode) && st.dye.item) {
      st.dye.count -= 1;
      if (st.dye.count <= 0) st.dye = emptySlot();
    }
    this.sound.playCraft();
    this.showToast('Banner pattern woven');
    this.emitHud();
    return true;
  }

  public cartographyAction(action: 'create' | 'copy' | 'zoom' | 'lock'): boolean {
    const st = this.getActiveStation();
    if (!st || st.type !== 'cartography_table') return false;
    const cx = Math.floor(this.playerPos.x);
    const cz = Math.floor(this.playerPos.z);

    if (action === 'create') {
      if (st.mapSlot.item !== 'world_map') {
        this.showToast('Place a World Map in the map slot');
        return false;
      }
      st.mapSlot.mapData = {
        id: Math.abs((cx * 73856093) ^ (cz * 19349663) ^ (Date.now() % 100000)),
        centerX: cx,
        centerZ: cz,
        scale: 1,
        locked: false,
      };
      this.sound.playCraft();
      this.showToast('Mapped live terrain around you');
      this.emitHud();
      return true;
    }

    if (st.mapSlot.item !== 'world_map' || !st.mapSlot.mapData) {
      this.showToast('Place an initialized World Map first');
      return false;
    }

    if (action === 'copy') {
      const copy = cloneSlotData(st.mapSlot);
      copy.count = 1;
      this.returnSlotToPlayer(copy);
      this.sound.playCraft();
      this.showToast('Duplicated World Map');
      this.emitHud();
      return true;
    }

    if (action === 'zoom') {
      if (st.mapSlot.mapData.locked) {
        this.showToast('Locked maps cannot be zoomed');
        return false;
      }
      if (st.mapSlot.mapData.scale >= 4) {
        this.showToast('Already at maximum zoom scale (1:4)');
        return false;
      }
      const nextScale: 1 | 2 | 4 = st.mapSlot.mapData.scale === 1 ? 2 : 4;
      st.mapSlot.mapData = {
        ...st.mapSlot.mapData,
        scale: nextScale,
      };
      this.sound.playCraft();
      this.showToast(`Map zoomed out (1:${nextScale})`);
      this.emitHud();
      return true;
    }

    if (action === 'lock') {
      if (st.mapSlot.mapData.locked) {
        this.showToast('Map is already locked');
        return false;
      }
      st.mapSlot.mapData = { ...st.mapSlot.mapData, locked: true };
      this.sound.playCraft();
      this.showToast('Map permanently locked');
      this.emitHud();
      return true;
    }
    return false;
  }

  public composterAddItem(playerSlotIdx: number): boolean {
    const st = this.getActiveStation();
    if (!st || st.type !== 'composter') return false;
    if (st.hasBoneMeal) {
      this.showToast('Collect Bone Meal first');
      return false;
    }
    const slot = this.inventory[playerSlotIdx];
    if (!slot || !slot.item || slot.count <= 0) return false;
    const chance = getCompostChance(slot.item);
    if (chance <= 0) {
      this.showToast('Not compostable');
      return false;
    }
    if (shouldConsumeItem(this.gameMode)) {
      slot.count -= 1;
      if (slot.count <= 0) this.inventory[playerSlotIdx] = emptySlot();
    }
    const inc = chance >= 0.8 ? 2 : 1;
    st.fillLevel = Math.min(8, st.fillLevel + inc);
    if (st.fillLevel >= 8) {
      st.fillLevel = 8;
      st.hasBoneMeal = true;
      this.showToast('Composter ready! Collect Bone Meal');
    } else {
      this.showToast(`Compost level ${st.fillLevel}/8`);
    }
    this.sound.playClick();
    this.emitHud();
    return true;
  }

  public composterCollect(): boolean {
    const st = this.getActiveStation();
    if (!st || st.type !== 'composter' || !st.hasBoneMeal) return false;
    st.fillLevel = 0;
    st.hasBoneMeal = false;
    this.returnSlotToPlayer(createItemSlot('bone_meal', 1));
    this.sound.playCraft();
    this.showToast('Collected Bone Meal');
    this.emitHud();
    return true;
  }

  public cauldronAction(action: 'fill_bucket' | 'empty_bucket' | 'fill_bottle' | 'empty_bottle'): boolean {
    const st = this.getActiveStation();
    if (!st || st.type !== 'cauldron') return false;

    const findInv = (id: ItemId) => this.inventory.findIndex((s) => s.item === id && s.count > 0);

    if (action === 'fill_bucket') {
      if (st.level >= 3) {
        this.showToast('Cauldron is already full (3/3)');
        return false;
      }
      if (this.gameMode === 'survival' && findInv('water_bucket') < 0) {
        this.showToast('Need a Water Bucket');
        return false;
      }
      st.liquid = 'water';
      st.level = 3;
      this.sound.playWaterPour();
      this.showToast('Filled Cauldron (3/3)');
      this.emitHud();
      return true;
    }
    if (action === 'empty_bucket') {
      if (st.level < 3) {
        this.showToast('Need a full Cauldron (3/3) to scoop');
        return false;
      }
      st.level = 0;
      st.liquid = 'empty';
      this.returnSlotToPlayer(createItemSlot('water_bucket', 1));
      this.sound.playWaterPour();
      this.showToast('Collected Water Bucket');
      this.emitHud();
      return true;
    }
    if (action === 'fill_bottle') {
      if (st.level <= 0 || st.liquid !== 'water') {
        this.showToast('Cauldron is empty');
        return false;
      }
      const idx = findInv('glass_bottle');
      if (this.gameMode === 'survival' && idx < 0) {
        this.showToast('Need a Glass Bottle');
        return false;
      }
      if (shouldConsumeItem(this.gameMode) && idx >= 0) {
        this.inventory[idx].count -= 1;
        if (this.inventory[idx].count <= 0) this.inventory[idx] = emptySlot();
      }
      st.level -= 1;
      if (st.level <= 0) {
        st.level = 0;
        st.liquid = 'empty';
      }
      this.returnSlotToPlayer(createItemSlot('water_bottle', 1));
      this.sound.playWaterPour();
      this.showToast('Filled Water Bottle');
      this.emitHud();
      return true;
    }
    if (action === 'empty_bottle') {
      if (st.level >= 3) {
        this.showToast('Cauldron is already full (3/3)');
        return false;
      }
      const idx = findInv('water_bottle');
      if (this.gameMode === 'survival' && idx < 0) {
        this.showToast('Need a Water Bottle');
        return false;
      }
      if (shouldConsumeItem(this.gameMode) && idx >= 0) {
        this.inventory[idx].count -= 1;
        if (this.inventory[idx].count <= 0) this.inventory[idx] = emptySlot();
      }
      st.liquid = 'water';
      st.level += 1;
      this.returnSlotToPlayer(createItemSlot('glass_bottle', 1));
      this.sound.playWaterPour();
      this.showToast(`Poured into Cauldron (${st.level}/3)`);
      this.emitHud();
      return true;
    }
    return false;
  }

  // =========================================================================
  // Multiplayer, 3D Character Rig & 1P/3P Perspective Public API
  // =========================================================================
  public toggleCameraPerspective(): 'first' | 'third' {
    this.cameraPerspective = this.cameraPerspective === 'first' ? 'third' : 'first';
    this.syncCameraToPlayer(0);
    return this.cameraPerspective;
  }

  public getCameraPerspective(): 'first' | 'third' {
    return this.cameraPerspective;
  }

  public setLocalAppearance(appearance: PlayerAppearancePayload) {
    this.localAppearance = appearance;
    this.localPlayerModel?.setAppearance(appearance);
  }

  public triggerLocalWave() {
    this.mpWaveTimer = 1.6;
  }

  public setMultiplayerHooks(
    hooks: {
      onMove?: (pkt: {
        x: number;
        y: number;
        z: number;
        yaw: number;
        pitch: number;
        vx: number;
        vy: number;
        vz: number;
        anim: PlayerAnimState;
        sneaking: boolean;
        sprinting: boolean;
        swimming: boolean;
        heldItem: string;
        offhandItem: string;
        dimension: DimensionId;
      }) => void;
      onBlockEdit?: (
        x: number,
        y: number,
        z: number,
        blockId: number,
        action: 'break' | 'place',
        prevBlockId: number,
        dimension: DimensionId
      ) => void;
      onPortalEnter?: (toDim: DimensionId, x: number, y: number, z: number) => void;
      onPortalRegister?: (portal: PortalLinkRecord) => void;
      onEndFrameFill?: (wx: number, wy: number, wz: number, facing: EndFrameFacing) => void;
      onEndPortalLit?: (portalKey: string, centerX: number, centerY: number, centerZ: number) => void;
      onEndCrystalBreak?: (index: number) => void;
      onEndDragonHit?: (hp: number, phase: DragonPhase, pos: { x: number; y: number; z: number }, yaw: number) => void;
      onEndDragonDefeat?: () => void;
      onEndEyeThrow?: (origin: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, willBreak: boolean) => void;
    } | null
  ) {
    this.mpHooks = hooks;
    this.mpActive = Boolean(hooks);
    if (!hooks) {
      this.clearRemotePlayers();
    }
  }

  public getDimension(): DimensionId {
    return this.activeDimension;
  }

  public startMultiplayerWorld(seed: number, mode: GameMode, worldName: string) {
    this.createNewWorld(seed, mode, worldName, false);
    this.currentWorldId = null; // Strictly isolate from offline Singleplayer saves
    this.mpActive = true;
    this.clearRemotePlayers();
  }

  public exitMultiplayerWorld() {
    this.mpActive = false;
    this.mpHooks = null;
    this.remotePlayerSnapshots = [];
    this.clearRemotePlayers();
    this.cameraPerspective = 'first';
    this.thirdPersonDist = 0;
  }

  public getPlayerPositionSnapshot(): { x: number; y: number; z: number } {
    return { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z };
  }

  public getVitalsSnapshot(): { hp: number; hunger: number; oxygen: number } {
    return { hp: this.health, hunger: this.hunger, oxygen: this.oxygen };
  }

  public upsertRemotePortal(portal: PortalLinkRecord) {
    this.upsertPortalRecord(portal);
  }

  public applyServerEditsSnapshot(
    edits: Record<string, number>,
    meta?: {
      dimension?: DimensionId;
      infernoEdits?: Record<string, number>;
      voidEdits?: Record<string, number>;
      endEdits?: Record<string, number>;
      portals?: PortalLinkRecord[];
    }
  ) {
    const dim: DimensionId =
      meta?.dimension === 'end'
        ? 'end'
        : meta?.dimension === 'void'
          ? 'void'
          : meta?.dimension === 'inferno'
            ? 'inferno'
            : 'overworld';
    if (Array.isArray(meta?.portals)) {
      for (const p of meta!.portals) {
        this.upsertPortalRecord(p);
      }
    }
    if (meta?.infernoEdits) {
      const merged = new Map<string, number>(this.dimensionData.inferno.modifiedBlocks);
      for (const [k, v] of Object.entries(meta.infernoEdits)) {
        merged.set(k, v);
      }
      this.dimensionData.inferno.modifiedBlocks = Array.from(merged.entries());
    }
    if (meta?.voidEdits) {
      const merged = new Map<string, number>(this.dimensionData.void.modifiedBlocks);
      for (const [k, v] of Object.entries(meta.voidEdits)) {
        merged.set(k, v);
      }
      this.dimensionData.void.modifiedBlocks = Array.from(merged.entries());
    }
    if (meta?.endEdits) {
      const merged = new Map<string, number>(this.dimensionData.end.modifiedBlocks);
      for (const [k, v] of Object.entries(meta.endEdits)) {
        merged.set(k, v);
      }
      this.dimensionData.end.modifiedBlocks = Array.from(merged.entries());
    }
    if (dim === this.activeDimension) {
      for (const [key, blockId] of Object.entries(edits)) {
        const [xs, ys, zs] = key.split(',');
        const x = Number(xs);
        const y = Number(ys);
        const z = Number(zs);
        if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
          this.world.setBlock(x, y, z, blockId as BlockType);
        }
      }
    } else {
      const merged = new Map<string, number>(this.dimensionData[dim].modifiedBlocks);
      for (const [k, v] of Object.entries(edits)) {
        merged.set(k, v);
      }
      this.dimensionData[dim].modifiedBlocks = Array.from(merged.entries());
    }
  }

  public applyRemoteBlockEdit(
    x: number,
    y: number,
    z: number,
    blockId: number,
    dimension: DimensionId = 'overworld'
  ) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    if (dimension === this.activeDimension) {
      this.world.setBlock(x, y, z, blockId as BlockType);
    } else {
      const key = `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;
      const bucket = this.dimensionData[dimension];
      const map = new Map<string, number>(bucket.modifiedBlocks);
      map.set(key, blockId);
      bucket.modifiedBlocks = Array.from(map.entries());
    }
  }

  public setEndBossAuthority(isAuthority: boolean) {
    this.endBossAuthority = isAuthority;
  }

  public applyRemoteEndFrameFill(wx: number, wy: number, wz: number, facing: EndFrameFacing) {
    const key = endFrameKey(wx, wy, wz);
    this.setEndFrameMeta(key, { facing, hasEye: true });
    this.endFrameSyncAccum = 1;
  }

  public applyRemoteEndPortalLit(portalKey: string, centerX: number, centerY: number, centerZ: number) {
    const es = this.getEndState(this.world?.seed);
    es.endPortalActivated = true;
    es.activePortalKey = portalKey;
    this.dimensionData.end.endState = es;
    if (this.activeDimension === 'overworld') {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          this.world.setBlock(centerX + dx, centerY, centerZ + dz, BlockType.END_PORTAL);
        }
      }
      this.sound.playEndPortalActivate();
      this.showToast('A teammate activated the Void Portal!');
    }
  }

  public applyRemoteEndState(state: {
    hp?: number;
    phase?: string;
    defeated?: boolean;
    destroyedCrystals?: number[];
    pos?: { x: number; y: number; z: number };
    yaw?: number;
    dragonEggCollected?: boolean;
    portalFrames?: Array<[string, EndPortalFrameMeta]>;
    endPortalActivated?: boolean;
    activePortalKey?: string | null;
  }) {
    const es = this.getEndState(this.world?.seed);
    if (Array.isArray(state.portalFrames)) es.portalFrames = state.portalFrames;
    if (typeof state.endPortalActivated === 'boolean') es.endPortalActivated = state.endPortalActivated;
    if (state.activePortalKey !== undefined) es.activePortalKey = state.activePortalKey;
    if (Array.isArray(state.destroyedCrystals)) es.destroyedCrystals = [...state.destroyedCrystals];
    if (typeof state.dragonEggCollected === 'boolean') es.dragonEggCollected = state.dragonEggCollected;
    if (state.defeated) es.dragonDefeated = true;
    this.dimensionData.end.endState = es;
    this.endFrameSyncAccum = 1;
    if (this.activeDimension === 'end') {
      if (state.defeated) {
        this.world.setExitPortalOpen(true);
        for (const blk of getExitPortalBlocks()) {
          this.world.setBlock(blk.x, blk.y, blk.z, BlockType.END_PORTAL);
        }
      }
      this.endBoss?.applyServerState(state);
      this.emitHud();
    }
  }

  public applyRemoteEyeThrow(
    origin: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    willBreak: boolean
  ) {
    if (this.activeDimension !== 'overworld') return;
    if (!this.eyeOfEnder) {
      this.eyeOfEnder = new EyeOfEnderManager(this.scene);
    }
    this.eyeOfEnder.spawnFromDirection(
      new THREE.Vector3(origin.x, origin.y, origin.z),
      new THREE.Vector3(dir.x, dir.y, dir.z),
      willBreak
    );
  }

  public applyServerPositionCorrection(x: number, y: number, z: number) {
    this.playerPos.set(x, y, z);
    this.playerVel.set(0, 0, 0);
  }

  public applyServerDamage(amount: number, fromUsername: string) {
    this.mpHurtTimer = 0.35;
    this.damagePlayer(amount, 'mob', fromUsername);
  }

  public applyServerTime(worldTime: number, dayCount: number) {
    if (Number.isFinite(worldTime)) this.env.timeOfDay = worldTime;
    if (Number.isFinite(dayCount)) this.env.dayCount = dayCount;
  }

  public syncRemotePlayers(players: RemotePlayerSnapshot[], mySessionId: string) {
    this.remotePlayerSnapshots = players;
    const alive = new Set<string>();
    for (const p of players) {
      if (p.sessionId === mySessionId) continue;
      alive.add(p.sessionId);
      const apKey = JSON.stringify(p.appearance);
      const sameDim = (p.dimension || 'overworld') === this.activeDimension;
      let entry = this.remotePlayerMap.get(p.sessionId);
      if (!entry) {
        const model = createPlayerModel(p.appearance);
        model.setUsername(p.username, p.speaking, p.muted, p.role);
        model.setNameVisible(true);
        model.root.position.set(p.x, p.y, p.z);
        this.remotePlayersGroup.add(model.root);
        entry = {
          model,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          curPos: new THREE.Vector3(p.x, p.y, p.z),
          targetYaw: p.yaw,
          curYaw: p.yaw,
          anim: p.anim,
          appearanceKey: apKey,
          connected: p.connected,
          speaking: p.speaking,
          muted: p.muted,
          role: p.role,
          username: p.username,
        };
        this.remotePlayerMap.set(p.sessionId, entry);
      } else {
        entry.targetPos.set(p.x, p.y, p.z);
        entry.targetYaw = p.yaw;
        entry.anim = p.anim;
        entry.connected = p.connected;
        if (entry.appearanceKey !== apKey) {
          entry.model.setAppearance(p.appearance);
          entry.appearanceKey = apKey;
        }
        if (
          entry.speaking !== p.speaking ||
          entry.muted !== p.muted ||
          entry.role !== p.role ||
          entry.username !== p.username
        ) {
          entry.speaking = p.speaking;
          entry.muted = p.muted;
          entry.role = p.role;
          entry.username = p.username;
          entry.model.setUsername(p.username, p.speaking, p.muted, p.role);
        }
      }
      entry.model.root.visible = p.connected && sameDim;
    }

    for (const [sid, entry] of this.remotePlayerMap) {
      if (!alive.has(sid)) {
        this.remotePlayersGroup.remove(entry.model.root);
        entry.model.dispose();
        this.remotePlayerMap.delete(sid);
      }
    }
  }

  private clearRemotePlayers() {
    for (const [, entry] of this.remotePlayerMap) {
      this.remotePlayersGroup.remove(entry.model.root);
      entry.model.dispose();
    }
    this.remotePlayerMap.clear();
  }

  private updateRemotePlayers(dt: number) {
    const smooth = Math.min(1, dt * 11);
    for (const [, entry] of this.remotePlayerMap) {
      const dist = entry.curPos.distanceTo(entry.targetPos);
      entry.curPos.lerp(entry.targetPos, dist > 10 ? 1 : smooth);
      let dYaw = entry.targetYaw - entry.curYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      entry.curYaw += dYaw * smooth;
      entry.model.root.position.copy(entry.curPos);
      entry.model.root.rotation.y = entry.curYaw + Math.PI;
      entry.model.updateAnimation(dt, entry.anim, entry.anim === 'run' ? 1.3 : 1);
    }
  }

  private computeLocalAnimState(horizSpeed: number, isSwim: boolean): PlayerAnimState {
    if (this.health <= 0 || this.screen === 'dead') return 'death';
    if (this.mpHurtTimer > 0) return 'hurt';
    if (this.mpWaveTimer > 0) return 'wave';
    if (this.swingProgress > 0.25) return this.miningProgress > 0.05 ? 'mine' : 'attack';
    if (isSwim) return 'swim';
    if (!this.onGround && !this.isFlying) return 'jump';
    if (this.isCrouching()) return 'sneak';
    if (horizSpeed > 5.0 || (this.isSprinting() && horizSpeed > 1.2)) return 'run';
    if (horizSpeed > 0.35) return 'walk';
    return 'idle';
  }
}
