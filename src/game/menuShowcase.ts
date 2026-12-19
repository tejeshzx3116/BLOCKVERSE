import * as THREE from 'three';
import {
  buildShowcaseTerrainGeometries,
  buildShowcaseWorldData,
  FoliagePlacement,
  ShowcasePerchPoint,
  ShowcaseWorldData,
} from './menuShowcaseWorld';
import { animateMobRig, buildMobRig, disposeMobRig, MobAnimAction, MobRig } from './mobs/mobModels';
import { MOB_PROFILES, MobProfile } from './mobs/mobRegistry';
import { GraphicsQuality } from './types';

// Reusable module-scope math helpers (zero per-frame GC)
const _dummy = new THREE.Object3D();
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _color = new THREE.Color();

export const MENU_ORBIT_FOCAL_POINT = new THREE.Vector3(0, 14.2, 0);
export const MENU_ORBIT_RADIUS = 50.5;
export const MENU_ORBIT_HEIGHT = 33.5;
export const MENU_ORBIT_SPEED = 0.052; // rad/s (~121s full 360-degree sweep)
export const MENU_ORBIT_INITIAL_ANGLE = Math.PI * 0.5;

type BirdState = 'soaring' | 'landing' | 'perched' | 'takeoff';

interface ShowcaseBird {
  root: THREE.Group;
  wingL: THREE.Object3D;
  wingR: THREE.Object3D;
  head: THREE.Object3D;
  state: BirdState;
  stateTimer: number;
  orbitAngle: number;
  orbitSpeed: number;
  orbitRadius: number;
  cruiseHeight: number;
  heightPhase: number;
  flapPhase: number;
  perchIndex: number | null;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
}

interface ShowcaseMobActor {
  rig: MobRig;
  profile: MobProfile;
  homeX: number;
  homeZ: number;
  homeRadius: number;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  targetYaw: number;
  mode: 'idle' | 'graze' | 'walk' | 'hop';
  modeTimer: number;
  animTime: number;
  walkSpeed: number;
  hopPhase: number;
  isHostile: boolean;
}

interface CloudCluster {
  group: THREE.Group;
  angle: number;
  radius: number;
  baseY: number;
  speed: number;
  bobPhase: number;
  bobAmp: number;
}

interface SplashDrop {
  originX: number;
  originY: number;
  originZ: number;
  phase: number;
  speed: number;
  spreadX: number;
  spreadZ: number;
}

function createProceduralFlowTexture(kind: 'water' | 'waterfall' | 'lava'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (kind === 'lava') {
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 0, 64, 64);
    const streaks = [
      { x: 4, y: 8, w: 18, h: 12, c: '#f97316' },
      { x: 28, y: 20, w: 22, h: 14, c: '#fb923c' },
      { x: 10, y: 38, w: 26, h: 12, c: '#fde047' },
      { x: 40, y: 46, w: 18, h: 10, c: '#facc15' },
      { x: 18, y: 2, w: 16, h: 10, c: '#9a3412' },
      { x: 46, y: 12, w: 12, h: 14, c: '#7c2d12' },
    ];
    for (const s of streaks) {
      ctx.fillStyle = s.c;
      ctx.fillRect(s.x, s.y, s.w, s.h);
    }
  } else if (kind === 'waterfall') {
    const grad = ctx.createLinearGradient(0, 0, 64, 0);
    grad.addColorStop(0, '#0ea5e9');
    grad.addColorStop(0.5, '#38bdf8');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 64; x += 6) {
      ctx.fillStyle = x % 12 === 0 ? 'rgba(224,242,254,0.72)' : 'rgba(186,230,253,0.45)';
      const offset = (x * 7) % 32;
      ctx.fillRect(x, offset, 3, 24);
      ctx.fillRect(x + 1, (offset + 34) % 64, 2, 18);
    }
  } else {
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(125,211,252,0.55)' : 'rgba(56,189,248,0.42)';
      ctx.fillRect(0, y, 64, 3);
      ctx.fillStyle = 'rgba(224,242,254,0.38)';
      ctx.fillRect((y * 3) % 48, y + 1, 14, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

function createSkyDomeMesh(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(210, 28, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x2890e8) },
      uHorizon: { value: new THREE.Color(0xa6e1fa) },
      uNadir: { value: new THREE.Color(0xcceeff) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uNadir;
      varying vec3 vWorldDir;
      void main() {
        float h = vWorldDir.y;
        vec3 col;
        if (h >= 0.0) {
          float t = pow(clamp(h, 0.0, 1.0), 0.55);
          col = mix(uHorizon, uZenith, t);
        } else {
          float t = pow(clamp(-h, 0.0, 1.0), 0.7);
          col = mix(uHorizon, uNadir, t);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  return mesh;
}

function createBirdModel(palette: { body: number; wing: number; accent: number }): {
  root: THREE.Group;
  wingL: THREE.Object3D;
  wingR: THREE.Object3D;
  head: THREE.Object3D;
} {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: palette.body, roughness: 0.78 });
  const wingMat = new THREE.MeshStandardMaterial({ color: palette.wing, roughness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: palette.accent, roughness: 0.65 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 });

  // Primary silhouette: sculpted voxel bird body
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.68), bodyMat);
  body.position.set(0, 0.22, 0);
  root.add(body);

  // Tail feathers
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.36), accentMat);
  tail.position.set(0, 0.24, -0.46);
  tail.rotation.x = 0.22;
  root.add(tail);

  // Articulated head + beak
  const head = new THREE.Group();
  head.position.set(0, 0.34, 0.34);
  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.28), bodyMat);
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.18), accentMat);
  crest.position.set(0, 0.15, -0.02);
  const beak = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.18), beakMat);
  beak.position.set(0, -0.02, 0.2);
  head.add(headBox, crest, beak);
  root.add(head);

  // Articulated left & right wings pivoted cleanly at shoulders
  const wingL = new THREE.Group();
  wingL.position.set(-0.21, 0.27, 0.02);
  const wingLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.42), wingMat);
  wingLMesh.position.set(-0.34, 0, 0);
  wingL.add(wingLMesh);
  root.add(wingL);

  const wingR = new THREE.Group();
  wingR.position.set(0.21, 0.27, 0.02);
  const wingRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.42), wingMat);
  wingRMesh.position.set(0.34, 0, 0);
  wingR.add(wingRMesh);
  root.add(wingR);

  return { root, wingL, wingR, head };
}

/**
 * Self-contained Living 3D Main Menu Showcase Scene.
 * Renders the ONE continuous 4-biome floating island with a fixed-orbit 360-degree camera,
 * swaying foliage, flowing rivers/waterfalls, drifting cloud sea, flying/perching birds,
 * and existing BLOCKVERSE passive & distant hostile mobs.
 */
export class MenuShowcaseScene {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly worldData: ShowcaseWorldData;

  private sunLight: THREE.DirectionalLight;
  private foliageMesh: THREE.InstancedMesh;
  private foliageItems: FoliagePlacement[];
  private waterTex: THREE.CanvasTexture | null;
  private waterfallTex: THREE.CanvasTexture | null;
  private lavaTex: THREE.CanvasTexture | null;
  private lavaMat: THREE.MeshStandardMaterial;
  private splashMesh: THREE.InstancedMesh;
  private splashDrops: SplashDrop[] = [];
  private clouds: CloudCluster[] = [];
  private birds: ShowcaseBird[] = [];
  private occupiedPerches = new Set<number>();
  private mobs: ShowcaseMobActor[] = [];
  private lanternGlowMats: THREE.MeshBasicMaterial[] = [];

  private orbitAngle = MENU_ORBIT_INITIAL_ANGLE;
  private elapsed = 0;
  private disposed = false;

  constructor(
    atlasTexture: THREE.CanvasTexture,
    envMapTex: THREE.Texture | null,
    aspect: number,
    quality: GraphicsQuality,
    isSoftwareGl: boolean
  ) {
    this.camera = new THREE.PerspectiveCamera(44, Math.max(0.25, aspect), 0.5, 340);
    this.camera.up.set(0, 1, 0);

    // Horizon-matched bright azure fog & background (zero black void possible)
    this.scene.background = new THREE.Color(0x9bdaf9);
    this.scene.fog = new THREE.FogExp2(0xa4dff9, 0.0046);
    if (envMapTex) {
      this.scene.environment = envMapTex;
      this.scene.environmentIntensity = 0.6;
    }

    // Bright sunlit sky dome
    this.scene.add(createSkyDomeMesh());

    // Warm key sun light + cool azure/emerald hemisphere fill
    const hemi = new THREE.HemisphereLight(0xbbe6ff, 0x3b6c46, 1.05);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 2.05);
    this.sunLight.position.set(42, 68, 34);
    this.sunLight.target.position.copy(MENU_ORBIT_FOCAL_POINT);
    this.scene.add(this.sunLight, this.sunLight.target);
    this.sunLight.shadow.camera.left = -42;
    this.sunLight.shadow.camera.right = 42;
    this.sunLight.shadow.camera.top = 42;
    this.sunLight.shadow.camera.bottom = -42;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 150;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.configureQuality(quality, isSoftwareGl);

    // Subtle rim backlight to separate crystal spires & sunlit peaks
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rimLight.position.set(-48, 32, -42);
    this.scene.add(rimLight);

    // Build continuous 4-biome floating voxel island
    this.worldData = buildShowcaseWorldData();
    const { opaqueGeo, waterGeo, lavaGeo } = buildShowcaseTerrainGeometries(this.worldData);

    const terrainMat = new THREE.MeshStandardMaterial({
      map: atlasTexture,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.03,
      alphaTest: 0.5,
    });
    const terrainMesh = new THREE.Mesh(opaqueGeo, terrainMat);
    terrainMesh.castShadow = !isSoftwareGl && quality !== 'low';
    terrainMesh.receiveShadow = true;
    this.scene.add(terrainMesh);

    // Animated turquoise river water
    this.waterTex = createProceduralFlowTexture('water');
    const waterMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.84,
      roughness: 0.16,
      metalness: 0.15,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.receiveShadow = true;
    this.scene.add(waterMesh);

    // Glowing molten orange-gold lava rivers & volcanic vents
    this.lavaTex = createProceduralFlowTexture('lava');
    this.lavaMat = new THREE.MeshStandardMaterial({
      map: this.lavaTex,
      color: 0xff8c24,
      emissive: new THREE.Color(0xff5a00),
      emissiveMap: this.lavaTex,
      emissiveIntensity: 1.55,
      roughness: 0.45,
      metalness: 0.05,
    });
    const lavaMesh = new THREE.Mesh(lavaGeo, this.lavaMat);
    this.scene.add(lavaMesh);

    // Warm non-shadowing volcanic & citadel point lights for vibrant biome character
    for (const lp of this.worldData.lavaLightPoints) {
      const pl = new THREE.PointLight(0xff6b1a, 4.5, 22, 1.6);
      pl.position.set(lp.x, lp.y, lp.z);
      this.scene.add(pl);
    }
    const citadelGlow = new THREE.PointLight(0xfde047, 3.6, 26, 1.5);
    citadelGlow.position.set(0, 32, -20);
    this.scene.add(citadelGlow);

    // Subtle glowing lantern halos on huts & golden citadel
    const haloGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    for (const pt of this.worldData.lanternPoints) {
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.55,
      });
      this.lanternGlowMats.push(haloMat);
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(pt.x, pt.y, pt.z);
      this.scene.add(halo);
    }

    // Translucent electric-blue crystal ice spires on the right quadrant (+X)
    this.buildCrystalSpires(!isSoftwareGl && quality !== 'low');

    // Animated waterfall curtains & splash spray mist
    this.waterfallTex = createProceduralFlowTexture('waterfall');
    this.buildWaterfalls();
    this.splashMesh = this.buildWaterfallSplashes();
    this.scene.add(this.splashMesh);

    // Swaying instanced tree canopies, palm fronds, and grass tufts
    this.foliageItems = this.worldData.foliage;
    const foliageGeo = new THREE.BoxGeometry(1, 1, 1);
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.02,
    });
    this.foliageMesh = new THREE.InstancedMesh(
      foliageGeo,
      foliageMat,
      Math.max(1, this.foliageItems.length)
    );
    this.foliageMesh.castShadow = !isSoftwareGl && quality !== 'low';
    this.foliageMesh.receiveShadow = true;
    this.foliageMesh.frustumCulled = false;
    for (let i = 0; i < this.foliageItems.length; i++) {
      const item = this.foliageItems[i];
      _color.setHex(item.colorHex);
      this.foliageMesh.setColorAt(i, _color);
    }
    if (this.foliageMesh.instanceColor) {
      this.foliageMesh.instanceColor.needsUpdate = true;
    }
    this.updateFoliageMatrices(0);
    this.scene.add(this.foliageMesh);

    // Multi-layer drifting cloud sea (upper sky clouds + lower rim cloud collar)
    this.buildCloudSea();

    // Flying & tree-perching voxel bird flock
    this.buildBirds();

    // Existing BLOCKVERSE passive wildlife & distant hostile mobs
    this.buildShowcaseMobs(!isSoftwareGl && quality !== 'low');

    // Lock initial camera pose immediately so first rendered frame is perfectly framed
    this.syncCameraOrbit();
  }

  private buildCrystalSpires(castShadow: boolean) {
    const group = new THREE.Group();
    const crystalGeo = new THREE.ConeGeometry(1, 1, 5, 1);
    crystalGeo.translate(0, 0.5, 0);

    for (const sp of this.worldData.crystalSpires) {
      const mat = new THREE.MeshPhysicalMaterial({
        color: sp.colorHex,
        emissive: new THREE.Color(0x0c4a6e),
        emissiveIntensity: 0.35,
        roughness: 0.14,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
        transparent: true,
        opacity: 0.88,
        flatShading: true,
      });

      // Composite 3-part crystal cluster (main spire + 2 faceted side shards)
      const cluster = new THREE.Group();
      cluster.position.set(sp.x, sp.y, sp.z);

      const main = new THREE.Mesh(crystalGeo, mat);
      main.scale.set(sp.radius, sp.height, sp.radius);
      main.rotation.set(sp.tiltX, sp.rotY, sp.tiltZ);
      main.castShadow = castShadow;
      main.receiveShadow = true;
      cluster.add(main);

      const shardA = new THREE.Mesh(crystalGeo, mat);
      shardA.scale.set(sp.radius * 0.58, sp.height * 0.62, sp.radius * 0.58);
      shardA.position.set(sp.radius * 0.55, 0, sp.radius * 0.25);
      shardA.rotation.set(sp.tiltX + 0.18, sp.rotY + 1.1, sp.tiltZ - 0.24);
      shardA.castShadow = castShadow;
      cluster.add(shardA);

      const shardB = new THREE.Mesh(crystalGeo, mat);
      shardB.scale.set(sp.radius * 0.46, sp.height * 0.48, sp.radius * 0.46);
      shardB.position.set(-sp.radius * 0.48, 0, -sp.radius * 0.3);
      shardB.rotation.set(sp.tiltX - 0.16, sp.rotY + 2.3, sp.tiltZ + 0.2);
      cluster.add(shardB);

      group.add(cluster);
    }

    this.scene.add(group);
  }

  private buildWaterfalls() {
    const group = new THREE.Group();
    for (const wf of this.worldData.waterfalls) {
      const h = Math.max(1.2, wf.topY - wf.bottomY);
      const geo = new THREE.PlaneGeometry(wf.width, h, 2, 4);
      const mat = new THREE.MeshStandardMaterial({
        map: this.waterfallTex,
        color: wf.icy ? 0xbae6fd : 0x38bdf8,
        emissive: new THREE.Color(wf.icy ? 0x38bdf8 : 0x0284c7),
        emissiveIntensity: 0.22,
        transparent: true,
        opacity: 0.84,
        roughness: 0.18,
        metalness: 0.1,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(wf.x, wf.bottomY + h * 0.5, wf.z);
      mesh.rotation.y = Math.atan2(wf.facingX, wf.facingZ);
      group.add(mesh);
    }
    this.scene.add(group);
  }

  private buildWaterfallSplashes(): THREE.InstancedMesh {
    const countPerWaterfall = 8;
    const total = Math.max(1, this.worldData.waterfallSplashes.length * countPerWaterfall);
    const geo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.72,
      roughness: 0.9,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, total);
    mesh.frustumCulled = false;

    for (let i = 0; i < this.worldData.waterfallSplashes.length; i++) {
      const pt = this.worldData.waterfallSplashes[i];
      for (let j = 0; j < countPerWaterfall; j++) {
        const a = (j / countPerWaterfall) * Math.PI * 2;
        this.splashDrops.push({
          originX: pt.x + Math.cos(a) * 0.85,
          originY: pt.y,
          originZ: pt.z + Math.sin(a) * 0.65,
          phase: (i * 1.7 + j * 0.78) % (Math.PI * 2),
          speed: 1.7 + (j % 3) * 0.42,
          spreadX: Math.cos(a) * 0.55,
          spreadZ: Math.sin(a) * 0.45,
        });
      }
    }
    return mesh;
  }

  private buildCloudSea() {
    const cloudMatUpper = new THREE.MeshStandardMaterial({
      color: 0xf8fcff,
      emissive: new THREE.Color(0xe0f2fe),
      emissiveIntensity: 0.16,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.92,
    });
    const cloudMatLower = new THREE.MeshStandardMaterial({
      color: 0xf0f9ff,
      emissive: new THREE.Color(0xdbeafe),
      emissiveIntensity: 0.22,
      roughness: 0.98,
      metalness: 0.0,
      transparent: true,
      opacity: 0.86,
    });
    const puffGeo = new THREE.BoxGeometry(1, 1, 1);

    const makeCluster = (
      mat: THREE.MeshStandardMaterial,
      scaleW: number,
      scaleH: number,
      puffs: number
    ) => {
      const g = new THREE.Group();
      for (let i = 0; i < puffs; i++) {
        const m = new THREE.Mesh(puffGeo, mat);
        const ox = (i - (puffs - 1) / 2) * (scaleW * 0.52);
        const oz = Math.sin(i * 2.1) * (scaleW * 0.28);
        const oy = Math.cos(i * 1.7) * (scaleH * 0.3);
        const sx = scaleW * (0.72 + (i % 2) * 0.35);
        const sy = scaleH * (0.75 + ((i + 1) % 2) * 0.35);
        const sz = scaleW * (0.65 + ((i + 2) % 3) * 0.2);
        m.scale.set(sx, sy, sz);
        m.position.set(ox, oy, oz);
        g.add(m);
      }
      return g;
    };

    // 1. Lower cloud collar cushioning & encircling the entire floating island (prevents any empty void!)
    const lowerCount = 26;
    for (let i = 0; i < lowerCount; i++) {
      const angle = (i / lowerCount) * Math.PI * 2;
      const ring = i % 2 === 0 ? 40 : 56;
      const g = makeCluster(cloudMatLower, 11 + (i % 3) * 4, 4.2 + (i % 2) * 1.8, 4);
      this.scene.add(g);
      this.clouds.push({
        group: g,
        angle,
        radius: ring + (i % 4) * 3.5,
        baseY: 2.5 + (i % 3) * 2.4,
        speed: 0.008 + (i % 4) * 0.0022,
        bobPhase: i * 0.85,
        bobAmp: 0.45,
      });
    }

    // 2. Soft floor cloud blanket deep beneath the island so even downward glimpses see fluffy clouds
    const floorCloudGeo = new THREE.CylinderGeometry(130, 145, 2, 24);
    const floorCloudMat = new THREE.MeshBasicMaterial({
      color: 0xdff2fe,
      transparent: true,
      opacity: 0.85,
    });
    const floorCloud = new THREE.Mesh(floorCloudGeo, floorCloudMat);
    floorCloud.position.set(0, -5, 0);
    this.scene.add(floorCloud);

    // 3. Upper drifting sky clouds at varying altitudes
    const upperCount = 16;
    for (let i = 0; i < upperCount; i++) {
      const angle = (i / upperCount) * Math.PI * 2 + 0.2;
      const g = makeCluster(cloudMatUpper, 8.5 + (i % 3) * 3.2, 2.8 + (i % 2) * 1.1, 3);
      this.scene.add(g);
      this.clouds.push({
        group: g,
        angle,
        radius: 36 + (i % 5) * 12,
        baseY: 36 + (i % 4) * 3.5,
        speed: 0.015 + (i % 3) * 0.005,
        bobPhase: i * 1.3,
        bobAmp: 0.35,
      });
    }

    this.updateClouds(0);
  }

  private buildBirds() {
    const palettes = [
      { body: 0xef4444, wing: 0x2563eb, accent: 0xfacc15 }, // Tropical macaw
      { body: 0x38bdf8, wing: 0x0284c7, accent: 0xfef08a }, // Sky kingfisher
      { body: 0xf8fafc, wing: 0xcbd5e1, accent: 0x64748b }, // Snowy gull
      { body: 0x22c55e, wing: 0x15803d, accent: 0xf97316 }, // Emerald jungle parrot
      { body: 0xf59e0b, wing: 0xd97706, accent: 0xfef3c7 }, // Golden sunbird
    ];

    const birdCount = 11;
    for (let i = 0; i < birdCount; i++) {
      const { root, wingL, wingR, head } = createBirdModel(palettes[i % palettes.length]);
      const angle = (i / birdCount) * Math.PI * 2;
      const radius = 12 + (i % 5) * 4.8;
      const cruiseHeight = 23 + (i % 4) * 3.8;
      const startX = Math.cos(angle) * radius;
      const startZ = Math.sin(angle) * radius;
      root.position.set(startX, cruiseHeight, startZ);
      this.scene.add(root);

      this.birds.push({
        root,
        wingL,
        wingR,
        head,
        state: 'soaring',
        stateTimer: 4 + (i * 2.3) % 10,
        orbitAngle: angle,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.24 + (i % 4) * 0.06),
        orbitRadius: radius,
        cruiseHeight,
        heightPhase: i * 1.15,
        flapPhase: i * 0.9,
        perchIndex: null,
        startPos: new THREE.Vector3(startX, cruiseHeight, startZ),
        targetPos: new THREE.Vector3(startX, cruiseHeight, startZ),
        pos: new THREE.Vector3(startX, cruiseHeight, startZ),
        vel: new THREE.Vector3(),
        yaw: 0,
      });
    }
  }

  private buildShowcaseMobs(castShadow: boolean) {
    for (let i = 0; i < this.worldData.mobSpawns.length; i++) {
      const sp = this.worldData.mobSpawns[i];
      const profile = MOB_PROFILES[sp.species];
      if (!profile) continue;
      const rig = buildMobRig(profile, sp.variant, sp.markVariant, false);
      rig.root.position.set(sp.x, sp.y, sp.z);
      rig.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = castShadow;
          obj.receiveShadow = true;
        }
      });
      this.scene.add(rig.root);

      const initialYaw = (i * 1.4) % (Math.PI * 2);
      rig.root.rotation.y = initialYaw;

      this.mobs.push({
        rig,
        profile,
        homeX: sp.x,
        homeZ: sp.z,
        homeRadius: sp.homeRadius,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        targetX: sp.x,
        targetZ: sp.z,
        yaw: initialYaw,
        targetYaw: initialYaw,
        mode: i % 3 === 0 ? 'graze' : 'idle',
        modeTimer: 1.5 + (i % 4) * 1.2,
        animTime: i * 1.7,
        walkSpeed: Math.min(1.35, Math.max(0.65, profile.walkSpeed * 0.55)),
        hopPhase: i * 0.9,
        isHostile: sp.isHostile,
      });
    }
  }

  public configureQuality(quality: GraphicsQuality, isSoftwareGl: boolean) {
    const shadows = !isSoftwareGl && quality !== 'low';
    this.sunLight.castShadow = shadows;
    const mapSize = quality === 'high' || quality === 'ultra' ? 1536 : 1024;
    if (this.sunLight.shadow.mapSize.width !== mapSize) {
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  public resize(width: number, height: number) {
    this.camera.aspect = Math.max(0.25, width / Math.max(1, height));
    this.camera.updateProjectionMatrix();
  }

  public getOrbitAngle(): number {
    return this.orbitAngle;
  }

  public getBirdStates(): BirdState[] {
    return this.birds.map((b) => b.state);
  }

  public getMobCount(): number {
    return this.mobs.length;
  }

  private syncCameraOrbit() {
    const cx = MENU_ORBIT_FOCAL_POINT.x + Math.cos(this.orbitAngle) * MENU_ORBIT_RADIUS;
    const cz = MENU_ORBIT_FOCAL_POINT.z + Math.sin(this.orbitAngle) * MENU_ORBIT_RADIUS;
    this.camera.position.set(cx, MENU_ORBIT_HEIGHT, cz);
    this.camera.lookAt(MENU_ORBIT_FOCAL_POINT);
  }

  private updateFoliageMatrices(t: number) {
    for (let i = 0; i < this.foliageItems.length; i++) {
      const f = this.foliageItems[i];
      const wave =
        Math.sin(t * 1.55 + f.phase + f.x * 0.14) * f.swayAmp +
        Math.cos(t * 0.95 + f.z * 0.12) * (f.swayAmp * 0.45);
      _dummy.position.set(f.x + wave * 0.45, f.y, f.z + wave * 0.25);
      _dummy.rotation.set(
        f.tiltX + wave * (f.kind === 'grass' ? 1.4 : 0.75),
        f.rotY,
        wave * (f.kind === 'palm_frond' ? 0.9 : 0.6)
      );
      _dummy.scale.set(f.scaleX, f.scaleY, f.scaleZ);
      _dummy.updateMatrix();
      this.foliageMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.foliageMesh.instanceMatrix.needsUpdate = true;
  }

  private updateClouds(t: number) {
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      const a = c.angle + t * c.speed;
      c.group.position.set(
        Math.cos(a) * c.radius,
        c.baseY + Math.sin(t * 0.45 + c.bobPhase) * c.bobAmp,
        Math.sin(a) * c.radius
      );
      c.group.rotation.y = -a + Math.PI * 0.5;
    }
  }

  private updateWaterfallSplashes(t: number) {
    for (let i = 0; i < this.splashDrops.length; i++) {
      const d = this.splashDrops[i];
      const cycle = ((t * d.speed + d.phase) % 1 + 1) % 1;
      const lift = Math.sin(cycle * Math.PI) * 1.15;
      const scale = Math.sin(cycle * Math.PI) * 0.95;
      _dummy.position.set(
        d.originX + d.spreadX * cycle,
        d.originY + lift,
        d.originZ + d.spreadZ * cycle
      );
      _dummy.rotation.set(cycle * 2, cycle * 3, 0);
      _dummy.scale.set(scale, scale, scale);
      _dummy.updateMatrix();
      this.splashMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.splashMesh.instanceMatrix.needsUpdate = true;
  }

  private pickFreePerch(birdPos: THREE.Vector3): number | null {
    const perches = this.worldData.treePerches;
    if (perches.length === 0) return null;
    let bestIdx: number | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < perches.length; i++) {
      if (this.occupiedPerches.has(i)) continue;
      const p: ShowcasePerchPoint = perches[i];
      const d = Math.hypot(p.x - birdPos.x, p.z - birdPos.z);
      if (d < 4 || d > 28) continue;
      const score = Math.abs(d - 14) + ((i * 17) % 7) * 0.8;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private updateBirds(dt: number) {
    const perches = this.worldData.treePerches;

    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      b.stateTimer -= dt;

      if (b.state === 'soaring') {
        b.orbitAngle += b.orbitSpeed * dt;
        const targetX = Math.cos(b.orbitAngle) * b.orbitRadius;
        const targetZ = Math.sin(b.orbitAngle) * b.orbitRadius;
        const targetY =
          b.cruiseHeight + Math.sin(this.elapsed * 0.8 + b.heightPhase) * 2.1;

        _vecA.set(targetX - b.pos.x, targetY - b.pos.y, targetZ - b.pos.z);
        const lerpAlpha = 1 - Math.exp(-3.2 * dt);
        b.pos.x += _vecA.x * lerpAlpha;
        b.pos.y += _vecA.y * lerpAlpha;
        b.pos.z += _vecA.z * lerpAlpha;

        if (Math.hypot(_vecA.x, _vecA.z) > 0.01) {
          const desiredYaw = Math.atan2(_vecA.x, _vecA.z);
          b.yaw = desiredYaw;
        }

        // Rhythmic wingbeats alternating with glides
        b.flapPhase += dt * 9.5;
        const glideMask = Math.sin(this.elapsed * 0.65 + b.heightPhase) > -0.3 ? 1 : 0.2;
        const wingAngle = Math.sin(b.flapPhase) * 0.62 * glideMask + 0.12;
        b.wingL.rotation.z = wingAngle;
        b.wingR.rotation.z = -wingAngle;
        b.head.rotation.y = Math.sin(this.elapsed * 1.4 + i) * 0.12;
        b.root.rotation.set(0, b.yaw, -Math.sign(b.orbitSpeed) * 0.18);

        if (b.stateTimer <= 0) {
          const perchIdx = this.pickFreePerch(b.pos);
          if (perchIdx !== null) {
            const p = perches[perchIdx];
            this.occupiedPerches.add(perchIdx);
            b.perchIndex = perchIdx;
            b.startPos.copy(b.pos);
            b.targetPos.set(p.x, p.y, p.z);
            b.state = 'landing';
            b.stateTimer = 2.6;
          } else {
            b.stateTimer = 4.5;
          }
        }
      } else if (b.state === 'landing') {
        const duration = 2.6;
        const progress = THREE.MathUtils.clamp(1 - b.stateTimer / duration, 0, 1);
        const ease = 1 - Math.pow(1 - progress, 3);
        _vecB.copy(b.pos);
        b.pos.lerpVectors(b.startPos, b.targetPos, ease);
        b.pos.y += Math.sin(progress * Math.PI) * 1.4;

        const dx = b.pos.x - _vecB.x;
        const dz = b.pos.z - _vecB.z;
        if (Math.hypot(dx, dz) > 0.001) {
          b.yaw = Math.atan2(dx, dz);
        }

        b.flapPhase += dt * 13.5;
        const wingAngle = Math.sin(b.flapPhase) * (0.72 * (1 - progress * 0.45)) + 0.18;
        b.wingL.rotation.z = wingAngle;
        b.wingR.rotation.z = -wingAngle;
        b.root.rotation.set(-0.18 * (1 - progress), b.yaw, 0);

        if (progress >= 1) {
          b.pos.copy(b.targetPos);
          b.state = 'perched';
          b.stateTimer = 3.5 + ((i * 1.9) % 4.0);
        }
      } else if (b.state === 'perched') {
        // Fold wings neatly and look around gently atop the tree canopy
        b.wingL.rotation.z = THREE.MathUtils.damp(b.wingL.rotation.z, -0.58, 8, dt);
        b.wingR.rotation.z = THREE.MathUtils.damp(b.wingR.rotation.z, 0.58, 8, dt);
        b.head.rotation.y = Math.sin(this.elapsed * 2.1 + i * 2.0) * 0.48;
        const tinyHop = Math.max(0, Math.sin(this.elapsed * 3.5 + i)) > 0.92 ? 0.1 : 0;
        b.root.rotation.set(0, b.yaw, 0);
        b.root.position.set(b.targetPos.x, b.targetPos.y + tinyHop, b.targetPos.z);

        if (b.stateTimer <= 0) {
          if (b.perchIndex !== null) {
            this.occupiedPerches.delete(b.perchIndex);
            b.perchIndex = null;
          }
          b.orbitAngle = Math.atan2(b.pos.z, b.pos.x);
          b.startPos.copy(b.pos);
          b.targetPos.set(
            Math.cos(b.orbitAngle + b.orbitSpeed * 2.2) * b.orbitRadius,
            b.cruiseHeight,
            Math.sin(b.orbitAngle + b.orbitSpeed * 2.2) * b.orbitRadius
          );
          b.state = 'takeoff';
          b.stateTimer = 2.0;
        }
        continue;
      } else if (b.state === 'takeoff') {
        const duration = 2.0;
        const progress = THREE.MathUtils.clamp(1 - b.stateTimer / duration, 0, 1);
        const ease = progress * progress * (3 - 2 * progress);
        _vecB.copy(b.pos);
        b.pos.lerpVectors(b.startPos, b.targetPos, ease);
        b.pos.y += Math.sin(progress * Math.PI) * 1.1;

        const dx = b.pos.x - _vecB.x;
        const dz = b.pos.z - _vecB.z;
        if (Math.hypot(dx, dz) > 0.001) {
          b.yaw = Math.atan2(dx, dz);
        }

        b.flapPhase += dt * 15.0;
        const wingAngle = Math.sin(b.flapPhase) * 0.78;
        b.wingL.rotation.z = wingAngle;
        b.wingR.rotation.z = -wingAngle;
        b.root.rotation.set(0.22 * (1 - progress), b.yaw, 0);

        if (progress >= 1) {
          b.orbitAngle = Math.atan2(b.pos.z, b.pos.x);
          b.state = 'soaring';
          b.stateTimer = 6.5 + ((i * 2.7) % 8.5);
        }
      }

      b.root.position.copy(b.pos);
    }
  }

  private pickWalkTarget(m: ShowcaseMobActor): { x: number; z: number } | null {
    for (let attempt = 0; attempt < 8; attempt++) {
      const a = ((m.animTime * 1.7 + attempt * 0.9) % (Math.PI * 2));
      const r = 1.2 + ((attempt * 0.67) % Math.max(1.5, m.homeRadius));
      const nx = m.homeX + Math.cos(a) * r;
      const nz = m.homeZ + Math.sin(a) * r;
      if (!this.worldData.isWalkableSolid(nx, nz)) continue;
      const ny = this.worldData.getSurfaceY(nx, nz);
      if (ny === null) continue;
      if (Math.abs(ny + 1 - m.y) > 1.2) continue;
      return { x: nx, z: nz };
    }
    return null;
  }

  private updateMobs(dt: number) {
    for (let i = 0; i < this.mobs.length; i++) {
      const m = this.mobs[i];
      m.animTime += dt;
      m.modeTimer -= dt;

      let speedRatio = 0;
      let action: MobAnimAction = 'idle';
      let vy = 0;
      let onGround = true;

      if (m.modeTimer <= 0) {
        const pick = Math.abs(Math.sin(m.animTime * 3.1 + i * 1.9));
        if (m.profile.hops) {
          m.mode = pick > 0.35 ? 'hop' : 'idle';
          m.modeTimer = 2.2 + pick * 2.6;
        } else if (pick < 0.45) {
          const target = this.pickWalkTarget(m);
          if (target) {
            m.targetX = target.x;
            m.targetZ = target.z;
            m.mode = 'walk';
            m.modeTimer = 3.2 + pick * 2.5;
          } else {
            m.mode = 'idle';
            m.modeTimer = 2.0;
          }
        } else if (pick < 0.75 && !m.isHostile) {
          m.mode = 'graze';
          m.modeTimer = 2.8 + pick * 2.4;
        } else {
          m.mode = 'idle';
          m.targetYaw = m.yaw + (pick - 0.5) * 1.8;
          m.modeTimer = 2.0 + pick * 2.2;
        }
      }

      if (m.mode === 'walk') {
        const dx = m.targetX - m.x;
        const dz = m.targetZ - m.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.2) {
          m.mode = 'idle';
          m.modeTimer = 2.2;
        } else {
          const step = Math.min(dist, m.walkSpeed * dt);
          const nx = m.x + (dx / dist) * step;
          const nz = m.z + (dz / dist) * step;
          if (this.worldData.isWalkableSolid(nx, nz)) {
            const sy = this.worldData.getSurfaceY(nx, nz);
            if (sy !== null && Math.abs(sy + 1 - m.y) <= 1.25) {
              m.x = nx;
              m.z = nz;
              m.y = THREE.MathUtils.damp(m.y, sy + 1, 10, dt);
              m.targetYaw = Math.atan2(dx, dz);
              speedRatio = 0.72;
              action = 'walk';
            } else {
              m.mode = 'idle';
              m.modeTimer = 1.6;
            }
          } else {
            m.mode = 'idle';
            m.modeTimer = 1.6;
          }
        }
      } else if (m.mode === 'graze') {
        action = 'graze';
      } else if (m.mode === 'hop') {
        m.hopPhase += dt * 3.4;
        const hopWave = Math.max(0, Math.sin(m.hopPhase));
        const baseGround = (this.worldData.getSurfaceY(m.x, m.z) ?? m.y - 1) + 1;
        m.y = baseGround + hopWave * 0.75;
        vy = Math.cos(m.hopPhase) * 3.2;
        onGround = hopWave < 0.08;
        action = 'hop';
        speedRatio = 0.6;
      }

      // Smooth yaw & gentle natural head looking
      let dYaw = m.targetYaw - m.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      m.yaw += dYaw * (1 - Math.exp(-5.0 * dt));

      m.rig.root.position.set(m.x, m.y, m.z);
      m.rig.root.rotation.y = m.yaw;
      if (m.mode === 'idle') {
        m.rig.head.rotation.y = Math.sin(m.animTime * 1.15 + i * 2.1) * 0.34;
      } else {
        m.rig.head.rotation.y = THREE.MathUtils.damp(m.rig.head.rotation.y, 0, 6, dt);
      }

      animateMobRig(
        m.rig,
        m.profile,
        action,
        m.animTime,
        speedRatio,
        vy,
        onGround,
        0,
        0,
        dt
      );
    }
  }

  public update(dt: number) {
    if (this.disposed) return;
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    this.elapsed += safeDt;

    // 1. Continuous, slow, smooth 360-degree camera orbit locked onto the ONE showcase focal point
    this.orbitAngle = (this.orbitAngle + safeDt * MENU_ORBIT_SPEED) % (Math.PI * 2);
    this.syncCameraOrbit();

    // 2. Flowing water, cascading waterfalls, and pulsing lava rivers
    if (this.waterTex) {
      this.waterTex.offset.y = (this.waterTex.offset.y - safeDt * 0.28) % 1;
      this.waterTex.offset.x = Math.sin(this.elapsed * 0.5) * 0.06;
    }
    if (this.waterfallTex) {
      this.waterfallTex.offset.y = (this.waterfallTex.offset.y + safeDt * 0.95) % 1;
    }
    if (this.lavaTex) {
      this.lavaTex.offset.y = (this.lavaTex.offset.y - safeDt * 0.12) % 1;
    }
    this.lavaMat.emissiveIntensity = 1.45 + Math.sin(this.elapsed * 2.1) * 0.25;

    // Subtle warm lantern shimmer on citadel & valley huts
    for (let i = 0; i < this.lanternGlowMats.length; i++) {
      this.lanternGlowMats[i].opacity = 0.45 + Math.sin(this.elapsed * 2.8 + i * 1.3) * 0.14;
    }

    // 3. Gentle wind sway on trees, leaves, palm fronds, and grass
    this.updateFoliageMatrices(this.elapsed);

    // 4. Waterfall spray mist
    this.updateWaterfallSplashes(this.elapsed);

    // 5. Slowly drifting sky & lower cloud sea
    this.updateClouds(this.elapsed);

    // 6. Flying & tree-perching birds
    this.updateBirds(safeDt);

    // 7. Existing BLOCKVERSE passive & distant hostile mobs
    this.updateMobs(safeDt);
  }

  public render(renderer: THREE.WebGLRenderer) {
    if (this.disposed) return;
    renderer.render(this.scene, this.camera);
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;

    for (const m of this.mobs) {
      this.scene.remove(m.rig.root);
      disposeMobRig(m.rig);
    }
    this.mobs = [];

    this.waterTex?.dispose();
    this.waterfallTex?.dispose();
    this.lavaTex?.dispose();

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
          disposedGeos.add(mesh.geometry);
          mesh.geometry.dispose();
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if (mat && !disposedMats.has(mat)) {
            disposedMats.add(mat);
            mat.dispose();
          }
        }
      }
    });

    this.sunLight.shadow.map?.dispose();
    this.scene.clear();
  }
}
