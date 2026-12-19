import * as THREE from 'three';
import { GRAPHICS_PRESETS } from './graphicsProfile';
import { GraphicsQuality, WeatherMode } from './types';

// Reusable colors to avoid GC in render loop
const _skyColor = new THREE.Color();
const _sunColor = new THREE.Color();
const _hemiSky = new THREE.Color();
const _hemiGround = new THREE.Color();
const _horizonGlow = new THREE.Color();
const _zenithColor = new THREE.Color();
const _tmpVertColor = new THREE.Color();
const _dummy = new THREE.Object3D();

const COLOR_DAY_SKY = new THREE.Color('#80c8ff');
const COLOR_DAY_ZENITH = new THREE.Color('#2768cf');
const COLOR_DAWN_SKY = new THREE.Color('#ff9d63');
const COLOR_DAWN_ZENITH = new THREE.Color('#3b427d');
const COLOR_DUSK_HORIZON = new THREE.Color('#ff7b54');
const COLOR_NIGHT_SKY = new THREE.Color('#101d3a');
const COLOR_NIGHT_ZENITH = new THREE.Color('#040812');
const COLOR_RAIN_SKY = new THREE.Color('#5a6d82');
const COLOR_RAIN_ZENITH = new THREE.Color('#364454');

const COLOR_SUN_DAY = new THREE.Color('#fff6e0');
const COLOR_SUN_DAWN = new THREE.Color('#ff9b52');
const COLOR_MOON_LIGHT = new THREE.Color('#8ab4f2');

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

  private torchLights: THREE.PointLight[] = [];
  private fog: THREE.Fog;
  private quality: GraphicsQuality = 'medium';
  private isSoftwareGl: boolean;
  private cloudDetailEnabled = true;
  private customSkyTint: THREE.Color | null = null;
  private elapsedSec = 0;

  public currentDayFactor = 1;
  public currentSunColor = new THREE.Color('#fff6e0');

  constructor(scene: THREE.Scene, quality: GraphicsQuality, isSoftwareGl: boolean) {
    this.scene = scene;
    this.quality = quality;
    this.isSoftwareGl = isSoftwareGl;

    this.fog = new THREE.Fog('#78c0f8', 28, 68);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color('#78c0f8');

    // Warm/cool directional sun + hemisphere sky/ground fill
    this.hemiLight = new THREE.HemisphereLight('#addaff', '#5c5346', 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff6e0', 1.55);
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
    const sunMat = new THREE.MeshBasicMaterial({ color: '#fff9cf', fog: false });
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.skyGroup.add(this.sunMesh);

    this.sunHaloTex = createRadialGlowTexture(
      'rgba(255, 248, 200, 0.72)',
      'rgba(255, 200, 118, 0.24)'
    );
    this.sunHaloMat = new THREE.SpriteMaterial({
      map: this.sunHaloTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      opacity: 0.75,
    });
    this.sunHalo = new THREE.Sprite(this.sunHaloMat);
    this.sunHalo.scale.set(42, 42, 1);
    this.skyGroup.add(this.sunHalo);

    // Crisp Moon
    const moonGeo = new THREE.BoxGeometry(8, 8, 2);
    const moonMat = new THREE.MeshBasicMaterial({ color: '#e2efff', fog: false });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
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
    this.skyGroup.add(this.stars);

    // 2-Layer Volumetric-Look Voxel Clouds
    const maxClouds = 44;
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

    // Pooled warm torch lights (3 nearest active torches)
    for (let i = 0; i < 3; i++) {
      const tl = new THREE.PointLight('#ffaa44', 0, 14, 1.7);
      this.scene.add(tl);
      this.torchLights.push(tl);
    }

    this.configureShadowQuality(quality);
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

    const mapSize = preset.shadowMapSize;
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
    this.sunLight.shadow.camera.far = 160;
    this.sunLight.shadow.bias = quality === 'ultra' ? -0.00035 : -0.0005;
    this.sunLight.shadow.normalBias = quality === 'ultra' ? 0.025 : 0.032;
    this.sunLight.shadow.camera.updateProjectionMatrix();

    // Fog range matches view distance cleanly
    this.fog.near = preset.fogFar * 0.44;
    this.fog.far = preset.fogFar;

    this.sunHalo.visible = preset.skyGlow;
    this.cloudsLowMesh.count = preset.cloudCount;
    this.cloudsHighMesh.count = preset.cloudCount;
    this.cloudsHighMesh.visible = this.cloudDetailEnabled && preset.cloudLayers === 2;
    this.activeRainCount = preset.rainCount;
    this.rainMesh.geometry.setDrawRange(0, this.activeRainCount * 2);
  }

  public setWeatherMode(mode: WeatherMode) {
    this.weatherMode = mode;
    if (mode === 'clear') this.isRaining = false;
    if (mode === 'rain') this.isRaining = true;
  }

  public isNight(): boolean {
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
    advanceTime: boolean
  ) {
    this.elapsedSec += dt;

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

    this.skyGroup.position.set(playerPos.x, 0, playerPos.z);

    // Position sun, halo, and moon
    const orbitR = 122;
    this.sunMesh.position.set(sunHoriz * orbitR, sunElev * orbitR + 18, -30);
    this.sunMesh.lookAt(playerPos.x, 18, playerPos.z);
    this.sunHalo.position.copy(this.sunMesh.position);

    this.moonMesh.position.set(-sunHoriz * orbitR, -sunElev * orbitR + 18, 30);
    this.moonMesh.lookAt(playerPos.x, 18, playerPos.z);

    // Smooth atmospheric ramps for dawn, crisp day, amber sunset, twilight & moonlit night
    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.2) / 0.48, 0, 1);
    const duskFactor = Math.exp(-Math.pow((sunElev - 0.04) / 0.22, 2));
    this.currentDayFactor = dayFactor;

    const baseDaySky = this.customSkyTint ?? COLOR_DAY_SKY;
    _skyColor.copy(COLOR_NIGHT_SKY).lerp(baseDaySky, dayFactor);
    _horizonGlow.copy(COLOR_DAWN_SKY).lerp(COLOR_DUSK_HORIZON, this.timeOfDay > 0.5 ? 0.55 : 0.0);
    _skyColor.lerp(_horizonGlow, duskFactor * 0.72);
    _zenithColor.copy(COLOR_NIGHT_ZENITH).lerp(COLOR_DAY_ZENITH, dayFactor);
    _zenithColor.lerp(COLOR_DAWN_ZENITH, duskFactor * 0.55);

    if (this.isRaining) {
      const rainMix = 0.56 * dayFactor + 0.22;
      _skyColor.lerp(COLOR_RAIN_SKY, rainMix);
      _zenithColor.lerp(COLOR_RAIN_ZENITH, rainMix);
    }

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_skyColor);
    }
    this.fog.color.copy(_skyColor);

    // Sun halo warms and expands near sunrise/sunset
    const haloScale = 38 + duskFactor * 24;
    this.sunHalo.scale.set(haloScale, haloScale, 1);
    this.sunHaloMat.opacity =
      THREE.MathUtils.clamp((dayFactor * 0.65 + duskFactor * 0.45) * (this.isRaining ? 0.25 : 1), 0, 0.92);
    this.sunHaloMat.color.copy(COLOR_SUN_DAY).lerp(COLOR_SUN_DAWN, duskFactor * 0.85);

    // Update sky dome vertical gradient (horizon band -> mid sky -> deep zenith)
    const cArr = this.skyDomeColorAttr.array as Float32Array;
    for (let i = 0; i < this.skyDomePosAttr.count; i++) {
      const py = this.skyDomePosAttr.getY(i);
      const t = THREE.MathUtils.clamp(py / 122, 0, 1);
      const smooth = Math.pow(t, 0.68);
      _tmpVertColor.copy(_skyColor).lerp(_zenithColor, smooth);
      if (duskFactor > 0.04 && py > -10 && py < 45) {
        const band = Math.exp(-Math.pow((py - 8) / 22, 2)) * duskFactor * 0.32;
        _tmpVertColor.lerp(_horizonGlow, band);
      }
      cArr[i * 3] = _tmpVertColor.r;
      cArr[i * 3 + 1] = _tmpVertColor.g;
      cArr[i * 3 + 2] = _tmpVertColor.b;
    }
    this.skyDomeColorAttr.needsUpdate = true;

    // Stars visible at night when clear
    this.starMaterial.opacity = THREE.MathUtils.clamp(
      (1 - dayFactor * 1.35) * (this.isRaining ? 0.16 : 0.95),
      0,
      1
    );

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

    if (isDayLight) {
      _sunColor.copy(COLOR_SUN_DAY).lerp(COLOR_SUN_DAWN, duskFactor * 0.78);
      this.sunLight.color.copy(_sunColor);
      this.currentSunColor.copy(_sunColor);
      this.sunLight.intensity = (0.38 + dayFactor * 1.32) * (this.isRaining ? 0.56 : 1.0);
    } else {
      this.sunLight.color.copy(COLOR_MOON_LIGHT);
      this.currentSunColor.copy(COLOR_MOON_LIGHT);
      this.sunLight.intensity = 0.38;
    }

    _hemiSky.copy(_skyColor).offsetHSL(0, -0.08, 0.16);
    _hemiGround.set('#504538').lerp(new THREE.Color('#141f36'), 1 - dayFactor);
    this.hemiLight.color.copy(_hemiSky);
    this.hemiLight.groundColor.copy(_hemiGround);
    this.hemiLight.intensity = (0.32 + dayFactor * 0.56) * (this.isRaining ? 0.82 : 1.0);

    // Drift 2-layer clouds around player
    const cloudLowMat = this.cloudsLowMesh.material as THREE.MeshLambertMaterial;
    const cloudHighMat = this.cloudsHighMesh.material as THREE.MeshLambertMaterial;
    cloudLowMat.color.set('#f8fafc').lerp(_horizonGlow, duskFactor * 0.42);
    cloudLowMat.color.lerp(new THREE.Color('#2d3a50'), (1 - dayFactor) * 0.82);
    cloudHighMat.color.set('#ffffff').lerp(_horizonGlow, duskFactor * 0.52);
    cloudHighMat.color.lerp(new THREE.Color('#3b4c68'), (1 - dayFactor) * 0.78);
    if (this.isRaining) {
      cloudLowMat.color.lerp(new THREE.Color('#64748b'), 0.6);
      cloudHighMat.color.lerp(new THREE.Color('#475569'), 0.6);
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

    // Update rain streaks
    this.rainMesh.visible = this.isRaining;
    if (this.isRaining) {
      this.rainMesh.position.set(playerPos.x, playerPos.y - 4, playerPos.z);
      const posAttr = this.rainMesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const fallSpeed = 24 * dt;
      for (let i = 0; i < this.activeRainCount; i++) {
        const idx = i * 6;
        let y = arr[idx + 1] - fallSpeed;
        if (y < -4) {
          y = 20 + Math.random() * 4;
          const rx = (Math.random() - 0.5) * 34;
          const rz = (Math.random() - 0.5) * 34;
          arr[idx] = rx;
          arr[idx + 2] = rz;
          arr[idx + 3] = rx - 0.09;
          arr[idx + 5] = rz;
        }
        arr[idx + 1] = y;
        arr[idx + 4] = y - 0.9;
      }
      posAttr.needsUpdate = true;
    }

    // Ambient floating fireflies at dusk/night or sunlit pollen specks on High/Ultra
    const preset = GRAPHICS_PRESETS[this.quality];
    const showFf = !this.isRaining && (preset.ambientParticles || this.forceFireflies);
    this.fireflyMesh.visible = showFf;
    if (showFf) {
      this.fireflyMesh.position.set(playerPos.x, playerPos.y + 1, playerPos.z);
      this.fireflyMat.color.set(dayFactor < 0.55 || this.forceFireflies ? '#fde047' : '#fffbeb');
      this.fireflyMat.opacity =
        (dayFactor < 0.55 || this.forceFireflies ? 0.72 : 0.34) *
        (0.8 + Math.sin(this.elapsedSec * 2.4) * 0.2);
      const attr = this.fireflyMesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < this.fireflyCount; i++) {
        const p = this.fireflyPhases[i];
        arr[i * 3] += Math.sin(this.elapsedSec * 0.4 + p) * dt * 0.45;
        arr[i * 3 + 1] += Math.cos(this.elapsedSec * 0.7 + p * 1.3) * dt * 0.28;
        arr[i * 3 + 2] += Math.cos(this.elapsedSec * 0.35 + p) * dt * 0.45;
        if (arr[i * 3 + 1] > 7) arr[i * 3 + 1] = -3;
        if (arr[i * 3 + 1] < -4) arr[i * 3 + 1] = 6;
      }
      attr.needsUpdate = true;
    }

    // Update 3 nearest torch PointLights with warm natural flicker
    if (torchPositions.length > 0) {
      const sorted = torchPositions
        .map((p) => ({ p, d: p.distanceToSquared(playerPos) }))
        .filter((item) => item.d < 38 * 38)
        .sort((a, b) => a.d - b.d);

      const flicker = 2.25 + Math.sin(performance.now() * 0.015) * 0.22;
      for (let i = 0; i < this.torchLights.length; i++) {
        if (i < sorted.length) {
          this.torchLights[i].position.copy(sorted[i].p);
          this.torchLights[i].intensity = flicker;
        } else {
          this.torchLights[i].intensity = 0;
        }
      }
    } else {
      for (const tl of this.torchLights) tl.intensity = 0;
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
  }
}
