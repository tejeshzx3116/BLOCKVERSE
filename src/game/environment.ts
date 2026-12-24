import * as THREE from 'three';
import { BIOME_DEFS, BiomeWeatherKind } from './biomes';
import { GRAPHICS_PRESETS } from './graphicsProfile';
import { BiomeType, DimensionId, GraphicsQuality, WeatherMode } from './types';

// Reusable colors/vectors to avoid GC in render loop
const _skyColor = new THREE.Color();
const _sunColor = new THREE.Color();
const _hemiSky = new THREE.Color();
const _hemiGround = new THREE.Color();
const _horizonGlow = new THREE.Color();
const _zenithColor = new THREE.Color();
const _tmpVertColor = new THREE.Color();
const _underwaterFogColor = new THREE.Color();
const _caveFogColor = new THREE.Color('#121824');
const _caveHemiSky = new THREE.Color('#303d52');
const _caveHemiGround = new THREE.Color('#1b1d26');
const _warmBounceGround = new THREE.Color('#666d4a');
const _nightGround = new THREE.Color('#142038');
const _underwaterSunTint = new THREE.Color('#56c8e6');
const _underwaterHemiSky = new THREE.Color('#3aa3c7');
const _underwaterHemiGround = new THREE.Color('#0c384d');
const _dummy = new THREE.Object3D();

const COLOR_DAY_SKY = new THREE.Color('#7bc6ff');
const COLOR_DAY_ZENITH = new THREE.Color('#2364d2');
const COLOR_DAWN_SKY = new THREE.Color('#ffa060');
const COLOR_DAWN_ZENITH = new THREE.Color('#3f4685');
const COLOR_DUSK_HORIZON = new THREE.Color('#ff734a');
const COLOR_NIGHT_SKY = new THREE.Color('#101d3b');
const COLOR_NIGHT_ZENITH = new THREE.Color('#040915');
const COLOR_RAIN_SKY = new THREE.Color('#5c6f85');
const COLOR_RAIN_ZENITH = new THREE.Color('#354457');

const COLOR_UW_DAY = new THREE.Color('#136987');
const COLOR_UW_DUSK = new THREE.Color('#144d63');
const COLOR_UW_NIGHT = new THREE.Color('#062436');

const COLOR_SUN_DAY = new THREE.Color('#fff3d1');
const COLOR_SUN_DAWN = new THREE.Color('#ff984a');
const COLOR_MOON_LIGHT = new THREE.Color('#8cb7f5');

const _targetBiomeSky = new THREE.Color();
const _targetBiomeZenith = new THREE.Color();
const _targetBiomeFog = new THREE.Color();
const COLOR_SAND_HAZE = new THREE.Color('#d7b179');
const COLOR_ASH_HAZE = new THREE.Color('#5a3930');
const COLOR_SNOW_STREAK = new THREE.Color('#f1f5f9');
const COLOR_RAIN_STREAK = new THREE.Color('#add4f8');
const COLOR_SAND_STREAK = new THREE.Color('#e8c488');
const COLOR_ASH_STREAK = new THREE.Color('#f97316');
const COLOR_LIGHTNING_FLASH = new THREE.Color('#dbeafe');

function createRadialGlowTexture(innerHex: string, outerHex: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.32, outerHex);
  grad.addColorStop(1, 'rgba(255, 220, 140, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class EnvironmentSystem {
  public static readonly CREATIVE_MIDDAY_TIME = 0.5;
  public timeOfDay = 0.34;
  public dayCount = 1;
  public isRaining = false;

  private weatherTimer = 90;
  private weatherMode: WeatherMode = 'dynamic';
  private dayDurationSeconds = 360;

  private scene: THREE.Scene;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyGroup: THREE.Group;
  private skyDome: THREE.Mesh;
  private skyDomePosAttr: THREE.BufferAttribute;
  private skyDomeColorAttr: THREE.BufferAttribute;
  private sunMesh: THREE.Mesh;
  private sunHalo: THREE.Sprite;
  private sunHaloMat: THREE.SpriteMaterial;
  private sunHaloTex: THREE.CanvasTexture;
  private moonMesh: THREE.Mesh;
  private stars: THREE.Points;
  private starMaterial: THREE.PointsMaterial;

  private cloudsLowMesh: THREE.InstancedMesh;
  private cloudsHighMesh: THREE.InstancedMesh;
  private cloudLowOffsets: Array<{ x: number; y: number; z: number; sx: number; sz: number; speed: number }> = [];
  private cloudHighOffsets: Array<{ x: number; y: number; z: number; sx: number; sz: number; speed: number }> = [];

  private rainMesh: THREE.LineSegments;
  private rainPositions: Float32Array;
  private maxRainCount = 420;
  private activeRainCount = 300;

  private fireflyMesh: THREE.Points;
  private fireflyPositions: Float32Array;
  private fireflyPhases: Float32Array;
  private fireflyMat: THREE.PointsMaterial;
  private fireflyCount = 42;
  private forceFireflies = false;

  private maxTorchLights = 8;
  private torchLights: THREE.PointLight[] = [];
  private heldTorchLight: THREE.PointLight;
  private topTorchPos: THREE.Vector3[] = [];
  private topTorchDist: number[] = [];

  private fog: THREE.Fog;
  private quality: GraphicsQuality = 'medium';
  private isSoftwareGl: boolean;
  private maxGpuTexSize = 2048;
  private cloudDetailEnabled = true;
  private customSkyTint: THREE.Color | null = null;
  private elapsedSec = 0;

  public currentDayFactor = 1;
  public currentSunColor = new THREE.Color('#fff3d1');
  public currentSkyColor = new THREE.Color('#7bc6ff');
  public currentSunDir = new THREE.Vector3(0.45, 0.82, -0.3).normalize();
  public currentSkyExposure = 1;
  public currentUnderwaterBlend = 0;

  private biomeSkyColor = new THREE.Color('#7ecbff');
  private biomeZenithColor = new THREE.Color('#2569d6');
  private biomeFogColor = new THREE.Color('#8cd0ff');
  private biomeFogScale = 1;
  private biomeSunScale = 1;
  private biomeAmbientBoost = 0;
  private activeWeatherKind: BiomeWeatherKind = 'rain';
  private lightningFlash = 0;
  private lightningTimer = 8;
  public onLightningFlash?: (intensity: number, distance: number) => void;
  private dimension: DimensionId = 'overworld';
  private voidCosmosGroup: THREE.Group;
  private voidDustMesh: THREE.Points;
  private voidDustMat: THREE.PointsMaterial;
  private voidNebulaSprites: THREE.Sprite[] = [];
  private voidPlanetMeshes: THREE.Mesh[] = [];
  private voidTextures: THREE.CanvasTexture[] = [];

  constructor(
    scene: THREE.Scene,
    quality: GraphicsQuality,
    isSoftwareGl: boolean,
    maxGpuTexSize = 2048
  ) {
    this.scene = scene;
    this.quality = quality;
    this.isSoftwareGl = isSoftwareGl;
    this.maxGpuTexSize = maxGpuTexSize;

    this.fog = new THREE.Fog('#7bc6ff', 30, 68);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color('#7bc6ff');

    // Warm sunlit directional key + cool sky / warm foliage ground bounce hemisphere fill
    this.hemiLight = new THREE.HemisphereLight('#b5dcff', '#666d4a', 0.86);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff3d1', 1.65);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Sky celestial group (follows player X/Z)
    this.skyGroup = new THREE.Group();
    this.scene.add(this.skyGroup);

    // Atmospheric sky gradient dome with smooth dawn/dusk horizon band
    const domeGeo = new THREE.SphereGeometry(156, 22, 14);
    const domePos = domeGeo.attributes.position as THREE.BufferAttribute;
    const domeColors = new Float32Array(domePos.count * 3);
    domeGeo.setAttribute('color', new THREE.BufferAttribute(domeColors, 3));
    const domeMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(domeGeo, domeMat);
    this.skyDome.renderOrder = -2;
    this.skyDomePosAttr = domePos;
    this.skyDomeColorAttr = domeGeo.attributes.color as THREE.BufferAttribute;
    this.skyGroup.add(this.skyDome);

    // Voxel Sun + soft atmospheric halo glow
    const sunGeo = new THREE.BoxGeometry(10.5, 10.5, 2);
    const sunMat = new THREE.MeshBasicMaterial({
      color: '#fff9cf',
      fog: false,
      depthTest: true,
      depthWrite: true,
    });
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.sunMesh.renderOrder = -1;
    this.skyGroup.add(this.sunMesh);

    this.sunHaloTex = createRadialGlowTexture(
      'rgba(255, 248, 200, 0.72)',
      'rgba(255, 200, 118, 0.24)'
    );
    this.sunHaloMat = new THREE.SpriteMaterial({
      map: this.sunHaloTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: true,
      depthWrite: false,
      fog: false,
      opacity: 0.75,
    });
    this.sunHalo = new THREE.Sprite(this.sunHaloMat);
    this.sunHalo.scale.set(42, 42, 1);
    this.sunHalo.renderOrder = -1;
    this.skyGroup.add(this.sunHalo);

    // Crisp Moon
    const moonGeo = new THREE.BoxGeometry(8, 8, 2);
    const moonMat = new THREE.MeshBasicMaterial({
      color: '#e2efff',
      fog: false,
      depthTest: true,
      depthWrite: true,
    });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.moonMesh.renderOrder = -1;
    this.skyGroup.add(this.moonMesh);

    // Night starfield
    const starCount = 320;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.86 + 0.14);
      const r = 142;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMaterial = new THREE.PointsMaterial({
      color: '#e6f0ff',
      size: 1.7,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMaterial);
    this.stars.renderOrder = -1;
    this.skyGroup.add(this.stars);

    // Dark cosmic Void sky elements (subtle navy/violet nebulae, distant shadowed planets/moons, sparse cosmic dust)
    this.voidCosmosGroup = new THREE.Group();
    this.voidCosmosGroup.visible = false;
    this.skyGroup.add(this.voidCosmosGroup);

    const nebTexA = createRadialGlowTexture('rgba(76, 29, 149, 0.24)', 'rgba(30, 27, 75, 0.12)');
    const nebTexB = createRadialGlowTexture('rgba(30, 58, 138, 0.2)', 'rgba(15, 23, 42, 0.08)');
    this.voidTextures.push(nebTexA, nebTexB);
    const nebDefs: Array<{ x: number; y: number; z: number; s: number; tex: THREE.CanvasTexture }> = [
      { x: -18, y: 42, z: -138, s: 120, tex: nebTexA },
      { x: 64, y: 28, z: -115, s: 96, tex: nebTexB },
      { x: -86, y: 54, z: 72, s: 108, tex: nebTexA },
      { x: 24, y: -36, z: -128, s: 112, tex: nebTexB },
    ];
    for (const nd of nebDefs) {
      const mat = new THREE.SpriteMaterial({
        map: nd.tex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        opacity: 0.72,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(nd.x, nd.y, nd.z);
      sp.scale.set(nd.s, nd.s * 0.72, 1);
      this.voidCosmosGroup.add(sp);
      this.voidNebulaSprites.push(sp);
    }

    // Distant shadowed planets & moons (low-poly silhouettes with faint navy-violet rim)
    const planetDefs = [
      { x: -95, y: 56, z: -135, r: 22, col: '#0b0c18', rim: '#3b2e66' },
      { x: 108, y: 42, z: -112, r: 11, col: '#0e1324', rim: '#2e3f6e' },
      { x: 46, y: 74, z: 124, r: 15, col: '#100c1e', rim: '#4c3575' },
    ];
    for (const pd of planetDefs) {
      const geo = new THREE.SphereGeometry(pd.r, 14, 12);
      const mat = new THREE.MeshBasicMaterial({ color: pd.col, fog: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pd.x, pd.y, pd.z);
      this.voidCosmosGroup.add(mesh);
      this.voidPlanetMeshes.push(mesh);

      // Subtle back-lit crescent halo ring
      const haloGeo = new THREE.RingGeometry(pd.r * 0.98, pd.r * 1.12, 24);
      const haloMat = new THREE.MeshBasicMaterial({
        color: pd.rim,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.22,
        fog: false,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(pd.x, pd.y, pd.z);
      halo.lookAt(0, 0, 0);
      this.voidCosmosGroup.add(halo);
      this.voidPlanetMeshes.push(halo);
    }

    // Subtle floating cosmic ash/dust specks
    const dustCount = isSoftwareGl ? 60 : 120;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 90;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 55 + 58;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.voidDustMat = new THREE.PointsMaterial({
      color: '#a78bfa',
      size: 1.5,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.45,
      fog: true,
    });
    this.voidDustMesh = new THREE.Points(dustGeo, this.voidDustMat);
    this.voidCosmosGroup.add(this.voidDustMesh);

    // 2-Layer Volumetric-Look Voxel Clouds
    const maxClouds = 48;
    const cloudLowGeo = new THREE.BoxGeometry(1, 2.0, 1);
    const cloudLowMat = new THREE.MeshLambertMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0.88,
      fog: true,
    });
    this.cloudsLowMesh = new THREE.InstancedMesh(cloudLowGeo, cloudLowMat, maxClouds);
    this.cloudsLowMesh.frustumCulled = false;

    const cloudHighGeo = new THREE.BoxGeometry(1, 1.35, 1);
    const cloudHighMat = new THREE.MeshLambertMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.62,
      fog: true,
    });
    this.cloudsHighMesh = new THREE.InstancedMesh(cloudHighGeo, cloudHighMat, maxClouds);
    this.cloudsHighMesh.frustumCulled = false;

    for (let i = 0; i < maxClouds; i++) {
      this.cloudLowOffsets.push({
        x: (Math.random() - 0.5) * 210,
        y: 102 + Math.random() * 6,
        z: (Math.random() - 0.5) * 210,
        sx: 8 + Math.random() * 14,
        sz: 6 + Math.random() * 11,
        speed: 0.75 + Math.random() * 0.65,
      });
      this.cloudHighOffsets.push({
        x: (Math.random() - 0.5) * 220,
        y: 112 + Math.random() * 7,
        z: (Math.random() - 0.5) * 220,
        sx: 12 + Math.random() * 18,
        sz: 7 + Math.random() * 13,
        speed: 0.45 + Math.random() * 0.4,
      });
    }
    this.scene.add(this.cloudsLowMesh);
    this.scene.add(this.cloudsHighMesh);

    // 3D Rain streaks around player
    this.rainPositions = new Float32Array(this.maxRainCount * 6);
    for (let i = 0; i < this.maxRainCount; i++) {
      const rx = (Math.random() - 0.5) * 34;
      const ry = Math.random() * 24;
      const rz = (Math.random() - 0.5) * 34;
      const idx = i * 6;
      this.rainPositions[idx] = rx;
      this.rainPositions[idx + 1] = ry;
      this.rainPositions[idx + 2] = rz;
      this.rainPositions[idx + 3] = rx - 0.09;
      this.rainPositions[idx + 4] = ry - 0.9;
      this.rainPositions[idx + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: '#add4f8',
      transparent: true,
      opacity: 0.56,
      fog: true,
    });
    this.rainMesh = new THREE.LineSegments(rainGeo, rainMat);
    this.rainMesh.visible = false;
    this.rainMesh.frustumCulled = false;
    this.scene.add(this.rainMesh);

    // Ambient floating firefly / sunlit pollen specks (High/Ultra or Add-on)
    this.fireflyPositions = new Float32Array(this.fireflyCount * 3);
    this.fireflyPhases = new Float32Array(this.fireflyCount);
    for (let i = 0; i < this.fireflyCount; i++) {
      this.fireflyPositions[i * 3] = (Math.random() - 0.5) * 26;
      this.fireflyPositions[i * 3 + 1] = (Math.random() - 0.3) * 10;
      this.fireflyPositions[i * 3 + 2] = (Math.random() - 0.5) * 26;
      this.fireflyPhases[i] = Math.random() * Math.PI * 2;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(this.fireflyPositions, 3));
    this.fireflyMat = new THREE.PointsMaterial({
      color: '#fde68a',
      size: 2.8,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: true,
    });
    this.fireflyMesh = new THREE.Points(ffGeo, this.fireflyMat);
    this.fireflyMesh.visible = false;
    this.fireflyMesh.frustumCulled = false;
    this.scene.add(this.fireflyMesh);

    // Pooled warm torch/lantern/lamp lights (up to 8 nearest active light sources, zero GC)
    for (let i = 0; i < this.maxTorchLights; i++) {
      const tl = new THREE.PointLight('#ffab48', 0, 16, 1.6);
      this.scene.add(tl);
      this.torchLights.push(tl);
      this.topTorchPos.push(new THREE.Vector3());
      this.topTorchDist.push(Infinity);
    }

    // Dedicated warm glow when player carries a torch/lantern/lamp in caves or at night
    this.heldTorchLight = new THREE.PointLight('#ffbc66', 0, 12, 1.5);
    this.scene.add(this.heldTorchLight);

    this.configureShadowQuality(quality);
  }

  public setMaxGpuTexSize(size: number) {
    if (size >= 512) {
      this.maxGpuTexSize = size;
    }
  }

  public setCloudDetail(enabled: boolean) {
    this.cloudDetailEnabled = enabled;
    const preset = GRAPHICS_PRESETS[this.quality];
    this.cloudsHighMesh.visible = enabled && preset.cloudLayers === 2;
  }

  public setForceFireflies(enabled: boolean) {
    this.forceFireflies = enabled;
  }

  public setSkyTint(hex?: string | null) {
    if (hex && /^#[0-9a-fA-F]{6}$/.test(hex)) {
      this.customSkyTint = new THREE.Color(hex);
    } else {
      this.customSkyTint = null;
    }
  }

  public configureShadowQuality(quality: GraphicsQuality) {
    this.quality = quality;
    const preset = GRAPHICS_PRESETS[quality];
    const allowShadows = !this.isSoftwareGl && preset.shadowsEnabled;
    this.sunLight.castShadow = allowShadows;

    // Clamp shadow map resolution safely to GPU capability (keeps Android stable & Ultra crisp)
    const maxSafe = Math.max(512, Math.min(4096, this.maxGpuTexSize));
    const mapSize = Math.min(preset.shadowMapSize, maxSafe);
    if (this.sunLight.shadow.mapSize.width !== mapSize) {
      this.sunLight.shadow.mapSize.width = mapSize;
      this.sunLight.shadow.mapSize.height = mapSize;
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    const d = preset.shadowRange;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 170;
    this.sunLight.shadow.bias =
      quality === 'ultra' ? -0.0003 : quality === 'high' ? -0.00042 : -0.0006;
    this.sunLight.shadow.normalBias =
      quality === 'ultra' ? 0.022 : quality === 'high' ? 0.028 : 0.04;
    this.sunLight.shadow.camera.updateProjectionMatrix();

    // Fog range matches view distance cleanly
    this.fog.near = preset.fogFar * 0.44;
    this.fog.far = preset.fogFar;

    this.sunHalo.visible = preset.skyGlow;
    this.cloudsLowMesh.count = Math.min(preset.cloudCount, this.cloudLowOffsets.length);
    this.cloudsHighMesh.count = Math.min(preset.cloudCount, this.cloudHighOffsets.length);
    this.cloudsHighMesh.visible = this.cloudDetailEnabled && preset.cloudLayers === 2;
    this.activeRainCount = preset.rainCount;
    this.rainMesh.geometry.setDrawRange(0, this.activeRainCount * 2);
  }

  public setWeatherMode(mode: WeatherMode) {
    this.weatherMode = mode;
    if (mode === 'clear') this.isRaining = false;
    if (mode === 'rain') this.isRaining = true;
  }

  public setDimension(dimension: DimensionId) {
    this.dimension = dimension;
    if (dimension === 'void' || dimension === 'end') {
      this.sunMesh.visible = false;
      this.moonMesh.visible = false;
      this.sunHalo.visible = false;
      this.stars.visible = true;
      this.cloudsLowMesh.visible = false;
      this.cloudsHighMesh.visible = false;
      this.voidCosmosGroup.visible = dimension === 'void';
    } else if (dimension === 'inferno') {
      this.sunMesh.visible = false;
      this.moonMesh.visible = false;
      this.sunHalo.visible = false;
      this.stars.visible = false;
      this.cloudsLowMesh.visible = true;
      this.cloudsHighMesh.visible = this.cloudDetailEnabled;
      this.voidCosmosGroup.visible = false;
    } else {
      const preset = GRAPHICS_PRESETS[this.quality];
      this.sunMesh.visible = true;
      this.moonMesh.visible = true;
      this.sunHalo.visible = preset.skyGlow;
      this.stars.visible = true;
      this.cloudsLowMesh.visible = true;
      this.cloudsHighMesh.visible = this.cloudDetailEnabled;
      this.voidCosmosGroup.visible = false;
    }
  }

  public isNight(): boolean {
    if (this.dimension === 'inferno') return false;
    if (this.dimension === 'void' || this.dimension === 'end') return true;
    return this.timeOfDay < 0.22 || this.timeOfDay > 0.78;
  }

  public getTimeLabel(): string {
    const t = this.timeOfDay;
    if (t >= 0.22 && t < 0.33) return 'Dawn';
    if (t >= 0.33 && t < 0.68) return 'Day';
    if (t >= 0.68 && t < 0.8) return 'Dusk';
    return 'Night';
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    torchPositions: THREE.Vector3[],
    advanceTime: boolean,
    skyExposureTarget = 1,
    underwaterTarget = 0,
    heldLightActive = false,
    biome: BiomeType = 'Plains'
  ) {
    this.elapsedSec += dt;
    const preset = GRAPHICS_PRESETS[this.quality];
    const bDef = BIOME_DEFS[biome] ?? BIOME_DEFS.Plains;
    this.activeWeatherKind = bDef.weatherKind;

    // Smoothly damp sky-exposure (caves/indoors) and underwater submersion transitions
    const dampDt = dt > 0 ? dt : 1;
    this.currentSkyExposure =
      dt > 0
        ? THREE.MathUtils.damp(this.currentSkyExposure, skyExposureTarget, 5.5, dampDt)
        : skyExposureTarget;
    this.currentUnderwaterBlend =
      dt > 0
        ? THREE.MathUtils.damp(this.currentUnderwaterBlend, underwaterTarget, 8.0, dampDt)
        : underwaterTarget;

    const skyExp = THREE.MathUtils.clamp(this.currentSkyExposure, 0, 1);
    const uw = THREE.MathUtils.clamp(this.currentUnderwaterBlend, 0, 1);

    if (advanceTime) {
      this.timeOfDay += dt / this.dayDurationSeconds;
      if (this.timeOfDay >= 1) {
        this.timeOfDay -= 1;
        this.dayCount += 1;
      }

      if (this.weatherMode === 'dynamic') {
        this.weatherTimer -= dt;
        if (this.weatherTimer <= 0) {
          this.isRaining = !this.isRaining;
          this.weatherTimer = this.isRaining
            ? 35 + Math.random() * 45
            : 85 + Math.random() * 110;
        }
      }
    }

    // Sun angle: 0.25 = east horizon, 0.5 = zenith, 0.75 = west horizon
    const angle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const sunElev = Math.sin(angle);
    const sunHoriz = Math.cos(angle);

    this.skyGroup.position.set(playerPos.x, playerPos.y, playerPos.z);

    // Position sun, halo (slightly behind sun disc), and moon in skyGroup local space
    const orbitR = 118;
    const sunX = sunHoriz * orbitR;
    const sunY = sunElev * orbitR;
    const sunZ = -30;
    this.sunMesh.position.set(sunX, sunY, sunZ);
    this.sunMesh.lookAt(playerPos.x, playerPos.y, playerPos.z);
    // Offset halo slightly radially behind sun disc so additive glow never bleeds across foreground geometry
    this.sunHalo.position.set(sunX * 1.03, sunY * 1.03, sunZ * 1.03);

    this.moonMesh.position.set(-sunHoriz * orbitR, -sunElev * orbitR, 30);
    this.moonMesh.lookAt(playerPos.x, playerPos.y, playerPos.z);

    // Smooth atmospheric ramps for Warm sunlit Vibrant Voxels (dawn, day, amber sunset & moonlit night)
    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.2) / 0.48, 0, 1);
    const duskFactor = Math.exp(-Math.pow((sunElev - 0.04) / 0.24, 2));
    this.currentDayFactor = dayFactor;

    // Smoothly damp biome atmosphere palette so crossing borders never snaps abruptly
    const atmLerp = dt > 0 ? 1 - Math.exp(-1.6 * dt) : 1;
    _targetBiomeSky.set(bDef.skyColor);
    _targetBiomeZenith.set(bDef.zenithColor);
    _targetBiomeFog.set(bDef.fogColor);
    this.biomeSkyColor.lerp(_targetBiomeSky, atmLerp);
    this.biomeZenithColor.lerp(_targetBiomeZenith, atmLerp);
    this.biomeFogColor.lerp(_targetBiomeFog, atmLerp);
    this.biomeFogScale = THREE.MathUtils.damp(this.biomeFogScale, bDef.fogDensityScale, 1.8, dampDt);
    this.biomeSunScale = THREE.MathUtils.damp(this.biomeSunScale, bDef.sunIntensityScale, 1.8, dampDt);
    this.biomeAmbientBoost = THREE.MathUtils.damp(this.biomeAmbientBoost, bDef.ambientBoost, 1.8, dampDt);

    const isInferno = this.dimension === 'inferno';
    const isVoid = this.dimension === 'void';
    const isEnd = this.dimension === 'end';
    const baseDaySky = this.customSkyTint ?? this.biomeSkyColor;
    if (isEnd) {
      // Original BLOCKVERSE End Sanctum dark cosmic abyss with muted violet horizon glow
      _skyColor.set('#14062b');
      _zenithColor.set('#05010e');
    } else if (isVoid) {
      // Near-black cosmic abyss sky with deep navy-violet horizon glow
      _skyColor.set('#070614');
      _zenithColor.set('#020208');
    } else if (isInferno) {
      // Open volcanic sky driven directly by the active Inferno biome palette (no Overworld day/night blue)
      _skyColor.copy(this.biomeSkyColor);
      _zenithColor.copy(this.biomeZenithColor);
    } else {
      _skyColor.copy(COLOR_NIGHT_SKY).lerp(baseDaySky, dayFactor);
      _horizonGlow.copy(COLOR_DAWN_SKY).lerp(COLOR_DUSK_HORIZON, this.timeOfDay > 0.5 ? 0.58 : 0.0);
      _skyColor.lerp(_horizonGlow, duskFactor * 0.76);
      _zenithColor.copy(COLOR_NIGHT_ZENITH).lerp(this.biomeZenithColor, dayFactor);
      _zenithColor.lerp(COLOR_DAWN_ZENITH, duskFactor * 0.58);
    }

    // Synchronized lightning flashes during storms with matching thunder strike events
    if (this.isRaining && this.activeWeatherKind === 'thunder' && skyExp > 0.25 && uw < 0.25) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        const distance = Math.random(); // 0 = close strike, 1 = distant rolling strike
        const intensity = 0.55 + (1 - distance) * 0.45;
        this.lightningFlash = intensity;
        this.lightningTimer = 6.5 + Math.random() * 11.5;
        this.onLightningFlash?.(intensity, distance);
      }
    }
    if (this.lightningFlash > 0.01) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
      _skyColor.lerp(COLOR_LIGHTNING_FLASH, this.lightningFlash * 0.55);
      _zenithColor.lerp(COLOR_LIGHTNING_FLASH, this.lightningFlash * 0.45);
    }

    if (this.isRaining) {
      if (this.activeWeatherKind === 'sandstorm') {
        const mix = 0.46 * dayFactor + 0.18;
        _skyColor.lerp(COLOR_SAND_HAZE, mix);
        _zenithColor.lerp(COLOR_SAND_HAZE, mix * 0.7);
      } else if (this.activeWeatherKind === 'ash') {
        _skyColor.lerp(COLOR_ASH_HAZE, 0.42);
        _zenithColor.lerp(COLOR_ASH_HAZE, 0.48);
      } else {
        const rainMix = 0.5 * dayFactor + 0.2;
        _skyColor.lerp(COLOR_RAIN_SKY, rainMix);
        _zenithColor.lerp(COLOR_RAIN_ZENITH, rainMix);
      }
    }

    // Export clean outdoor sky reflection color for water Fresnel shader before fog darkening
    this.currentSkyColor.copy(_skyColor);

    // Sun halo warms and expands near sunrise/sunset; fades naturally in caves & underwater
    const haloScale = (this.quality === 'ultra' ? 46 : 40) + duskFactor * 26;
    this.sunHalo.scale.set(haloScale, haloScale, 1);
    this.sunHaloMat.opacity =
      THREE.MathUtils.clamp(
        (dayFactor * 0.7 + duskFactor * 0.48) *
          (this.isRaining ? 0.22 : 1) *
          skyExp *
          (1 - uw * 0.92),
        0,
        0.94
      );
    this.sunHaloMat.color.copy(COLOR_SUN_DAY).lerp(COLOR_SUN_DAWN, duskFactor * 0.85);

    // Update sky dome vertical gradient (horizon band -> mid sky -> deep zenith)
    const cArr = this.skyDomeColorAttr.array as Float32Array;
    for (let i = 0; i < this.skyDomePosAttr.count; i++) {
      const py = this.skyDomePosAttr.getY(i);
      const t = THREE.MathUtils.clamp(py / 122, 0, 1);
      const smooth = Math.pow(t, 0.66);
      _tmpVertColor.copy(_skyColor).lerp(_zenithColor, smooth);
      if (duskFactor > 0.04 && py > -10 && py < 48) {
        const band = Math.exp(-Math.pow((py - 8) / 22, 2)) * duskFactor * 0.36;
        _tmpVertColor.lerp(_horizonGlow, band);
      }
      if (uw > 0.02) {
        _tmpVertColor.lerp(COLOR_UW_DAY, uw * 0.88);
      }
      cArr[i * 3] = _tmpVertColor.r;
      cArr[i * 3 + 1] = _tmpVertColor.g;
      cArr[i * 3 + 2] = _tmpVertColor.b;
    }
    this.skyDomeColorAttr.needsUpdate = true;

    // Stars visible at night or faintly throughout THE VOID & THE END
    this.starMaterial.opacity = isEnd
      ? 0.72
      : isVoid
        ? 0.58
        : THREE.MathUtils.clamp(
            (1 - dayFactor * 1.35) * (this.isRaining ? 0.14 : 0.96) * skyExp * (1 - uw),
            0,
            1
          );
    if (isVoid) {
      this.voidDustMesh.rotation.y += dt * 0.015;
      this.voidDustMesh.position.y = Math.sin(this.elapsedSec * 0.25) * 2.5;
    }

    // Directional light follows sun by day, moon gently by night
    const isDayLight = sunElev > -0.08;
    const lx = (isDayLight ? sunHoriz : -sunHoriz) * 56;
    const ly = Math.max(14, Math.abs(sunElev) * 62);
    const lz = isDayLight ? -20 : 20;
    const tx = Math.floor(playerPos.x);
    const ty = Math.floor(playerPos.y);
    const tz = Math.floor(playerPos.z);
    this.sunLight.target.position.set(tx, ty, tz);
    this.sunLight.position.set(tx + lx, ty + ly, tz + lz);
    this.currentSunDir.set(lx, ly, lz).normalize();

    const sunCaustic =
      uw > 0.02 && preset.underwaterCaustics
        ? 1 + (Math.sin(this.elapsedSec * 2.2) * 0.07 + Math.cos(this.elapsedSec * 3.1) * 0.05) * uw
        : 1;

    if (isDayLight) {
      _sunColor.copy(COLOR_SUN_DAY).lerp(COLOR_SUN_DAWN, duskFactor * 0.78);
      if (uw > 0.01) _sunColor.lerp(_underwaterSunTint, uw * 0.78);
      this.sunLight.color.copy(_sunColor);
      this.currentSunColor.copy(_sunColor);
      const baseSunInt =
        (0.44 + dayFactor * 1.38) *
        this.biomeSunScale *
        (this.isRaining ? 0.58 : 1.0) +
        this.lightningFlash * 0.85;
      // Smoothly attenuate direct sunlight indoors & underground so roofs & caves feel real
      const enclosedScale = 0.06 + skyExp * 0.94;
      this.sunLight.intensity = baseSunInt * enclosedScale * (1 - uw * 0.36) * sunCaustic;
    } else {
      _sunColor.copy(COLOR_MOON_LIGHT);
      if (uw > 0.01) _sunColor.lerp(_underwaterSunTint, uw * 0.55);
      this.sunLight.color.copy(_sunColor);
      this.currentSunColor.copy(_sunColor);
      const enclosedScale = 0.08 + skyExp * 0.92;
      this.sunLight.intensity = (0.42 + this.lightningFlash * 0.65) * enclosedScale * (1 - uw * 0.32);
    }

    if (isEnd) {
      // Crisp pale-violet rim light so buttercream End Stone & Ender Dragon read cleanly against the dark sky
      this.sunLight.color.set('#d8b4fe');
      this.currentSunColor.copy(this.sunLight.color);
      this.sunLight.intensity = 0.88;
    } else if (isVoid) {
      // Subtle cool violet-indigo cosmic rim light preserving dramatic dark silhouettes
      this.sunLight.color.set('#818cf8');
      this.currentSunColor.copy(this.sunLight.color);
      this.sunLight.intensity = 0.52 * (0.35 + skyExp * 0.65);
    } else if (isInferno) {
      // Dramatic warm directional glow slicing across volcanic peaks while keeping silhouettes crisp
      this.sunLight.color.copy(this.biomeSkyColor).lerp(COLOR_SUN_DAWN, 0.45);
      this.currentSunColor.copy(this.sunLight.color);
      this.sunLight.intensity = (0.72 + this.biomeSunScale * 0.35) * (0.28 + skyExp * 0.72);
    }

    // Hemisphere ambient fill: Warm sunlit bounce outdoors <-> Balanced moody dark in caves <-> Aqua underwater
    _hemiSky.copy(_skyColor).offsetHSL(0, -0.06, isInferno ? 0.12 : 0.17);
    _hemiGround.copy(_warmBounceGround).lerp(_nightGround, isInferno ? 0.55 : 1 - dayFactor);
    if (isEnd) {
      _hemiSky.set('#6b21a8');
      _hemiGround.set('#2e1f3d');
    } else if (isVoid) {
      _hemiSky.set('#312e81');
      _hemiGround.set('#140f24');
    } else if (isInferno) {
      _hemiGround.lerp(this.biomeFogColor, 0.45);
    }

    // Blend smoothly toward balanced moody cavern ambient inside enclosed spaces/caves
    const caveBlend = 1 - skyExp;
    _hemiSky.lerp(_caveHemiSky, caveBlend * 0.88);
    _hemiGround.lerp(_caveHemiGround, caveBlend * 0.86);

    if (uw > 0.01) {
      _hemiSky.lerp(_underwaterHemiSky, uw * 0.86);
      _hemiGround.lerp(_underwaterHemiGround, uw * 0.88);
    }

    this.hemiLight.color.copy(_hemiSky);
    this.hemiLight.groundColor.copy(_hemiGround);
    const outdoorHemi = isEnd
      ? 0.78
      : isVoid
        ? 0.56
        : isInferno
          ? Math.max(0.54, 0.62 + this.biomeAmbientBoost * 1.1)
          : Math.max(0.28, 0.36 + dayFactor * 0.56 + this.biomeAmbientBoost) *
            (this.isRaining ? 0.82 : 1.0);
    // Cave floor stays readable (~0.42 moody dark) so warm torches pop dramatically without pitch-black misery
    const caveHemi = isEnd ? 0.54 : isVoid ? 0.34 : 0.42;
    const blendedHemi = THREE.MathUtils.lerp(caveHemi, outdoorHemi, skyExp);
    this.hemiLight.intensity =
      THREE.MathUtils.lerp(blendedHemi, blendedHemi * 0.86 + 0.14, uw) * sunCaustic;

    // Blend scene background & distance fog: Outdoor Sky <-> Cave Mist <-> Underwater Emerald-Teal Fog
    _underwaterFogColor
      .copy(COLOR_UW_NIGHT)
      .lerp(COLOR_UW_DAY, dayFactor)
      .lerp(COLOR_UW_DUSK, duskFactor * 0.45);
    _skyColor.lerp(_caveFogColor, caveBlend * 0.9);
    if (uw > 0.01) {
      _skyColor.lerp(_underwaterFogColor, uw);
    }

    // Blend biome fog color gently outdoors
    if (skyExp > 0.2 && uw < 0.5) {
      _skyColor.lerp(this.biomeFogColor, 0.28 * dayFactor * skyExp * (1 - uw));
    }
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_skyColor);
    }
    this.fog.color.copy(_skyColor);

    const weatherFogScale =
      this.isRaining && (this.activeWeatherKind === 'sandstorm' || this.activeWeatherKind === 'mist')
        ? 0.68
        : this.isRaining
          ? 0.86
          : 1.0;
    const biomeFar = preset.fogFar * this.biomeFogScale * weatherFogScale;
    const baseNear = biomeFar * 0.42;
    const baseFar = biomeFar;
    const caveNear = THREE.MathUtils.lerp(8, baseNear, skyExp);
    const caveFar = THREE.MathUtils.lerp(Math.min(40, preset.fogFar * 0.58), baseFar, skyExp);
    if (isVoid || isEnd) {
      // Wide sightline fog so distant Obsidian Pillars and floating End islands loom heroically
      this.fog.near = isEnd ? 62 : 68;
      this.fog.far = isEnd ? Math.max(210, preset.fogFar * 1.95) : Math.max(245, preset.fogFar * 2.2);
    } else {
      const uwNear = 1.6;
      const uwFar = this.quality === 'ultra' ? 28 : this.quality === 'high' ? 25 : this.quality === 'medium' ? 21 : 17;
      this.fog.near = THREE.MathUtils.lerp(caveNear, uwNear, uw);
      this.fog.far = THREE.MathUtils.lerp(caveFar, uwFar, uw);
    }

    // Drift 2-layer sunlit / volcanic ash clouds around player
    const cloudFade = 1 - uw * 0.92;
    const cloudLowMat = this.cloudsLowMesh.material as THREE.MeshLambertMaterial;
    const cloudHighMat = this.cloudsHighMesh.material as THREE.MeshLambertMaterial;
    if (isInferno) {
      cloudLowMat.color.set('#3d2c28').lerp(this.biomeSkyColor, 0.36);
      cloudLowMat.opacity = 0.78 * cloudFade;
      cloudHighMat.color.set('#281c1a').lerp(this.biomeZenithColor, 0.34);
      cloudHighMat.opacity = 0.58 * cloudFade;
    } else {
      cloudLowMat.color.set('#fffdf6').lerp(_horizonGlow, duskFactor * 0.46);
      cloudLowMat.color.lerp(new THREE.Color('#2d3a50'), (1 - dayFactor) * 0.8);
      cloudLowMat.opacity = 0.9 * cloudFade;
      cloudHighMat.color.set('#ffffff').lerp(_horizonGlow, duskFactor * 0.54);
      cloudHighMat.color.lerp(new THREE.Color('#3b4c68'), (1 - dayFactor) * 0.76);
      cloudHighMat.opacity = 0.64 * cloudFade;
      if (this.isRaining) {
        cloudLowMat.color.lerp(new THREE.Color('#64748b'), 0.58);
        cloudHighMat.color.lerp(new THREE.Color('#475569'), 0.58);
      }
    }

    const lowCount = this.cloudsLowMesh.count;
    for (let i = 0; i < lowCount; i++) {
      const c = this.cloudLowOffsets[i];
      c.x += c.speed * dt;
      if (c.x > 105) c.x = -105;
      _dummy.position.set(playerPos.x + c.x, c.y, playerPos.z + c.z);
      _dummy.scale.set(c.sx, 1, c.sz);
      _dummy.updateMatrix();
      this.cloudsLowMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.cloudsLowMesh.instanceMatrix.needsUpdate = true;

    if (this.cloudsHighMesh.visible) {
      const highCount = this.cloudsHighMesh.count;
      for (let i = 0; i < highCount; i++) {
        const c = this.cloudHighOffsets[i];
        c.x += c.speed * dt;
        if (c.x > 110) c.x = -110;
        _dummy.position.set(playerPos.x + c.x, c.y, playerPos.z + c.z);
        _dummy.scale.set(c.sx, 1, c.sz);
        _dummy.updateMatrix();
        this.cloudsHighMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.cloudsHighMesh.instanceMatrix.needsUpdate = true;
    }

    // Pooled biome weather streaks: Rain/Thunder, Snowflakes, Horizontal Sandstorm, or Rising Volcanic Ash
    const showPrecip =
      (this.isRaining || this.activeWeatherKind === 'ash') && skyExp > 0.35 && uw < 0.25;
    this.rainMesh.visible = showPrecip;
    if (showPrecip) {
      this.rainMesh.position.set(playerPos.x, playerPos.y - 4, playerPos.z);
      const rainMat = this.rainMesh.material as THREE.LineBasicMaterial;
      const wKind = this.activeWeatherKind;
      if (wKind === 'snow') {
        rainMat.color.copy(COLOR_SNOW_STREAK);
        rainMat.opacity = 0.72;
      } else if (wKind === 'sandstorm') {
        rainMat.color.copy(COLOR_SAND_STREAK);
        rainMat.opacity = 0.6;
      } else if (wKind === 'ash') {
        rainMat.color.copy(COLOR_ASH_STREAK);
        rainMat.opacity = this.isRaining ? 0.55 : 0.36;
      } else {
        rainMat.color.copy(COLOR_RAIN_STREAK);
        rainMat.opacity = wKind === 'thunder' ? 0.68 : 0.56;
      }
      const posAttr = this.rainMesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const fallSpeed =
        wKind === 'snow' ? 4.2 * dt : wKind === 'sandstorm' ? 3.5 * dt : wKind === 'ash' ? -2.8 * dt : 24 * dt;
      const windX =
        wKind === 'sandstorm' ? 22 * dt : wKind === 'snow' ? Math.sin(this.elapsedSec * 0.9) * 1.4 * dt : 0;
      const dxStreak = wKind === 'sandstorm' ? -1.4 : wKind === 'snow' ? -0.14 : -0.09;
      const dyStreak = wKind === 'sandstorm' ? -0.08 : wKind === 'snow' ? -0.16 : wKind === 'ash' ? 0.22 : -0.9;
      for (let i = 0; i < this.activeRainCount; i++) {
        const idx = i * 6;
        let x = arr[idx] + windX;
        let y = arr[idx + 1] - fallSpeed;
        if (y < -4 || y > 24 || x > 17 || x < -17) {
          y = wKind === 'ash' ? -3 + Math.random() * 5 : 20 + Math.random() * 4;
          x = (Math.random() - 0.5) * 34;
          const rz = (Math.random() - 0.5) * 34;
          arr[idx + 2] = rz;
          arr[idx + 5] = rz;
        }
        arr[idx] = x;
        arr[idx + 1] = y;
        arr[idx + 3] = x + dxStreak;
        arr[idx + 4] = y + dyStreak;
      }
      posAttr.needsUpdate = true;
    }

    // Ambient floating fireflies, swamp mist glow, sunlit pollen specks, or rising volcano embers
    const showBiomeParticles = Boolean(bDef.hasMistParticles || bDef.hasEmberParticles);
    const showFf =
      (!this.isRaining || showBiomeParticles) &&
      uw < 0.2 &&
      (preset.ambientParticles || this.forceFireflies || showBiomeParticles);
    this.fireflyMesh.visible = showFf;
    if (showFf) {
      this.fireflyMesh.position.set(playerPos.x, playerPos.y + 1, playerPos.z);
      if (biome === 'Frozen Inferno') {
        this.fireflyMat.color.set('#bae6fd');
        this.fireflyMat.opacity = 0.76 * (0.8 + Math.sin(this.elapsedSec * 2.5) * 0.2);
      } else if (biome === 'Sulfur Marshes') {
        this.fireflyMat.color.set('#fde047');
        this.fireflyMat.opacity = 0.58 * (0.78 + Math.sin(this.elapsedSec * 2.1) * 0.22);
      } else if (bDef.hasEmberParticles) {
        this.fireflyMat.color.set('#fb923c');
        this.fireflyMat.opacity = 0.78 * (0.78 + Math.sin(this.elapsedSec * 3.1) * 0.22);
      } else if (bDef.hasMistParticles) {
        this.fireflyMat.color.set('#bbf7d0');
        this.fireflyMat.opacity = 0.48 * (0.8 + Math.sin(this.elapsedSec * 1.9) * 0.2);
      } else {
        this.fireflyMat.color.set(
          dayFactor < 0.55 || caveBlend > 0.45 || this.forceFireflies ? '#fde047' : '#fffbeb'
        );
        this.fireflyMat.opacity =
          (dayFactor < 0.55 || caveBlend > 0.45 || this.forceFireflies ? 0.72 : 0.34) *
          (0.8 + Math.sin(this.elapsedSec * 2.4) * 0.2);
      }
      const attr = this.fireflyMesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < this.fireflyCount; i++) {
        const p = this.fireflyPhases[i];
        arr[i * 3] += Math.sin(this.elapsedSec * 0.4 + p) * dt * 0.45;
        arr[i * 3 + 1] +=
          bDef.hasEmberParticles
            ? dt * (1.2 + Math.sin(p) * 0.4)
            : Math.cos(this.elapsedSec * 0.7 + p * 1.3) * dt * 0.28;
        arr[i * 3 + 2] += Math.cos(this.elapsedSec * 0.35 + p) * dt * 0.45;
        if (arr[i * 3 + 1] > 7) arr[i * 3 + 1] = -3;
        if (arr[i * 3 + 1] < -4) arr[i * 3 + 1] = 6;
      }
      attr.needsUpdate = true;
    }

    // Zero-GC top-K nearest torch/lantern/lamp lights scaled by active quality preset
    const activeSlots = Math.min(this.maxTorchLights, preset.torchLightCount);
    const maxDistSq = 36 * 36;
    for (let k = 0; k < activeSlots; k++) {
      this.topTorchDist[k] = Infinity;
    }
    let found = 0;
    for (let i = 0; i < torchPositions.length; i++) {
      const tp = torchPositions[i];
      const d = tp.distanceToSquared(playerPos);
      if (d >= maxDistSq) continue;
      let insertAt = -1;
      for (let k = 0; k < activeSlots; k++) {
        if (d < this.topTorchDist[k]) {
          insertAt = k;
          break;
        }
      }
      if (insertAt !== -1) {
        for (let k = activeSlots - 1; k > insertAt; k--) {
          this.topTorchDist[k] = this.topTorchDist[k - 1];
          this.topTorchPos[k].copy(this.topTorchPos[k - 1]);
        }
        this.topTorchDist[insertAt] = d;
        this.topTorchPos[insertAt].copy(tp);
        if (found < activeSlots) found++;
      }
    }

    // Warm organic flicker per torch, lifted cleanly in dark caves & sealed rooms
    const caveBoost = 1.0 + caveBlend * 0.42;
    const uwDamp = 1 - uw * 0.4;
    for (let i = 0; i < this.maxTorchLights; i++) {
      const tl = this.torchLights[i];
      if (i < found) {
        const p = this.topTorchPos[i];
        tl.position.copy(p);
        const phase = p.x * 1.7 + p.z * 2.3 + i * 1.1;
        const flick = 2.35 + Math.sin(this.elapsedSec * 7.5 + phase) * 0.18 + Math.cos(this.elapsedSec * 12.1 + phase) * 0.09;
        tl.intensity = flick * caveBoost * uwDamp;
      } else {
        tl.intensity = 0;
      }
    }

    // Warm dynamic held-torch / lantern / lamp hand light on Medium+
    if (heldLightActive && preset.heldLightEnabled) {
      this.heldTorchLight.position.set(playerPos.x, playerPos.y + 1.35, playerPos.z);
      const handFlick = 1.45 + Math.sin(this.elapsedSec * 8.2) * 0.1;
      const neededBoost = Math.max(caveBlend, 1 - dayFactor) * 0.85 + 0.35;
      this.heldTorchLight.intensity = handFlick * neededBoost * (1 - uw * 0.55);
    } else {
      this.heldTorchLight.intensity = 0;
    }
  }

  public dispose() {
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    this.sunMesh.geometry.dispose();
    (this.sunMesh.material as THREE.Material).dispose();
    this.sunHaloMat.dispose();
    this.sunHaloTex.dispose();
    this.moonMesh.geometry.dispose();
    (this.moonMesh.material as THREE.Material).dispose();
    this.stars.geometry.dispose();
    this.starMaterial.dispose();
    this.cloudsLowMesh.geometry.dispose();
    (this.cloudsLowMesh.material as THREE.Material).dispose();
    this.cloudsHighMesh.geometry.dispose();
    (this.cloudsHighMesh.material as THREE.Material).dispose();
    this.rainMesh.geometry.dispose();
    (this.rainMesh.material as THREE.Material).dispose();
    this.fireflyMesh.geometry.dispose();
    this.fireflyMat.dispose();
    for (const sp of this.voidNebulaSprites) {
      sp.material.dispose();
    }
    for (const m of this.voidPlanetMeshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    for (const t of this.voidTextures) {
      t.dispose();
    }
    this.voidDustMesh.geometry.dispose();
    this.voidDustMat.dispose();
  }
}
