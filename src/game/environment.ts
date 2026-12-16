import * as THREE from 'three';
import { GraphicsQuality, WeatherMode } from './types';

// Reusable colors to avoid GC in render loop
const _skyColor = new THREE.Color();
const _sunColor = new THREE.Color();
const _hemiSky = new THREE.Color();
const _hemiGround = new THREE.Color();
const _dummy = new THREE.Object3D();

const COLOR_DAY_SKY = new THREE.Color('#78c0f8');
const COLOR_DAY_ZENITH = new THREE.Color('#2b6ed6');
const COLOR_DAWN_SKY = new THREE.Color('#f09d72');
const COLOR_DAWN_ZENITH = new THREE.Color('#3b4c82');
const COLOR_NIGHT_SKY = new THREE.Color('#0f1a33');
const COLOR_NIGHT_ZENITH = new THREE.Color('#050914');
const COLOR_RAIN_SKY = new THREE.Color('#5a6d80');
const COLOR_RAIN_ZENITH = new THREE.Color('#394757');
const _zenithColor = new THREE.Color();
const _tmpVertColor = new THREE.Color();

const COLOR_SUN_DAY = new THREE.Color('#fff5dc');
const COLOR_SUN_DAWN = new THREE.Color('#ff9d5c');
const COLOR_MOON_LIGHT = new THREE.Color('#7aa2e3');

export class EnvironmentSystem {
  public timeOfDay = 0.34; // Start in crisp bright morning (0.25 sunrise, 0.5 noon, 0.75 sunset)
  public dayCount = 1;
  public isRaining = false;

  private weatherTimer = 90;
  private weatherMode: WeatherMode = 'dynamic';
  private dayDurationSeconds = 360; // 6 minutes per full day/night cycle

  private scene: THREE.Scene;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyGroup: THREE.Group;
  private skyDome: THREE.Mesh;
  private skyDomePosAttr: THREE.BufferAttribute;
  private skyDomeColorAttr: THREE.BufferAttribute;
  private sunMesh: THREE.Mesh;
  private moonMesh: THREE.Mesh;
  private stars: THREE.Points;
  private starMaterial: THREE.PointsMaterial;

  private cloudsMesh: THREE.InstancedMesh;
  private cloudOffsets: Array<{ x: number; y: number; z: number; sx: number; sz: number; speed: number }> = [];

  private rainMesh: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainCount = 420;

  private torchLights: THREE.PointLight[] = [];
  private fog: THREE.Fog;
  private quality: GraphicsQuality = 'medium';
  private isSoftwareGl: boolean;

  constructor(scene: THREE.Scene, quality: GraphicsQuality, isSoftwareGl: boolean) {
    this.scene = scene;
    this.quality = quality;
    this.isSoftwareGl = isSoftwareGl;

    this.fog = new THREE.Fog('#74b9f5', 28, 72);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color('#74b9f5');

    // Warm/cool directional sun + hemisphere sky/ground fill
    this.hemiLight = new THREE.HemisphereLight('#a8d8ff', '#5c5346', 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff5dc', 1.45);
    this.sunLight.castShadow = !isSoftwareGl && quality !== 'low';
    this.configureShadowQuality(quality);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Sky celestial group (follows player X/Z)
    this.skyGroup = new THREE.Group();
    this.scene.add(this.skyGroup);

    // Vertex-colored atmospheric sky gradient dome (fast, mobile-friendly, zero heavy shaders)
    const domeGeo = new THREE.SphereGeometry(148, 18, 12);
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

    const sunGeo = new THREE.BoxGeometry(10, 10, 2);
    const sunMat = new THREE.MeshBasicMaterial({ color: '#fff7c2', fog: false });
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.skyGroup.add(this.sunMesh);

    const moonGeo = new THREE.BoxGeometry(7.5, 7.5, 2);
    const moonMat = new THREE.MeshBasicMaterial({ color: '#dbeafe', fog: false });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.skyGroup.add(this.moonMesh);

    // Night starfield
    const starCount = 260;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.85 + 0.15);
      const r = 135;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMaterial = new THREE.PointsMaterial({
      color: '#e2e8f0',
      size: 1.6,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMaterial);
    this.skyGroup.add(this.stars);

    // Instanced voxel clouds
    const cloudCount = 28;
    const cloudGeo = new THREE.BoxGeometry(1, 1.8, 1);
    const cloudMat = new THREE.MeshLambertMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0.86,
      fog: true,
    });
    this.cloudsMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
    this.cloudsMesh.frustumCulled = false;
    for (let i = 0; i < cloudCount; i++) {
      this.cloudOffsets.push({
        x: (Math.random() - 0.5) * 180,
        y: 52 + Math.random() * 7,
        z: (Math.random() - 0.5) * 180,
        sx: 7 + Math.random() * 11,
        sz: 5 + Math.random() * 9,
        speed: 0.7 + Math.random() * 0.6,
      });
    }
    this.scene.add(this.cloudsMesh);

    // 3D Rain streaks around player
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 34;
      const ry = Math.random() * 24;
      const rz = (Math.random() - 0.5) * 34;
      const idx = i * 6;
      this.rainPositions[idx] = rx;
      this.rainPositions[idx + 1] = ry;
      this.rainPositions[idx + 2] = rz;
      this.rainPositions[idx + 3] = rx - 0.08;
      this.rainPositions[idx + 4] = ry - 0.85;
      this.rainPositions[idx + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: '#a8d1f5',
      transparent: true,
      opacity: 0.55,
      fog: true,
    });
    this.rainMesh = new THREE.LineSegments(rainGeo, rainMat);
    this.rainMesh.visible = false;
    this.rainMesh.frustumCulled = false;
    this.scene.add(this.rainMesh);

    // Pooled warm torch lights (3 nearest active torches)
    for (let i = 0; i < 3; i++) {
      const tl = new THREE.PointLight('#ffaa44', 0, 12, 1.8);
      this.scene.add(tl);
      this.torchLights.push(tl);
    }
  }

  public configureShadowQuality(quality: GraphicsQuality) {
    this.quality = quality;
    const allowShadows = !this.isSoftwareGl && quality !== 'low';
    this.sunLight.castShadow = allowShadows;
    const mapSize = quality === 'high' ? 2048 : 1024;
    if (this.sunLight.shadow.mapSize.width !== mapSize) {
      this.sunLight.shadow.mapSize.width = mapSize;
      this.sunLight.shadow.mapSize.height = mapSize;
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    const d = quality === 'high' ? 42 : 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.sunLight.shadow.camera.updateProjectionMatrix();

    // Update fog range based on render distance
    const farFog = quality === 'high' ? 84 : quality === 'medium' ? 62 : 44;
    this.fog.near = farFog * 0.42;
    this.fog.far = farFog;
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

    // Sun angle: 0.25 = east horizon (0 rad), 0.5 = zenith (PI/2), 0.75 = west horizon (PI)
    const angle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const sunElev = Math.sin(angle); // -1..1
    const sunHoriz = Math.cos(angle);

    this.skyGroup.position.set(playerPos.x, 0, playerPos.z);

    // Position sun and moon cubes
    const orbitR = 115;
    this.sunMesh.position.set(sunHoriz * orbitR, sunElev * orbitR + 18, -28);
    this.sunMesh.lookAt(playerPos.x, 18, playerPos.z);

    this.moonMesh.position.set(-sunHoriz * orbitR, -sunElev * orbitR + 18, 28);
    this.moonMesh.lookAt(playerPos.x, 18, playerPos.z);

    // Daylight factor 0 (night) -> 1 (bright day)
    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.18) / 0.45, 0, 1);
    const duskFactor = Math.exp(-Math.pow((sunElev - 0.04) / 0.2, 2));

    // Sky horizon & zenith gradient blend
    _skyColor.copy(COLOR_NIGHT_SKY).lerp(COLOR_DAY_SKY, dayFactor);
    _skyColor.lerp(COLOR_DAWN_SKY, duskFactor * 0.65);
    _zenithColor.copy(COLOR_NIGHT_ZENITH).lerp(COLOR_DAY_ZENITH, dayFactor);
    _zenithColor.lerp(COLOR_DAWN_ZENITH, duskFactor * 0.5);
    if (this.isRaining) {
      const rainMix = 0.55 * dayFactor + 0.2;
      _skyColor.lerp(COLOR_RAIN_SKY, rainMix);
      _zenithColor.lerp(COLOR_RAIN_ZENITH, rainMix);
    }

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_skyColor);
    }
    this.fog.color.copy(_skyColor);

    // Update sky dome vertical gradient (horizon -> zenith)
    const cArr = this.skyDomeColorAttr.array as Float32Array;
    for (let i = 0; i < this.skyDomePosAttr.count; i++) {
      const py = this.skyDomePosAttr.getY(i);
      const t = THREE.MathUtils.clamp(py / 115, 0, 1);
      const smooth = Math.pow(t, 0.72);
      _tmpVertColor.copy(_skyColor).lerp(_zenithColor, smooth);
      cArr[i * 3] = _tmpVertColor.r;
      cArr[i * 3 + 1] = _tmpVertColor.g;
      cArr[i * 3 + 2] = _tmpVertColor.b;
    }
    this.skyDomeColorAttr.needsUpdate = true;

    // Stars visible at night when clear
    this.starMaterial.opacity = THREE.MathUtils.clamp(
      (1 - dayFactor * 1.4) * (this.isRaining ? 0.18 : 0.92),
      0,
      1
    );

    // Directional light follows sun by day, moon gently by night
    const isDayLight = sunElev > -0.08;
    const lx = (isDayLight ? sunHoriz : -sunHoriz) * 52;
    const ly = Math.max(12, Math.abs(sunElev) * 58);
    const lz = isDayLight ? -18 : 18;
    // Snap shadow target to 1-unit increments to minimize shadow shimmer
    const tx = Math.floor(playerPos.x);
    const ty = Math.floor(playerPos.y);
    const tz = Math.floor(playerPos.z);
    this.sunLight.target.position.set(tx, ty, tz);
    this.sunLight.position.set(tx + lx, ty + ly, tz + lz);

    if (isDayLight) {
      _sunColor.copy(COLOR_SUN_DAY).lerp(COLOR_SUN_DAWN, duskFactor * 0.72);
      this.sunLight.color.copy(_sunColor);
      this.sunLight.intensity = (0.35 + dayFactor * 1.25) * (this.isRaining ? 0.55 : 1.0);
    } else {
      this.sunLight.color.copy(COLOR_MOON_LIGHT);
      this.sunLight.intensity = 0.34;
    }

    _hemiSky.copy(_skyColor).offsetHSL(0, -0.08, 0.14);
    _hemiGround.set('#473f35').lerp(new THREE.Color('#131b2c'), 1 - dayFactor);
    this.hemiLight.color.copy(_hemiSky);
    this.hemiLight.groundColor.copy(_hemiGround);
    this.hemiLight.intensity = (0.28 + dayFactor * 0.54) * (this.isRaining ? 0.8 : 1.0);

    // Drift voxel clouds around player
    const cloudMat = this.cloudsMesh.material as THREE.MeshLambertMaterial;
    cloudMat.color.set('#ffffff').lerp(new THREE.Color('#334155'), 1 - dayFactor * 0.85);
    if (this.isRaining) cloudMat.color.lerp(new THREE.Color('#64748b'), 0.55);

    for (let i = 0; i < this.cloudOffsets.length; i++) {
      const c = this.cloudOffsets[i];
      c.x += c.speed * dt;
      if (c.x > 90) c.x = -90;
      _dummy.position.set(playerPos.x + c.x, c.y, playerPos.z + c.z);
      _dummy.scale.set(c.sx, 1, c.sz);
      _dummy.updateMatrix();
      this.cloudsMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.cloudsMesh.instanceMatrix.needsUpdate = true;

    // Update rain particles
    this.rainMesh.visible = this.isRaining;
    if (this.isRaining) {
      this.rainMesh.position.set(playerPos.x, playerPos.y - 4, playerPos.z);
      const posAttr = this.rainMesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const fallSpeed = 24 * dt;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        let y = arr[idx + 1] - fallSpeed;
        if (y < -4) {
          y = 20 + Math.random() * 4;
          const rx = (Math.random() - 0.5) * 34;
          const rz = (Math.random() - 0.5) * 34;
          arr[idx] = rx;
          arr[idx + 2] = rz;
          arr[idx + 3] = rx - 0.08;
          arr[idx + 5] = rz;
        }
        arr[idx + 1] = y;
        arr[idx + 4] = y - 0.85;
      }
      posAttr.needsUpdate = true;
    }

    // Update 3 nearest torch PointLights with gentle flicker
    if (torchPositions.length > 0) {
      const sorted = torchPositions
        .map((p) => ({ p, d: p.distanceToSquared(playerPos) }))
        .filter((item) => item.d < 36 * 36)
        .sort((a, b) => a.d - b.d);

      const flicker = 2.1 + Math.sin(performance.now() * 0.014) * 0.18;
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
    this.moonMesh.geometry.dispose();
    (this.moonMesh.material as THREE.Material).dispose();
    this.stars.geometry.dispose();
    this.starMaterial.dispose();
    this.cloudsMesh.geometry.dispose();
    (this.cloudsMesh.material as THREE.Material).dispose();
    this.rainMesh.geometry.dispose();
    (this.rainMesh.material as THREE.Material).dispose();
  }
}
