import * as THREE from 'three';
import type { DimensionId } from './types';

export type PortalVisualKind = 'inferno' | 'void';

export interface ActivePortalSpec {
  id: string;
  kind: PortalVisualKind;
  dim: DimensionId;
  axis: 'x' | 'z';
  minU: number;
  maxU: number;
  minY: number;
  maxY: number;
  fixedCoord: number;
  newlyIgnited?: boolean;
}

export interface PortalVisualQuality {
  graphics: 'low' | 'medium' | 'high';
  isSoftwareGl: boolean;
  isAndroid: boolean;
}

interface PortalInstance {
  spec: ActivePortalSpec;
  signature: string;
  root: THREE.Group;
  coreMat: THREE.ShaderMaterial;
  veilMat: THREE.ShaderMaterial;
  coronaMat: THREE.ShaderMaterial;
  seamMat: THREE.MeshStandardMaterial;
  particles: THREE.InstancedMesh;
  particleSeeds: Float32Array; // [phase, radialOffset, heightOffset, speed, size, sideSign] * count
  particleCount: number;
  centerWorld: THREE.Vector3;
  reveal: number;
  chargeBoost: number;
  disposables: Array<{ dispose: () => void }>;
}

const MAX_DYNAMIC_LIGHTS = 2;
const _tmpMat4 = new THREE.Matrix4();
const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpScale = new THREE.Vector3();
const _tmpColor = new THREE.Color();

// ---------- Separate GLSL Shaders: INFERNO (Volcanic) ----------

const PORTAL_CORE_VERT = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const INFERNO_CORE_FRAG = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  uniform float uTime;
  uniform float uReveal;
  uniform float uCharge;
  uniform vec3 uCamPos;
  uniform vec3 uAxisU;
  uniform vec3 uAxisV;
  uniform vec3 uAxisN;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vUv - 0.5;
    float distEdge = max(abs(p.x) * 2.0, abs(p.y) * 2.0);
    vec3 V = normalize(uCamPos - vWorldPos);
    vec2 viewTang = vec2(dot(V, uAxisU), dot(V, uAxisV));
    float viewN = max(0.28, abs(dot(V, uAxisN)));

    // Jagged heat-warped rift mask
    float edgeJag = fbm(vec2(vUv.y * 6.0, uTime * 0.45)) * 0.14;
    float openRadius = max(0.001, uReveal);
    float mask = smoothstep(openRadius + 0.06, openRadius - 0.22, distEdge + edgeJag - 0.08);

    // 5-slice volumetric parallax chamber with curling flame currents
    vec3 accum = vec3(0.06, 0.01, 0.03);
    for (int i = 0; i < 5; i++) {
      float depth = float(i + 1) * 0.22;
      vec2 parallaxUv = p - (viewTang / viewN) * depth * 0.28;
      float heatWarp = fbm(parallaxUv * 4.5 - vec2(0.0, uTime * 0.8 + depth * 2.0));
      vec2 flameUv = parallaxUv * (3.2 + depth * 1.4) + vec2((heatWarp - 0.5) * 0.85, -uTime * (1.15 + depth * 0.22));
      float plume = fbm(flameUv);
      float ridge = pow(max(0.0, plume), 1.8);
      float tunnel = exp(-length(parallaxUv * vec2(1.3, 1.0)) * (1.9 + depth * 0.35));

      vec3 deepMagenta = vec3(0.28, 0.03, 0.16);
      vec3 magmaRed = vec3(0.92, 0.18, 0.06);
      vec3 solarAmber = vec3(1.0, 0.62, 0.12);
      vec3 layerCol = mix(deepMagenta, magmaRed, clamp(plume * 1.35, 0.0, 1.0));
      layerCol = mix(layerCol, solarAmber, clamp(ridge * (0.55 + tunnel * 0.9), 0.0, 1.0));
      accum += layerCol * (0.28 - float(i) * 0.035) * (0.55 + tunnel * 0.95);
    }

    // Incandescent jagged fissure core
    float coreLine = exp(-abs(p.x + sin(p.y * 9.0 + uTime * 2.2) * 0.07) * 9.5);
    accum += vec3(1.0, 0.78, 0.32) * coreLine * (0.35 + uCharge * 0.45);
    accum *= (0.45 + 0.95 * mask) * (1.0 + uCharge * 0.38);

    // Hot molten rim glowing against recessed stone teeth
    float rim = smoothstep(0.68, 0.96, distEdge + edgeJag);
    accum = mix(accum, vec3(1.0, 0.42, 0.08) * 1.15, rim * 0.45);

    gl_FragColor = vec4(accum, 1.0);
  }
`;

const INFERNO_VEIL_FRAG = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uReveal;
  uniform float uCharge;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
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
    vec2 p = vUv - 0.5;
    float edge = max(abs(p.x) * 2.0, abs(p.y) * 2.0);
    float jag = noise(vec2(vUv.y * 7.5, uTime * 1.1)) * 0.16;
    float fade = smoothstep(1.02, 0.62, edge + jag) * uReveal;
    float flowA = noise(vec2(vUv.x * 5.0 + sin(vUv.y * 4.0 + uTime * 1.4) * 0.6, vUv.y * 6.0 - uTime * 1.8));
    float flowB = noise(vec2(vUv.x * 8.0 - uTime * 0.7, vUv.y * 9.0 - uTime * 2.6));
    float flame = pow(clamp(flowA * 0.65 + flowB * 0.45, 0.0, 1.0), 1.9);
    vec3 col = mix(vec3(0.82, 0.14, 0.08), vec3(1.0, 0.72, 0.18), flame);
    float alpha = flame * fade * (0.48 + uCharge * 0.25);
    gl_FragColor = vec4(col * (1.1 + uCharge * 0.35), alpha);
  }
`;

// ---------- Separate GLSL Shaders: VOID (Dark Abyssal Spatial Depth) ----------

const VOID_CORE_FRAG = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  uniform float uTime;
  uniform float uReveal;
  uniform float uCharge;
  uniform vec3 uCamPos;
  uniform vec3 uAxisU;
  uniform vec3 uAxisV;
  uniform vec3 uAxisN;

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
      p = p * 2.08 + vec2(3.1, 5.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vUv - 0.5;
    float dist = length(p * vec2(1.15, 0.92));
    float distEdge = max(abs(p.x) * 2.0, abs(p.y) * 2.0);
    vec3 V = normalize(uCamPos - vWorldPos);
    vec2 viewTang = vec2(dot(V, uAxisU), dot(V, uAxisV));
    float viewN = max(0.28, abs(dot(V, uAxisN)));

    // Subtle radial spatial lensing around the dark abyss center
    vec2 lens = p * (1.0 - 0.14 * exp(-dist * 3.8));
    float edgeJag = fbm(vec2(p.y * 5.8 + 2.0, p.x * 3.5 - uTime * 0.18)) * 0.14;
    float openRadius = max(0.001, uReveal);
    float mask = smoothstep(openRadius + 0.06, openRadius - 0.24, distEdge + edgeJag - 0.06);

    // 5-slice abyssal parallax tunnel with receding geometric rings & cold flowing tendrils
    vec3 accum = vec3(0.012, 0.014, 0.032);
    for (int i = 0; i < 5; i++) {
      float depth = float(i + 1) * 0.26;
      vec2 pv = lens - (viewTang / viewN) * depth * 0.34;
      float r = length(pv * vec2(1.15, 0.9));
      float ang = atan(pv.y, pv.x);
      float drift = uTime * (0.22 + float(i) * 0.04);

      // Slow angular monolith ring silhouettes descending deeper
      float ringWave = smoothstep(0.04, 0.0, abs(fract(r * 2.8 - uTime * 0.18 + float(i) * 0.23) - 0.5));
      float flow = fbm(vec2(cos(ang + drift) * 2.2 + pv.x * 3.2, sin(ang - drift) * 2.2 + pv.y * 3.2));
      float tendril = pow(max(0.0, flow), 2.1);

      // Sparse suspended abyssal specks receding into depth
      vec2 dustGrid = floor(pv * (9.0 + float(i) * 4.5) + vec2(float(i) * 3.7, -uTime * 0.08));
      float speck = step(0.986, hash21(dustGrid));

      vec3 deepVoid = vec3(0.025, 0.028, 0.085);
      vec3 indigoMist = vec3(0.18, 0.22, 0.52);
      vec3 coldCyan = vec3(0.22, 0.66, 0.92);

      vec3 layerCol = mix(deepVoid, indigoMist, tendril * 0.95);
      layerCol += coldCyan * ringWave * (0.18 - float(i) * 0.022);
      layerCol += mix(indigoMist, coldCyan, 0.5) * speck * 0.85;
      accum += layerCol * (0.34 - float(i) * 0.042);
    }

    // Bottomless dark eye pulling light inward at the very center
    float coreAbyss = smoothstep(0.02, 0.36, dist);
    accum *= (0.16 + 0.84 * coreAbyss);

    // Subtle spatial cyan-indigo halo tracing the outer rift fracture
    float rim = smoothstep(0.62, 0.92, distEdge + edgeJag);
    accum += vec3(0.28, 0.38, 0.78) * rim * (0.35 + uCharge * 0.45);
    accum *= (0.35 + 0.95 * mask) * (1.0 + uCharge * 0.35);

    gl_FragColor = vec4(accum, 1.0);
  }
`;

const VOID_VEIL_FRAG = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uReveal;
  uniform float uCharge;

  float hash21(vec2 p) {
    p = fract(p * vec2(171.37, 509.13));
    p += dot(p, p + 19.71);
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
    vec2 p = vUv - 0.5;
    float dist = length(p * vec2(1.15, 0.9));
    float ang = atan(p.y, p.x);
    float edge = max(abs(p.x) * 2.0, abs(p.y) * 2.0);
    float jag = noise(vec2(p.y * 6.5, p.x * 4.5 + uTime * 0.3)) * 0.16;
    float fade = smoothstep(1.02, 0.58, edge + jag) * uReveal;

    float swirl = noise(vec2(ang * 2.0 + uTime * 0.45, dist * 7.0 - uTime * 0.55));
    float strand = pow(clamp(swirl, 0.0, 1.0), 2.3);
    vec3 col = mix(vec3(0.22, 0.26, 0.62), vec3(0.24, 0.72, 0.96), smoothstep(0.35, 0.9, swirl));
    float alpha = strand * fade * (0.42 + uCharge * 0.26) * smoothstep(0.04, 0.32, dist);
    gl_FragColor = vec4(col * (1.0 + uCharge * 0.3), alpha);
  }
`;

const CORONA_FRAG = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uReveal;
  uniform float uCharge;
  uniform vec3 uColorInner;
  uniform vec3 uColorOuter;

  void main() {
    vec2 p = vUv - 0.5;
    float d = max(abs(p.x) * 2.0, abs(p.y) * 2.0);
    float ring = smoothstep(0.62, 0.88, d) * smoothstep(1.04, 0.88, d);
    float pulse = 0.78 + 0.22 * sin(uTime * 2.4 + atan(p.y, p.x) * 3.0);
    vec3 col = mix(uColorInner, uColorOuter, smoothstep(0.66, 0.98, d));
    float alpha = ring * pulse * uReveal * (0.55 + uCharge * 0.3);
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * True world-space 3D dimensional portal renderer for both Inferno and Void gateways.
 * Features:
 *   - Layered ancient stone arches with stepped buttresses, beveled collars, keystone crown & jagged shards
 *   - Multi-step tangent-space parallax interiors with genuine perspective depth from every angle
 *   - Separate visual identities (Inferno volcanic flames/embers vs Void dark abyssal tunnel/motes)
 *   - Adaptive instanced particle pools and a capped dynamic PointLight pool for Android performance
 */
export class PortalVisualSystem {
  public readonly group = new THREE.Group();
  private portals = new Map<string, PortalInstance>();
  private lightPool: THREE.PointLight[] = [];
  private sharedParticleGeo: THREE.OctahedronGeometry;
  private sharedUnitBox = new THREE.BoxGeometry(1, 1, 1);
  private sharedShardGeo = new THREE.ConeGeometry(0.18, 0.52, 4);
  private quality: PortalVisualQuality;
  private elapsed = 0;

  constructor(parentScene: THREE.Scene, quality: PortalVisualQuality) {
    this.quality = quality;
    this.sharedParticleGeo = new THREE.OctahedronGeometry(0.055, 0);
    this.group.name = 'portal_visual_system';
    parentScene.add(this.group);

    for (let i = 0; i < MAX_DYNAMIC_LIGHTS; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 11, 1.7);
      light.castShadow = false;
      this.group.add(light);
      this.lightPool.push(light);
    }
  }

  public setQuality(q: PortalVisualQuality) {
    this.quality = q;
  }

  private getTargetParticleCount(): number {
    if (this.quality.isSoftwareGl || this.quality.graphics === 'low') return 16;
    if (this.quality.isAndroid || this.quality.graphics === 'medium') return 26;
    return 40;
  }

  private makeSignature(s: ActivePortalSpec): string {
    return `${s.kind}|${s.dim}|${s.axis}|${s.minU}:${s.maxU}|${s.minY}:${s.maxY}|${s.fixedCoord}`;
  }

  public syncPortals(activeSpecs: ActivePortalSpec[]) {
    const seen = new Set<string>();
    for (const spec of activeSpecs) {
      seen.add(spec.id);
      const sig = this.makeSignature(spec);
      const existing = this.portals.get(spec.id);
      if (existing && existing.signature === sig) {
        continue;
      }
      if (existing) {
        this.disposeInstance(existing);
        this.portals.delete(spec.id);
      }
      const created = this.buildPortalInstance(spec, sig);
      this.portals.set(spec.id, created);
      this.group.add(created.root);
    }

    for (const [id, inst] of this.portals.entries()) {
      if (!seen.has(id)) {
        this.disposeInstance(inst);
        this.portals.delete(id);
      }
    }
  }

  private buildPortalInstance(spec: ActivePortalSpec, signature: string): PortalInstance {
    const disposables: Array<{ dispose: () => void }> = [];
    const root = new THREE.Group();
    const isVoid = spec.kind === 'void';

    const innerW = Math.max(2, spec.maxU - spec.minU + 1);
    const innerH = Math.max(3, spec.maxY - spec.minY + 1);
    const centerU = (spec.minU + spec.maxU + 1) * 0.5;
    const centerY = (spec.minY + spec.maxY + 1) * 0.5;
    const centerWorld =
      spec.axis === 'x'
        ? new THREE.Vector3(centerU, centerY, spec.fixedCoord + 0.5)
        : new THREE.Vector3(spec.fixedCoord + 0.5, centerY, centerU);

    root.position.copy(centerWorld);
    if (spec.axis === 'z') {
      root.rotation.y = Math.PI * 0.5;
    }

    // World-space tangent basis for genuine view-ray parallax inside the portal cavity
    const axisU = spec.axis === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, -1);
    const axisV = new THREE.Vector3(0, 1, 0);
    const axisN = spec.axis === 'x' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);

    // ---- 1. Layered Ancient Stone Arch Frame (thick dual-sided stonework) ----
    const stoneOuterMat = new THREE.MeshStandardMaterial({
      color: isVoid ? '#0d1022' : '#1d161b',
      roughness: isVoid ? 0.62 : 0.78,
      metalness: isVoid ? 0.34 : 0.18,
    });
    const stoneTrimMat = new THREE.MeshStandardMaterial({
      color: isVoid ? '#1e2445' : '#3a2328',
      roughness: isVoid ? 0.44 : 0.58,
      metalness: isVoid ? 0.48 : 0.28,
    });
    const seamMat = new THREE.MeshStandardMaterial({
      color: isVoid ? '#3b4a9a' : '#c2410c',
      emissive: isVoid ? '#38bdf8' : '#f97316',
      emissiveIntensity: isVoid ? 0.9 : 1.15,
      roughness: 0.25,
      metalness: 0.35,
    });
    disposables.push(stoneOuterMat, stoneTrimMat, seamMat);

    const addBox = (
      mat: THREE.Material,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      const m = new THREE.Mesh(this.sharedUnitBox, mat);
      m.scale.set(w, h, d);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      root.add(m);
    };

    const halfW = innerW * 0.5;
    const halfH = innerH * 0.5;

    // Thick recessed inner collar wrapping both sides (0.86 deep — clearly 3D from side angles)
    addBox(stoneTrimMat, 0.34, innerH + 0.35, 0.96, -(halfW + 0.12), 0, 0);
    addBox(stoneTrimMat, 0.34, innerH + 0.35, 0.96, halfW + 0.12, 0, 0);
    addBox(stoneTrimMat, innerW + 0.65, 0.34, 0.96, 0, halfH + 0.12, 0);
    addBox(stoneTrimMat, innerW + 0.65, 0.34, 0.96, 0, -(halfH + 0.12), 0);

    // Outer stepped ancient buttress pillars with proud front/back depth (1.28 thick!)
    addBox(stoneOuterMat, 0.48, innerH + 0.9, 1.28, -(halfW + 0.58), 0.12, 0);
    addBox(stoneOuterMat, 0.48, innerH + 0.9, 1.28, halfW + 0.58, 0.12, 0);
    // Secondary shoulder pilasters
    addBox(stoneTrimMat, 0.32, innerH * 0.66, 1.44, -(halfW + 0.86), -innerH * 0.16, 0);
    addBox(stoneTrimMat, 0.32, innerH * 0.66, 1.44, halfW + 0.86, -innerH * 0.16, 0);
    // Chamfered grounded base plinths
    addBox(stoneOuterMat, 1.15, 0.44, 1.56, -(halfW + 0.58), -(halfH + 0.32), 0);
    addBox(stoneOuterMat, 1.15, 0.44, 1.56, halfW + 0.58, -(halfH + 0.32), 0);
    addBox(stoneTrimMat, innerW + 1.3, 0.24, 1.32, 0, -(halfH + 0.42), 0);

    // Layered stepped arch crown + central carved keystone
    addBox(stoneOuterMat, innerW + 1.65, 0.52, 1.32, 0, halfH + 0.52, 0);
    addBox(stoneTrimMat, innerW * 0.72, 0.42, 1.48, 0, halfH + 0.84, 0);
    addBox(stoneOuterMat, 0.86, 0.68, 1.62, 0, halfH + 0.92, 0); // Keystone crest
    // Twin diagonal arch shoulders giving ancient sculpted silhouette
    addBox(stoneTrimMat, 0.68, 0.56, 1.22, -(halfW + 0.25), halfH + 0.46, 0, 0, 0, 0.42);
    addBox(stoneTrimMat, 0.68, 0.56, 1.22, halfW + 0.25, halfH + 0.46, 0, 0, 0, -0.42);

    // Glowing rune/energy seams recessed cleanly along stepped pillar joints (front + back)
    for (const faceZ of [-0.52, 0.52]) {
      addBox(seamMat, 0.08, innerH * 0.86, 0.08, -(halfW + 0.38), 0, faceZ);
      addBox(seamMat, 0.08, innerH * 0.86, 0.08, halfW + 0.38, 0, faceZ);
      addBox(seamMat, innerW * 0.68, 0.08, 0.08, 0, halfH + 0.46, faceZ);
      addBox(seamMat, 0.16, 0.28, 0.09, 0, halfH + 0.92, faceZ * 1.48); // Keystone glyph
    }

    // Jagged inner stone rift teeth biting into the portal opening (non-rectangular silhouette!)
    const teethCount = Math.max(8, Math.round((innerW + innerH) * 1.6));
    for (let i = 0; i < teethCount; i++) {
      const side = i % 4;
      const t = ((i / teethCount) * 2.13 + (isVoid ? 0.37 : 0.11)) % 1;
      const shard = new THREE.Mesh(this.sharedShardGeo, i % 2 === 0 ? stoneOuterMat : stoneTrimMat);
      const scaleJ = 0.65 + ((i * 19) % 7) * 0.09;
      shard.scale.set(0.85 * scaleJ, 0.95 * scaleJ, 1.65);
      if (side === 0) {
        // Left jagged edge
        shard.position.set(-halfW + 0.04, -halfH * 0.82 + t * innerH * 0.82, ((i % 3) - 1) * 0.12);
        shard.rotation.z = -Math.PI * 0.5 + (t - 0.5) * 0.35;
      } else if (side === 1) {
        // Right jagged edge
        shard.position.set(halfW - 0.04, -halfH * 0.82 + t * innerH * 0.82, ((i % 3) - 1) * 0.12);
        shard.rotation.z = Math.PI * 0.5 - (t - 0.5) * 0.35;
      } else if (side === 2) {
        // Top jagged edge
        shard.position.set(-halfW * 0.8 + t * innerW * 0.8, halfH - 0.05, ((i % 3) - 1) * 0.1);
        shard.rotation.z = Math.PI + (t - 0.5) * 0.32;
      } else {
        // Bottom corner jutting spurs
        const sign = i % 8 === 3 ? -1 : 1;
        shard.position.set(sign * (halfW - 0.16), -halfH + 0.08 + t * 0.35, ((i % 3) - 1) * 0.1);
        shard.rotation.z = sign * -0.58;
      }
      root.add(shard);
    }

    // ---- 1b. Recessed 3D Inner Rift Cavity & Glowing Depth Ribs (solid volume at 360° angles) ----
    const cavityDepth = 0.88;
    const wallThick = 0.08;
    const cavityMat = new THREE.MeshStandardMaterial({
      color: isVoid ? '#090e1c' : '#260b07',
      emissive: isVoid ? '#1e3a8a' : '#9a3412',
      emissiveIntensity: isVoid ? 0.55 : 0.72,
      roughness: 0.32,
      metalness: 0.4,
      side: THREE.DoubleSide,
    });
    const ribMat = new THREE.MeshBasicMaterial({
      color: isVoid ? '#38bdf8' : '#fb923c',
      transparent: true,
      opacity: isVoid ? 0.72 : 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposables.push(cavityMat, ribMat);

    // 4 inner cavity lining slabs wrapping the opening thickness (±0.44)
    addBox(cavityMat, wallThick, innerH + 0.12, cavityDepth, -(halfW - 0.01), 0, 0);
    addBox(cavityMat, wallThick, innerH + 0.12, cavityDepth, halfW - 0.01, 0, 0);
    addBox(cavityMat, innerW + 0.08, wallThick, cavityDepth, 0, halfH - 0.01, 0);
    addBox(cavityMat, innerW + 0.08, wallThick, cavityDepth, 0, -(halfH - 0.01), 0);

    // Stepped glowing perimeter depth ribs spanning front, mid, and back so oblique angles read deeply
    for (const rz of [-0.36, -0.18, 0.18, 0.36]) {
      const ribDepth = 0.05;
      addBox(ribMat, 0.05, innerH - 0.06, ribDepth, -(halfW - 0.06), 0, rz);
      addBox(ribMat, 0.05, innerH - 0.06, ribDepth, halfW - 0.06, 0, rz);
      addBox(ribMat, innerW - 0.06, 0.05, ribDepth, 0, halfH - 0.06, rz);
      addBox(ribMat, innerW - 0.06, 0.05, ribDepth, 0, -(halfH - 0.06), rz);
    }

    // ---- 2. Multi-Layer Volumetric Parallax Interior ----
    const coreGeo = new THREE.PlaneGeometry(innerW + 0.08, innerH + 0.08, 1, 1);
    const veilGeo = new THREE.PlaneGeometry(innerW + 0.04, innerH + 0.04, 1, 1);
    const coronaGeo = new THREE.PlaneGeometry(innerW + 0.38, innerH + 0.38, 1, 1);
    disposables.push(coreGeo, veilGeo, coronaGeo);

    const coreUniforms = {
      uTime: { value: 0 },
      uReveal: { value: spec.newlyIgnited ? 0.04 : 1.0 },
      uCharge: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
      uAxisU: { value: axisU },
      uAxisV: { value: axisV },
      uAxisN: { value: axisN },
    };
    const coreMat = new THREE.ShaderMaterial({
      uniforms: coreUniforms,
      vertexShader: PORTAL_CORE_VERT,
      fragmentShader: isVoid ? VOID_CORE_FRAG : INFERNO_CORE_FRAG,
      transparent: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.set(0, 0, 0);
    coreMesh.renderOrder = 2;
    root.add(coreMesh);

    const veilUniforms = {
      uTime: { value: 0 },
      uReveal: { value: spec.newlyIgnited ? 0.04 : 1.0 },
      uCharge: { value: 0 },
    };
    const veilMat = new THREE.ShaderMaterial({
      uniforms: veilUniforms,
      vertexShader: PORTAL_CORE_VERT,
      fragmentShader: isVoid ? VOID_VEIL_FRAG : INFERNO_VEIL_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    // Separated front & back swirling veil planes give undeniable 3D thickness from oblique angles
    const veilFront = new THREE.Mesh(veilGeo, veilMat);
    veilFront.position.set(0, 0, 0.24);
    veilFront.renderOrder = 4;
    const veilMidFront = new THREE.Mesh(veilGeo, veilMat);
    veilMidFront.position.set(0, 0, 0.11);
    veilMidFront.renderOrder = 3;
    const veilMidBack = new THREE.Mesh(veilGeo, veilMat);
    veilMidBack.position.set(0, 0, -0.11);
    veilMidBack.renderOrder = 3;
    const veilBack = new THREE.Mesh(veilGeo, veilMat);
    veilBack.position.set(0, 0, -0.24);
    veilBack.renderOrder = 4;
    root.add(veilFront, veilMidFront, veilMidBack, veilBack);

    const coronaUniforms = {
      uTime: { value: 0 },
      uReveal: { value: spec.newlyIgnited ? 0.04 : 1.0 },
      uCharge: { value: 0 },
      uColorInner: { value: new THREE.Color(isVoid ? '#38bdf8' : '#fde047') },
      uColorOuter: { value: new THREE.Color(isVoid ? '#4c56a6' : '#ea580c') },
    };
    const coronaMat = new THREE.ShaderMaterial({
      uniforms: coronaUniforms,
      vertexShader: PORTAL_CORE_VERT,
      fragmentShader: CORONA_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const coronaFront = new THREE.Mesh(coronaGeo, coronaMat);
    coronaFront.position.set(0, 0, 0.34);
    coronaFront.renderOrder = 5;
    const coronaBack = new THREE.Mesh(coronaGeo, coronaMat);
    coronaBack.position.set(0, 0, -0.34);
    coronaBack.renderOrder = 5;
    root.add(coronaFront, coronaBack);
    disposables.push(coreMat, veilMat, coronaMat);

    // ---- 3. Adaptive Instanced Particles (Zero per-frame allocations) ----
    const particleCount = this.getTargetParticleCount();
    const pMat = new THREE.MeshBasicMaterial({
      color: isVoid ? '#7dd3fc' : '#fdba74',
      transparent: true,
      opacity: isVoid ? 0.78 : 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particles = new THREE.InstancedMesh(this.sharedParticleGeo, pMat, particleCount);
    particles.frustumCulled = false;
    particles.renderOrder = 6;
    const particleSeeds = new Float32Array(particleCount * 6);
    for (let i = 0; i < particleCount; i++) {
      const base = i * 6;
      particleSeeds[base] = Math.random(); // phase
      particleSeeds[base + 1] = (Math.random() - 0.5) * innerW * 0.95; // x across opening
      particleSeeds[base + 2] = (Math.random() - 0.5) * innerH * 0.95; // y across opening
      particleSeeds[base + 3] = isVoid ? 0.25 + Math.random() * 0.35 : 0.45 + Math.random() * 0.65; // speed
      particleSeeds[base + 4] = 0.55 + Math.random() * 0.85; // scale
      particleSeeds[base + 5] = i % 2 === 0 ? 1 : -1; // front/back side
      _tmpColor.set(
        isVoid
          ? i % 3 === 0
            ? '#38bdf8'
            : '#4c56a6'
          : i % 3 === 0
            ? '#fde047'
            : '#f97316'
      );
      particles.setColorAt(i, _tmpColor);
    }
    if (particles.instanceColor) particles.instanceColor.needsUpdate = true;
    root.add(particles);
    disposables.push(pMat, particles);

    return {
      spec,
      signature,
      root,
      coreMat,
      veilMat,
      coronaMat,
      seamMat,
      particles,
      particleSeeds,
      particleCount,
      centerWorld,
      reveal: spec.newlyIgnited ? 0.04 : 1.0,
      chargeBoost: 0,
      disposables,
    };
  }

  public update(
    dt: number,
    cameraPos: THREE.Vector3,
    activePortalKind: PortalVisualKind | null,
    portalCharge01: number
  ) {
    this.elapsed += dt;
    const sortedForLights: Array<{ inst: PortalInstance; distSq: number }> = [];

    for (const inst of this.portals.values()) {
      // Smooth 0.9s ignition tear-open transition
      if (inst.reveal < 1) {
        inst.reveal = Math.min(1, inst.reveal + dt / 0.9);
      }
      const targetBoost = activePortalKind === inst.spec.kind ? portalCharge01 : 0;
      inst.chargeBoost += (targetBoost - inst.chargeBoost) * Math.min(1, dt * 8);

      inst.coreMat.uniforms.uTime.value = this.elapsed;
      inst.coreMat.uniforms.uReveal.value = inst.reveal;
      inst.coreMat.uniforms.uCharge.value = inst.chargeBoost;
      inst.coreMat.uniforms.uCamPos.value.copy(cameraPos);

      inst.veilMat.uniforms.uTime.value = this.elapsed;
      inst.veilMat.uniforms.uReveal.value = inst.reveal;
      inst.veilMat.uniforms.uCharge.value = inst.chargeBoost;

      inst.coronaMat.uniforms.uTime.value = this.elapsed;
      inst.coronaMat.uniforms.uReveal.value = inst.reveal;
      inst.coronaMat.uniforms.uCharge.value = inst.chargeBoost;

      const isVoid = inst.spec.kind === 'void';
      const seamPulse = isVoid
        ? 0.65 + 0.35 * Math.sin(this.elapsed * 1.9)
        : 0.92 + 0.35 * Math.sin(this.elapsed * 3.8 + Math.cos(this.elapsed * 7.1) * 0.4);
      inst.seamMat.emissiveIntensity = (seamPulse + inst.chargeBoost * 0.75) * inst.reveal;

      const innerW = Math.max(2, inst.spec.maxU - inst.spec.minU + 1);
      const innerH = Math.max(3, inst.spec.maxY - inst.spec.minY + 1);
      const halfH = innerH * 0.5;
      const distSq = inst.centerWorld.distanceToSquared(cameraPos);

      // Update particles only when within visible range to save Android CPU/GPU
      if (distSq < 64 * 64) {
        inst.particles.visible = true;
        for (let i = 0; i < inst.particleCount; i++) {
          const base = i * 6;
          const phase = inst.particleSeeds[base];
          const xSeed = inst.particleSeeds[base + 1];
          const ySeed = inst.particleSeeds[base + 2];
          const spd = inst.particleSeeds[base + 3];
          const sc = inst.particleSeeds[base + 4] * inst.reveal;
          const sideSign = inst.particleSeeds[base + 5];

          if (isVoid) {
            // Void motes drift slowly inward from outside the arch toward the dark core
            const cycle = (this.elapsed * spd * 0.45 + phase) % 1;
            const pull = 1 - cycle;
            const px = xSeed * (0.18 + pull * 1.35);
            const py = ySeed * (0.18 + pull * 1.15) + Math.sin(this.elapsed * 1.6 + phase * 6.28) * 0.14;
            const pz = sideSign * (0.18 + pull * 1.45);
            _tmpPos.set(px, py, pz);
            _tmpScale.setScalar(sc * Math.sin(cycle * Math.PI) * 1.15);
          } else {
            // Inferno embers spiral upward and billow outward gently
            const cycle = (this.elapsed * spd * 0.52 + phase) % 1;
            const px = xSeed + Math.sin(this.elapsed * 2.8 + phase * 10.0) * 0.24 * cycle;
            const py = -halfH + cycle * (innerH + 1.2);
            const pz = sideSign * (0.18 + Math.sin(cycle * Math.PI) * 0.85 + Math.cos(this.elapsed * 3.1 + i) * 0.16);
            _tmpPos.set(px, py, pz);
            _tmpScale.setScalar(sc * (1 - cycle * 0.55));
          }
          _tmpEuler.set(this.elapsed * 1.2 + i, this.elapsed * 1.8, 0);
          _tmpQuat.setFromEuler(_tmpEuler);
          _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
          inst.particles.setMatrixAt(i, _tmpMat4);
        }
        inst.particles.instanceMatrix.needsUpdate = true;
      } else {
        inst.particles.visible = false;
      }

      if (distSq < 28 * 28) {
        sortedForLights.push({ inst, distSq });
      }
    }

    // Assign capped balanced dynamic PointLights to nearest active gateways
    sortedForLights.sort((a, b) => a.distSq - b.distSq);
    for (let i = 0; i < this.lightPool.length; i++) {
      const light = this.lightPool[i];
      const entry = sortedForLights[i];
      if (!entry) {
        light.intensity = 0;
        continue;
      }
      const { inst } = entry;
      const isVoid = inst.spec.kind === 'void';
      light.position.copy(inst.centerWorld);
      light.color.set(isVoid ? '#6366f1' : '#fb923c');
      const flicker = isVoid
        ? 0.88 + 0.12 * Math.sin(this.elapsed * 2.1)
        : 0.84 + 0.16 * Math.sin(this.elapsed * 5.4 + Math.cos(this.elapsed * 11.2) * 0.5);
      light.intensity = (isVoid ? 3.1 : 3.8) * flicker * inst.reveal * (1 + inst.chargeBoost * 0.35);
      light.distance = isVoid ? 10.5 : 12.0;
    }
  }

  private disposeInstance(inst: PortalInstance) {
    this.group.remove(inst.root);
    for (const d of inst.disposables) {
      d.dispose();
    }
  }

  public clear() {
    for (const inst of this.portals.values()) {
      this.disposeInstance(inst);
    }
    this.portals.clear();
    for (const l of this.lightPool) l.intensity = 0;
  }

  public dispose() {
    this.clear();
    this.sharedParticleGeo.dispose();
    this.sharedUnitBox.dispose();
    this.sharedShardGeo.dispose();
    this.group.parent?.remove(this.group);
  }
}
