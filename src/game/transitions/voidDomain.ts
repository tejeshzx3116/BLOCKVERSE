import * as THREE from 'three';
import { createPlayerModel, PlayerModelHandle } from '../character/playerModel';
import { PlayerAppearancePayload } from '../character/cosmeticCatalog';
import type { TravelQualityConfig, TravelRenderFrameState } from '../dimensionalTravel';
import type { DimensionTravelController } from './types';

const PORTAL_Z = -18.0;
const AXIS_Y = 1.4;
const TUNNEL_START_Z = -18.0;
const TUNNEL_LEN = 112.0;
const EXIT_PORTAL_Z = TUNNEL_START_Z - TUNNEL_LEN + 18.0; // -112.0

const QUAD_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const DOME_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const DOMAIN_DOME_FRAG = `
  varying vec3 vDir;
  uniform float uTime;
  uniform float uDarken;
  uniform float uReveal;
  uniform float uIsExit;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    float yG = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
    // Start twilight (or deep Void on exit) -> crushing Domain black -> cosmic Void or brightening Overworld
    vec3 owTwilight = mix(vec3(0.08, 0.12, 0.24), vec3(0.20, 0.28, 0.48), yG);
    vec3 voidDeep = mix(vec3(0.015, 0.02, 0.075), vec3(0.06, 0.04, 0.18), yG);
    vec3 domainBlack = mix(vec3(0.002, 0.002, 0.008), vec3(0.008, 0.012, 0.036), yG);

    vec3 startCol = mix(owTwilight, voidDeep, uIsExit);
    vec3 endVoid = mix(vec3(0.02, 0.03, 0.12), vec3(0.09, 0.06, 0.28), yG);
    vec3 endOverworld = mix(vec3(0.18, 0.30, 0.52), vec3(0.42, 0.62, 0.86), yG);
    vec3 endCol = mix(endVoid, endOverworld, uIsExit);

    vec3 col = mix(startCol, domainBlack, uDarken);

    // Subtle cosmic nebula ribbon sweeping across the endless celestial dome
    float band = exp(-pow(vDir.y * 2.6 + sin(vDir.x * 3.0 + uTime * 0.08) * 0.32, 2.0));
    float bandB = exp(-pow((vDir.y - 0.18) * 4.0 + cos(vDir.z * 2.6 - uTime * 0.06) * 0.28, 2.0));
    vec3 nebula = vec3(0.14, 0.42, 0.95) * band * 0.34 + vec3(0.44, 0.16, 0.86) * bandB * 0.28;

    // Crisp pinpoint starfield on dark & Void phases
    vec3 sg = floor(vDir * 145.0);
    float st = hash31(sg);
    float star = step(0.992, st) * (0.55 + 0.45 * sin(uTime * 2.2 + st * 90.0));
    vec3 starCol = mix(vec3(0.55, 0.88, 1.0), vec3(0.95, 0.97, 1.0), fract(st * 17.3));

    float cosmicVis = mix(clamp(uDarken * 0.9 + uReveal * 0.6, 0.0, 1.0), 1.0 - uReveal * 0.82, uIsExit);
    col += (nebula + starCol * star * 1.15) * cosmicVis;
    col = mix(col, endCol + nebula * (1.0 - uIsExit) * 0.55, uReveal);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const BLACK_HOLE_FRAG = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uSurge;
  uniform float uReveal;
  uniform float uAperture;

  float hash21(vec2 p) {
    p = fract(p * vec2(159.31, 419.77));
    p += dot(p, p + 41.19);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = p * 2.07 + vec2(2.3, 4.9);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    // Smooth central aperture opens only as the camera passes physically through the black hole
    float holeCut = uAperture * 0.64;
    if (r < holeCut) discard;

    float ang = atan(p.y, p.x);
    float horizon = 0.54;
    float ringDist = r - horizon;

    // Swirling cosmic accretion filaments bent around the event horizon
    float speed = 0.9 + uSurge * 3.6;
    float swirlA = fbm(vec2(cos(ang + uTime * speed * 0.45) * 2.2 + 1.8 / (r + 0.35), sin(ang + uTime * speed * 0.45) * 2.2 + r * 4.5));
    float swirlB = fbm(vec2(cos(ang * 2.0 - uTime * speed * 0.62) * 3.0, sin(ang * 2.0 - uTime * speed * 0.62) * 3.0 + r * 6.5));
    float fil = pow(clamp(swirlA * 0.62 + swirlB * 0.48, 0.0, 1.0), 1.65);

    // Gravitational lensing photon ring (white core -> cyan -> electric-blue -> purple)
    float photonCore = exp(-pow(ringDist * 16.0, 2.0));
    float photonHalo = exp(-abs(ringDist) * 5.8);
    float innerBend = exp(-pow((r - horizon * 0.92) * 22.0, 2.0));
    float outerRipple = (sin(r * 28.0 - uTime * (3.2 + uSurge * 5.0)) * 0.5 + 0.5) * smoothstep(0.55, 0.68, r) * smoothstep(0.98, 0.72, r);

    vec3 cBlack = vec3(0.002, 0.002, 0.01);
    vec3 cPurple = vec3(0.427, 0.157, 0.851);
    vec3 cBlue = vec3(0.18, 0.545, 1.0);
    vec3 cCyan = vec3(0.247, 0.949, 1.0);
    vec3 cWhite = vec3(0.94, 0.98, 1.0);

    vec3 disk = mix(cPurple, cBlue, smoothstep(0.2, 0.68, fil));
    disk = mix(disk, cCyan, smoothstep(0.55, 0.92, fil));

    float outsideHole = smoothstep(horizon - 0.035, horizon + 0.025, r);
    float outerFade = smoothstep(1.0, 0.68, r);

    vec3 col = cBlack;
    col = mix(col, disk * (1.2 + uSurge * 1.45) * (fil * 1.35 + outerRipple * 0.45), outsideHole * outerFade);

    vec3 rimCol = mix(cBlue, cCyan, 0.62);
    rimCol = mix(rimCol, cWhite, clamp(photonCore * (0.75 + uSurge * 0.55), 0.0, 1.0));
    col += rimCol * (photonCore * (1.5 + uSurge * 1.55) + photonHalo * (0.75 + uSurge * 0.85) + innerBend * (0.55 + uSurge * 0.6));

    float apEdge = uAperture > 0.01 ? smoothstep(holeCut, holeCut + 0.09, r) : 1.0;
    float alpha = clamp(
      (1.0 - smoothstep(0.9, 1.0, r)) * (0.99 * (1.0 - outsideHole) + max(0.72, photonHalo + fil) * outsideHole),
      0.0,
      1.0
    ) * apEdge * uReveal;

    gl_FragColor = vec4(col, alpha);
  }
`;

const RING_ENERGY_FRAG = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uSurge;
  uniform float uReveal;
  uniform float uSpeed;
  uniform vec3 uColA;
  uniform vec3 uColB;

  void main() {
    float waveA = sin(vUv.x * 37.6991 - uTime * uSpeed * (1.0 + uSurge * 3.8)) * 0.5 + 0.5;
    float waveB = sin(vUv.x * 113.097 + uTime * uSpeed * 2.2) * 0.5 + 0.5;
    float pulse = pow(waveA * 0.68 + waveB * 0.32, 1.45);
    float arc = smoothstep(0.66, 0.98, sin(vUv.x * 18.8495 - uTime * uSpeed * 1.85) * 0.5 + 0.5);
    vec3 col = mix(uColA, uColB, pulse);
    col = mix(col, vec3(0.94, 0.98, 1.0), arc * (0.48 + uSurge * 0.45));
    float alpha = clamp((0.55 + pulse * 0.45) * uReveal, 0.0, 1.0);
    gl_FragColor = vec4(col * (1.08 + arc * 0.95 + uSurge * 0.85), alpha);
  }
`;

const TUNNEL_FRAG = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uIntensity;
  uniform float uDirection; // +1 forward enter, -1 reversed exit
  uniform float uLayer;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    float a = vUv.x * 6.2831853;
    float twist = vUv.y * (2.6 + uLayer * 1.4) + uTime * (0.95 + uLayer * 0.4) * uDirection;
    vec2 p = vec2(cos(a + twist) * 2.2, sin(a + twist) * 2.2);
    float scroll = vUv.y * (6.5 + uLayer * 3.5) - uTime * (2.8 + uLayer * 1.6) * uDirection;

    float nA = noise(p + vec2(0.0, scroll));
    float nB = noise(p * 1.9 - vec2(scroll * 0.55, -scroll * 1.4));
    float ribbon = pow(clamp(nA * 0.62 + nB * 0.45, 0.0, 1.0), 1.9);

    // High-speed radial streak bands
    float streakAng = sin(a * (10.0 + uLayer * 6.0) + twist * 2.0) * 0.5 + 0.5;
    float streakFlow = smoothstep(0.62, 0.96, sin(vUv.y * 28.0 - uTime * 9.5 * uDirection + a * 3.0) * 0.5 + 0.5);
    float streaks = pow(streakAng, 4.0) * streakFlow;

    // Gentle end-caps fade so tunnel blends smoothly into both gateways
    float endFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.84, vUv.y);

    vec3 cPurple = vec3(0.427, 0.157, 0.851);
    vec3 cBlue = vec3(0.18, 0.545, 1.0);
    vec3 cCyan = vec3(0.247, 0.949, 1.0);
    vec3 cWhite = vec3(0.94, 0.98, 1.0);

    vec3 col = mix(cPurple, cBlue, smoothstep(0.22, 0.68, ribbon));
    col = mix(col, cCyan, smoothstep(0.58, 0.92, ribbon + streaks * 0.35));
    col = mix(col, cWhite, clamp(streaks * 0.85, 0.0, 1.0));

    float alpha = clamp((ribbon * 0.62 + streaks * 0.58) * endFade * uIntensity, 0.0, 1.0);
    gl_FragColor = vec4(col * (1.2 + streaks * 0.85), alpha);
  }
`;

const LENS_OVERLAY_FRAG = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uStrength;
  uniform float uDirection;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r < 0.22) discard;
    float ang = atan(p.y, p.x);

    // Gravitational lensing edge streaks & bent concentric rings wrapping the camera
    float edge = smoothstep(0.35, 1.18, r);
    float wave = sin(r * 24.0 - uTime * 11.0 * uDirection) * 0.5 + 0.5;
    float ray = pow(abs(sin(ang * 14.0 + uTime * 2.8 * uDirection + r * 3.5)), 5.0);
    vec3 col = mix(vec3(0.22, 0.48, 1.0), vec3(0.25, 0.95, 1.0), wave);
    col = mix(col, vec3(0.58, 0.22, 0.95), smoothstep(0.55, 1.0, r) * 0.55);
    col += vec3(0.94, 0.98, 1.0) * ray * edge * 0.85;

    float alpha = clamp((edge * 0.48 + ray * edge * 0.42 + wave * edge * 0.2) * uStrength, 0.0, 0.92);
    gl_FragColor = vec4(col, alpha);
  }
`;

interface GatewayAssembly {
  root: THREE.Group;
  bhMat: THREE.ShaderMaterial;
  rings: Array<{ mesh: THREE.Object3D; spinZ: number; tiltX: number; tiltY: number }>;
  ringMats: THREE.ShaderMaterial[];
  shards: THREE.Group;
  arcLines: THREE.LineSegments;
  arcPos: Float32Array;
  arcMat: THREE.LineBasicMaterial;
  arcSeeds: Float32Array;
  haloMat: THREE.MeshBasicMaterial;
  haloMesh: THREE.Mesh;
}

/**
 * BLOCKVERSE V2 — VOID DOMAIN TRANSFORMATION (9.0s, Reversible Enter / Exit)
 *
 * Original cosmic Domain Expansion–style gateway & straight-through black-hole passage:
 *   1. 0.0–1.8s: Domain Activation (darkening space, gathering energy, shockwave, gateway forms)
 *   2. 1.8–3.8s: Gateway Surge & Straight-Axis Approach (rings accelerate, rim ignites)
 *   3. 3.8–5.6s: Central Event-Horizon Crossing (straight through exact pitch-black center + gravitational lens warp)
 *   4. 5.6–7.4s: Cosmic Tunnel Transit (multi-layer swirling energy tube, rushing rings & streaks; holds smoothly for chunks)
 *   5. 7.4–9.0s: Unlimited Cosmic Void Reveal (or Overworld exit reveal when direction === 'exit')
 */
export class VoidDomainScene implements DimensionTravelController {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly duration = 9.0;

  private readonly direction: 'enter' | 'exit';
  private readonly dirSign: number;
  private hero: PlayerModelHandle;
  private heroRoot = new THREE.Group();
  private fogObj: THREE.FogExp2;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private coreLight: THREE.PointLight;
  private dome: THREE.Mesh;
  private domeMat: THREE.ShaderMaterial;

  private mainGateway: GatewayAssembly;
  private exitGateway: GatewayAssembly;

  private tunnelGroup = new THREE.Group();
  private tunnelInnerMat: THREE.ShaderMaterial;
  private tunnelOuterMat: THREE.ShaderMaterial;
  private tunnelRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseZ: number; spin: number }> = [];

  private shockwaveA: THREE.Mesh;
  private shockwaveAMat: THREE.MeshBasicMaterial;
  private shockwaveB: THREE.Mesh;
  private shockwaveBMat: THREE.MeshBasicMaterial;

  private lensQuad: THREE.Mesh;
  private lensMat: THREE.ShaderMaterial;

  private particles: THREE.InstancedMesh;
  private particleSeeds: Float32Array;
  private particleCount: number;

  private streaks: THREE.InstancedMesh;
  private streakSeeds: Float32Array;
  private streakCount: number;

  private monoliths: THREE.Group[] = [];
  private disposables: Array<{ dispose: () => void }> = [];

  // Pre-allocated scratch math objects (zero per-frame GC)
  private tmpMat = new THREE.Matrix4();
  private tmpPos = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();
  private tmpEuler = new THREE.Euler();
  private tmpScale = new THREE.Vector3();
  private tmpColor = new THREE.Color();

  private ringAngleAccum = 0;
  private lastMilestone = 0;
  private enteredMaterialise = false;

  constructor(
    appearance: PlayerAppearancePayload,
    aspect: number,
    quality: TravelQualityConfig,
    direction: 'enter' | 'exit' = 'enter'
  ) {
    this.direction = direction;
    this.dirSign = direction === 'enter' ? 1 : -1;

    this.camera = new THREE.PerspectiveCamera(60, Math.max(0.5, aspect), 0.18, 460);
    this.scene.add(this.camera);

    this.fogObj = new THREE.FogExp2(direction === 'enter' ? '#0f162e' : '#050618', 0.0085);
    this.scene.fog = this.fogObj;

    const density =
      quality.intensity === 'reduced' || quality.isSoftwareGl
        ? 0.45
        : quality.graphics === 'low'
          ? 0.68
          : quality.graphics === 'ultra'
            ? 1.25
            : 1.0;

    // 1. Lighting
    this.hemiLight = new THREE.HemisphereLight('#7dd3fc', '#1e1b4b', 0.95);
    this.scene.add(this.hemiLight);
    this.keyLight = new THREE.DirectionalLight('#bae6fd', 1.15);
    this.keyLight.position.set(10, 18, 12);
    this.scene.add(this.keyLight);
    this.coreLight = new THREE.PointLight('#3ff2ff', 6.5, 58, 1.35);
    this.coreLight.position.set(0, AXIS_Y, PORTAL_Z + 4);
    this.scene.add(this.coreLight);

    // 2. Cosmic Sky Dome
    const domeGeo = new THREE.SphereGeometry(280, 28, 20);
    this.domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uDarken: { value: 0 },
        uReveal: { value: 0 },
        uIsExit: { value: direction === 'exit' ? 1 : 0 },
      },
      vertexShader: DOME_VERT,
      fragmentShader: DOMAIN_DOME_FRAG,
    });
    this.dome = new THREE.Mesh(domeGeo, this.domeMat);
    this.scene.add(this.dome);
    this.disposables.push(domeGeo, this.domeMat);

    // 3. Player Hero silhouette moving straight along the black-hole central axis
    this.hero = createPlayerModel(appearance);
    this.hero.setNameVisible(false);
    this.hero.root.rotation.y = Math.PI; // facing forward down -Z straight into the black hole
    this.heroRoot.add(this.hero.root);
    this.scene.add(this.heroRoot);

    // Shared geometries across both gateways & outer shards
    const segs = quality.isSoftwareGl || quality.graphics === 'low' ? 40 : 64;
    const bhGeo = new THREE.PlaneGeometry(20.6, 20.6, 1, 1);
    const r1Geo = new THREE.TorusGeometry(6.1, 0.25, 10, segs);
    const r2Geo = new THREE.TorusGeometry(7.65, 0.44, 10, segs);
    const r2SeamGeo = new THREE.TorusGeometry(7.65, 0.14, 6, segs);
    const r3Geo = new THREE.TorusGeometry(9.45, 0.30, 10, segs);
    const r4Geo = new THREE.TorusGeometry(11.55, 0.21, 8, segs);
    const shardGeo = new THREE.ConeGeometry(0.55, 2.2, 4);
    const bracketGeo = new THREE.BoxGeometry(0.62, 0.85, 1.05);
    const haloGeo = new THREE.RingGeometry(5.6, 16.5, segs);
    this.disposables.push(bhGeo, r1Geo, r2Geo, r2SeamGeo, r3Geo, r4Geo, shardGeo, bracketGeo, haloGeo);

    const metalMat = new THREE.MeshStandardMaterial({
      color: '#0b0f22',
      emissive: '#1e1b4b',
      emissiveIntensity: 0.55,
      roughness: 0.3,
      metalness: 0.85,
    });
    const seamMat = new THREE.MeshStandardMaterial({
      color: '#25356e',
      emissive: '#38bdf8',
      emissiveIntensity: 1.45,
      roughness: 0.22,
      metalness: 0.72,
    });
    this.disposables.push(metalMat, seamMat);

    // 4. Primary Black-Hole Gateway (at PORTAL_Z) & matching Exit Gateway (at EXIT_PORTAL_Z)
    const arcCount = quality.isSoftwareGl || quality.graphics === 'low' ? 6 : 10;
    const shardCount = quality.isSoftwareGl || quality.graphics === 'low' ? 12 : 22;

    this.mainGateway = this.buildGatewayAssembly(
      PORTAL_Z,
      1.0,
      bhGeo,
      r1Geo,
      r2Geo,
      r2SeamGeo,
      r3Geo,
      r4Geo,
      shardGeo,
      bracketGeo,
      haloGeo,
      metalMat,
      seamMat,
      arcCount,
      shardCount
    );
    this.exitGateway = this.buildGatewayAssembly(
      EXIT_PORTAL_Z,
      1.08,
      bhGeo,
      r1Geo,
      r2Geo,
      r2SeamGeo,
      r3Geo,
      r4Geo,
      shardGeo,
      bracketGeo,
      haloGeo,
      metalMat,
      seamMat,
      Math.max(4, Math.floor(arcCount * 0.7)),
      Math.max(8, Math.floor(shardCount * 0.7))
    );
    this.exitGateway.root.visible = direction === 'exit';

    // 5. Multi-Layer 3D Cosmic Tunnel spanning PORTAL_Z → PORTAL_Z - TUNNEL_LEN
    const tSegs = quality.isSoftwareGl || quality.graphics === 'low' ? 28 : 44;
    const tInGeo = new THREE.CylinderGeometry(10.6, 10.6, TUNNEL_LEN, tSegs, 1, true);
    tInGeo.rotateX(Math.PI * 0.5);
    this.tunnelInnerMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uDirection: { value: this.dirSign },
        uLayer: { value: 0.0 },
      },
      vertexShader: QUAD_VERT,
      fragmentShader: TUNNEL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    const tInMesh = new THREE.Mesh(tInGeo, this.tunnelInnerMat);
    tInMesh.position.set(0, AXIS_Y, TUNNEL_START_Z - TUNNEL_LEN * 0.5);
    this.tunnelGroup.add(tInMesh);

    const tOutGeo = new THREE.CylinderGeometry(16.8, 16.8, TUNNEL_LEN + 8, tSegs, 1, true);
    tOutGeo.rotateX(Math.PI * 0.5);
    this.tunnelOuterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uDirection: { value: this.dirSign },
        uLayer: { value: 1.0 },
      },
      vertexShader: QUAD_VERT,
      fragmentShader: TUNNEL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    const tOutMesh = new THREE.Mesh(tOutGeo, this.tunnelOuterMat);
    tOutMesh.position.set(0, AXIS_Y, TUNNEL_START_Z - TUNNEL_LEN * 0.5);
    this.tunnelGroup.add(tOutMesh);
    this.disposables.push(tInGeo, tOutGeo, this.tunnelInnerMat, this.tunnelOuterMat);

    // 18 rushing concentric 3D energy rings inside the cosmic tunnel
    const tRingGeo = new THREE.TorusGeometry(9.6, 0.14, 6, Math.max(24, segs - 16));
    this.disposables.push(tRingGeo);
    const tRingCount = Math.max(10, Math.round(18 * density));
    for (let i = 0; i < tRingCount; i++) {
      const m = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#3ff2ff' : i % 3 === 1 ? '#2e8bff' : '#a855f7',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(tRingGeo, m);
      const baseZ = TUNNEL_START_Z - (i / tRingCount) * (TUNNEL_LEN - 8);
      mesh.position.set(0, AXIS_Y, baseZ);
      this.tunnelGroup.add(mesh);
      this.disposables.push(m);
      this.tunnelRings.push({
        mesh,
        mat: m,
        baseZ,
        spin: (i % 2 === 0 ? 1 : -1) * (0.65 + (i % 4) * 0.25),
      });
    }
    this.scene.add(this.tunnelGroup);

    // 6. Expanding Circular Shockwaves (Activation + Reveal)
    const swGeo = new THREE.RingGeometry(0.84, 1.0, segs);
    this.shockwaveAMat = new THREE.MeshBasicMaterial({
      color: '#3ff2ff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.shockwaveA = new THREE.Mesh(swGeo, this.shockwaveAMat);
    this.shockwaveA.position.set(0, AXIS_Y, PORTAL_Z + 0.4);
    this.scene.add(this.shockwaveA);

    this.shockwaveBMat = new THREE.MeshBasicMaterial({
      color: '#f0f8ff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.shockwaveB = new THREE.Mesh(swGeo, this.shockwaveBMat);
    this.shockwaveB.position.set(0, AXIS_Y, PORTAL_Z + 0.6);
    this.scene.add(this.shockwaveB);
    this.disposables.push(swGeo, this.shockwaveAMat, this.shockwaveBMat);

    // 7. Camera-locked Gravitational Distortion Rim Overlay (oversized for ultra-wide mobile FOV up to 94 deg)
    const lensGeo = new THREE.PlaneGeometry(9.6, 5.2, 1, 1);
    this.lensMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uStrength: { value: 0 },
        uDirection: { value: this.dirSign },
      },
      vertexShader: QUAD_VERT,
      fragmentShader: LENS_OVERLAY_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.lensQuad = new THREE.Mesh(lensGeo, this.lensMat);
    this.lensQuad.position.set(0, 0, -1.6);
    this.lensQuad.renderOrder = 20;
    this.camera.add(this.lensQuad);
    this.disposables.push(lensGeo, this.lensMat);

    // 8. Swirling Cosmic Particles (converging around gateway & drifting in Void reveal)
    this.particleCount = Math.max(64, Math.round(160 * density));
    const pGeo = new THREE.OctahedronGeometry(0.18, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particles = new THREE.InstancedMesh(pGeo, pMat, this.particleCount);
    this.particles.frustumCulled = false;
    this.particleSeeds = new Float32Array(this.particleCount * 5);
    for (let i = 0; i < this.particleCount; i++) {
      const b = i * 5;
      this.particleSeeds[b] = Math.random(); // phase
      this.particleSeeds[b + 1] = Math.random() * Math.PI * 2; // angle
      this.particleSeeds[b + 2] = 3.2 + Math.random() * 19.5; // radius
      this.particleSeeds[b + 3] = -18 - Math.random() * 98; // z depth
      this.particleSeeds[b + 4] = 0.55 + Math.random() * 1.15; // scale
      this.tmpColor.set(
        i % 4 === 0 ? '#f0f8ff' : i % 4 === 1 ? '#3ff2ff' : i % 4 === 2 ? '#2e8bff' : '#a855f7'
      );
      this.particles.setColorAt(i, this.tmpColor);
    }
    if (this.particles.instanceColor) this.particles.instanceColor.needsUpdate = true;
    this.scene.add(this.particles);
    this.disposables.push(pGeo, pMat, this.particles);

    // 9. High-Speed Relativistic Light Streaks zipping past camera in tunnel
    this.streakCount = Math.max(48, Math.round(120 * density));
    const stGeo = new THREE.BoxGeometry(0.08, 0.08, 5.2);
    const stMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.streaks = new THREE.InstancedMesh(stGeo, stMat, this.streakCount);
    this.streaks.frustumCulled = false;
    this.streakSeeds = new Float32Array(this.streakCount * 4);
    for (let i = 0; i < this.streakCount; i++) {
      const b = i * 4;
      this.streakSeeds[b] = Math.random() * Math.PI * 2;
      this.streakSeeds[b + 1] = 3.6 + Math.random() * 9.5;
      this.streakSeeds[b + 2] = Math.random(); // z phase
      this.streakSeeds[b + 3] = 0.7 + Math.random() * 1.4; // speed/len
      this.tmpColor.set(i % 3 === 0 ? '#3ff2ff' : i % 3 === 1 ? '#6d28d9' : '#f0f8ff');
      this.streaks.setColorAt(i, this.tmpColor);
    }
    if (this.streaks.instanceColor) this.streaks.instanceColor.needsUpdate = true;
    this.scene.add(this.streaks);
    this.disposables.push(stGeo, stMat, this.streaks);

    // 10. Floating Void Reveal Monolith Structures framed far beyond the tunnel
    const mGeo = new THREE.BoxGeometry(4.2, 22, 4.2);
    const mCapGeo = new THREE.BoxGeometry(9.6, 2.2, 3.2);
    const mMat = new THREE.MeshStandardMaterial({
      color: '#0a0d22',
      emissive: '#312e81',
      emissiveIntensity: 0.42,
      roughness: 0.65,
      metalness: 0.45,
    });
    const mEdgeMat = new THREE.MeshBasicMaterial({
      color: '#3ff2ff',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
    });
    this.disposables.push(mGeo, mCapGeo, mMat, mEdgeMat);

    const monoCount = Math.max(8, Math.round(14 * density));
    for (let i = 0; i < monoCount; i++) {
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(mGeo, mMat));
      if (i % 2 === 0) {
        const cap = new THREE.Mesh(mCapGeo, mMat);
        cap.position.set(2.4, 9.2, 0);
        grp.add(cap);
      }
      const glowBar = new THREE.Mesh(bracketGeo, mEdgeMat);
      glowBar.scale.set(0.35, 18.0, 4.45);
      grp.add(glowBar);
      const ang = (i / monoCount) * Math.PI * 2 + 0.35;
      const rad = 28 + (i % 4) * 14;
      grp.position.set(Math.cos(ang) * rad, AXIS_Y + ((i % 3) - 1) * 16, EXIT_PORTAL_Z - 32 - (i % 4) * 16);
      grp.rotation.y = ang * 0.7;
      grp.rotation.z = ((i % 2 === 0 ? 1 : -1) * 0.08);
      grp.visible = direction === 'enter';
      this.scene.add(grp);
      this.monoliths.push(grp);
    }
  }

  private buildGatewayAssembly(
    zPos: number,
    scale: number,
    bhGeo: THREE.BufferGeometry,
    r1Geo: THREE.BufferGeometry,
    r2Geo: THREE.BufferGeometry,
    r2SeamGeo: THREE.BufferGeometry,
    r3Geo: THREE.BufferGeometry,
    r4Geo: THREE.BufferGeometry,
    shardGeo: THREE.BufferGeometry,
    bracketGeo: THREE.BufferGeometry,
    haloGeo: THREE.BufferGeometry,
    metalMat: THREE.MeshStandardMaterial,
    seamMat: THREE.MeshStandardMaterial,
    arcCount: number,
    shardCount: number
  ): GatewayAssembly {
    const root = new THREE.Group();
    root.position.set(0, AXIS_Y, zPos);
    root.scale.setScalar(scale);

    // Central pitch-black event horizon disk
    const bhMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSurge: { value: 0 },
        uReveal: { value: 0 },
        uAperture: { value: 0 },
      },
      vertexShader: QUAD_VERT,
      fragmentShader: BLACK_HOLE_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const bhMesh = new THREE.Mesh(bhGeo, bhMat);
    bhMesh.renderOrder = 2;
    root.add(bhMesh);
    this.disposables.push(bhMat);

    // Outer additive atmospheric glow ring
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#2e8bff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.z = -0.35;
    haloMesh.renderOrder = 1;
    root.add(haloMesh);
    this.disposables.push(haloMat);

    // 4 Thick Concentric Counter-Rotating 3D Energy Rings
    const ringMats: THREE.ShaderMaterial[] = [];
    const makeRMat = (colA: string, colB: string, speed: number) => {
      const m = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSurge: { value: 0 },
          uReveal: { value: 0 },
          uSpeed: { value: speed },
          uColA: { value: new THREE.Color(colA) },
          uColB: { value: new THREE.Color(colB) },
        },
        vertexShader: QUAD_VERT,
        fragmentShader: RING_ENERGY_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      ringMats.push(m);
      this.disposables.push(m);
      return m;
    };

    const rings: Array<{ mesh: THREE.Object3D; spinZ: number; tiltX: number; tiltY: number }> = [];

    const r1 = new THREE.Mesh(r1Geo, makeRMat('#2e8bff', '#3ff2ff', 4.2));
    r1.renderOrder = 5;
    root.add(r1);
    rings.push({ mesh: r1, spinZ: 1.45, tiltX: 0, tiltY: 0 });

    const r2Group = new THREE.Group();
    r2Group.add(new THREE.Mesh(r2Geo, metalMat));
    const seamF = new THREE.Mesh(r2SeamGeo, seamMat);
    seamF.position.z = 0.34;
    const seamB = new THREE.Mesh(r2SeamGeo, seamMat);
    seamB.position.z = -0.34;
    r2Group.add(seamF, seamB);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const b = new THREE.Mesh(bracketGeo, i % 4 === 0 ? seamMat : metalMat);
      b.position.set(Math.cos(a) * 7.65, Math.sin(a) * 7.65, 0);
      b.rotation.z = a;
      r2Group.add(b);
    }
    root.add(r2Group);
    rings.push({ mesh: r2Group, spinZ: -0.78, tiltX: 0.08, tiltY: 0.05 });

    const r3 = new THREE.Mesh(r3Geo, makeRMat('#6d28d9', '#2e8bff', -3.1));
    r3.renderOrder = 5;
    root.add(r3);
    rings.push({ mesh: r3, spinZ: 1.08, tiltX: -0.22, tiltY: 0.16 });

    const r4 = new THREE.Mesh(r4Geo, makeRMat('#3ff2ff', '#a855f7', 2.4));
    r4.renderOrder = 5;
    root.add(r4);
    rings.push({ mesh: r4, spinZ: -0.52, tiltX: 0.24, tiltY: -0.14 });

    // Irregular outer supernatural floating fragments
    const shards = new THREE.Group();
    for (let i = 0; i < shardCount; i++) {
      const ang = (i / shardCount) * Math.PI * 2 + (i % 2) * 0.15;
      const dist = 11.2 + (i % 4) * 1.15;
      const s = new THREE.Mesh(shardGeo, i % 3 === 0 ? seamMat : metalMat);
      const sc = 0.72 + (i % 4) * 0.34;
      s.scale.set(0.85 * sc, 1.35 * sc, 0.9 * sc);
      s.position.set(Math.cos(ang) * dist, Math.sin(ang) * dist, ((i % 3) - 1) * 1.6);
      s.rotation.z = ang - Math.PI * 0.5 + ((i % 2 === 0 ? 1 : -1) * 0.25);
      shards.add(s);
    }
    root.add(shards);

    // Dynamic electric arcs connecting concentric rings
    const segsPerArc = 6;
    const arcPos = new Float32Array(arcCount * segsPerArc * 2 * 3);
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPos, 3));
    const arcMat = new THREE.LineBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const arcLines = new THREE.LineSegments(arcGeo, arcMat);
    arcLines.frustumCulled = false;
    arcLines.renderOrder = 7;
    root.add(arcLines);
    this.disposables.push(arcGeo, arcMat);

    const arcSeeds = new Float32Array(arcCount);
    for (let i = 0; i < arcCount; i++) arcSeeds[i] = (i / arcCount) * Math.PI * 2;

    this.scene.add(root);
    return {
      root,
      bhMat,
      rings,
      ringMats,
      shards,
      arcLines,
      arcPos,
      arcMat,
      arcSeeds,
      haloMat,
      haloMesh,
    };
  }

  private updateGateway(
    gw: GatewayAssembly,
    elapsed: number,
    surge01: number,
    reveal01: number,
    aperture01: number,
    alignFlat01: number
  ) {
    gw.bhMat.uniforms.uTime.value = elapsed;
    gw.bhMat.uniforms.uSurge.value = surge01;
    gw.bhMat.uniforms.uReveal.value = reveal01;
    gw.bhMat.uniforms.uAperture.value = aperture01;

    gw.haloMat.opacity = reveal01 * (0.14 + surge01 * 0.28) * (1 - aperture01 * 0.7);
    gw.haloMesh.scale.setScalar(1.0 + surge01 * 0.16);

    for (let i = 0; i < gw.rings.length; i++) {
      const r = gw.rings[i];
      // As player surges straight into the center, all rings lock perpendicular to Z
      const tiltFade = 1 - alignFlat01;
      r.mesh.rotation.x = r.tiltX * tiltFade;
      r.mesh.rotation.y = r.tiltY * tiltFade;
      r.mesh.rotation.z = this.ringAngleAccum * r.spinZ * this.dirSign;
    }
    for (let i = 0; i < gw.ringMats.length; i++) {
      const m = gw.ringMats[i];
      m.uniforms.uTime.value = elapsed;
      m.uniforms.uSurge.value = surge01;
      m.uniforms.uReveal.value = reveal01;
    }
    gw.shards.rotation.z = -this.ringAngleAccum * 0.26 * this.dirSign;

    // Electric arcs between rings (zero allocations)
    const pos = gw.arcPos;
    const count = gw.arcSeeds.length;
    const segsPerArc = 6;
    let ptr = 0;
    const tick = Math.floor(elapsed * (12 + surge01 * 22));
    for (let a = 0; a < count; a++) {
      const baseAng = gw.arcSeeds[a] + this.ringAngleAccum * (a % 2 === 0 ? 0.55 : -0.4);
      const rIn = 6.1;
      const rOut = 10.6 + (a % 2) * 1.4;
      const h = Math.sin(tick * 12.9898 + a * 78.233) * 43758.5453;
      const jitAmp = 0.22 + surge01 * 0.34;
      let px = Math.cos(baseAng) * rIn;
      let py = Math.sin(baseAng) * rIn;
      let pz = ((a % 2 === 0 ? 1 : -1) * 0.35);
      for (let s = 1; s <= segsPerArc; s++) {
        const t = s / segsPerArc;
        const rad = rIn + (rOut - rIn) * t;
        const jit = s === segsPerArc ? 0 : Math.sin(h + s * 4.3 + a * 1.9) * jitAmp;
        const ang = baseAng + jit * 0.28;
        const cx = Math.cos(ang) * rad;
        const cy = Math.sin(ang) * rad;
        const cz = Math.cos(h + s * 2.9) * 0.9 * (1 - Math.abs(t - 0.5) * 1.3);
        pos[ptr++] = px;
        pos[ptr++] = py;
        pos[ptr++] = pz;
        pos[ptr++] = cx;
        pos[ptr++] = cy;
        pos[ptr++] = cz;
        px = cx;
        py = cy;
        pz = cz;
      }
    }
    gw.arcLines.geometry.attributes.position.needsUpdate = true;
    gw.arcMat.opacity = reveal01 * (0.42 + surge01 * 0.52) * (0.65 + 0.35 * Math.sin(elapsed * 19.0));
  }

  public resize(aspect: number) {
    this.camera.aspect = Math.max(0.5, aspect);
    this.camera.updateProjectionMatrix();
  }

  public setWorldBehindVisible(visible: boolean, reveal01: number) {
    this.dome.visible = !visible;
    const fadeStructures = visible && reveal01 > 0.45;
    for (const m of this.monoliths) {
      m.visible = this.direction === 'enter' && !fadeStructures;
    }
    this.heroRoot.visible = !(visible && reveal01 > 0.72);
    this.tunnelGroup.visible = !(visible && reveal01 > 0.88);
    this.exitGateway.root.visible = this.direction === 'exit' && !(visible && reveal01 > 0.86);
  }

  private smooth(a: number, b: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  public update(elapsed: number, dt: number, holdForChunks: boolean): TravelRenderFrameState {
    const rawP = Math.min(1, elapsed / this.duration);
    // Hold seamlessly inside the swirling cosmic tunnel if destination chunks are still streaming
    const p = holdForChunks && rawP > 0.74 ? 0.74 : rawP;

    const act: 1 | 2 | 3 | 4 | 5 =
      p < 0.2 ? 1 : p < 0.422 ? 2 : p < 0.622 ? 3 : p < 0.822 ? 4 : 5;

    // Normalized cinematic envelopes across the 9.0-second passage
    const darken01 = this.smooth(0.0, 0.22, p);
    const gatewayMat01 = this.smooth(0.03, 0.21, p);
    const surge01 = this.smooth(0.18, 0.48, p) * (1 - this.smooth(0.76, 0.96, p));
    const alignFlat01 = this.smooth(0.22, 0.43, p);
    const tunnelVis01 = this.smooth(0.41, 0.56, p) * (1 - this.smooth(0.78, 0.96, p));
    const reveal01 = this.smooth(0.78, 1.0, p);

    // Accelerate concentric 3D rings dramatically before crossing the black hole
    const ringSpeed = 0.75 + surge01 * 5.6 + tunnelVis01 * 2.2;
    this.ringAngleAccum += dt * ringSpeed;

    // Dome, fog & lighting choreography
    this.domeMat.uniforms.uTime.value = elapsed;
    this.domeMat.uniforms.uDarken.value = darken01;
    this.domeMat.uniforms.uReveal.value = reveal01;

    if (this.direction === 'enter') {
      this.fogObj.color.setRGB(
        THREE.MathUtils.lerp(0.07, 0.008, darken01) + reveal01 * 0.025,
        THREE.MathUtils.lerp(0.10, 0.012, darken01) + reveal01 * 0.04,
        THREE.MathUtils.lerp(0.22, 0.045, darken01) + reveal01 * 0.14
      );
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.95, 0.25, darken01) + reveal01 * 0.45;
      this.keyLight.intensity = THREE.MathUtils.lerp(1.15, 0.35, darken01) + reveal01 * 0.55;
    } else {
      // Returning to Overworld brightens from Void darkness through blue/cyan into daylight
      this.fogObj.color.setRGB(
        THREE.MathUtils.lerp(0.015, 0.26, reveal01),
        THREE.MathUtils.lerp(0.02, 0.42, reveal01),
        THREE.MathUtils.lerp(0.08, 0.68, reveal01)
      );
      this.hemiLight.intensity = 0.35 + reveal01 * 1.15;
      this.keyLight.intensity = 0.35 + reveal01 * 1.25;
    }

    // ---- STRAIGHT-AXIS CAMERA & PLAYER TRAJECTORY THROUGH EXACT CENTER OF BLACK HOLE ----
    // Never sideways, never through outer rings — strictly locked to (0, AXIS_Y, z)!
    let camZ: number;
    let heroZ: number;
    if (p < 0.2) {
      const t = this.smooth(0, 0.2, p);
      camZ = THREE.MathUtils.lerp(8.2, 5.4, t);
      heroZ = THREE.MathUtils.lerp(1.8, -0.4, t);
    } else if (p < 0.422) {
      const t = this.smooth(0.2, 0.422, p);
      camZ = THREE.MathUtils.lerp(5.4, -10.8, t);
      heroZ = THREE.MathUtils.lerp(-0.4, -16.8, t);
    } else if (p < 0.622) {
      const t = (p - 0.422) / (0.622 - 0.422);
      const ease = t * t * (2.4 - 1.4 * t);
      camZ = THREE.MathUtils.lerp(-10.8, -44.0, ease);
      heroZ = camZ - 5.4;
    } else if (p < 0.822) {
      const t = (p - 0.622) / (0.822 - 0.622);
      camZ = THREE.MathUtils.lerp(-44.0, -96.0, t);
      heroZ = camZ - 5.2;
    } else {
      const t = this.smooth(0.822, 1.0, p);
      camZ = THREE.MathUtils.lerp(-96.0, -124.0, t);
      heroZ = camZ - 4.6;
    }

    this.camera.position.set(0, AXIS_Y, camZ);
    this.camera.lookAt(0, AXIS_Y, camZ - 40.0);

    // Subtle heroic relativistic FOV surge crossing the event horizon
    const crossPeak = Math.exp(-Math.pow((p - 0.50) / 0.14, 2.0));
    const fov = 60 + surge01 * 10 + crossPeak * 24 - reveal01 * 8;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();

    // Hero centered straight on axis, fading cleanly during tunnel/reveal
    this.heroRoot.position.set(0, AXIS_Y - 0.9, heroZ);
    this.heroRoot.rotation.set(crossPeak * 0.22, 0, Math.sin(elapsed * 2.2) * 0.04 * (1 - alignFlat01));
    this.hero.updateAnimation(dt, p < 0.24 ? 'walk' : 'jump', 1.1 + surge01 * 1.4);

    // Dynamic point light follows crossing pulse
    this.coreLight.position.set(0, AXIS_Y, camZ - 12);
    this.coreLight.intensity = 4.5 + surge01 * 9.5 + crossPeak * 12.0;

    // Open central black-hole aperture right as camera physically penetrates PORTAL_Z
    const bhHoleOpen =
      camZ <= -10.5 ? Math.min(1, (-10.5 - camZ) / 6.2) : 0;

    this.mainGateway.root.scale.setScalar(0.18 + gatewayMat01 * 0.82);
    this.mainGateway.root.visible = camZ > PORTAL_Z - 12.0;
    this.updateGateway(this.mainGateway, elapsed, surge01, gatewayMat01, bhHoleOpen, alignFlat01);

    // Exit gateway opens straight ahead when returning to Overworld (reversed black-hole tunnel!)
    if (this.direction === 'exit') {
      const exitHoleOpen = camZ <= EXIT_PORTAL_Z + 8.5 ? Math.min(1, (EXIT_PORTAL_Z + 8.5 - camZ) / 6.8) : 0;
      this.exitGateway.root.visible = p >= 0.42 && p <= 0.94;
      this.updateGateway(this.exitGateway, elapsed, surge01 * 0.95, this.smooth(0.42, 0.58, p), exitHoleOpen, 1.0);
    }

    // ---- MULTI-LAYER 3D COSMIC TUNNEL ----
    this.tunnelInnerMat.uniforms.uTime.value = elapsed;
    this.tunnelInnerMat.uniforms.uIntensity.value = tunnelVis01 * 0.92;
    this.tunnelOuterMat.uniforms.uTime.value = elapsed;
    this.tunnelOuterMat.uniforms.uIntensity.value = tunnelVis01 * 0.65;
    // Expand tunnel open dramatically during reveal
    const tunnelScale = 1.0 + reveal01 * 1.45;
    this.tunnelGroup.scale.set(tunnelScale, tunnelScale, 1.0);
    this.tunnelGroup.position.set(0, AXIS_Y * (1 - tunnelScale), 0);

    for (let i = 0; i < this.tunnelRings.length; i++) {
      const tr = this.tunnelRings[i];
      const flowShift = ((elapsed * 22.0 * this.dirSign) % (TUNNEL_LEN - 8));
      let rz = tr.baseZ + flowShift;
      while (rz > TUNNEL_START_Z) rz -= TUNNEL_LEN - 8;
      while (rz < TUNNEL_START_Z - (TUNNEL_LEN - 8)) rz += TUNNEL_LEN - 8;
      tr.mesh.position.z = rz;
      tr.mesh.rotation.z = elapsed * tr.spin;
      tr.mat.opacity = tunnelVis01 * 0.55;
    }

    // ---- EXPANDING CIRCULAR SHOCKWAVES ----
    // Wave A: Domain Activation burst at PORTAL_Z (0.04 → 0.34)
    const swAP = this.smooth(0.04, 0.36, p);
    if (swAP > 0 && swAP < 1) {
      this.shockwaveA.visible = true;
      this.shockwaveA.position.set(0, AXIS_Y, PORTAL_Z + 0.4 + swAP * 6.0);
      this.shockwaveA.scale.setScalar(1.2 + swAP * 34.0);
      this.shockwaveAMat.opacity = Math.sin(swAP * Math.PI) * 0.85;
    } else {
      this.shockwaveA.visible = false;
    }

    // Wave B: Horizon Crossing / Cosmic Reveal burst right ahead of camera (0.44 → 0.94)
    const swBP = p < 0.7 ? this.smooth(0.42, 0.62, p) : this.smooth(0.74, 0.96, p);
    if (swBP > 0 && swBP < 1) {
      this.shockwaveB.visible = true;
      this.shockwaveB.position.set(0, AXIS_Y, p < 0.7 ? PORTAL_Z - 1.5 - swBP * 14 : camZ - 14 - swBP * 18);
      this.shockwaveB.scale.setScalar(1.8 + swBP * 38.0);
      this.shockwaveBMat.opacity = Math.sin(swBP * Math.PI) * (p < 0.7 ? 0.92 : 0.78);
    } else {
      this.shockwaveB.visible = false;
    }

    // ---- CAMERA-LOCKED GRAVITATIONAL LENSING DISTORTION SHELL ----
    this.lensMat.uniforms.uTime.value = elapsed;
    const lensStr = Math.min(1, crossPeak * 1.15 + tunnelVis01 * 0.48 + surge01 * 0.25) * (1 - reveal01 * 0.92);
    this.lensMat.uniforms.uStrength.value = lensStr;
    this.lensQuad.visible = lensStr > 0.02;

    // ---- SWIRLING COSMIC PARTICLES ----
    const pMat = this.particles.material as THREE.MeshBasicMaterial;
    pMat.opacity = Math.min(0.92, (0.2 + darken01 * 0.72) * (1 - reveal01 * 0.55));
    for (let i = 0; i < this.particleCount; i++) {
      const b = i * 5;
      const phase = this.particleSeeds[b];
      const baseAng = this.particleSeeds[b + 1];
      const radSeed = this.particleSeeds[b + 2];
      const zSeed = this.particleSeeds[b + 3];
      const sc = this.particleSeeds[b + 4];
      const cyc = (elapsed * (0.28 + surge01 * 0.65) + phase) % 1;
      const ang = baseAng + cyc * 3.8 * this.dirSign;
      const rad = radSeed * (0.45 + (1 - cyc) * 0.72);
      const pz = p < 0.4 ? PORTAL_Z + (1 - cyc) * 26.0 : zSeed;
      this.tmpPos.set(Math.cos(ang) * rad, AXIS_Y + Math.sin(ang) * rad, pz);
      this.tmpEuler.set(elapsed + i, elapsed * 1.3, 0);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.setScalar(sc * Math.sin(cyc * Math.PI) * (0.85 + surge01 * 0.5));
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.particles.setMatrixAt(i, this.tmpMat);
    }
    this.particles.instanceMatrix.needsUpdate = true;

    // ---- HIGH-SPEED LIGHT STREAKS IN COSMIC TUNNEL ----
    const stMat = this.streaks.material as THREE.MeshBasicMaterial;
    stMat.opacity = Math.min(0.92, (crossPeak * 0.75 + tunnelVis01 * 0.85) * (1 - reveal01 * 0.85));
    this.streaks.visible = stMat.opacity > 0.02;
    if (this.streaks.visible) {
      for (let i = 0; i < this.streakCount; i++) {
        const b = i * 4;
        const ang = this.streakSeeds[b];
        const rad = this.streakSeeds[b + 1];
        const zPh = this.streakSeeds[b + 2];
        const spd = this.streakSeeds[b + 3];
        const rawCyc = (elapsed * spd * 1.15 * this.dirSign + zPh) % 1;
        const cyc = rawCyc < 0 ? rawCyc + 1 : rawCyc;
        const sz = camZ - 58.0 + cyc * 72.0;
        this.tmpPos.set(Math.cos(ang) * rad, AXIS_Y + Math.sin(ang) * rad, sz);
        this.tmpQuat.identity();
        this.tmpScale.set(1, 1, 0.8 + spd * 1.1);
        this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.streaks.setMatrixAt(i, this.tmpMat);
      }
      this.streaks.instanceMatrix.needsUpdate = true;
    }

    // Milestones drive synced cosmic audio booms in engine.ts (no TravelRenderFrameState break needed!)
    let symbolPulseIndex = this.lastMilestone;
    if (p >= 0.2 && this.lastMilestone < 1) symbolPulseIndex = 1; // Ring surge pulse
    else if (p >= 0.42 && this.lastMilestone < 2) symbolPulseIndex = 2; // Event-horizon warp boom!
    else if (p >= 0.64 && this.lastMilestone < 3) symbolPulseIndex = 3; // Cosmic tunnel harmonic shift
    this.lastMilestone = symbolPulseIndex;

    const worldVisible = p >= 0.78;
    const worldReveal01 = Math.max(0, Math.min(1, (p - 0.78) / 0.22));
    const enteredMaterialise = p >= 0.78 && !this.enteredMaterialise;
    if (enteredMaterialise) this.enteredMaterialise = true;

    return {
      progress: p,
      speed01: Math.min(1, surge01 * 0.7 + crossPeak * 0.9 + tunnelVis01 * 0.85),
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
