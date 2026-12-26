import * as THREE from 'three';
import { EndPillarSpec } from './endGen';

/**
 * BLOCKVERSE — Void Boss Arena Energy Crystal System (Reference-Matched Celestial Eye)
 *
 * Exclusive to the 8 Void boss arena pylons (Void Guardian encounter).
 * Visual anatomy faithfully reproducing the reference video:
 *   1. Glossy dark smoky-obsidian central globe with warm champagne-gold & cool icy-blue
 *      specular reflections and a large, unmistakable, UN-TWISTED icy-blue radial fibrous
 *      iris surrounding a clearly defined dark obsidian pupil with crisp wet catch-lights.
 *   2. Two ornate engraved champagne-silver metallic filigree bands (wide horizontal equator
 *      + graceful diagonal band sweeping cleanly across the frame).
 *   3. Layered translucent icy-white / pale-blue feathered crystal wing-fins fanning behind
 *      and around the globe.
 *   4. Two thick undulating icy-blue cosmic energy/water rings (horizontal + steep diagonal)
 *      with sparkling specular crests & flowing translucent blue body.
 *   5. Soft pale-blue backlight halo, drifting icy sparkles, intermittent perimeter arcs,
 *      and full 1.8s collapse/shatter destruction sequence.
 *
 * Strictly preserves all 8 pillar positions, hitboxes, boss healing beams, HP, shields,
 * stagger mechanics, and zero per-frame allocations.
 */

export type VoidCrystalQuality = 'low' | 'medium' | 'high';

interface CrystalTextureBundle {
  filigreeColor: THREE.CanvasTexture;
  filigreeNormal: THREE.CanvasTexture;
  filigreeRoughness: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  wingAlpha: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function createCrystalTextures(highDetail: boolean): CrystalTextureBundle {
  const fW = highDetail ? 512 : 256;
  const fH = highDetail ? 128 : 64;

  const mk = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  // 1. Ornate Carved Champagne-Silver Metallic Filigree (matching engraved bands in video)
  const fcC = mk(fW, fH);
  const frC = mk(fW, fH);
  const fnC = mk(fW, fH);
  const fCtx = fcC.getContext('2d')!;
  const frCtx = frC.getContext('2d')!;
  const fnCtx = fnC.getContext('2d')!;
  const heightField = new Float32Array(fW * fH);

  const motifs = 14;
  const cellW = fW / motifs;
  for (let y = 0; y < fH; y++) {
    const v = y / fH;
    const edgeRim =
      Math.exp(-Math.pow((v - 0.1) / 0.055, 2)) +
      Math.exp(-Math.pow((v - 0.9) / 0.055, 2));
    for (let x = 0; x < fW; x++) {
      const u = ((x % cellW) / cellW) * 2 - 1;
      const vv = v * 2 - 1;
      const brush = (hash2D(x * 0.3, y * 2.1) - 0.5) * 0.07;
      // Arched Gothic scroll + diamond eyelet relief matching the reference filigree
      const arch = Math.exp(-Math.pow((Math.abs(vv) + Math.abs(u) * 0.88 - 0.72) / 0.1, 2));
      const eyelet = Math.exp(-Math.pow((Math.hypot(u * 0.95, vv * 1.15) - 0.36) / 0.085, 2));
      const bead = Math.exp(-Math.pow(Math.hypot(u, vv) / 0.12, 2)) * 0.65;
      const spine = Math.exp(-Math.pow(u / 0.09, 2)) * (Math.abs(vv) < 0.78 ? 0.55 : 0);
      const cutout = Math.abs(vv) < 0.42 && Math.hypot(u * 1.1, vv * 1.35) < 0.24 ? -0.45 : 0;
      const h = Math.max(0, Math.min(1, 0.22 + edgeRim * 0.66 + arch * 0.44 + eyelet * 0.5 + bead + spine + cutout + brush));
      heightField[y * fW + x] = h;
    }
  }

  const fcImg = fCtx.createImageData(fW, fH);
  const frImg = frCtx.createImageData(fW, fH);
  const fnImg = fnCtx.createImageData(fW, fH);
  for (let y = 0; y < fH; y++) {
    const ym = (y - 1 + fH) % fH;
    const yp = (y + 1) % fH;
    for (let x = 0; x < fW; x++) {
      const xm = (x - 1 + fW) % fW;
      const xp = (x + 1) % fW;
      const h = heightField[y * fW + x];
      const idx = (y * fW + x) * 4;

      // Warm champagne-silver highlights over dark antique pewter recesses
      const isHi = h > 0.58;
      fcImg.data[idx] = Math.round(isHi ? 196 + (h - 0.58) * 135 : 46 + h * 155);
      fcImg.data[idx + 1] = Math.round(isHi ? 188 + (h - 0.58) * 145 : 44 + h * 148);
      fcImg.data[idx + 2] = Math.round(isHi ? 174 + (h - 0.58) * 165 : 46 + h * 138);
      fcImg.data[idx + 3] = 255;

      const rough = Math.max(36, Math.min(215, Math.round(182 - h * 132)));
      frImg.data[idx] = frImg.data[idx + 1] = frImg.data[idx + 2] = rough;
      frImg.data[idx + 3] = 255;

      const dx = (heightField[y * fW + xp] - heightField[y * fW + xm]) * 3.4;
      const dy = (heightField[yp * fW + x] - heightField[ym * fW + x]) * 3.4;
      const inv = 1 / Math.hypot(dx, dy, 1);
      fnImg.data[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      fnImg.data[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      fnImg.data[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      fnImg.data[idx + 3] = 255;
    }
  }
  fCtx.putImageData(fcImg, 0, 0);
  frCtx.putImageData(frImg, 0, 0);
  fnCtx.putImageData(fnImg, 0, 0);

  // 2. Soft Luminous Ice-White / Pale-Blue Backlight Halo
  const gSize = 128;
  const gC = mk(gSize, gSize);
  const gCtx = gC.getContext('2d')!;
  const grad = gCtx.createRadialGradient(gSize / 2, gSize / 2, 0, gSize / 2, gSize / 2, gSize / 2);
  grad.addColorStop(0.0, 'rgba(242, 249, 255, 1.0)');
  grad.addColorStop(0.22, 'rgba(130, 198, 252, 0.78)');
  grad.addColorStop(0.50, 'rgba(54, 128, 232, 0.28)');
  grad.addColorStop(0.78, 'rgba(18, 48, 122, 0.06)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  gCtx.fillStyle = grad;
  gCtx.fillRect(0, 0, gSize, gSize);

  // 3. Delicate Feathered Crystal Wing Texture (layered translucent plumes from video)
  const wW = highDetail ? 256 : 128;
  const wH = highDetail ? 512 : 256;
  const wC = mk(wW, wH);
  const wCtx = wC.getContext('2d')!;
  wCtx.clearRect(0, 0, wW, wH);
  const wImg = wCtx.createImageData(wW, wH);
  for (let y = 0; y < wH; y++) {
    const v = 1 - y / (wH - 1); // 0 = base, 1 = wing tip
    for (let x = 0; x < wW; x++) {
      const u = (x / (wW - 1)) * 2 - 1; // -1..1 across feather width
      const envelope = Math.sin(Math.pow(v, 0.65) * Math.PI) * (0.95 - v * 0.25);
      // Curved diagonal crystal barbules fanning outward from central quill
      const barbPos = (v * 14.0 - Math.abs(u) * 4.8);
      const barb = Math.pow(0.5 + 0.5 * Math.sin(barbPos * Math.PI * 2.0), 1.4);
      const quill = Math.exp(-Math.pow(u / 0.055, 2)) * (1 - v * 0.65);
      const edgeNoise = 0.08 * Math.sin(v * 42.0 + Math.abs(u) * 9.0);
      const shape = envelope > 0.02 ? Math.max(0, 1 - Math.abs(u) / (envelope + edgeNoise)) : 0;
      const alpha = Math.max(0, Math.min(1, Math.pow(shape, 0.72) * (0.36 + barb * 0.52) + quill * 0.62 * shape));
      const idx = (y * wW + x) * 4;
      const bright = Math.round(188 + Math.min(1, barb * 0.55 + quill * 0.65 + v * 0.25) * 67);
      wImg.data[idx] = Math.round(bright * 0.88);
      wImg.data[idx + 1] = Math.round(bright * 0.95);
      wImg.data[idx + 2] = Math.min(255, Math.round(bright * 1.04));
      wImg.data[idx + 3] = Math.round(alpha * 255);
    }
  }
  wCtx.putImageData(wImg, 0, 0);

  const wrapTex = (canvas: HTMLCanvasElement, color: boolean, clamp = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const filigreeColor = wrapTex(fcC, true);
  const filigreeNormal = wrapTex(fnC, false);
  const filigreeRoughness = wrapTex(frC, false);
  const softGlow = wrapTex(gC, true, true);
  const wingAlpha = wrapTex(wC, true, true);

  return {
    filigreeColor,
    filigreeNormal,
    filigreeRoughness,
    softGlow,
    wingAlpha,
    dispose: () => {
      filigreeColor.dispose();
      filigreeNormal.dispose();
      filigreeRoughness.dispose();
      softGlow.dispose();
      wingAlpha.dispose();
    },
  };
}

/**
 * Builds a gracefully arched feathered crystal wing-fin mesh matching the
 * icy-white translucent crystalline wings fanning behind the reference eye globe.
 */
function createCrystalWingGeo(width: number, length: number, archBend: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, length, 6, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + length * 0.5; // shift pivot to base of wing
    const t = Math.max(0, Math.min(1, y / length));
    // Gentle graceful outward sweep + subtle V-cupping cross-section
    const zCurve = -archBend * t * t - Math.abs(x / Math.max(0.1, width * 0.5)) * 0.22;
    const xFlare = x * (0.72 + t * 0.55);
    pos.setXYZ(i, xFlare, y, zCurve);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the ruffled, undulating translucent icy-blue energy/water ring
 * inspired directly by the swirling crystalline rings in the reference video.
 */
function createWavyWaterRingGeo(
  majorRadius: number,
  tubeBase: number,
  radialSegments = 12,
  tubularSegments = 80
): THREE.BufferGeometry {
  const geo = new THREE.TorusGeometry(majorRadius, tubeBase, radialSegments, tubularSegments);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(y, x);
    const r = Math.hypot(x, y);
    const radialOffset = r - majorRadius;
    const ruffle =
      Math.sin(ang * 9.0) * 0.16 +
      Math.cos(ang * 15.0) * 0.09 +
      Math.sin(ang * 5.0 + 0.8) * 0.11;
    const rippleZ = Math.cos(ang * 11.0) * 0.14 + Math.sin(ang * 17.0) * 0.06;
    const widen = 1.0 + Math.abs(Math.sin(ang * 7.0)) * 0.48;
    const newR = r + ruffle * (0.6 + radialOffset * 0.45);
    const invR = r > 0.001 ? newR / r : 1;
    pos.setX(i, x * invR);
    pos.setY(i, y * invR);
    pos.setZ(i, z * (1.28 * widen) + rippleZ * 0.55);
  }
  geo.computeVertexNormals();
  return geo;
}

function createFacetedShardGeo(radius: number, height: number): THREE.BufferGeometry {
  const geo = new THREE.OctahedronGeometry(radius, 0);
  geo.scale(1.0, height / Math.max(0.1, radius * 2), 0.72);
  geo.computeVertexNormals();
  return geo;
}

function createShutterArcGeo(radius: number): THREE.BufferGeometry {
  return new THREE.SphereGeometry(radius, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.36);
}

// ---------------------------------------------------------------------------
// Custom GLSL Shaders — Exact Reference Video Eye, Wing & Wavy Blue Ring
// ---------------------------------------------------------------------------

const IRIS_VERT = /* glsl */ `
  varying vec2 vIrisPos;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewLocal;

  void main() {
    // Sphere cap radius = 1.59, phiLength = 0.39 * PI -> rim radius = 1.59 * sin(0.39 * PI) = 1.496
    // North pole (+Y) faces +Z after mesh rotation.x = +PI/2, so local XZ is the exact circular iris plane.
    vIrisPos = vec2(position.x, -position.z) / 1.496;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vec3 worldViewDir = normalize(cameraPosition - wp.xyz);
    vViewLocal = normalize(vec3(
      dot(worldViewDir, normalize(modelMatrix[0].xyz)),
      dot(worldViewDir, normalize(modelMatrix[1].xyz)),
      dot(worldViewDir, normalize(modelMatrix[2].xyz))
    ));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

/**
 * UN-TWISTED, serene celestial icy-blue macro iris faithfully reproducing the
 * reference video eye (@ARTOFVIBRATION, 00:04–00:19).
 * STRICTLY NO spiral vortex twist or swirling neon ribbons across the iris!
 */
const IRIS_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uPupilRadius;
  uniform float uIntensity;
  uniform float uHitFlash;
  uniform float uCollapse;

  varying vec2 vIrisPos;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewLocal;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
      mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 p = vIrisPos;
    // True optical lens depth behind curved glass cornea
    vec2 parallax = vec2(vViewLocal.x, -vViewLocal.z) * 0.085;
    vec2 pp = p - parallax * (1.0 - smoothstep(0.18, 0.94, length(p)));

    // Implosion warp during crystal destruction collapse only
    float implodeScale = 1.0 + uCollapse * 0.65 * sin(min(1.0, uCollapse) * 3.14159);
    float r = length(pp) * mix(1.0, implodeScale, smoothstep(0.0, 0.45, uCollapse));
    float angle = atan(pp.y, pp.x);

    // Subtle organic fiber jitter ONLY — strictly straight radial filaments (NO spiral twist!)
    float angSample = angle + uSeed * 0.15;
    float fineNoise = vnoise(vec2(cos(angSample) * 7.5 + 3.1, sin(angSample) * 7.5 + r * 2.2));
    float microNoise = vnoise(vec2(cos(angSample) * 18.0, sin(angSample) * 18.0 + r * 4.5));

    // Straight, intricate, symmetrical macro-iris radial striations
    float fibersA = sin(angSample * 46.0 + fineNoise * 1.15) * 0.5 + 0.5;
    float fibersB = sin(angSample * 88.0 - microNoise * 0.85) * 0.5 + 0.5;
    float fibersC = sin(angSample * 24.0 + fineNoise * 1.8) * 0.5 + 0.5;
    float striations = pow(fibersA * 0.48 + fibersB * 0.30 + fibersC * 0.22, 1.25);

    // Delicate breathing radial shimmer outward (never rotates into a vortex!)
    float breathGlow = 0.92 + 0.08 * sin(uTime * 1.65 - r * 3.5 + uSeed);
    float collarette = exp(-pow((r - (uPupilRadius + 0.18)) / 0.075, 2.0));
    float outerRing = exp(-pow((r - 0.72) / 0.06, 2.0)) * 0.35;

    // Exact icy pale-blue / silver-white celestial iris palette from reference video
    vec3 darkSlate = vec3(0.14, 0.24, 0.40);
    vec3 limbalSlate = vec3(0.24, 0.38, 0.58);
    vec3 icyBlue = vec3(0.46, 0.67, 0.88);
    vec3 paleSilverBlue = vec3(0.76, 0.88, 0.98);
    vec3 iceWhite = vec3(0.95, 0.985, 1.0);

    float irisOuter = 0.84;
    // Inner lacy silver-white transitioning outward to icy pale-blue & crisp slate limbal ring
    float radialFade = smoothstep(uPupilRadius, 0.68, r);
    vec3 irisBase = mix(paleSilverBlue, icyBlue, radialFade);
    vec3 irisCol = mix(darkSlate, irisBase, 0.35 + striations * 0.65);
    // Luminous delicate radial highlights + collarette ring
    irisCol = mix(irisCol, iceWhite, clamp(collarette * 0.52 + pow(striations, 2.6) * (0.45 + uIntensity * 0.2), 0.0, 1.0));
    irisCol += paleSilverBlue * outerRing;

    // Subtle crisp dark limbal border framing the eye iris cleanly
    float limbalBand = smoothstep(irisOuter - 0.12, irisOuter - 0.01, r);
    irisCol = mix(irisCol, limbalSlate * 0.62, limbalBand * 0.78);

    // Smoky glossy obsidian-slate outer globe framing the iris cleanly (matches video!)
    vec3 globeCol = mix(vec3(0.055, 0.065, 0.105), vec3(0.14, 0.15, 0.19), smoothstep(irisOuter, 1.02, r));
    vec3 col = mix(irisCol * breathGlow, globeCol, smoothstep(irisOuter - 0.025, irisOuter + 0.045, r));

    // Clearly defined DARK deep obsidian-navy circular pupil (NEVER blown out white!)
    float pupilMask = smoothstep(uPupilRadius + 0.025, uPupilRadius - 0.018, r);
    vec3 pupilDeep = vec3(0.018, 0.032, 0.075);
    float innerRim = exp(-pow((r - uPupilRadius) / 0.026, 2.0));
    // Soft deep sky glow faintly visible inside pupil depth
    vec3 pupilDepth = mix(pupilDeep, vec3(0.10, 0.24, 0.44), exp(-r * 6.5) * 0.42);
    col = mix(col, pupilDepth, pupilMask);
    col += iceWhite * innerRim * (0.48 + uIntensity * 0.3);

    // Realistic crisp wet eye catch-lights (key window reflection + soft lower bounce)
    float catchMain = smoothstep(0.075, 0.018, length(pp - vec2(0.11, 0.12)));
    float catchSub = smoothstep(0.048, 0.012, length(pp - vec2(-0.14, -0.10)));
    float catchRim = smoothstep(0.055, 0.015, length(pp - vec2(0.32, 0.28))) * 0.55;
    col += iceWhite * (catchMain * 1.15 + catchSub * 0.62 + catchRim);

    // Soft bevel transition into dark globe sphere
    float edgeMask = smoothstep(1.03, 0.88, r);

    // Destruction fracture lines & bright overload flash (only during shatter)
    float crackWave = abs(sin(angle * 7.0 + r * 14.0 + uTime * 16.0));
    float crackMask = smoothstep(0.14, 0.0, crackWave) * smoothstep(0.12, 0.65, uCollapse);
    col += iceWhite * crackMask * 2.2;
    col = mix(col, iceWhite * 1.4, clamp(uHitFlash * 0.82 + smoothstep(0.0, 0.2, uCollapse) * 0.5 * (1.0 - smoothstep(0.2, 0.55, uCollapse)), 0.0, 1.0));

    float alpha = (1.0 - smoothstep(0.65, 1.0, uCollapse)) * edgeMask;
    gl_FragColor = vec4(col * (0.98 + uIntensity * 0.22), alpha);
  }
`;

const CORNEA_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalNormal;

  void main() {
    vLocalNormal = normalize(normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CORNEA_FRAG = /* glsl */ `
  uniform float uIntensity;
  uniform float uHitFlash;
  uniform float uAlpha;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.55);

    // Dual lighting matching reference video: cool icy-blue rim left + warm champagne-gold highlight right!
    vec3 Lcool = normalize(vec3(-0.72, 0.45, 0.48));
    vec3 Lwarm = normalize(vec3(0.75, 0.28, 0.52));
    float coolRim = pow(max(0.0, dot(N, Lcool)), 2.2) * fresnel;
    float warmSpec = pow(max(0.0, dot(N, normalize(Lwarm + V))), 68.0);
    float topSpec = pow(max(0.0, dot(N, normalize(vec3(0.15, 0.85, 0.5) + V))), 96.0);

    vec3 glintSpot = vec3(0.96, 0.99, 1.0) * smoothstep(0.962, 0.993, dot(normalize(vLocalNormal), normalize(vec3(0.28, 0.34, 0.90)))) * 0.72;

    vec3 col = vec3(0.55, 0.84, 1.0) * (fresnel * 0.62 + coolRim * 0.85)
             + vec3(0.94, 0.82, 0.64) * warmSpec * 0.95
             + vec3(0.95, 0.98, 1.0) * topSpec * 0.85
             + glintSpot
             + vec3(0.86, 0.96, 1.0) * uHitFlash * 0.65;

    float alpha = clamp((fresnel * 0.55 + warmSpec * 0.85 + topSpec * 0.75 + uHitFlash * 0.4) * uAlpha, 0.0, 0.88);
    gl_FragColor = vec4(col, alpha);
  }
`;

const WING_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WING_FRAG = /* glsl */ `
  uniform sampler2D uWingTex;
  uniform float uTime;
  uniform float uSeed;
  uniform float uIntensity;
  uniform float uHitFlash;
  uniform float uAlpha;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 tex = texture2D(uWingTex, vUv);
    if (tex.a < 0.04) discard;

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 1.9);

    float shimmer = 0.86 + 0.14 * sin(vUv.y * 12.0 - uTime * 2.2 + uSeed);
    vec3 iceBlue = vec3(0.54, 0.78, 0.98);
    vec3 frostWhite = vec3(0.94, 0.97, 1.0);
    vec3 col = mix(iceBlue, frostWhite, clamp(vUv.y * 0.68 + fresnel * 0.65 + tex.r * 0.3, 0.0, 1.0)) * shimmer;
    col += frostWhite * uHitFlash * 0.95;

    float alpha = clamp(tex.a * (0.62 + fresnel * 0.34 + uIntensity * 0.16) * uAlpha, 0.0, 0.92);
    gl_FragColor = vec4(col * (0.95 + uIntensity * 0.2), alpha);
  }
`;

const WATER_ENERGY_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_ENERGY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uIntensity;
  uniform float uAlpha;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 N = normalize(vWorldNormal);
    float fresnel = pow(1.0 - abs(dot(N, V)), 1.75);

    // Periodic crystalline water/plasma ripples racing seamlessly around the torus ring
    float w1 = sin(vUv.x * 37.6991 - uTime * (2.6 + uIntensity * 1.4) + uSeed) * 0.5 + 0.5;
    float w2 = sin(vUv.x * 75.3982 + uTime * 1.9 + vUv.y * 6.28318) * 0.5 + 0.5;
    float crest = pow(w1 * 0.62 + w2 * 0.38, 1.8);
    float sparkle = pow(max(0.0, sin(vUv.x * 113.097 - uTime * 4.4 + vUv.y * 12.5663)), 7.0);

    vec3 deepAzure = vec3(0.09, 0.29, 0.66);
    vec3 crystallineBlue = vec3(0.32, 0.64, 0.96);
    vec3 icyWhite = vec3(0.92, 0.97, 1.0);

    vec3 col = mix(deepAzure, crystallineBlue, 0.28 + crest * 0.72);
    col += icyWhite * (sparkle * 0.95 + fresnel * 0.58 + crest * 0.16);

    float alpha = clamp((0.36 + crest * 0.36 + fresnel * 0.32 + sparkle * 0.3) * uAlpha, 0.0, 0.94);
    gl_FragColor = vec4(col * (0.96 + uIntensity * 0.26), alpha);
  }
`;

// ---------------------------------------------------------------------------
// Per-Crystal Runtime Instance
// ---------------------------------------------------------------------------

interface ShatterPiece {
  mesh: THREE.Object3D;
  originPos: THREE.Vector3;
  originRot: THREE.Euler;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
}

interface VoidEyeCrystalInstance {
  spec: EndPillarSpec;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  eyePivot: THREE.Group;
  eyeIrisMat: THREE.ShaderMaterial;
  corneaMat: THREE.ShaderMaterial;
  wingMat: THREE.ShaderMaterial;
  bandMat: THREE.ShaderMaterial;
  upperShutter: THREE.Mesh;
  lowerShutter: THREE.Mesh;
  filigreeEq: THREE.Group; // Wide horizontal champagne-silver filigree ring
  filigreeDiag: THREE.Group; // Tilted diagonal filigree band framing globe
  energyRingA: THREE.Group; // Undulating horizontal blue crystalline energy ring
  energyRingB: THREE.Group; // Undulating steep diagonal blue energy ring
  wingGroup: THREE.Group;
  haloSprite: THREE.Sprite;
  pulseRing: THREE.Mesh;
  pulseRingMat: THREE.MeshBasicMaterial;
  shockSphere: THREE.Mesh;
  shockSphereMat: THREE.MeshBasicMaterial;
  orbitShards: THREE.Group;
  particles: THREE.Points;
  particleBase: Float32Array;
  arcLines: THREE.Line[];
  arcMat: THREE.LineBasicMaterial;
  arcTimer: number;
  streamBeam: THREE.Mesh;
  basePos: THREE.Vector3;
  hp: number;
  state: 'alive' | 'shattering' | 'destroyed';
  hitFlash: number;
  shatterTime: number;
  shatterPieces: ShatterPiece[];
  pulseAge: number;
  pulseInterval: number;
  blinkTimer: number;
  blinkProgress: number;
  blinkFlinch: number;
  gazeYaw: number;
  gazePitch: number;
  seed: number;
  disposables: Array<{ dispose: () => void }>;
}

export class VoidEyeCrystalSystem {
  private readonly scene: THREE.Scene;
  private readonly textures: CrystalTextureBundle;
  private readonly highDetail: boolean;
  private readonly particleCount: number;
  private readonly shardCount: number;
  private readonly arcCount: number;

  private readonly sharedDisposables: Array<{ dispose: () => void }> = [];
  private readonly wingLargeGeo: THREE.BufferGeometry;
  private readonly wingSmallGeo: THREE.BufferGeometry;
  private readonly orbitShardGeo: THREE.BufferGeometry;
  private readonly irisGeo: THREE.SphereGeometry;
  private readonly eyeHousingGeo: THREE.SphereGeometry;
  private readonly corneaGeo: THREE.SphereGeometry;
  private readonly eyeBezelGeo: THREE.TorusGeometry;
  private readonly rearMedallionGeo: THREE.TorusGeometry;
  private readonly shutterGeo: THREE.BufferGeometry;
  private readonly filigreeEqGeo: THREE.TorusGeometry;
  private readonly filigreeEqBeadGeo: THREE.SphereGeometry;
  private readonly filigreeDiagGeo: THREE.TorusGeometry;
  private readonly energyRingAGeo: THREE.BufferGeometry;
  private readonly energyRingBGeo: THREE.BufferGeometry;
  private readonly pulseRingGeo: THREE.TorusGeometry;
  private readonly shockSphereGeo: THREE.SphereGeometry;
  private readonly streamGeo: THREE.CylinderGeometry;

  private readonly metalFiligreeMat: THREE.MeshStandardMaterial;
  private readonly eyeHousingMat: THREE.MeshStandardMaterial;
  private readonly shutterMat: THREE.MeshStandardMaterial;
  private readonly beadMat: THREE.MeshStandardMaterial;
  private readonly orbitShardMat: THREE.MeshStandardMaterial;
  private readonly particleMat: THREE.PointsMaterial;
  private readonly streamMat: THREE.MeshBasicMaterial;

  public readonly crystals: VoidEyeCrystalInstance[] = [];

  private readonly _vA = new THREE.Vector3();
  private readonly _vB = new THREE.Vector3();
  private readonly _vMid = new THREE.Vector3();
  private readonly _vDir = new THREE.Vector3();
  private readonly _up = new THREE.Vector3(0, 1, 0);
  private readonly _quat = new THREE.Quaternion();
  private readonly _closest = new THREE.Vector3();
  private readonly _top = new THREE.Vector3();
  private readonly _bot = new THREE.Vector3();

  private time = 0;

  constructor(
    scene: THREE.Scene,
    pillars: EndPillarSpec[],
    destroyedSet: Set<number>,
    alreadyDefeated: boolean,
    quality: VoidCrystalQuality = 'high',
    maxHp = 2
  ) {
    this.scene = scene;
    this.highDetail = quality === 'high';
    this.particleCount = quality === 'high' ? 30 : quality === 'medium' ? 20 : 12;
    this.shardCount = quality === 'high' ? 6 : quality === 'medium' ? 4 : 3;
    this.arcCount = quality === 'high' ? 3 : quality === 'medium' ? 2 : 1;

    this.textures = createCrystalTextures(this.highDetail);
    const track = <T extends { dispose: () => void }>(d: T): T => {
      this.sharedDisposables.push(d);
      return d;
    };

    // Priority #1 — Central smoky-obsidian eye globe (clear radial layering: 1.56 < 1.59 < 1.71 < 1.76)
    this.eyeHousingGeo = track(new THREE.SphereGeometry(1.56, this.highDetail ? 32 : 20, this.highDetail ? 24 : 16));
    this.irisGeo = track(new THREE.SphereGeometry(1.59, this.highDetail ? 36 : 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.39));
    this.corneaGeo = track(new THREE.SphereGeometry(1.71, this.highDetail ? 30 : 20, this.highDetail ? 22 : 16));
    this.eyeBezelGeo = track(new THREE.TorusGeometry(1.66, 0.085, 8, this.highDetail ? 40 : 28));
    this.rearMedallionGeo = track(new THREE.TorusGeometry(0.95, 0.09, 8, 24));
    this.shutterGeo = track(createShutterArcGeo(1.76));

    // Priority #2 — Layered translucent icy-white feathered crystal wing-fins
    this.wingLargeGeo = track(createCrystalWingGeo(1.55, 3.65, 0.62));
    this.wingSmallGeo = track(createCrystalWingGeo(1.12, 2.55, 0.44));
    this.orbitShardGeo = track(createFacetedShardGeo(0.24, 0.72));

    // Priority #3 — Two ornate champagne-silver filigree bands + two wavy blue energy rings
    this.filigreeEqGeo = track(new THREE.TorusGeometry(2.64, 0.17, 10, this.highDetail ? 56 : 36));
    this.filigreeEqBeadGeo = track(new THREE.SphereGeometry(0.08, 8, 6));
    this.filigreeDiagGeo = track(new THREE.TorusGeometry(1.96, 0.115, 8, this.highDetail ? 48 : 32));
    this.energyRingAGeo = track(createWavyWaterRingGeo(3.38, 0.19, this.highDetail ? 12 : 8, this.highDetail ? 76 : 48));
    this.energyRingBGeo = track(createWavyWaterRingGeo(3.06, 0.17, this.highDetail ? 12 : 8, this.highDetail ? 72 : 46));

    // Priority #4–5 — Pulse waves & boss channeling beam
    this.pulseRingGeo = track(new THREE.TorusGeometry(1.0, 0.06, 6, 36));
    this.shockSphereGeo = track(new THREE.SphereGeometry(1.0, 18, 14));
    this.streamGeo = track(new THREE.CylinderGeometry(0.16, 0.30, 1, 6, 1, true));

    // Shared PBR Materials matching reference video lighting & surface finish
    this.metalFiligreeMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.filigreeColor,
        normalMap: this.textures.filigreeNormal,
        normalScale: new THREE.Vector2(1.6, 1.6),
        roughnessMap: this.textures.filigreeRoughness,
        roughness: 0.32,
        metalness: 0.92,
        emissive: new THREE.Color(0x2a241b),
        emissiveIntensity: 0.24,
      })
    );

    this.beadMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf4eee2,
        roughness: 0.14,
        metalness: 0.95,
        emissive: new THREE.Color(0xbce0ff),
        emissiveIntensity: 0.35,
      })
    );

    // Smoky glossy obsidian-bronze eye globe matching reference video
    this.eyeHousingMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x151923,
        roughness: 0.18,
        metalness: 0.72,
        emissive: new THREE.Color(0x0b162a),
        emissiveIntensity: 0.36,
      })
    );

    this.shutterMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x121928,
        roughness: 0.24,
        metalness: 0.85,
        emissive: new THREE.Color(0x3a6a9c),
        emissiveIntensity: 0.24,
        side: THREE.DoubleSide,
      })
    );

    this.orbitShardMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xbfe2ff,
        emissive: new THREE.Color(0x60a5fa),
        emissiveIntensity: 0.72,
        roughness: 0.12,
        metalness: 0.35,
        flatShading: true,
      })
    );

    this.particleMat = track(
      new THREE.PointsMaterial({
        size: this.highDetail ? 0.48 : 0.42,
        map: this.textures.softGlow,
        color: 0xd8eeff,
        transparent: true,
        opacity: 0.84,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );

    this.streamMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    for (const spec of pillars) {
      const alive = !alreadyDefeated && !destroyedSet.has(spec.index);
      const inst = this.createCrystalInstance(spec, alive, maxHp);
      this.crystals.push(inst);
    }
  }

  private createCrystalInstance(
    spec: EndPillarSpec,
    alive: boolean,
    maxHp: number
  ): VoidEyeCrystalInstance {
    const disposables: Array<{ dispose: () => void }> = [];
    const trackLocal = <T extends { dispose: () => void }>(d: T): T => {
      disposables.push(d);
      return d;
    };

    const seed = spec.index * 13.37 + 1.7;
    // Exact original pillar crown elevation preserved
    const basePos = new THREE.Vector3(spec.x + 0.5, spec.topY + 6.8, spec.z + 0.5);
    const root = new THREE.Group();
    root.position.copy(basePos);
    root.visible = alive;

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const eyeIrisMat = trackLocal(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: seed },
          uPupilRadius: { value: 0.24 },
          uIntensity: { value: 0.2 },
          uHitFlash: { value: 0 },
          uCollapse: { value: 0 },
        },
        vertexShader: IRIS_VERT,
        fragmentShader: IRIS_FRAG,
        transparent: true,
        depthWrite: true,
        side: THREE.FrontSide,
      })
    );

    const corneaMat = trackLocal(
      new THREE.ShaderMaterial({
        uniforms: {
          uIntensity: { value: 0.2 },
          uHitFlash: { value: 0 },
          uAlpha: { value: 1.0 },
        },
        vertexShader: CORNEA_VERT,
        fragmentShader: CORNEA_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
      })
    );

    const wingMat = trackLocal(
      new THREE.ShaderMaterial({
        uniforms: {
          uWingTex: { value: this.textures.wingAlpha },
          uTime: { value: 0 },
          uSeed: { value: seed },
          uIntensity: { value: 0.2 },
          uHitFlash: { value: 0 },
          uAlpha: { value: 1.0 },
        },
        vertexShader: WING_VERT,
        fragmentShader: WING_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    const bandMat = trackLocal(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: seed },
          uIntensity: { value: 0.2 },
          uAlpha: { value: 1.0 },
        },
        vertexShader: WATER_ENERGY_VERT,
        fragmentShader: WATER_ENERGY_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );

    // ------------------------------------------------------------------
    // LAYER 1: CENTRAL SMOKY-OBSIDIAN EYE GLOBE (faces +Z, tracks player)
    // ------------------------------------------------------------------
    const eyePivot = new THREE.Group();
    bodyGroup.add(eyePivot);

    const eyeHousing = new THREE.Mesh(this.eyeHousingGeo, this.eyeHousingMat);
    eyePivot.add(eyeHousing);

    const rearMedallion = new THREE.Mesh(this.rearMedallionGeo, this.metalFiligreeMat);
    rearMedallion.position.z = -1.36;
    eyePivot.add(rearMedallion);

    // Un-twisted icy-blue radial fibrous iris cap (1.59 > 1.56 housing)
    const irisMesh = new THREE.Mesh(this.irisGeo, eyeIrisMat);
    irisMesh.rotation.x = Math.PI * 0.5;
    irisMesh.renderOrder = 3;
    eyePivot.add(irisMesh);

    // Glossy dual-lit curved glass cornea dome (cool left + warm champagne right)
    const corneaDome = new THREE.Mesh(this.corneaGeo, corneaMat);
    corneaDome.renderOrder = 6;
    eyePivot.add(corneaDome);

    // Delicate metallic bezel ring framing the iris seam
    const eyeBezel = new THREE.Mesh(this.eyeBezelGeo, this.metalFiligreeMat);
    eyePivot.add(eyeBezel);

    // Wide-open resting supernatural eyelids/shutters
    const upperShutter = new THREE.Mesh(this.shutterGeo, this.shutterMat);
    upperShutter.rotation.x = -0.78;
    eyePivot.add(upperShutter);

    const lowerShutter = new THREE.Mesh(this.shutterGeo, this.shutterMat);
    lowerShutter.rotation.x = Math.PI - 0.78;
    eyePivot.add(lowerShutter);

    const shatterPieces: ShatterPiece[] = [];
    const registerPiece = (mesh: THREE.Object3D) => {
      shatterPieces.push({
        mesh,
        originPos: mesh.position.clone(),
        originRot: mesh.rotation.clone(),
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
      });
    };

    // ------------------------------------------------------------------
    // LAYER 2: SIX TRANSLUCENT ICY-WHITE FEATHERED CRYSTAL WING-FINS
    // (fanning symmetrically behind & around the eye globe — never obscuring iris!)
    // ------------------------------------------------------------------
    const wingGroup = new THREE.Group();
    const wingDefs: Array<{
      geo: THREE.BufferGeometry;
      pos: [number, number, number];
      rot: [number, number, number];
    }> = [
      // Upper left & right primary arched crystalline wings
      { geo: this.wingLargeGeo, pos: [-1.15, 0.75, -0.68], rot: [0.16, 0.24, 0.58] },
      { geo: this.wingLargeGeo, pos: [1.15, 0.75, -0.68], rot: [0.16, -0.24, -0.58] },
      // Central crown pair flaring upward & slightly outward
      { geo: this.wingSmallGeo, pos: [-0.45, 1.35, -0.92], rot: [0.12, 0.14, 0.24] },
      { geo: this.wingSmallGeo, pos: [0.45, 1.35, -0.92], rot: [0.12, -0.14, -0.24] },
      // Lower sweeping side wings completing the celestial frame
      { geo: this.wingSmallGeo, pos: [-1.05, -0.55, -0.78], rot: [-0.14, 0.28, 2.28] },
      { geo: this.wingSmallGeo, pos: [1.05, -0.55, -0.78], rot: [-0.14, -0.28, -2.28] },
    ];
    for (const def of wingDefs) {
      const wMesh = new THREE.Mesh(def.geo, wingMat);
      wMesh.position.set(def.pos[0], def.pos[1], def.pos[2]);
      wMesh.rotation.set(def.rot[0], def.rot[1], def.rot[2]);
      wMesh.renderOrder = 2;
      wingGroup.add(wMesh);
      registerPiece(wMesh);
    }
    bodyGroup.add(wingGroup);

    // ------------------------------------------------------------------
    // LAYER 3: TWO ORNATE CHAMPAGNE-SILVER FILIGREE METALLIC RINGS
    // ------------------------------------------------------------------
    // Ring A: Wide horizontal equatorial engraved band with glistening beads
    const filigreeEq = new THREE.Group();
    const eqMesh = new THREE.Mesh(this.filigreeEqGeo, this.metalFiligreeMat);
    eqMesh.scale.set(1, 1, 1.55); // taller carved ribbon face matching video
    filigreeEq.add(eqMesh);
    const beadCount = this.highDetail ? 16 : 10;
    for (let i = 0; i < beadCount; i++) {
      const a = (i / beadCount) * Math.PI * 2;
      const bead = new THREE.Mesh(this.filigreeEqBeadGeo, this.beadMat);
      bead.position.set(Math.cos(a) * 2.82, Math.sin(a) * 2.82, 0);
      filigreeEq.add(bead);
    }
    filigreeEq.rotation.set(Math.PI * 0.5 + 0.14, 0.08, 0);
    root.add(filigreeEq);
    registerPiece(filigreeEq);

    // Ring B: Graceful tilted diagonal filigree band framing side of globe (clear of pupil!)
    const filigreeDiag = new THREE.Group();
    const diagMesh = new THREE.Mesh(this.filigreeDiagGeo, this.metalFiligreeMat);
    diagMesh.scale.set(1, 1, 1.35);
    filigreeDiag.add(diagMesh);
    filigreeDiag.rotation.set(0.32, 0.58, -0.68);
    root.add(filigreeDiag);
    registerPiece(filigreeDiag);

    // ------------------------------------------------------------------
    // LAYER 4: TWO SWIRLING WAVY ICY-BLUE COSMIC ENERGY / WATER RINGS
    // ------------------------------------------------------------------
    const energyRingA = new THREE.Group();
    const eAMesh = new THREE.Mesh(this.energyRingAGeo, bandMat);
    eAMesh.renderOrder = 5;
    energyRingA.add(eAMesh);
    energyRingA.rotation.set(Math.PI * 0.5 + 0.12, -0.1, 0);
    root.add(energyRingA);
    registerPiece(energyRingA);

    const energyRingB = new THREE.Group();
    const eBMesh = new THREE.Mesh(this.energyRingBGeo, bandMat);
    eBMesh.renderOrder = 5;
    energyRingB.add(eBMesh);
    energyRingB.rotation.set(0.36, 1.18, 0.42);
    root.add(energyRingB);
    registerPiece(energyRingB);

    // ------------------------------------------------------------------
    // LAYER 5: ORBITING SHARDS, LIGHTNING ARCS, SPARKLES & BACKLIGHT HALO
    // ------------------------------------------------------------------
    const orbitShards = new THREE.Group();
    for (let i = 0; i < this.shardCount; i++) {
      const a = (i / this.shardCount) * Math.PI * 2;
      const dist = 2.85 + (i % 3) * 0.78;
      const shard = new THREE.Mesh(this.orbitShardGeo, this.orbitShardMat);
      shard.position.set(
        Math.cos(a) * dist,
        (i % 2 === 0 ? 1 : -1) * (1.1 + (i % 3) * 0.45),
        Math.sin(a) * dist
      );
      shard.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      orbitShards.add(shard);
      registerPiece(shard);
    }
    root.add(orbitShards);

    const pPos = new Float32Array(this.particleCount * 3);
    const pBase = new Float32Array(this.particleCount * 3);
    for (let i = 0; i < this.particleCount; i++) {
      const a = hash2D(i * 3.1, seed) * Math.PI * 2;
      const r = 2.5 + hash2D(seed, i * 5.7) * 2.4;
      const y = (hash2D(i * 7.9, seed * 1.3) - 0.5) * 5.4;
      pBase[i * 3] = a;
      pBase[i * 3 + 1] = r;
      pBase[i * 3 + 2] = y;
      pPos[i * 3] = Math.cos(a) * r;
      pPos[i * 3 + 1] = y;
      pPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const pGeo = trackLocal(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const particles = new THREE.Points(pGeo, this.particleMat);
    particles.renderOrder = 2;
    root.add(particles);

    const arcMat = trackLocal(
      new THREE.LineBasicMaterial({
        color: 0xbfe4ff,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const arcLines: THREE.Line[] = [];
    const segs = 7;
    for (let i = 0; i < this.arcCount; i++) {
      const aGeo = trackLocal(new THREE.BufferGeometry());
      aGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(segs * 3), 3));
      const line = new THREE.Line(aGeo, arcMat);
      line.visible = false;
      root.add(line);
      arcLines.push(line);
    }

    // Soft pale-blue celestial halo blooming subtly behind-left of the globe (matching video)
    const haloMat = trackLocal(
      new THREE.SpriteMaterial({
        map: this.textures.softGlow,
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.position.set(-1.1, 0.35, -1.6);
    haloSprite.scale.set(8.8, 8.8, 1);
    haloSprite.renderOrder = 0;
    root.add(haloSprite);

    const pulseRingMat = trackLocal(
      new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const pulseRing = new THREE.Mesh(this.pulseRingGeo, pulseRingMat);
    pulseRing.rotation.x = Math.PI * 0.5;
    pulseRing.visible = false;
    root.add(pulseRing);

    const shockSphereMat = trackLocal(
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const shockSphere = new THREE.Mesh(this.shockSphereGeo, shockSphereMat);
    shockSphere.visible = false;
    root.add(shockSphere);

    const streamBeam = new THREE.Mesh(this.streamGeo, this.streamMat);
    streamBeam.visible = alive;
    this.scene.add(streamBeam);

    this.scene.add(root);

    return {
      spec,
      root,
      bodyGroup,
      eyePivot,
      eyeIrisMat,
      corneaMat,
      wingMat,
      bandMat,
      upperShutter,
      lowerShutter,
      filigreeEq,
      filigreeDiag,
      energyRingA,
      energyRingB,
      wingGroup,
      haloSprite,
      pulseRing,
      pulseRingMat,
      shockSphere,
      shockSphereMat,
      orbitShards,
      particles,
      particleBase: pBase,
      arcLines,
      arcMat,
      arcTimer: 0.25 + (spec.index % 4) * 0.35,
      streamBeam,
      basePos,
      hp: alive ? maxHp : 0,
      state: alive ? 'alive' : 'destroyed',
      hitFlash: 0,
      shatterTime: 0,
      shatterPieces,
      pulseAge: (spec.index * 0.9) % 5.0,
      pulseInterval: 5.2 + (spec.index % 3) * 0.85,
      blinkTimer: 4.2 + (spec.index % 4) * 1.3,
      blinkProgress: 0,
      blinkFlinch: 0,
      gazeYaw: Math.atan2(-basePos.x, -basePos.z),
      gazePitch: 0,
      seed,
      disposables,
    };
  }

  public getActiveCount(): number {
    let n = 0;
    for (let i = 0; i < this.crystals.length; i++) {
      if (this.crystals[i].state === 'alive') n++;
    }
    return n;
  }

  public getDestroyedIndices(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.crystals.length; i++) {
      if (this.crystals[i].state !== 'alive') out.push(this.crystals[i].spec.index);
    }
    return out;
  }

  public triggerHitFeedback(index: number) {
    const c = this.crystals.find((x) => x.spec.index === index);
    if (!c || c.state !== 'alive') return;
    c.hitFlash = 0.34;
    c.blinkFlinch = 1.0;
    c.pulseAge = 0;
  }

  public markDestroyed(index: number, silent = false): VoidEyeCrystalInstance | null {
    const c = this.crystals.find((x) => x.spec.index === index);
    if (!c || c.state !== 'alive') return null;

    c.hp = 0;
    c.streamBeam.visible = false;

    if (silent) {
      c.state = 'destroyed';
      c.root.visible = false;
      return c;
    }

    c.state = 'shattering';
    c.shatterTime = 0;
    c.hitFlash = 1.0;
    c.blinkProgress = 0;
    c.blinkFlinch = 0;
    for (const l of c.arcLines) l.visible = false;

    for (let i = 0; i < c.shatterPieces.length; i++) {
      const p = c.shatterPieces[i];
      const angle = (i / c.shatterPieces.length) * Math.PI * 2 + c.seed;
      const up = 1.4 + hash2D(i, c.seed) * 4.2;
      const speed = 4.8 + hash2D(c.seed, i * 2.1) * 7.2;
      p.vel.set(Math.cos(angle) * speed, up, Math.sin(angle) * speed);
      p.angVel.set(
        (hash2D(i * 4.1, 1.3) - 0.5) * 6.0,
        (hash2D(2.7, i * 3.3) - 0.5) * 6.0,
        (hash2D(i * 1.9, 5.1) - 0.5) * 6.0
      );
    }

    c.shockSphere.visible = true;
    c.shockSphere.scale.setScalar(1.2);
    c.pulseRing.visible = true;
    c.pulseRing.scale.setScalar(1.5);
    return c;
  }

  public hideAllImmediate() {
    for (const c of this.crystals) {
      c.state = 'destroyed';
      c.hp = 0;
      c.root.visible = false;
      c.streamBeam.visible = false;
    }
  }

  public findClosestHitByRay(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxRange: number
  ): VoidEyeCrystalInstance | null {
    let best: VoidEyeCrystalInstance | null = null;
    let bestDist = maxRange;
    const hitRadius = 2.65;

    for (const c of this.crystals) {
      if (c.state !== 'alive') continue;
      for (const yOff of [0, -2.5, 2.5]) {
        this._vA.set(c.root.position.x, c.root.position.y + yOff, c.root.position.z).sub(origin);
        const proj = this._vA.dot(dir);
        if (proj < 0 || proj > bestDist) continue;
        this._closest.copy(origin).addScaledVector(dir, proj);
        this._vB.set(c.root.position.x, c.root.position.y + yOff, c.root.position.z);
        if (this._closest.distanceTo(this._vB) <= (yOff === 0 ? hitRadius : 1.75)) {
          best = c;
          bestDist = proj;
        }
      }
    }
    return best;
  }

  public findHitByPoint(point: THREE.Vector3, radius = 2.5): VoidEyeCrystalInstance | null {
    for (const c of this.crystals) {
      if (c.state !== 'alive') continue;
      this._bot.set(c.root.position.x, c.root.position.y - 3.6, c.root.position.z);
      this._top.set(c.root.position.x, c.root.position.y + 3.6, c.root.position.z);
      this._vA.subVectors(this._top, this._bot);
      const lenSq = this._vA.lengthSq();
      const t = lenSq > 0 ? THREE.MathUtils.clamp(this._vB.subVectors(point, this._bot).dot(this._vA) / lenSq, 0, 1) : 0.5;
      this._closest.copy(this._bot).addScaledVector(this._vA, t);
      if (this._closest.distanceTo(point) <= radius + 0.85) {
        return c;
      }
    }
    return null;
  }

  private regenerateLightningArc(line: THREE.Line, c: VoidEyeCrystalInstance, idx: number) {
    const posAttr = line.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const count = posAttr.count;

    const startAng = this.time * 1.6 + idx * 2.09 + c.seed;
    const sx = Math.cos(startAng) * 2.64;
    const sy = Math.sin(startAng) * 0.45;
    const sz = Math.sin(startAng) * 2.64;

    const endAng = startAng + 0.55 + (Math.random() - 0.5) * 0.6;
    const ex = Math.cos(endAng) * 3.32;
    const ey = Math.sin(endAng) * 1.25;
    const ez = Math.sin(endAng) * 3.32;

    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const jag = i === 0 || i === count - 1 ? 0 : 0.36;
      arr[i * 3] = THREE.MathUtils.lerp(sx, ex, t) + (Math.random() - 0.5) * jag;
      arr[i * 3 + 1] = THREE.MathUtils.lerp(sy, ey, t) + (Math.random() - 0.5) * jag;
      arr[i * 3 + 2] = THREE.MathUtils.lerp(sz, ez, t) + (Math.random() - 0.5) * jag;
    }
    posAttr.needsUpdate = true;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    bossCoreWorld: THREE.Vector3,
    bossActive: boolean,
    combatIntensity: number
  ) {
    this.time += dt;
    const activeCount = this.getActiveCount();
    const energyRatio = this.crystals.length > 0 ? activeCount / this.crystals.length : 0;

    for (let i = 0; i < this.crystals.length; i++) {
      const c = this.crystals[i];
      if (c.state === 'destroyed') continue;

      if (c.state === 'shattering') {
        this.updateShatter(c, dt);
        continue;
      }

      c.hitFlash = Math.max(0, c.hitFlash - dt * 2.4);
      c.blinkFlinch = Math.max(0, c.blinkFlinch - dt * 3.8);

      const shake = c.hitFlash > 0 ? Math.sin(this.time * 68) * 0.16 * c.hitFlash : 0;
      c.root.position.set(
        c.basePos.x + shake,
        c.basePos.y + Math.sin(this.time * 1.25 + c.seed) * 0.36,
        c.basePos.z + shake * 0.6
      );

      // Smooth player-tracking gaze (keeps the celestial iris squarely facing the viewer!)
      const dx = playerPos.x - c.root.position.x;
      const dy = playerPos.y + 1.2 - c.root.position.y;
      const dz = playerPos.z - c.root.position.z;
      const horiz = Math.max(0.1, Math.hypot(dx, dz));
      const targetYaw = Math.atan2(dx, dz);
      const targetPitch = THREE.MathUtils.clamp(-Math.atan2(dy, horiz), -0.58, 0.56);

      let yawDiff = targetYaw - c.gazeYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      const damp = 1 - Math.exp(-dt * (2.6 + combatIntensity * 1.6));
      c.gazeYaw += yawDiff * damp;
      c.gazePitch = THREE.MathUtils.lerp(c.gazePitch, targetPitch, damp);
      c.eyePivot.rotation.set(c.gazePitch, c.gazeYaw, 0, 'YXZ');

      // Keep feathered wings framed serenely behind the eye facing the viewer
      c.wingGroup.rotation.y = c.gazeYaw;
      c.wingGroup.scale.setScalar(1.0 + Math.sin(this.time * 1.35 + c.seed) * 0.035);

      // Natural slow blink cadence (eye stays wide open & unmistakable at rest!)
      c.blinkTimer -= dt;
      if (c.blinkTimer <= 0 && c.blinkProgress <= 0) {
        c.blinkProgress = 1.0;
        c.blinkTimer = 6.2 + hash2D(c.seed, this.time) * 4.5 - combatIntensity * 1.2;
      }
      let shutFactor = c.blinkFlinch * 0.68;
      if (c.blinkProgress > 0) {
        c.blinkProgress = Math.max(0, c.blinkProgress - dt * 2.8);
        shutFactor = Math.max(shutFactor, Math.sin(c.blinkProgress * Math.PI) * 0.9);
      }
      const shutterAngle = THREE.MathUtils.lerp(-0.78, 0.42, shutFactor);
      c.upperShutter.rotation.x = shutterAngle;
      c.lowerShutter.rotation.x = Math.PI + shutterAngle;

      // Subtle periodic cosmic pulse wave
      c.pulseAge += dt;
      const effectiveInterval = c.pulseInterval / (1 + combatIntensity * 0.3);
      let waveSpike = 0;
      if (c.pulseAge >= effectiveInterval) c.pulseAge = 0;
      if (c.pulseAge < 1.35) {
        const pt = c.pulseAge / 1.35;
        const ease = 1 - Math.pow(1 - pt, 2.2);
        c.pulseRing.visible = true;
        c.pulseRing.scale.setScalar(1.9 + ease * 4.4);
        c.pulseRingMat.opacity = (1 - pt) * (0.42 + combatIntensity * 0.18);
        waveSpike = Math.exp(-pt * 7.5);
      } else {
        c.pulseRing.visible = false;
      }

      // Subtle living pupil breathing (strictly un-twisted iris shader!)
      const pupilBreath = Math.sin(this.time * (1.5 + combatIntensity * 1.1) + c.seed) * 0.024;
      const pupilRadius = 0.24 - combatIntensity * 0.025 + pupilBreath + waveSpike * 0.04;
      c.eyeIrisMat.uniforms.uTime.value = this.time;
      c.eyeIrisMat.uniforms.uPupilRadius.value = pupilRadius;
      c.eyeIrisMat.uniforms.uIntensity.value = combatIntensity + waveSpike * 0.4;
      c.eyeIrisMat.uniforms.uHitFlash.value = c.hitFlash;
      c.eyeIrisMat.uniforms.uCollapse.value = 0;

      c.corneaMat.uniforms.uIntensity.value = combatIntensity + waveSpike * 0.35;
      c.corneaMat.uniforms.uHitFlash.value = c.hitFlash;
      c.corneaMat.uniforms.uAlpha.value = 1.0;

      c.wingMat.uniforms.uTime.value = this.time;
      c.wingMat.uniforms.uIntensity.value = combatIntensity + waveSpike * 0.35;
      c.wingMat.uniforms.uHitFlash.value = c.hitFlash;
      c.wingMat.uniforms.uAlpha.value = 1.0;

      c.bandMat.uniforms.uTime.value = this.time;
      c.bandMat.uniforms.uIntensity.value = combatIntensity + waveSpike * 0.4;
      c.bandMat.uniforms.uAlpha.value = 1.0;

      // Smooth independent counter-rotation of filigree bands & wavy icy-blue energy rings
      const spdMult = 1 + combatIntensity * 0.48;
      c.filigreeEq.rotation.z += dt * 0.28 * spdMult;
      c.filigreeEq.rotation.x = Math.PI * 0.5 + 0.14 + Math.sin(this.time * 0.45 + c.seed) * 0.06;

      // Diagonal filigree ring follows eye side frame cleanly without blocking pupil
      c.filigreeDiag.rotation.y = c.gazeYaw + 0.58 + Math.sin(this.time * 0.35 + c.seed) * 0.12;
      c.filigreeDiag.rotation.z = -0.68 + Math.cos(this.time * 0.42 + c.seed) * 0.08;

      c.energyRingA.rotation.z -= dt * 0.42 * spdMult;
      c.energyRingA.rotation.x = Math.PI * 0.5 + 0.12 + Math.cos(this.time * 0.5 + c.seed) * 0.08;
      c.energyRingB.rotation.z += dt * 0.34 * spdMult;
      c.energyRingB.rotation.y = Math.sin(this.time * 0.32 + c.seed) * 0.24 + 1.18;

      // Orbiting icy crystals & sparkling motes
      c.orbitShards.rotation.y += dt * (0.38 + combatIntensity * 0.22);
      for (let s = 0; s < c.orbitShards.children.length; s++) {
        const ch = c.orbitShards.children[s];
        ch.rotation.x += dt * 0.72;
        ch.rotation.y += dt * 0.52;
      }

      const pAttr = c.particles.geometry.attributes.position as THREE.BufferAttribute;
      const pArr = pAttr.array as Float32Array;
      for (let k = 0; k < this.particleCount; k++) {
        const a0 = c.particleBase[k * 3];
        const r = c.particleBase[k * 3 + 1];
        const y0 = c.particleBase[k * 3 + 2];
        const ang = a0 + this.time * (0.24 + (k % 3) * 0.09);
        pArr[k * 3] = Math.cos(ang) * r;
        pArr[k * 3 + 1] = y0 + Math.sin(this.time * 1.1 + a0 * 2.0) * 0.48;
        pArr[k * 3 + 2] = Math.sin(ang) * r;
      }
      pAttr.needsUpdate = true;

      c.arcTimer -= dt;
      if (c.arcTimer <= 0) {
        c.arcTimer = 0.1 + Math.random() * 0.16;
        for (let a = 0; a < c.arcLines.length; a++) {
          const show = Math.random() < 0.32 + combatIntensity * 0.26;
          c.arcLines[a].visible = show;
          if (show) this.regenerateLightningArc(c.arcLines[a], c, a);
        }
      }
      c.arcMat.opacity = 0.52 + Math.sin(this.time * 28 + c.seed) * 0.22;

      const haloScale = 8.6 + Math.sin(this.time * 1.8 + c.seed) * 0.65 + waveSpike * 2.0 + c.hitFlash * 2.6;
      c.haloSprite.scale.set(haloScale, haloScale, 1);
      (c.haloSprite.material as THREE.SpriteMaterial).opacity =
        0.3 + combatIntensity * 0.1 + waveSpike * 0.14 + c.hitFlash * 0.28;

      if (bossActive) {
        c.streamBeam.visible = true;
        this._vA.set(c.root.position.x, c.root.position.y - 1.9, c.root.position.z);
        this._vMid.lerpVectors(this._vA, bossCoreWorld, 0.5);
        const beamLen = this._vA.distanceTo(bossCoreWorld);
        c.streamBeam.position.copy(this._vMid);
        c.streamBeam.scale.set(0.66 + energyRatio * 0.44, beamLen, 0.66 + energyRatio * 0.44);
        this._vDir.subVectors(bossCoreWorld, this._vA).normalize();
        this._quat.setFromUnitVectors(this._up, this._vDir);
        c.streamBeam.quaternion.copy(this._quat);
      } else {
        c.streamBeam.visible = false;
      }
    }

    this.streamMat.opacity = 0.34 + Math.sin(this.time * 12) * 0.1 + energyRatio * 0.22;
  }

  private updateShatter(c: VoidEyeCrystalInstance, dt: number) {
    const DURATION = 1.8;
    c.shatterTime += dt;
    const t = Math.min(1, c.shatterTime / DURATION);

    c.eyeIrisMat.uniforms.uTime.value = this.time;
    c.eyeIrisMat.uniforms.uCollapse.value = Math.min(1, t * 1.35);
    c.eyeIrisMat.uniforms.uHitFlash.value = Math.max(0, 1 - t * 3.0);
    c.eyeIrisMat.uniforms.uPupilRadius.value = 0.24 + Math.sin(Math.min(1, t * 3.2) * Math.PI) * 0.32;

    const fade = 1 - THREE.MathUtils.smoothstep(t, 0.45, 1.0);
    c.corneaMat.uniforms.uAlpha.value = fade;
    c.corneaMat.uniforms.uHitFlash.value = Math.max(0, 1 - t * 2.5);
    c.wingMat.uniforms.uAlpha.value = fade;
    c.wingMat.uniforms.uHitFlash.value = Math.max(0, 1 - t * 3.2);
    c.bandMat.uniforms.uAlpha.value = fade;

    if (t < 0.55) {
      const vib = (1 - t) * 0.22;
      c.eyePivot.position.set(
        Math.sin(this.time * 95) * vib,
        Math.cos(this.time * 82) * vib,
        0
      );
      const scalePop = t < 0.16 ? 1 + t * 1.8 : Math.max(0.01, 1.29 * (1 - (t - 0.16) / 0.42));
      c.eyePivot.scale.setScalar(scalePop);
      c.upperShutter.rotation.x = -0.88;
      c.lowerShutter.rotation.x = Math.PI - 0.88;
    } else {
      c.eyePivot.visible = false;
    }

    if (t > 0.12) {
      for (let i = 0; i < c.shatterPieces.length; i++) {
        const p = c.shatterPieces[i];
        p.mesh.position.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(Math.max(0.2, 1 - dt * 1.35));
        p.vel.y -= dt * 3.8;
        p.mesh.rotation.x += p.angVel.x * dt;
        p.mesh.rotation.y += p.angVel.y * dt;
        p.mesh.rotation.z += p.angVel.z * dt;
        if (t > 0.62) {
          p.mesh.scale.setScalar(Math.max(0.001, 1 - (t - 0.62) / 0.38));
        }
      }
    }

    const sw = THREE.MathUtils.clamp((t - 0.1) / 0.72, 0, 1);
    const swEase = 1 - Math.pow(1 - sw, 2.8);
    c.pulseRing.visible = sw > 0 && sw < 1;
    c.pulseRing.scale.setScalar(1.5 + swEase * 14.5);
    c.pulseRingMat.opacity = (1 - sw) * 0.9;

    c.shockSphere.visible = sw > 0 && sw < 1;
    c.shockSphere.scale.setScalar(1.2 + swEase * 9.5);
    c.shockSphereMat.opacity = (1 - sw) * 0.32;

    const haloBoost = Math.exp(-t * 4.5);
    c.haloSprite.scale.setScalar(10 + swEase * 14);
    (c.haloSprite.material as THREE.SpriteMaterial).opacity = haloBoost * 0.88;

    const pAttr = c.particles.geometry.attributes.position as THREE.BufferAttribute;
    const pArr = pAttr.array as Float32Array;
    for (let k = 0; k < this.particleCount; k++) {
      pArr[k * 3] *= 1 + dt * 2.1;
      pArr[k * 3 + 1] += dt * (2.2 * (k % 2 === 0 ? 1 : -0.6));
      pArr[k * 3 + 2] *= 1 + dt * 2.1;
    }
    pAttr.needsUpdate = true;

    if (t >= 1) {
      c.state = 'destroyed';
      c.root.visible = false;
      c.streamBeam.visible = false;
      c.pulseRing.visible = false;
      c.shockSphere.visible = false;
    }
  }

  public dispose() {
    for (const c of this.crystals) {
      this.scene.remove(c.root);
      this.scene.remove(c.streamBeam);
      for (const d of c.disposables) d.dispose();
    }
    this.crystals.length = 0;
    for (const d of this.sharedDisposables) d.dispose();
    this.sharedDisposables.length = 0;
    this.textures.dispose();
  }
}
