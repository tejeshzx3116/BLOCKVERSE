import * as THREE from 'three';
import { createPlayerModel, PlayerModelHandle } from './character/playerModel';
import { PlayerAppearancePayload } from './character/cosmeticCatalog';
import { DimensionId, GraphicsQuality } from './types';

export interface TravelTheme {
  id: DimensionId;
  startZenith: string;
  midNebula: string;
  endAtmosphere: string;
  riverA: string;
  riverB: string;
  rimWarm: string;
  rimCool: string;
  planetCore: string;
  planetRing: string;
  riftEdge: string;
  riftGlow: string;
  destLabel: string;
  glyphColor: string;
  islandColor: string;
  megastructColor: string;
}

export const TRAVEL_THEMES: Record<DimensionId, TravelTheme> = {
  inferno: {
    id: 'inferno',
    startZenith: '#14263d',
    midNebula: '#2d0c3f',
    endAtmosphere: '#47110d',
    riverA: '#ff5d1a',
    riverB: '#ffd166',
    rimWarm: '#ff8a3d',
    rimCool: '#c084fc',
    planetCore: '#7c1d12',
    planetRing: '#f97316',
    riftEdge: '#ff6b1a',
    riftGlow: '#fde68a',
    destLabel: 'DESTINATION: INFERNO',
    glyphColor: '#ffb703',
    islandColor: '#261a24',
    megastructColor: '#1b1420',
  },
  overworld: {
    id: 'overworld',
    startZenith: '#3a0e0e',
    midNebula: '#112a54',
    endAtmosphere: '#5aa6e8',
    riverA: '#22d3ee',
    riverB: '#a7f3d0',
    rimWarm: '#fde68a',
    rimCool: '#38bdf8',
    planetCore: '#1d4ed8',
    planetRing: '#67e8f9',
    riftEdge: '#38bdf8',
    riftGlow: '#f0fdf4',
    destLabel: 'DESTINATION: OVERWORLD',
    glyphColor: '#7dd3fc',
    islandColor: '#1f3344',
    megastructColor: '#1e293b',
  },
  void: {
    id: 'void',
    startZenith: '#050510',
    midNebula: '#160c2e',
    endAtmosphere: '#09091a',
    riverA: '#7c3aed',
    riverB: '#c4b5fd',
    rimWarm: '#a78bfa',
    rimCool: '#38bdf8',
    planetCore: '#120d26',
    planetRing: '#8b5cf6',
    riftEdge: '#6d28d9',
    riftGlow: '#e9d5ff',
    destLabel: 'DESTINATION: THE VOID',
    glyphColor: '#c4b5fd',
    islandColor: '#141222',
    megastructColor: '#0c0b16',
  },
  end: {
    id: 'end',
    startZenith: '#0e1628',
    midNebula: '#260b45',
    endAtmosphere: '#0f051f',
    riverA: '#a855f7',
    riverB: '#5eead4',
    rimWarm: '#e879f9',
    rimCool: '#2dd4bf',
    planetCore: '#2c164a',
    planetRing: '#c084fc',
    riftEdge: '#9333ea',
    riftGlow: '#ccfbf1',
    destLabel: 'DESTINATION: THE END',
    glyphColor: '#5eead4',
    islandColor: '#dcdca8',
    megastructColor: '#1e1033',
  },
};

export interface TravelQualityConfig {
  intensity: 'full' | 'balanced' | 'reduced';
  graphics: GraphicsQuality;
  isSoftwareGl: boolean;
}

export interface TravelRenderFrameState {
  progress: number; // 0..1 over full 6.5s journey
  speed01: number; // 0..1 normalized velocity
  worldReveal01: number; // 0..1 for actual destination chunk materialisation
  worldVisible: boolean;
  worldOpacity: number; // 0..1 crossfade blend into live world
  cameraFov: number;
  act: 1 | 2 | 3 | 4 | 5;
  symbolPulseIndex: number; // increments when passing key glowing text/glyph milestones
  enteredMaterialise: boolean;
  thunderStrikeIndex?: number; // increments on each Cosmic Thunderfall strike (End only)
}

function makeTextTexture(
  text: string,
  colorHex: string,
  accentHex: string,
  subtext?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Soft outer radiant glow
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 28;
  ctx.font = '700 50px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = colorHex;
  const cy = subtext ? 102 : 128;
  // Wide cinematic letter spacing
  const spaced = text.split('').join(' ');
  ctx.fillText(spaced, 512, cy);

  ctx.shadowBlur = 8;
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.85;
  ctx.fillText(spaced, 512, cy);
  ctx.globalAlpha = 1;

  // Delicate luminous horizon hairline
  const grad = ctx.createLinearGradient(160, 0, 864, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.5, accentHex);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(160, cy + 44, 704, 3);

  if (subtext) {
    ctx.shadowBlur = 14;
    ctx.font = '600 24px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = accentHex;
    ctx.fillText(subtext.split('').join(' '), 512, cy + 72);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeRuneTexture(colorHex: string, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.translate(128, 128);
  ctx.strokeStyle = colorHex;
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 18;
  ctx.lineWidth = 4;

  // Outer geometric ring + tick marks
  ctx.beginPath();
  ctx.arc(0, 0, 92, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.stroke();

  // Inner sacred polygon unique per glyph seed
  const sides = 3 + (seed % 4);
  ctx.beginPath();
  for (let i = 0; i <= sides; i++) {
    const a = (i * Math.PI * 2) / sides + seed * 0.4;
    const r = 68;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.stroke();

  // Radiant core diamond
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(18, 0);
  ctx.lineTo(0, 24);
  ctx.lineTo(-18, 0);
  ctx.closePath();
  ctx.stroke();

  // Cardinal energy nodes
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 92, Math.sin(a) * 92);
    ctx.lineTo(Math.cos(a) * 110, Math.sin(a) * 110);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSoftGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makePlanetTexture(coreHex: string, veinHex: string, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = coreHex;
  ctx.fillRect(0, 0, 256, 128);

  // Swirling latitude bands & cracks
  for (let y = 0; y < 128; y += 6) {
    const wave = Math.sin(y * 0.14 + seed) * 0.5 + 0.5;
    ctx.fillStyle = wave > 0.58 ? veinHex : '#0a0814';
    ctx.globalAlpha = wave > 0.58 ? 0.24 : 0.22;
    ctx.fillRect(0, y, 256, 4 + (y % 5));
  }
  ctx.globalAlpha = 0.72;
  ctx.strokeStyle = veinHex;
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    let px = (i * 37 + seed * 19) % 256;
    let py = 12 + ((i * 23) % 100);
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let s = 0; s < 5; s++) {
      px += 14 + Math.sin(s * 2.1 + i) * 10;
      py += Math.cos(s * 1.9 + seed) * 14;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Self-contained, disposable AAA-grade 3D interdimensional travel sequence.
 * Renders on the shared WebGL2 renderer (zero extra context) and reuses the
 * player's exact customized character model with `portal_fly` flight animation.
 */
export class DimensionalTravelScene {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly duration = 6.5;

  private theme: TravelTheme;
  private hero: PlayerModelHandle;
  private heroRoot = new THREE.Group();
  private heroWarmLight: THREE.PointLight;
  private heroCoolLight: THREE.PointLight;
  private energyTrailMesh: THREE.Mesh;

  private nebulaMat: THREE.ShaderMaterial;
  private nebulaDome!: THREE.Mesh;
  private cosmicFadeMeshes: THREE.Object3D[] = [];
  private riverMats: THREE.ShaderMaterial[] = [];
  private riftMat: THREE.ShaderMaterial;
  private riftGroup = new THREE.Group();
  private riftSphere: THREE.Mesh;
  private shockRings: THREE.Mesh[] = [];

  private planets: Array<{ group: THREE.Group; spin: number; driftZ: number }> = [];
  private gateRings: Array<{ mesh: THREE.Mesh; zSpeed: number; rotSpeed: number; baseZ: number }> = [];
  private islandInst: THREE.InstancedMesh;
  private islandData: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rx: number; ry: number; speed: number }> = [];

  private megastructs: Array<{ group: THREE.Group; baseZ: number; speed: number }> = [];
  private streakInst: THREE.InstancedMesh;
  private streakData: Array<{ x: number; y: number; z: number; len: number; speed: number }> = [];
  private clouds: Array<{ mesh: THREE.Mesh; zSpeed: number; baseZ: number }> = [];
  private runes: Array<{ mesh: THREE.Mesh; zSpeed: number; rotSpeed: number; baseZ: number }> = [];
  private textBillboards: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    startP: number;
    endP: number;
    sideX: number;
    offsetY: number;
  }> = [];

  private disposables: Array<{ dispose: () => void }> = [];
  private tmpMat = new THREE.Matrix4();
  private tmpPos = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();
  private tmpEuler = new THREE.Euler();
  private tmpScale = new THREE.Vector3();
  private camLookTarget = new THREE.Vector3();
  private lastMilestone = 0;
  private triggeredMaterialise = false;

  // Dedicated Cosmic Thunderfall system (only active when toDim === 'end')
  private readonly isEndThunderfall: boolean;
  private lightningLines: Array<{
    line: THREE.LineSegments;
    mat: THREE.LineBasicMaterial;
    life: number;
    maxLife: number;
  }> = [];
  private lightningCoreLines: Array<{
    line: THREE.LineSegments;
    mat: THREE.LineBasicMaterial;
    life: number;
    maxLife: number;
  }> = [];
  private thunderFlashLight: THREE.PointLight | null = null;
  private thunderFlash = 0;
  private thunderTimer = 0.2;
  private thunderStrikeCount = 0;
  private finalThunderTriggered = false;
  private entryShockRing: THREE.Mesh | null = null;
  private thunderMaxSegments = 0;

  constructor(
    toDim: DimensionId,
    appearance: PlayerAppearancePayload,
    aspect: number,
    quality: TravelQualityConfig
  ) {
    this.theme = TRAVEL_THEMES[toDim];
    this.isEndThunderfall = toDim === 'end';
    this.camera = new THREE.PerspectiveCamera(62, Math.max(0.5, aspect), 0.2, 620);

    const density =
      quality.intensity === 'reduced' || quality.isSoftwareGl
        ? 0.45
        : quality.intensity === 'balanced' || quality.graphics === 'low'
          ? 0.7
          : quality.graphics === 'ultra'
            ? 1.25
            : 1.0;

    // 1. Lighting rig tailored for crisp dramatic hero readability
    const hemi = new THREE.HemisphereLight(this.theme.rimCool, this.theme.rimWarm, 1.05);
    this.scene.add(hemi);
    const keyDir = new THREE.DirectionalLight('#ffffff', 1.35);
    keyDir.position.set(16, 22, 18);
    this.scene.add(keyDir);

    this.heroWarmLight = new THREE.PointLight(this.theme.rimWarm, 8.5, 22, 1.4);
    this.heroCoolLight = new THREE.PointLight(this.theme.rimCool, 7.0, 22, 1.4);
    this.scene.add(this.heroWarmLight, this.heroCoolLight);

    // 2. Massive volumetric cosmic nebula & storm dome (GLSL multi-octave swirl)
    const domeGeo = new THREE.SphereGeometry(420, 32, 24);
    this.nebulaMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uStartCol: { value: new THREE.Color(this.theme.startZenith) },
        uMidCol: { value: new THREE.Color(this.theme.midNebula) },
        uEndCol: { value: new THREE.Color(this.theme.endAtmosphere) },
        uRiverA: { value: new THREE.Color(this.theme.riverA) },
        uRiverB: { value: new THREE.Color(this.theme.riverB) },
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
        uniform vec3 uStartCol;
        uniform vec3 uMidCol;
        uniform vec3 uEndCol;
        uniform vec3 uRiverA;
        uniform vec3 uRiverB;
        varying vec3 vDir;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float swirl(vec3 p) {
          return sin(p.x * 3.1 + uTime * 0.45) * cos(p.y * 2.7 - uTime * 0.3)
               + 0.5 * sin(p.z * 5.2 + p.x * 2.4 + uTime * 0.72)
               + 0.25 * cos(p.y * 7.5 - p.z * 4.8 - uTime * 0.55);
        }

        void main() {
          float p = clamp(uProgress, 0.0, 1.0);
          vec3 base = p < 0.5
            ? mix(uStartCol, uMidCol, smoothstep(0.0, 0.5, p))
            : mix(uMidCol, uEndCol, smoothstep(0.5, 1.0, p));

          vec3 warped = vDir + vec3(
            sin(vDir.y * 4.0 + uTime * 0.35) * 0.12,
            cos(vDir.z * 3.5 - uTime * 0.28) * 0.12,
            sin(vDir.x * 4.2 + uTime * 0.42) * 0.12
          );
          float s = swirl(warped) * 0.5 + 0.5;
          float band = smoothstep(0.35, 0.92, s);
          float horizon = pow(1.0 - abs(vDir.y), 2.2);

          vec3 col = base * (0.62 + 0.65 * band);
          col += mix(uRiverA, uRiverB, s) * band * (0.28 + 0.38 * horizon);

          // Crisp cosmic starfield glint
          float st = hash(floor(vDir * 165.0));
          float star = smoothstep(0.992, 0.999, st) * (0.6 + 0.4 * sin(uTime * 3.2 + st * 90.0));
          col += vec3(star * (1.0 - smoothstep(0.72, 1.0, p) * 0.75));

          // Bright radiant depth tunnel glow ahead toward the destination rift
          float forwardGlow = pow(max(0.0, -vDir.z), 5.0);
          col += mix(uRiverA, uRiverB, 0.55) * forwardGlow * (0.45 + 0.65 * smoothstep(0.45, 0.9, p));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(domeGeo, this.nebulaMat);
    this.nebulaDome = dome;
    this.scene.add(dome);
    this.disposables.push(domeGeo, this.nebulaMat);

    // 3. Real Player Character Model (exact equipped clothing/appearance)
    // Character model front (face) is local +Z and back/cape is local -Z.
    // The interdimensional flight path moves toward world -Z (scenery scrolls +Z),
    // so rotate the model 180° around Y to fly head-first toward the destination rift.
    this.hero = createPlayerModel(appearance);
    this.hero.setNameVisible(false);
    this.hero.root.rotation.y = Math.PI;
    this.heroRoot.rotation.order = 'YXZ';
    this.heroRoot.add(this.hero.root);
    this.scene.add(this.heroRoot);

    // Dynamic energy slipstream ribbon trailing directly behind hero's feet (+Z)
    const trailGeo = new THREE.ConeGeometry(0.42, 6.2, 12, 1, true);
    trailGeo.rotateX(-Math.PI * 0.5);
    const trailMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.theme.riverB),
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.energyTrailMesh = new THREE.Mesh(trailGeo, trailMat);
    this.energyTrailMesh.position.set(0, 0.28, 3.1);
    this.heroRoot.add(this.energyTrailMesh);
    this.disposables.push(trailGeo, trailMat);

    // 4. Enormous glowing energy rivers winding around the flight corridor
    for (let r = 0; r < 4; r++) {
      const pts: THREE.Vector3[] = [];
      const angOffset = (r * Math.PI) / 2 + 0.35;
      const baseRad = r % 2 === 0 ? 18 : 30;
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const z = 55 - t * 340;
        const ang = angOffset + t * Math.PI * 2.4;
        const rad = baseRad + Math.sin(t * Math.PI * 3 + r) * 6;
        pts.push(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.68, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 64, r % 2 === 0 ? 1.1 : 1.7, 8, false);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uColA: { value: new THREE.Color(this.theme.riverA) },
          uColB: { value: new THREE.Color(this.theme.riverB) },
          uPhase: { value: r * 1.7 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColA;
          uniform vec3 uColB;
          uniform float uPhase;
          varying vec2 vUv;
          void main() {
            float flow = sin(vUv.x * 26.0 - uTime * 6.5 + uPhase) * 0.5 + 0.5;
            float pulse = sin(vUv.x * 9.0 - uTime * 2.6 + uPhase) * 0.5 + 0.5;
            float edge = sin(vUv.y * 3.14159);
            float alpha = (0.28 + 0.52 * flow) * pow(edge, 1.4);
            vec3 col = mix(uColA, uColB, flow * 0.7 + pulse * 0.3);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const mesh = new THREE.Mesh(tubeGeo, mat);
      this.scene.add(mesh);
      this.riverMats.push(mat);
      this.cosmicFadeMeshes.push(mesh);
      this.disposables.push(tubeGeo, mat);
    }

    // 5. Colossal rotating planets & shattered ringed worlds at epic depth
    const planetDefs = [
      { x: -78, y: 24, z: -155, r: 28, ring: true, spin: 0.09, driftZ: 9 },
      { x: 96, y: -32, z: -210, r: 36, ring: true, spin: -0.06, driftZ: 7 },
      { x: -46, y: -56, z: -280, r: 20, ring: false, spin: 0.14, driftZ: 12 },
    ];
    for (let i = 0; i < planetDefs.length; i++) {
      const pd = planetDefs[i];
      const pg = new THREE.Group();
      pg.position.set(pd.x, pd.y, pd.z);
      const tex = makePlanetTexture(this.theme.planetCore, this.theme.riverA, i + 1);
      const sGeo = new THREE.SphereGeometry(pd.r, 24, 18);
      const sMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.72,
        metalness: 0.12,
        emissive: new THREE.Color(this.theme.planetCore),
        emissiveIntensity: 0.25,
      });
      const sphere = new THREE.Mesh(sGeo, sMat);
      pg.add(sphere);
      this.disposables.push(tex, sGeo, sMat);

      if (pd.ring) {
        const rGeo = new THREE.RingGeometry(pd.r * 1.32, pd.r * 1.98, 48);
        const rMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(this.theme.planetRing),
          transparent: true,
          opacity: 0.52,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(rGeo, rMat);
        ring.rotation.x = Math.PI * 0.39;
        ring.rotation.y = 0.28 * (i === 0 ? 1 : -1);
        pg.add(ring);
        this.disposables.push(rGeo, rMat);
      }

      // Orbiting emissive moon shard
      const mGeo = new THREE.DodecahedronGeometry(pd.r * 0.22, 0);
      const mMat = new THREE.MeshStandardMaterial({
        color: this.theme.islandColor,
        emissive: new THREE.Color(this.theme.riverA),
        emissiveIntensity: 0.55,
        roughness: 0.5,
      });
      const moon = new THREE.Mesh(mGeo, mMat);
      moon.position.set(pd.r * 1.55, pd.r * 0.35, 0);
      pg.add(moon);
      this.disposables.push(mGeo, mMat);

      this.scene.add(pg);
      this.planets.push({ group: pg, spin: pd.spin, driftZ: pd.driftZ });
    }

    // 6. Ancient colossal dimensional gateway rings flying past the character
    const gateCount = Math.max(3, Math.round(5 * density));
    const gateMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.megastructColor),
      emissive: new THREE.Color(this.theme.riftEdge),
      emissiveIntensity: 0.45,
      roughness: 0.38,
      metalness: 0.62,
    });
    this.disposables.push(gateMat);
    for (let i = 0; i < gateCount; i++) {
      const gGeo = new THREE.TorusGeometry(13 + (i % 2) * 5.5, 0.72, 8, 28);
      const mesh = new THREE.Mesh(gGeo, gateMat);
      const baseZ = -28 - i * 48;
      mesh.position.set(Math.sin(i * 1.8) * 3, Math.cos(i * 1.4) * 2, baseZ);
      mesh.rotation.z = i * 0.5;
      this.scene.add(mesh);
      this.gateRings.push({
        mesh,
        baseZ,
        zSpeed: 42 + (i % 3) * 8,
        rotSpeed: (i % 2 === 0 ? 1 : -1) * 0.25,
      });
      this.disposables.push(gGeo);
    }

    // 7. Ancient megastructure monolith spires emerging from cosmic darkness
    const monolithMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.megastructColor),
      roughness: 0.48,
      metalness: 0.55,
      emissive: new THREE.Color(this.theme.midNebula),
      emissiveIntensity: 0.35,
    });
    const spireGlowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.theme.riverA),
      transparent: true,
      opacity: 0.75,
    });
    const spireGeo = new THREE.BoxGeometry(3.2, 26, 3.2);
    const crownGeo = new THREE.OctahedronGeometry(2.6, 0);
    this.disposables.push(monolithMat, spireGlowMat, spireGeo, crownGeo);
    const structCount = Math.max(4, Math.round(8 * density));
    for (let i = 0; i < structCount; i++) {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(spireGeo, monolithMat);
      const cap = new THREE.Mesh(crownGeo, spireGlowMat);
      cap.position.y = 16;
      grp.add(body, cap);
      const side = i % 2 === 0 ? -1 : 1;
      const baseZ = -35 - i * 32;
      grp.position.set(side * (24 + (i % 3) * 11), (i % 2 === 0 ? -10 : 12), baseZ);
      grp.rotation.z = side * 0.16;
      this.scene.add(grp);
      this.megastructs.push({ group: grp, baseZ, speed: 34 + (i % 3) * 6 });
    }

    // 8. Instanced floating shattered mountains & terrain fragments (high perf!)
    const islandCount = Math.max(24, Math.round(64 * density));
    const islandGeo = new THREE.DodecahedronGeometry(1.5, 0);
    const islandMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.islandColor),
      roughness: 0.85,
      metalness: 0.08,
      emissive: new THREE.Color(this.theme.riverA),
      emissiveIntensity: 0.12,
    });
    this.islandInst = new THREE.InstancedMesh(islandGeo, islandMat, islandCount);
    this.islandInst.frustumCulled = false;
    for (let i = 0; i < islandCount; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = 11 + ((i * 19) % 44);
      this.islandData.push({
        x: Math.cos(ang) * rad,
        y: Math.sin(ang) * rad * 0.72,
        z: -((i * 7.3) % 240),
        sx: 0.8 + ((i * 13) % 10) * 0.24,
        sy: 0.55 + ((i * 7) % 8) * 0.18,
        sz: 0.8 + ((i * 11) % 9) * 0.22,
        rx: (i * 0.31) % 6.28,
        ry: (i * 0.57) % 6.28,
        speed: 22 + (i % 5) * 8,
      });
    }
    this.scene.add(this.islandInst);
    this.disposables.push(islandGeo, islandMat);

    // 9. Swirling translucent volumetric cloud billows
    const glowTex = makeSoftGlowTexture();
    this.disposables.push(glowTex);
    const cloudCount = Math.max(8, Math.round(16 * density));
    const cloudGeo = new THREE.PlaneGeometry(34, 22);
    this.disposables.push(cloudGeo);
    for (let i = 0; i < cloudCount; i++) {
      const cMat = new THREE.MeshBasicMaterial({
        map: glowTex,
        color: new THREE.Color(i % 2 === 0 ? this.theme.riverA : this.theme.rimCool),
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const cm = new THREE.Mesh(cloudGeo, cMat);
      const ang = (i * 1.9) % (Math.PI * 2);
      const rad = 16 + (i % 4) * 9;
      const baseZ = -20 - i * 16;
      cm.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.65, baseZ);
      this.scene.add(cm);
      this.clouds.push({ mesh: cm, zSpeed: 28 + (i % 3) * 9, baseZ });
      this.disposables.push(cMat);
    }

    // 10. High-speed star & ember energy streaks rushing past the hero
    const streakCount = Math.max(56, Math.round(150 * density));
    const streakGeo = new THREE.BoxGeometry(0.085, 0.085, 1.0);
    const streakMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.theme.riverB),
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.streakInst = new THREE.InstancedMesh(streakGeo, streakMat, streakCount);
    this.streakInst.frustumCulled = false;
    for (let i = 0; i < streakCount; i++) {
      const ang = (i * 2.39996 + 0.5) % (Math.PI * 2);
      const rad = 2.8 + ((i * 7) % 28);
      this.streakData.push({
        x: Math.cos(ang) * rad,
        y: Math.sin(ang) * rad * 0.82,
        z: 10 - ((i * 11.7) % 180),
        len: 2.2 + (i % 5) * 1.6,
        speed: 65 + (i % 7) * 14,
      });
    }
    this.scene.add(this.streakInst);
    this.disposables.push(streakGeo, streakMat);

    // 11. Floating glowing geometric dimensional runes (peripheral corridor)
    const runeGeo = new THREE.PlaneGeometry(4.2, 4.2);
    this.disposables.push(runeGeo);
    for (let i = 0; i < 6; i++) {
      const rTex = makeRuneTexture(this.theme.glyphColor, i + 1);
      const rMat = new THREE.MeshBasicMaterial({
        map: rTex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(runeGeo, rMat);
      const side = i % 2 === 0 ? -1 : 1;
      const baseZ = -42 - i * 34;
      mesh.position.set(side * (9 + (i % 3) * 3.5), (i % 2 === 0 ? 3.2 : -2.2), baseZ);
      this.scene.add(mesh);
      this.runes.push({ mesh, baseZ, zSpeed: 36 + (i % 3) * 6, rotSpeed: (i % 2 === 0 ? 1 : -1) * 0.7 });
      this.disposables.push(rTex, rMat);
    }

    // 12. Elegant 3D floating cinematic typography positioned gracefully off-center
    const captions = [
      { text: 'ENTERING ANOTHER WORLD', startP: 0.14, endP: 0.36, sideX: -5.2, offsetY: 3.1 },
      { text: 'DIMENSIONAL TRANSFER', startP: 0.38, endP: 0.62, sideX: 5.4, offsetY: 2.8 },
      {
        text: this.theme.destLabel,
        sub:
          toDim === 'overworld'
            ? 'RETURNING HOME'
            : toDim === 'end'
              ? 'THE ENDER GUARDIAN AWAITS'
              : toDim === 'void'
                ? 'ABYSS AWAKENS'
                : 'REALITY CONVERGING',
        startP: 0.64,
        endP: 0.90,
        sideX: 0,
        offsetY: 4.8,
      },
    ];
    const textGeo = new THREE.PlaneGeometry(14.5, 3.6);
    this.disposables.push(textGeo);
    for (const c of captions) {
      const tTex = makeTextTexture(c.text, '#f8fafc', this.theme.glyphColor, c.sub);
      const tMat = new THREE.MeshBasicMaterial({
        map: tTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(textGeo, tMat);
      this.scene.add(mesh);
      this.textBillboards.push({
        mesh,
        mat: tMat,
        startP: c.startP,
        endP: c.endP,
        sideX: c.sideX,
        offsetY: c.offsetY,
      });
      this.disposables.push(tTex, tMat);
    }

    // 13. Massive glowing Reality Fracture Sphere ahead (opens onto real destination world)
    const riftGeo = new THREE.SphereGeometry(24, 36, 28);
    this.riftMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uOpen: { value: 0 },
        uEdgeCol: { value: new THREE.Color(this.theme.riftEdge) },
        uGlowCol: { value: new THREE.Color(this.theme.riftGlow) },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vPos;
        void main() {
          vPos = position;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpen;
        uniform vec3 uEdgeCol;
        uniform vec3 uGlowCol;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vPos;
        void main() {
          float fres = pow(1.0 - abs(dot(vNormal, vViewDir)), 2.2);
          float cracks = sin(vPos.x * 0.45 + uTime * 3.0) * cos(vPos.y * 0.42 - uTime * 2.5)
                       + 0.5 * sin(vPos.z * 0.7 + uTime * 4.2);
          float rim = smoothstep(0.18, 0.92, fres + cracks * 0.16);
          vec3 col = mix(uEdgeCol, uGlowCol, fres);
          // Hollow out center as reality opens so the live destination world shows cleanly through
          float alpha = rim * uOpen * (0.35 + 0.65 * fres);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.riftSphere = new THREE.Mesh(riftGeo, this.riftMat);
    this.riftGroup.add(this.riftSphere);
    this.riftGroup.position.set(0, 0, -110);
    this.disposables.push(riftGeo, this.riftMat);

    // Expanding concentric reality shockwave rings around the fracture
    for (let i = 0; i < 3; i++) {
      const sGeo = new THREE.TorusGeometry(26 + i * 5, 0.65, 8, 48);
      const sMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(i === 1 ? this.theme.riftGlow : this.theme.riftEdge),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const rm = new THREE.Mesh(sGeo, sMat);
      rm.rotation.z = i * 0.9;
      this.riftGroup.add(rm);
      this.shockRings.push(rm);
      this.disposables.push(sGeo, sMat);
    }
    this.scene.add(this.riftGroup);

    // 14. Dedicated Cosmic Thunderfall 3D lightning rig (exclusively for End travel)
    if (this.isEndThunderfall) {
      const boltPoolCount = quality.intensity === 'reduced' || quality.isSoftwareGl ? 3 : quality.graphics === 'low' ? 4 : 6;
      this.thunderMaxSegments = quality.intensity === 'reduced' || quality.isSoftwareGl ? 18 : 30;
      this.thunderFlashLight = new THREE.PointLight('#e9d5ff', 0, 120, 1.2);
      this.thunderFlashLight.position.set(0, 14, -18);
      this.scene.add(this.thunderFlashLight);

      for (let i = 0; i < boltPoolCount; i++) {
        const posArr = new Float32Array(this.thunderMaxSegments * 2 * 3);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        geo.setDrawRange(0, 0);
        const mat = new THREE.LineBasicMaterial({
          color: new THREE.Color('#a855f7'),
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const line = new THREE.LineSegments(geo, mat);
        line.frustumCulled = false;
        this.scene.add(line);
        this.lightningLines.push({ line, mat, life: 0, maxLife: 0.28 });
        this.disposables.push(geo, mat);

        const coreArr = new Float32Array(this.thunderMaxSegments * 2 * 3);
        const coreGeo = new THREE.BufferGeometry();
        coreGeo.setAttribute('position', new THREE.BufferAttribute(coreArr, 3));
        coreGeo.setDrawRange(0, 0);
        const coreMat = new THREE.LineBasicMaterial({
          color: new THREE.Color('#faf5ff'),
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const coreLine = new THREE.LineSegments(coreGeo, coreMat);
        coreLine.frustumCulled = false;
        this.scene.add(coreLine);
        this.lightningCoreLines.push({ line: coreLine, mat: coreMat, life: 0, maxLife: 0.18 });
        this.disposables.push(coreGeo, coreMat);
      }

      // Violet shockwave ring burst radiating around the player on End portal entry
      const entryGeo = new THREE.TorusGeometry(2.6, 0.28, 10, 48);
      const entryMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#c084fc'),
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.entryShockRing = new THREE.Mesh(entryGeo, entryMat);
      this.entryShockRing.position.set(0, 0, -2.5);
      this.scene.add(this.entryShockRing);
      this.disposables.push(entryGeo, entryMat);

      // Fire an opening thunderbolt immediately on frame 1
      this.spawnCosmicBolt(0, 1.0);
    }
  }

  private spawnCosmicBolt(slotIndex: number, intensity: number) {
    if (!this.isEndThunderfall || this.lightningLines.length === 0) return;
    const idx = slotIndex % this.lightningLines.length;
    const outer = this.lightningLines[idx];
    const core = this.lightningCoreLines[idx];
    const outerAttr = outer.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const coreAttr = core.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const outerArr = outerAttr.array as Float32Array;
    const coreArr = coreAttr.array as Float32Array;

    const side = Math.random() > 0.5 ? 1 : -1;
    let x = side * (4 + Math.random() * 14);
    let y = 18 + Math.random() * 12;
    let z = -12 - Math.random() * 48;

    const mainSteps = Math.max(8, Math.floor(this.thunderMaxSegments * 0.55));
    let seg = 0;

    const pushSeg = (
      x1: number,
      y1: number,
      z1: number,
      x2: number,
      y2: number,
      z2: number,
      includeCore: boolean
    ) => {
      if (seg >= this.thunderMaxSegments) return;
      const o = seg * 6;
      outerArr[o] = x1;
      outerArr[o + 1] = y1;
      outerArr[o + 2] = z1;
      outerArr[o + 3] = x2;
      outerArr[o + 4] = y2;
      outerArr[o + 5] = z2;
      if (includeCore) {
        coreArr[o] = x1;
        coreArr[o + 1] = y1;
        coreArr[o + 2] = z1;
        coreArr[o + 3] = x2;
        coreArr[o + 4] = y2;
        coreArr[o + 5] = z2;
      } else {
        coreArr[o] = 0;
        coreArr[o + 1] = 0;
        coreArr[o + 2] = 0;
        coreArr[o + 3] = 0;
        coreArr[o + 4] = 0;
        coreArr[o + 5] = 0;
      }
      seg++;
    };

    const stepY = -36 / mainSteps;
    for (let s = 0; s < mainSteps && seg < this.thunderMaxSegments; s++) {
      const nx = x + (Math.random() - 0.5) * 4.4 - side * 0.35;
      const ny = y + stepY + (Math.random() - 0.5) * 1.2;
      const nz = z + (Math.random() - 0.5) * 3.8;
      pushSeg(x, y, z, nx, ny, nz, true);

      // Branching forks off main bolt trunk
      if (s > 1 && s < mainSteps - 2 && Math.random() < 0.45 && seg + 3 <= this.thunderMaxSegments) {
        let bx = nx;
        let by = ny;
        let bz = nz;
        const bSide = Math.random() > 0.5 ? 1 : -1;
        const branchLen = 2 + Math.floor(Math.random() * 2);
        for (let b = 0; b < branchLen && seg < this.thunderMaxSegments; b++) {
          const nbx = bx + bSide * (1.8 + Math.random() * 2.6);
          const nby = by - (1.8 + Math.random() * 2.2);
          const nbz = bz + (Math.random() - 0.5) * 2.5;
          pushSeg(bx, by, bz, nbx, nby, nbz, b === 0);
          bx = nbx;
          by = nby;
          bz = nbz;
        }
      }

      x = nx;
      y = ny;
      z = nz;
    }

    outer.line.geometry.setDrawRange(0, seg * 2);
    core.line.geometry.setDrawRange(0, seg * 2);
    outerAttr.needsUpdate = true;
    coreAttr.needsUpdate = true;
    outer.maxLife = 0.24 + intensity * 0.14;
    outer.life = outer.maxLife;
    core.maxLife = 0.14 + intensity * 0.08;
    core.life = core.maxLife;
    outer.mat.opacity = 0.95;
    core.mat.opacity = 1.0;

    if (this.thunderFlashLight) {
      this.thunderFlashLight.position.set(x * 0.5, 10, Math.min(-6, z * 0.6));
    }
    this.thunderFlash = Math.min(1.4, this.thunderFlash + 0.72 * intensity);
    this.thunderStrikeCount++;
  }

  public resize(aspect: number) {
    this.camera.aspect = Math.max(0.5, aspect);
    this.camera.updateProjectionMatrix();
  }

  /**
   * When the real destination VoxelWorld renders in Pass 1 behind this overlay
   * during Act IV–V, hide the opaque cosmic nebula dome and gradually dissolve
   * foreground cosmic props so the player literally dives into the emerging world.
   */
  public setWorldBehindVisible(visible: boolean, reveal01: number) {
    this.nebulaDome.visible = !visible;
    const hideHeavy = visible && reveal01 > 0.36;
    const hideAllCosmic = visible && reveal01 > 0.68;
    const hideHero = visible && reveal01 > 0.88;
    for (const pl of this.planets) pl.group.visible = !hideHeavy;
    for (const gr of this.gateRings) gr.mesh.visible = !hideAllCosmic;
    for (const ms of this.megastructs) ms.group.visible = !hideHeavy;
    this.islandInst.visible = !hideAllCosmic;
    for (const cl of this.clouds) cl.mesh.visible = !hideAllCosmic;
    for (const rn of this.runes) rn.mesh.visible = !hideAllCosmic;
    this.streakInst.visible = !hideAllCosmic;
    for (const obj of this.cosmicFadeMeshes) obj.visible = !hideAllCosmic;
    this.heroRoot.visible = !hideHero;
  }

  public update(elapsed: number, dt: number, holdForChunks: boolean): TravelRenderFrameState {
    // Softly hold around p=0.72 if destination chunks are still streaming on a slow device
    const rawP = Math.min(1, elapsed / this.duration);
    const p = holdForChunks && rawP > 0.72 ? 0.72 : rawP;

    const act: 1 | 2 | 3 | 4 | 5 =
      p < 0.16 ? 1 : p < 0.43 ? 2 : p < 0.66 ? 3 : p < 0.91 ? 4 : 5;

    // Velocity profile: smooth acceleration -> high-speed peak -> graceful deceleration into arrival
    const speed01 =
      p < 0.28
        ? Math.pow(p / 0.28, 1.45)
        : p < 0.68
          ? 1.0
          : Math.max(0.18, 1.0 - Math.pow((p - 0.68) / 0.32, 1.35) * 0.82);

    this.nebulaMat.uniforms.uTime.value = elapsed;
    this.nebulaMat.uniforms.uProgress.value = p;
    for (const rm of this.riverMats) rm.uniforms.uTime.value = elapsed;

    // Hero motion along graceful banking flight spline toward world -Z.
    // Yaw, pitch, and bank roll are derived directly from the forward tangent (dCurveX, dCurveY, -fwd)
    // so character orientation, slipstream trail, animation, and velocity always agree.
    const curveX = Math.sin(p * Math.PI * 2.2) * (1 - p * 0.6) * 2.1;
    const curveY = Math.sin(p * Math.PI * 1.6) * (1 - p * 0.5) * 1.35;
    const dCurveX =
      (Math.cos(p * Math.PI * 2.2) * Math.PI * 2.2 * (1 - p * 0.6) -
        Math.sin(p * Math.PI * 2.2) * 0.6) *
      2.1;
    const dCurveY =
      (Math.cos(p * Math.PI * 1.6) * Math.PI * 1.6 * (1 - p * 0.5) -
        Math.sin(p * Math.PI * 1.6) * 0.5) *
      1.35;
    const fwdTangent = 18 + speed01 * 24;
    const heroYaw = THREE.MathUtils.clamp(-Math.atan2(dCurveX * 0.35, fwdTangent), -0.28, 0.28);
    const heroPitch = THREE.MathUtils.clamp(Math.atan2(dCurveY * 0.45, fwdTangent), -0.18, 0.18);
    const heroRoll = -THREE.MathUtils.clamp(dCurveX * 0.022, -0.32, 0.32);

    this.heroRoot.position.set(curveX, curveY, 0);
    this.heroRoot.rotation.set(heroPitch, heroYaw, heroRoll);
    this.hero.updateAnimation(dt, 'portal_fly', 0.45 + speed01 * 1.15);

    this.heroWarmLight.position.set(curveX + 3.2, curveY + 2.4, 2.2);
    this.heroCoolLight.position.set(curveX - 3.4, curveY - 1.2, -1.8);
    this.energyTrailMesh.scale.set(0.65 + speed01 * 0.55, 0.65 + speed01 * 0.55, 0.5 + speed01 * 1.35);

    // Dynamic cinematic camera choreography:
    // Pulls back -> sweeps smoothly around the forward-flying hero -> frames the opening reality fracture -> glides into arrival
    let camX = curveX;
    let camY = curveY + 1.5;
    let camZ = 4.6;
    if (act === 1) {
      const a = p / 0.16;
      camZ = 2.0 + a * 5.2;
      camY = curveY + 1.2 + a * 0.85;
      camX = curveX + Math.sin(a * Math.PI * 0.5) * 1.4;
    } else if (act === 2) {
      const a = (p - 0.16) / 0.27;
      camZ = 7.2 + Math.sin(a * Math.PI) * 2.2;
      camX = curveX + Math.sin(a * Math.PI * 1.2) * 3.8;
      camY = curveY + 1.9 + Math.cos(a * Math.PI) * 0.9;
    } else if (act === 3) {
      const a = (p - 0.43) / 0.23;
      const orbitAng = a * Math.PI * 1.15;
      camX = curveX + Math.sin(orbitAng) * 4.8;
      camZ = Math.cos(orbitAng) * 6.8 + 1.6;
      camY = curveY + 1.55 + Math.sin(a * Math.PI * 2) * 0.7;
    } else {
      const a = (p - 0.66) / 0.34;
      const ease = 1 - Math.pow(1 - a, 2.2);
      camX = curveX * (1 - ease);
      camY = curveY + 2.05 - ease * 0.65;
      camZ = 6.8 - ease * 4.4;
    }
    this.camera.position.set(camX, camY, camZ);
    // Subtle controlled cosmic thunder shake (End travel only)
    if (this.isEndThunderfall && this.thunderFlash > 0.05) {
      const shakeAmp = Math.min(0.45, this.thunderFlash * 0.34);
      this.camera.position.x += Math.sin(elapsed * 73.1) * shakeAmp;
      this.camera.position.y += Math.cos(elapsed * 61.7) * shakeAmp * 0.8;
    }
    // During Act I–III (including the brief front-angle hero pass in Act III), keep the hero cleanly framed.
    // Once Act IV opens the Reality Fracture ahead, blend gaze toward the emerging destination world (-Z).
    if (act <= 3) {
      this.camLookTarget.set(curveX, curveY + 0.38, -0.65);
    } else {
      const riftFocus = Math.min(1, (p - 0.66) / 0.14);
      this.camLookTarget.set(
        THREE.MathUtils.lerp(curveX, curveX * 0.35, riftFocus),
        curveY + 0.45,
        THREE.MathUtils.lerp(-0.65, -28, riftFocus)
      );
    }
    this.camera.lookAt(this.camLookTarget);
    const targetFov = 58 + speed01 * 22 - (p > 0.84 ? ((p - 0.84) / 0.16) * 8 : 0);
    this.camera.fov = targetFov;
    this.camera.updateProjectionMatrix();

    // Scroll cosmic world past hero
    const scrollMult = 0.35 + speed01 * 1.15;
    for (const pl of this.planets) {
      pl.group.rotation.y += dt * pl.spin;
      pl.group.position.z += dt * pl.driftZ * scrollMult;
    }
    for (const gr of this.gateRings) {
      gr.mesh.position.z += dt * gr.zSpeed * scrollMult;
      gr.mesh.rotation.z += dt * gr.rotSpeed;
      if (gr.mesh.position.z > 24) gr.mesh.position.z -= 240;
    }
    for (const ms of this.megastructs) {
      ms.group.position.z += dt * ms.speed * scrollMult;
      if (ms.group.position.z > 28) ms.group.position.z -= 260;
    }
    for (const cl of this.clouds) {
      cl.mesh.position.z += dt * cl.zSpeed * scrollMult;
      cl.mesh.lookAt(this.camera.position);
      if (cl.mesh.position.z > 24) cl.mesh.position.z -= 256;
    }
    for (const rn of this.runes) {
      rn.mesh.position.z += dt * rn.zSpeed * scrollMult;
      rn.mesh.rotation.z += dt * rn.rotSpeed;
      if (rn.mesh.position.z > 18) rn.mesh.position.z -= 210;
    }

    // Update instanced floating mountains / fragments
    for (let i = 0; i < this.islandData.length; i++) {
      const d = this.islandData[i];
      d.z += dt * d.speed * scrollMult;
      if (d.z > 22) d.z -= 240;
      this.tmpPos.set(d.x, d.y + Math.sin(elapsed * 0.8 + i) * 0.5, d.z);
      this.tmpEuler.set(d.rx + elapsed * 0.14, d.ry + elapsed * 0.18, 0);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.set(d.sx, d.sy, d.sz);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.islandInst.setMatrixAt(i, this.tmpMat);
    }
    this.islandInst.instanceMatrix.needsUpdate = true;

    // Update high-speed energy streaks
    for (let i = 0; i < this.streakData.length; i++) {
      const s = this.streakData[i];
      s.z += dt * s.speed * (0.25 + speed01 * 1.35);
      if (s.z > 20) s.z -= 180;
      this.tmpPos.set(s.x, s.y, s.z);
      this.tmpQuat.identity();
      this.tmpScale.set(1, 1, s.len * (0.4 + speed01 * 1.25));
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.streakInst.setMatrixAt(i, this.tmpMat);
    }
    this.streakInst.instanceMatrix.needsUpdate = true;

    // Update floating 3D cinematic text billboards (never cover hero!)
    for (const tb of this.textBillboards) {
      if (p >= tb.startP && p <= tb.endP) {
        const local = (p - tb.startP) / (tb.endP - tb.startP);
        const fade = local < 0.2 ? local / 0.2 : local > 0.78 ? (1 - local) / 0.22 : 1;
        tb.mat.opacity = Math.max(0, Math.min(1, fade)) * 0.94;
        tb.mesh.position.set(
          tb.sideX,
          tb.offsetY + Math.sin(elapsed * 1.8) * 0.18,
          -19 + local * 5.2
        );
        tb.mesh.lookAt(this.camera.position);
        tb.mesh.visible = true;
      } else {
        tb.mesh.visible = false;
        tb.mat.opacity = 0;
      }
    }

    // Track chime milestones for floating dimensional captions
    let symbolPulseIndex = this.lastMilestone;
    if (p >= 0.14 && this.lastMilestone < 1) symbolPulseIndex = 1;
    else if (p >= 0.38 && this.lastMilestone < 2) symbolPulseIndex = 2;
    else if (p >= 0.64 && this.lastMilestone < 3) symbolPulseIndex = 3;
    this.lastMilestone = symbolPulseIndex;

    // Act IV–V: Massive Reality Fracture Sphere opens onto the ACTUAL live destination world
    const worldVisible = p >= 0.54;
    const worldReveal01 = Math.max(0, Math.min(1, (p - 0.56) / 0.34));
    const worldOpacity =
      p < 0.58 ? 0 : Math.max(0, Math.min(1, (p - 0.58) / 0.24));
    const enteredMaterialise = p >= 0.56 && !this.triggeredMaterialise;
    if (enteredMaterialise) this.triggeredMaterialise = true;

    this.riftMat.uniforms.uTime.value = elapsed;
    const riftOpen = p < 0.52 ? 0 : p < 0.78 ? (p - 0.52) / 0.26 : Math.max(0, 1 - (p - 0.78) / 0.18);
    this.riftMat.uniforms.uOpen.value = riftOpen;
    this.riftGroup.position.set(0, 0, -110 + worldReveal01 * 96);
    const riftScale = 0.6 + worldReveal01 * 1.9;
    this.riftSphere.scale.setScalar(riftScale);

    this.shockRings.forEach((rm, idx) => {
      rm.rotation.z += dt * (idx % 2 === 0 ? 0.55 : -0.45);
      const wave = ((worldReveal01 * 2.2 + idx * 0.33) % 1);
      rm.scale.setScalar(0.55 + wave * 1.85);
      (rm.material as THREE.MeshBasicMaterial).opacity =
        riftOpen * (1 - wave) * 0.65;
    });

    // Update Cosmic Thunderfall lightning strikes & illumination flashes (End only)
    if (this.isEndThunderfall) {
      // Entry shockwave ring expands quickly over first 1.2s
      if (this.entryShockRing) {
        const entryT = Math.min(1, p / 0.18);
        this.entryShockRing.visible = entryT < 1;
        this.entryShockRing.scale.setScalar(0.75 + entryT * 9.5);
        this.entryShockRing.position.z = -2.5 + entryT * 14;
        (this.entryShockRing.material as THREE.MeshBasicMaterial).opacity = (1 - entryT) * 0.86;
      }

      // Escalating lightning bolt cadence during acceleration & peak velocity
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0 && p < 0.86) {
        this.spawnCosmicBolt(this.thunderStrikeCount, 0.72 + speed01 * 0.45);
        this.thunderTimer = Math.max(0.28, 1.05 - speed01 * 0.62) + Math.random() * 0.32;
      }
      // Massive final arrival thunderstrike onto the End Sanctum platform
      if (p >= 0.88 && !this.finalThunderTriggered) {
        this.finalThunderTriggered = true;
        this.spawnCosmicBolt(0, 1.45);
        if (this.lightningLines.length > 1) {
          this.spawnCosmicBolt(1, 1.25);
        }
        this.thunderFlash = 1.45;
      }

      this.thunderFlash = Math.max(0, this.thunderFlash - dt * 4.2);
      if (this.thunderFlashLight) {
        this.thunderFlashLight.intensity = this.thunderFlash * 18;
      }

      for (let i = 0; i < this.lightningLines.length; i++) {
        const ol = this.lightningLines[i];
        if (ol.life > 0) {
          ol.life = Math.max(0, ol.life - dt);
          ol.mat.opacity = (ol.life / ol.maxLife) * 0.92;
          if (ol.life === 0) ol.line.geometry.setDrawRange(0, 0);
        }
        const cl = this.lightningCoreLines[i];
        if (cl.life > 0) {
          cl.life = Math.max(0, cl.life - dt);
          cl.mat.opacity = cl.life / cl.maxLife;
          if (cl.life === 0) cl.line.geometry.setDrawRange(0, 0);
        }
      }
    }

    return {
      progress: p,
      speed01,
      worldReveal01,
      worldVisible,
      worldOpacity,
      cameraFov: targetFov,
      act,
      symbolPulseIndex,
      enteredMaterialise,
      thunderStrikeIndex: this.isEndThunderfall ? this.thunderStrikeCount : 0,
    };
  }

  public dispose() {
    this.hero.dispose();
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        // Ignore already disposed resource
      }
    }
    this.disposables = [];
    this.scene.clear();
  }
}
