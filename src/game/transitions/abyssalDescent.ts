import * as THREE from 'three';
import { createPlayerModel, PlayerModelHandle } from '../character/playerModel';
import { PlayerAppearancePayload } from '../character/cosmeticCatalog';
import type { TravelQualityConfig, TravelRenderFrameState } from '../dimensionalTravel';
import type { DimensionTravelController } from './types';

function makeAbyssMoteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(130,145,215,0.9)');
  g.addColorStop(0.4, 'rgba(42,46,84,0.55)');
  g.addColorStop(1, 'rgba(4,4,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * VOID DIMENSION — ABYSSAL DESCENT
 *
 * Completely independent original transition sequence:
 *   1. Gradually darken the surrounding environment
 *   2. Generate dark atmospheric particles around the player
 *   3. Dissolving-ground tile fracture effect beneath the player
 *   4. Animate the player descending smoothly into a bottomless abyss
 *   5. Floating dark monolith structures & distant silhouettes
 *   6. Dramatic radial void energy pulse revealing the live Void world
 *   7. Complete seamlessly at the verified Void spawn position
 *
 * STRICT RULES:
 *   - Zero thunder or lightning
 *   - Zero Inferno fire or lava effects
 *   - Zero Cosmic Thunderfall
 *   - Zero reuse of existing dimension transition geometry
 */
export class AbyssalDescentScene implements DimensionTravelController {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly duration = 6.4;

  private hero: PlayerModelHandle;
  private heroRoot = new THREE.Group();
  private fogObj: THREE.FogExp2;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.PointLight;
  private abyssDome: THREE.Mesh;
  private abyssDomeMat: THREE.ShaderMaterial;

  // Stage 3: Dissolving fractured ground grid beneath player
  private groundTiles: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    baseX: number;
    baseZ: number;
    delay: number;
    fallSpeed: number;
    tiltX: number;
    tiltZ: number;
  }> = [];

  // Stage 2: Dark atmospheric particles around the player
  private darkParticles: THREE.InstancedMesh;
  private particleData: Array<{
    x: number;
    y: number;
    z: number;
    r: number;
    ang: number;
    speedY: number;
    spin: number;
    scale: number;
  }> = [];

  // Stage 5: Floating dark structures & distant silhouettes rising past during descent
  private monoliths: Array<{ group: THREE.Group; baseY: number; speedY: number; rotY: number }> = [];
  private distantSilhouettes: THREE.Mesh[] = [];

  // Stage 6: Dramatic radial Void energy pulse revealing live Void world
  private pulseRingOuter: THREE.Mesh;
  private pulseRingOuterMat: THREE.MeshBasicMaterial;
  private pulseRingInner: THREE.Mesh;
  private pulseRingInnerMat: THREE.MeshBasicMaterial;

  private disposables: Array<{ dispose: () => void }> = [];
  private tmpMat = new THREE.Matrix4();
  private tmpPos = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();
  private tmpScale = new THREE.Vector3();
  private lastMilestone = 0;
  private enteredMaterialise = false;

  constructor(appearance: PlayerAppearancePayload, aspect: number, quality: TravelQualityConfig) {
    this.camera = new THREE.PerspectiveCamera(60, Math.max(0.5, aspect), 0.2, 420);
    this.fogObj = new THREE.FogExp2('#1c2038', 0.012);
    this.scene.fog = this.fogObj;

    const density =
      quality.intensity === 'reduced' || quality.isSoftwareGl
        ? 0.48
        : quality.graphics === 'low'
          ? 0.7
          : quality.graphics === 'ultra'
            ? 1.2
            : 1.0;

    // 1. Lighting starts soft twilight and gradually darkens into deep abyssal stillness
    this.hemiLight = new THREE.HemisphereLight('#64748b', '#1e1b2e', 1.15);
    this.scene.add(this.hemiLight);
    this.keyLight = new THREE.DirectionalLight('#94a3b8', 1.1);
    this.keyLight.position.set(8, 18, 10);
    this.scene.add(this.keyLight);
    this.rimLight = new THREE.PointLight('#4c56a6', 0, 26, 1.5);
    this.rimLight.position.set(0, -1, -3);
    this.scene.add(this.rimLight);

    // Abyssal void dome (gradual darkening shader — zero stars flashes, zero thunder, zero fire)
    const domeGeo = new THREE.SphereGeometry(280, 28, 20);
    this.abyssDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uDarken: { value: 0 },
        uPulse: { value: 0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uDarken;
        uniform float uPulse;
        varying vec3 vDir;
        void main() {
          float yGrad = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 twilight = mix(vec3(0.08, 0.09, 0.16), vec3(0.16, 0.18, 0.28), yGrad);
          vec3 abyss = mix(vec3(0.012, 0.012, 0.032), vec3(0.038, 0.04, 0.095), yGrad);
          vec3 col = mix(twilight, abyss, uDarken);
          float band = exp(-pow(vDir.y + 0.25, 2.0) * 14.0);
          col += vec3(0.18, 0.24, 0.48) * band * uPulse * 0.55;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.abyssDome = new THREE.Mesh(domeGeo, this.abyssDomeMat);
    this.scene.add(this.abyssDome);
    this.disposables.push(domeGeo, this.abyssDomeMat);

    // Player character model descending into the abyss
    this.hero = createPlayerModel(appearance);
    this.hero.setNameVisible(false);
    this.hero.root.rotation.y = Math.PI * 0.15;
    this.heroRoot.add(this.hero.root);
    this.scene.add(this.heroRoot);

    // 3. Dissolving ground platform grid (5x5 stone/slate tiles detaching outward -> inward)
    const tileGeo = new THREE.BoxGeometry(1.18, 0.36, 1.18);
    this.disposables.push(tileGeo);
    for (let gx = -2; gx <= 2; gx++) {
      for (let gz = -2; gz <= 2; gz++) {
        const distFromCenter = Math.hypot(gx, gz);
        const tMat = new THREE.MeshStandardMaterial({
          color: distFromCenter < 1.2 ? '#23253a' : '#161826',
          roughness: 0.88,
          metalness: 0.12,
          transparent: true,
          opacity: 1,
        });
        const tile = new THREE.Mesh(tileGeo, tMat);
        const bx = gx * 1.28;
        const bz = gz * 1.28;
        tile.position.set(bx, -0.22, bz);
        this.scene.add(tile);
        this.groundTiles.push({
          mesh: tile,
          mat: tMat,
          baseX: bx,
          baseZ: bz,
          // Outer tiles fracture first, center tile last so the player truly drops through
          delay: 0.06 + (1 - Math.min(1, distFromCenter / 3.0)) * 0.18 + ((Math.abs(gx * 7 + gz * 13) % 5) * 0.015),
          fallSpeed: 6.5 + (Math.abs(gx + gz * 3) % 4) * 2.2,
          tiltX: (gx === 0 ? 0.5 : gx) * 0.65,
          tiltZ: (gz === 0 ? -0.4 : gz) * 0.65,
        });
        this.disposables.push(tMat);
      }
    }

    // 2. Dark atmospheric particles swirling upward past the descending player
    const pCount = Math.max(46, Math.round(110 * density));
    const pGeo = new THREE.PlaneGeometry(0.42, 0.42);
    const pTex = makeAbyssMoteTexture();
    const pMat = new THREE.MeshBasicMaterial({
      map: pTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.darkParticles = new THREE.InstancedMesh(pGeo, pMat, pCount);
    this.darkParticles.frustumCulled = false;
    for (let i = 0; i < pCount; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const r = 1.6 + ((i * 7) % 13) * 0.85;
      this.particleData.push({
        x: Math.cos(ang) * r,
        y: -14 + ((i * 6.7) % 30),
        z: Math.sin(ang) * r,
        r,
        ang,
        speedY: 3.2 + (i % 6) * 1.15,
        spin: (i % 2 === 0 ? 1 : -1) * (0.35 + (i % 4) * 0.18),
        scale: 0.55 + (i % 5) * 0.25,
      });
    }
    this.scene.add(this.darkParticles);
    this.disposables.push(pGeo, pTex, pMat);

    // 5. Floating dark monolith structures & broken arches gliding upward in fog
    const monolithMat = new THREE.MeshStandardMaterial({
      color: '#0e101d',
      roughness: 0.86,
      metalness: 0.22,
      emissive: '#1e2240',
      emissiveIntensity: 0.18,
    });
    const trimMat = new THREE.MeshBasicMaterial({
      color: '#4c56a6',
      transparent: true,
      opacity: 0.35,
    });
    const colGeo = new THREE.BoxGeometry(2.4, 15, 2.4);
    const beamGeo = new THREE.BoxGeometry(6.8, 1.3, 1.8);
    this.disposables.push(monolithMat, trimMat, colGeo, beamGeo);

    const monoCount = Math.max(8, Math.round(14 * density));
    for (let i = 0; i < monoCount; i++) {
      const grp = new THREE.Group();
      const pillar = new THREE.Mesh(colGeo, monolithMat);
      grp.add(pillar);
      if (i % 2 === 0) {
        const cap = new THREE.Mesh(beamGeo, monolithMat);
        cap.position.set(1.8, 6.2, 0);
        grp.add(cap);
      }
      if (i % 3 === 0) {
        const runeLine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 9, 2.52), trimMat);
        grp.add(runeLine);
        this.disposables.push(runeLine.geometry);
      }
      const ang = (i / monoCount) * Math.PI * 2 + 0.2;
      const dist = 14 + (i % 4) * 7.5;
      const baseY = -48 + (i % 6) * 14;
      grp.position.set(Math.cos(ang) * dist, baseY, Math.sin(ang) * dist);
      grp.rotation.y = ang + Math.PI * 0.5;
      grp.scale.setScalar(0.8 + (i % 3) * 0.35);
      this.scene.add(grp);
      this.monoliths.push({
        group: grp,
        baseY,
        speedY: 11 + (i % 4) * 4.5,
        rotY: (i % 2 === 0 ? 1 : -1) * 0.08,
      });
    }

    // Distant monolithic silhouettes framing the bottomless horizon
    const silGeo = new THREE.BoxGeometry(10, 85, 8);
    const silMat = new THREE.MeshBasicMaterial({
      color: '#070812',
      transparent: true,
      opacity: 0.78,
    });
    this.disposables.push(silGeo, silMat);
    for (let i = 0; i < 6; i++) {
      const sil = new THREE.Mesh(silGeo, silMat);
      const ang = (i / 6) * Math.PI * 2 + 0.4;
      sil.position.set(Math.cos(ang) * 58, -18 + (i % 3) * 12, Math.sin(ang) * 58);
      sil.rotation.y = ang;
      this.scene.add(sil);
      this.distantSilhouettes.push(sil);
    }

    // 6. Dramatic radial Void energy pulse rings for revealing the real Void environment
    const outerGeo = new THREE.RingGeometry(2.2, 3.8, 64);
    this.pulseRingOuterMat = new THREE.MeshBasicMaterial({
      color: '#4c56a6',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.pulseRingOuter = new THREE.Mesh(outerGeo, this.pulseRingOuterMat);
    this.scene.add(this.pulseRingOuter);

    const innerGeo = new THREE.RingGeometry(0.8, 2.0, 64);
    this.pulseRingInnerMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.pulseRingInner = new THREE.Mesh(innerGeo, this.pulseRingInnerMat);
    this.scene.add(this.pulseRingInner);
    this.disposables.push(outerGeo, this.pulseRingOuterMat, innerGeo, this.pulseRingInnerMat);
  }

  public resize(aspect: number) {
    this.camera.aspect = Math.max(0.5, aspect);
    this.camera.updateProjectionMatrix();
  }

  public setWorldBehindVisible(visible: boolean, reveal01: number) {
    this.abyssDome.visible = !visible;
    const hideSil = visible && reveal01 > 0.35;
    const hideMono = visible && reveal01 > 0.65;
    for (const s of this.distantSilhouettes) s.visible = !hideSil;
    for (const m of this.monoliths) m.group.visible = !hideMono;
    this.heroRoot.visible = !(visible && reveal01 > 0.86);
  }

  public update(elapsed: number, dt: number, holdForChunks: boolean): TravelRenderFrameState {
    const rawP = Math.min(1, elapsed / this.duration);
    const p = holdForChunks && rawP > 0.72 ? 0.72 : rawP;

    const act: 1 | 2 | 3 | 4 | 5 =
      p < 0.16 ? 1 : p < 0.36 ? 2 : p < 0.64 ? 3 : p < 0.88 ? 4 : 5;

    // 1. Gradual darkening curve
    const darken01 = Math.min(1, p / 0.24);
    this.abyssDomeMat.uniforms.uDarken.value = darken01;
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.15, 0.28, darken01);
    this.keyLight.intensity = THREE.MathUtils.lerp(1.1, 0.22, darken01);
    this.rimLight.intensity = THREE.MathUtils.lerp(0, 4.5, Math.min(1, p / 0.45));
    this.fogObj.color.setRGB(
      THREE.MathUtils.lerp(0.11, 0.02, darken01),
      THREE.MathUtils.lerp(0.12, 0.02, darken01),
      THREE.MathUtils.lerp(0.22, 0.06, darken01)
    );
    this.fogObj.density = THREE.MathUtils.lerp(0.012, 0.024, darken01);

    // 2. Dark atmospheric particles fade in and drift upward around the player
    const particleOpacity =
      p < 0.08 ? 0 : p > 0.88 ? Math.max(0, (1 - p) / 0.12) * 0.8 : Math.min(0.8, (p - 0.08) / 0.18);
    (this.darkParticles.material as THREE.MeshBasicMaterial).opacity = particleOpacity;

    // Descent velocity curve
    const fallSpeed01 =
      p < 0.18 ? 0 : p < 0.38 ? (p - 0.18) / 0.2 : p < 0.76 ? 1 : Math.max(0.15, 1 - (p - 0.76) / 0.24);

    for (let i = 0; i < this.particleData.length; i++) {
      const d = this.particleData[i];
      d.ang += dt * d.spin;
      d.y += dt * (d.speedY + fallSpeed01 * 12);
      if (d.y > 16) d.y -= 30;
      this.tmpPos.set(Math.cos(d.ang) * d.r, d.y, Math.sin(d.ang) * d.r);
      this.tmpQuat.copy(this.camera.quaternion);
      this.tmpScale.setScalar(d.scale);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.darkParticles.setMatrixAt(i, this.tmpMat);
    }
    this.darkParticles.instanceMatrix.needsUpdate = true;

    // 3. Dissolving ground tile fracture effect
    for (const tile of this.groundTiles) {
      if (p <= tile.delay) {
        tile.mesh.visible = true;
        tile.mesh.position.set(tile.baseX, -0.22, tile.baseZ);
        tile.mesh.rotation.set(0, 0, 0);
        tile.mat.opacity = 1;
      } else {
        const localT = (p - tile.delay) * this.duration;
        const fade = Math.max(0, 1 - localT * 0.72);
        tile.mesh.visible = fade > 0.02;
        tile.mesh.position.set(
          tile.baseX * (1 + localT * 0.12),
          -0.22 + localT * tile.fallSpeed * 0.45, // tiles drift upward relative to falling player!
          tile.baseZ * (1 + localT * 0.12)
        );
        tile.mesh.rotation.set(localT * tile.tiltX, localT * 0.3, localT * tile.tiltZ);
        tile.mat.opacity = fade;
      }
    }

    // 4. Player descending pose & smooth camera choreography looking downward into the abyss
    const swayX = Math.sin(elapsed * 0.95) * 0.35 * fallSpeed01;
    const swayZ = Math.cos(elapsed * 0.75) * 0.25 * fallSpeed01;
    this.heroRoot.position.set(swayX, Math.sin(elapsed * 1.4) * 0.12, swayZ);
    this.heroRoot.rotation.set(
      THREE.MathUtils.lerp(0, -0.35, fallSpeed01),
      Math.PI * 0.15 + elapsed * 0.24 * fallSpeed01,
      Math.sin(elapsed * 1.2) * 0.08 * fallSpeed01
    );
    this.hero.updateAnimation(dt, p < 0.2 ? 'idle' : 'jump', 0.8 + fallSpeed01 * 0.6);

    // Camera starts above shoulder looking at ground, tilts down as ground dissolves, then drifts overhead during abyss drop
    const camElev =
      p < 0.26
        ? THREE.MathUtils.lerp(1.4, 3.8, p / 0.26)
        : THREE.MathUtils.lerp(3.8, 2.2, (p - 0.26) / 0.74);
    const camBack = THREE.MathUtils.lerp(4.2, 6.2, fallSpeed01);
    const orbit = p * 1.1;
    this.camera.position.set(
      swayX + Math.sin(orbit) * camBack,
      camElev,
      swayZ + Math.cos(orbit) * camBack
    );
    this.camera.lookAt(swayX, THREE.MathUtils.lerp(0.6, -1.6, Math.min(1, p / 0.45)), swayZ);
    const fov = 58 + fallSpeed01 * 12;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();

    // 5. Floating dark monoliths & silhouettes glide upward past the descending player
    const riseMult = 0.2 + fallSpeed01 * 1.55;
    for (const m of this.monoliths) {
      m.group.position.y += dt * m.speedY * riseMult;
      m.group.rotation.y += dt * m.rotY;
      if (m.group.position.y > 38) m.group.position.y -= 86;
    }

    // 6. Dramatic radial Void energy pulse revealing live Void environment
    const worldVisible = p >= 0.64;
    const worldReveal01 = Math.max(0, Math.min(1, (p - 0.66) / 0.3));
    const pulseWave = worldReveal01 > 0 ? Math.sin(worldReveal01 * Math.PI) : 0;
    this.abyssDomeMat.uniforms.uPulse.value = pulseWave;

    if (worldReveal01 > 0) {
      const scOuter = 0.6 + worldReveal01 * 11.5;
      const scInner = 0.4 + worldReveal01 * 7.8;
      this.pulseRingOuter.position.set(0, -1.2, 0);
      this.pulseRingInner.position.set(0, -0.8, 0);
      this.pulseRingOuter.scale.setScalar(scOuter);
      this.pulseRingInner.scale.setScalar(scInner);
      this.pulseRingOuter.lookAt(this.camera.position);
      this.pulseRingInner.lookAt(this.camera.position);
      this.pulseRingOuterMat.opacity = pulseWave * 0.85;
      this.pulseRingInnerMat.opacity = pulseWave * 0.7;
    } else {
      this.pulseRingOuterMat.opacity = 0;
      this.pulseRingInnerMat.opacity = 0;
    }

    let symbolPulseIndex = this.lastMilestone;
    if (p >= 0.22 && this.lastMilestone < 1) symbolPulseIndex = 1;
    else if (p >= 0.5 && this.lastMilestone < 2) symbolPulseIndex = 2;
    this.lastMilestone = symbolPulseIndex;

    const enteredMaterialise = p >= 0.66 && !this.enteredMaterialise;
    if (enteredMaterialise) this.enteredMaterialise = true;

    return {
      progress: p,
      speed01: fallSpeed01,
      worldReveal01,
      worldVisible,
      worldOpacity: worldReveal01,
      cameraFov: fov,
      act,
      symbolPulseIndex,
      enteredMaterialise,
    };
  }

  public dispose() {
    this.hero.dispose();
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {}
    }
    this.disposables = [];
    this.scene.clear();
  }
}
