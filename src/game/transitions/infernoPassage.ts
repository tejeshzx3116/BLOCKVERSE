import * as THREE from 'three';
import { createPlayerModel, PlayerModelHandle } from '../character/playerModel';
import { PlayerAppearancePayload } from '../character/cosmeticCatalog';
import type { TravelQualityConfig, TravelRenderFrameState } from '../dimensionalTravel';
import type { DimensionTravelController } from './types';

function makeSoftEmberTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,245,190,1)');
  g.addColorStop(0.35, 'rgba(249,115,22,0.85)');
  g.addColorStop(0.75, 'rgba(153,27,27,0.3)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Standalone fiery Inferno Passage transition scene.
 * Features heat-distortion magma dome, rising ember plumes, drifting volcanic ash,
 * magma fracture floor/rings, and warm molten reveal into the live Inferno world.
 * Zero code or geometry shared with Abyssal Descent (Void).
 */
export class InfernoPassageScene implements DimensionTravelController {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly duration = 6.0;

  private hero: PlayerModelHandle;
  private heroRoot = new THREE.Group();
  private heatDome: THREE.Mesh;
  private heatDomeMat: THREE.ShaderMaterial;
  private heatLightA: THREE.PointLight;
  private heatLightB: THREE.PointLight;
  private emberInst: THREE.InstancedMesh;
  private emberData: Array<{ x: number; y: number; z: number; s: number; vy: number; sway: number }> = [];
  private ashInst: THREE.InstancedMesh;
  private ashData: Array<{ x: number; y: number; z: number; s: number; vy: number; spin: number }> = [];
  private magmaRings: THREE.Mesh[] = [];
  private revealRing: THREE.Mesh;
  private revealMat: THREE.MeshBasicMaterial;
  private lavaCracks: THREE.Mesh[] = [];
  private disposables: Array<{ dispose: () => void }> = [];

  private tmpMat = new THREE.Matrix4();
  private tmpPos = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();
  private tmpEuler = new THREE.Euler();
  private tmpScale = new THREE.Vector3();
  private lastMilestone = 0;
  private enteredMaterialise = false;

  constructor(appearance: PlayerAppearancePayload, aspect: number, quality: TravelQualityConfig) {
    this.camera = new THREE.PerspectiveCamera(64, Math.max(0.5, aspect), 0.2, 420);
    this.scene.fog = new THREE.FogExp2('#1f0804', 0.018);

    const density =
      quality.intensity === 'reduced' || quality.isSoftwareGl
        ? 0.48
        : quality.graphics === 'low'
          ? 0.68
          : quality.graphics === 'ultra'
            ? 1.25
            : 1.0;

    // Warm incandescent volcanic lighting
    const hemi = new THREE.HemisphereLight('#fb923c', '#450a0a', 1.15);
    this.scene.add(hemi);
    this.heatLightA = new THREE.PointLight('#ff6b1a', 12, 34, 1.4);
    this.heatLightA.position.set(4, -2, 3);
    this.heatLightB = new THREE.PointLight('#fde047', 8, 28, 1.4);
    this.heatLightB.position.set(-4, 4, -4);
    this.scene.add(this.heatLightA, this.heatLightB);

    // Custom GLSL heat-haze volcanic cavern dome
    const domeGeo = new THREE.SphereGeometry(260, 28, 20);
    this.heatDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uProgress;
        varying vec3 vDir;
        void main() {
          float heatWave = sin(vDir.y * 14.0 - uTime * 3.8 + sin(vDir.x * 8.0 + uTime * 2.1) * 1.4) * 0.5 + 0.5;
          float cracks = sin(vDir.x * 22.0 + vDir.z * 19.0 - uTime * 2.4) * cos(vDir.y * 11.0 - uTime * 1.7);
          float molten = smoothstep(0.45, 0.96, heatWave * 0.72 + cracks * 0.28);
          float nadir = pow(max(0.0, -vDir.y), 1.6);
          vec3 obsidian = vec3(0.09, 0.025, 0.015);
          vec3 lava = vec3(0.95, 0.28, 0.04);
          vec3 core = vec3(1.0, 0.82, 0.32);
          vec3 col = mix(obsidian, lava, molten * (0.45 + uProgress * 0.45));
          col += core * pow(molten, 3.0) * (0.28 + nadir * 0.55);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.heatDome = new THREE.Mesh(domeGeo, this.heatDomeMat);
    this.scene.add(this.heatDome);
    this.disposables.push(domeGeo, this.heatDomeMat);

    // Player hero emerging upward through thermal draft
    this.hero = createPlayerModel(appearance);
    this.hero.setNameVisible(false);
    this.hero.root.rotation.y = Math.PI;
    this.heroRoot.add(this.hero.root);
    this.scene.add(this.heroRoot);

    // Basalt fracture shards forming glowing magma canyon walls
    const shardGeo = new THREE.BoxGeometry(2.6, 12, 2.2);
    const shardMat = new THREE.MeshStandardMaterial({
      color: '#1c0d0a',
      emissive: '#c2410c',
      emissiveIntensity: 0.48,
      roughness: 0.88,
      metalness: 0.14,
    });
    this.disposables.push(shardGeo, shardMat);
    const pillarCount = Math.max(8, Math.round(14 * density));
    for (let i = 0; i < pillarCount; i++) {
      const m = new THREE.Mesh(shardGeo, shardMat);
      const ang = (i / pillarCount) * Math.PI * 2;
      const r = 11 + (i % 3) * 4.5;
      m.position.set(Math.cos(ang) * r, -16 + (i % 5) * 6.5, Math.sin(ang) * r - 12);
      m.rotation.set((i % 2 === 0 ? 1 : -1) * 0.25, ang, 0.12);
      m.scale.set(0.75 + (i % 3) * 0.35, 0.8 + (i % 4) * 0.25, 0.8);
      this.scene.add(m);
      this.lavaCracks.push(m);
    }

    // Concentric incandescent heat rings sweeping past the hero
    const ringGeo = new THREE.TorusGeometry(6.8, 0.22, 8, 40);
    this.disposables.push(ringGeo);
    for (let i = 0; i < 6; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#f97316' : '#fcd34d',
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, rMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(0, -14 + i * 7.5, -2);
      this.scene.add(ring);
      this.magmaRings.push(ring);
      this.disposables.push(rMat);
    }

    // Rising glowing ember plumes (InstancedMesh for mobile performance)
    const emberCount = Math.max(48, Math.round(120 * density));
    const emberGeo = new THREE.PlaneGeometry(0.46, 0.46);
    const emberTex = makeSoftEmberTexture();
    const emberMat = new THREE.MeshBasicMaterial({
      map: emberTex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.emberInst = new THREE.InstancedMesh(emberGeo, emberMat, emberCount);
    this.emberInst.frustumCulled = false;
    for (let i = 0; i < emberCount; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const r = 1.8 + ((i * 11) % 18);
      this.emberData.push({
        x: Math.cos(ang) * r,
        y: -14 + ((i * 7.3) % 34),
        z: Math.sin(ang) * r - 4,
        s: 0.45 + (i % 5) * 0.28,
        vy: 6.5 + (i % 7) * 2.1,
        sway: 1.2 + (i % 4) * 0.6,
      });
    }
    this.scene.add(this.emberInst);
    this.disposables.push(emberGeo, emberTex, emberMat);

    // Drifting dark volcanic ash flakes
    const ashCount = Math.max(36, Math.round(80 * density));
    const ashGeo = new THREE.BoxGeometry(0.14, 0.04, 0.14);
    const ashMat = new THREE.MeshStandardMaterial({
      color: '#2b1b17',
      roughness: 0.95,
      metalness: 0.05,
    });
    this.ashInst = new THREE.InstancedMesh(ashGeo, ashMat, ashCount);
    this.ashInst.frustumCulled = false;
    for (let i = 0; i < ashCount; i++) {
      const ang = (i * 1.97) % (Math.PI * 2);
      const r = 2.4 + ((i * 13) % 19);
      this.ashData.push({
        x: Math.cos(ang) * r,
        y: -10 + ((i * 5.1) % 32),
        z: Math.sin(ang) * r - 2,
        s: 0.7 + (i % 4) * 0.4,
        vy: 3.2 + (i % 5) * 1.1,
        spin: 1.5 + (i % 6) * 0.7,
      });
    }
    this.scene.add(this.ashInst);
    this.disposables.push(ashGeo, ashMat);

    // Dramatic molten reveal halo for Act IV -> Inferno world
    const revGeo = new THREE.RingGeometry(1.5, 4.8, 48);
    this.revealMat = new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.revealRing = new THREE.Mesh(revGeo, this.revealMat);
    this.revealRing.position.set(0, 0.6, -6);
    this.scene.add(this.revealRing);
    this.disposables.push(revGeo, this.revealMat);
  }

  public resize(aspect: number) {
    this.camera.aspect = Math.max(0.5, aspect);
    this.camera.updateProjectionMatrix();
  }

  public setWorldBehindVisible(visible: boolean, reveal01: number) {
    this.heatDome.visible = !visible;
    const fadeHeavy = visible && reveal01 > 0.42;
    const hideAll = visible && reveal01 > 0.78;
    for (const p of this.lavaCracks) p.visible = !fadeHeavy;
    for (const r of this.magmaRings) r.visible = !hideAll;
    this.ashInst.visible = !hideAll;
    this.heroRoot.visible = !(visible && reveal01 > 0.85);
  }

  public update(elapsed: number, dt: number, holdForChunks: boolean): TravelRenderFrameState {
    const rawP = Math.min(1, elapsed / this.duration);
    const p = holdForChunks && rawP > 0.72 ? 0.72 : rawP;
    const speed01 = Math.sin(Math.min(1, p) * Math.PI);
    const act: 1 | 2 | 3 | 4 | 5 =
      p < 0.18 ? 1 : p < 0.42 ? 2 : p < 0.66 ? 3 : p < 0.9 ? 4 : 5;

    this.heatDomeMat.uniforms.uTime.value = elapsed;
    this.heatDomeMat.uniforms.uProgress.value = p;

    // Warm pulsating light flicker (heat distortion mood)
    this.heatLightA.intensity = 10 + Math.sin(elapsed * 11) * 2.5 + speed01 * 4;
    this.heatLightB.intensity = 6 + Math.cos(elapsed * 8.5) * 1.8;

    // Hero rises/floats amid swirling embers
    const heroY = Math.sin(p * Math.PI * 1.6) * 0.65;
    const heroX = Math.sin(elapsed * 1.1) * 0.45 * speed01;
    this.heroRoot.position.set(heroX, heroY, 0);
    this.heroRoot.rotation.set(-0.22 + speed01 * 0.12, Math.sin(elapsed * 0.7) * 0.25, Math.sin(elapsed * 1.4) * 0.1);
    this.hero.updateAnimation(dt, 'portal_fly', 0.65 + speed01 * 0.75);

    // Camera orbits slightly with subtle heat shudder
    const orbit = p * Math.PI * 0.9;
    const camR = 5.4 + Math.sin(p * Math.PI) * 1.6;
    const jitter = speed01 * 0.06;
    this.camera.position.set(
      Math.sin(orbit) * camR + Math.sin(elapsed * 37) * jitter,
      heroY + 1.1 + Math.cos(p * Math.PI) * 1.4 + Math.cos(elapsed * 41) * jitter,
      Math.cos(orbit) * camR
    );
    this.camera.lookAt(heroX, heroY + 0.5, -1.2);
    const fov = 60 + speed01 * 14;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();

    // Scroll basalt pillars & molten rings downward to convey rising thermal updraft
    const scrollSpd = 6 + speed01 * 16;
    for (const pillar of this.lavaCracks) {
      pillar.position.y -= dt * scrollSpd * 0.65;
      if (pillar.position.y < -26) pillar.position.y += 52;
    }
    for (const ring of this.magmaRings) {
      ring.position.y -= dt * scrollSpd;
      ring.rotation.z += dt * 0.8;
      if (ring.position.y < -18) ring.position.y += 45;
    }

    // Update rising ember plumes
    for (let i = 0; i < this.emberData.length; i++) {
      const e = this.emberData[i];
      e.y += dt * e.vy * (0.65 + speed01 * 0.85);
      if (e.y > 20) e.y -= 34;
      this.tmpPos.set(e.x + Math.sin(elapsed * e.sway + i) * 0.65, e.y, e.z);
      this.tmpQuat.copy(this.camera.quaternion);
      this.tmpScale.setScalar(e.s * (0.8 + 0.4 * Math.sin(elapsed * 6 + i)));
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.emberInst.setMatrixAt(i, this.tmpMat);
    }
    this.emberInst.instanceMatrix.needsUpdate = true;

    // Update volcanic ash
    for (let i = 0; i < this.ashData.length; i++) {
      const a = this.ashData[i];
      a.y += dt * a.vy;
      if (a.y > 22) a.y -= 32;
      this.tmpPos.set(a.x + Math.cos(elapsed * 0.9 + i) * 0.8, a.y, a.z);
      this.tmpEuler.set(elapsed * a.spin, elapsed * a.spin * 0.6, 0);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.setScalar(a.s);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.ashInst.setMatrixAt(i, this.tmpMat);
    }
    this.ashInst.instanceMatrix.needsUpdate = true;

    // Reveal ring expansion
    const worldVisible = p >= 0.6;
    const worldReveal01 = Math.max(0, Math.min(1, (p - 0.62) / 0.34));
    if (worldReveal01 > 0) {
      this.revealMat.opacity = Math.sin(worldReveal01 * Math.PI) * 0.72;
      const sc = 0.7 + worldReveal01 * 5.8;
      this.revealRing.scale.setScalar(sc);
      this.revealRing.lookAt(this.camera.position);
    } else {
      this.revealMat.opacity = 0;
    }

    let symbolPulseIndex = this.lastMilestone;
    if (p >= 0.25 && this.lastMilestone < 1) symbolPulseIndex = 1;
    else if (p >= 0.55 && this.lastMilestone < 2) symbolPulseIndex = 2;
    this.lastMilestone = symbolPulseIndex;

    const enteredMaterialise = p >= 0.62 && !this.enteredMaterialise;
    if (enteredMaterialise) this.enteredMaterialise = true;

    return {
      progress: p,
      speed01,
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
