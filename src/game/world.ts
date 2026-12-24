import * as THREE from 'three';
import { BIOME_DEFS } from './biomes';
import { BLOCK_DEFS, isBlockSolid, isBlockTransparent } from './blocks';
import { SeededNoise } from './noise';
import { getChunkStructureBlocks, getInfernoStructuresNear, InfernoStructureSite } from './structures';
import { createAnimatedLavaTexture, getTileUVs } from './textures';
import {
  createInfernoNoises,
  fillInfernoColumn,
  getInfernoBiomeFromClimate,
  getInfernoTerrainHeightFromClimate,
  InfernoNoises,
  populateInfernoFlora,
  sampleInfernoClimate,
} from './infernoGen';
import {
  createVoidNoises,
  fillVoidColumn,
  populateVoidStructures,
  sampleVoidColumn,
  VoidColumnSample,
  VoidNoises,
} from './voidGen';
import {
  createEndNoises,
  END_ARRIVAL_SPAWN,
  EndColumnSample,
  EndNoises,
  fillEndColumn,
  populateEndStructures,
  sampleEndColumn,
} from './endGen';
import { stampStrongholdInChunk } from './endPortal';
import { BiomeType, BlockType, DimensionId } from './types';

export const CHUNK_SIZE = 16;
export const DEPTH_SHIFT = 48; // Raises surface +48 blocks for deep multi-layer underground exploration
export const CHUNK_HEIGHT = 128;
export const WATER_LEVEL = 14 + DEPTH_SHIFT; // 62 — yields ~62–76 blocks of playable underground above bedrock

export interface VoxelRaycastHit {
  hit: boolean;
  blockPos: THREE.Vector3;
  normal: THREE.Vector3;
  blockType: BlockType;
  distance: number;
}

interface Chunk {
  cx: number;
  cz: number;
  key: string;
  blocks: Uint8Array;
  opaqueMesh: THREE.Mesh | null;
  waterMesh: THREE.Mesh | null;
  lavaMesh: THREE.Mesh | null;
  portalMesh: THREE.Mesh | null;
  endPortalMesh: THREE.Mesh | null;
  dirty: boolean;
}

// Face definitions: normal, 4 corners in CCW order, tile slot, base directional shade
interface FaceDef {
  dir: [number, number, number];
  corners: Array<[number, number, number]>;
  uvs: Array<[number, number]>;
  slot: 'top' | 'bottom' | 'side';
  shade: number;
  // Tangent axes for vertex AO neighbor checks
  aoAxisU: [number, number, number];
  aoAxisV: [number, number, number];
}

const FACES: FaceDef[] = [
  // +Y Top
  {
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    slot: 'top',
    shade: 1.0,
    aoAxisU: [1, 0, 0],
    aoAxisV: [0, 0, -1],
  },
  // -Y Bottom
  {
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    slot: 'bottom',
    shade: 0.52,
    aoAxisU: [1, 0, 0],
    aoAxisV: [0, 0, 1],
  },
  // +X East
  {
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    slot: 'side',
    shade: 0.84,
    aoAxisU: [0, 0, -1],
    aoAxisV: [0, 1, 0],
  },
  // -X West
  {
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    slot: 'side',
    shade: 0.76,
    aoAxisU: [0, 0, 1],
    aoAxisV: [0, 1, 0],
  },
  // +Z South
  {
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    slot: 'side',
    shade: 0.9,
    aoAxisU: [1, 0, 0],
    aoAxisV: [0, 1, 0],
  },
  // -Z North
  {
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    slot: 'side',
    shade: 0.72,
    aoAxisU: [-1, 0, 0],
    aoAxisV: [0, 1, 0],
  },
];

export class VoxelWorld {
  public readonly seed: number;
  public readonly dimension: DimensionId;
  private noise: SeededNoise;
  private biomeNoise: SeededNoise;
  private caveNoise: SeededNoise;
  private continentNoise: SeededNoise;
  private tempNoise: SeededNoise;
  private moistNoise: SeededNoise;
  private warpNoise: SeededNoise;
  private volcanoNoise: SeededNoise;
  private islandNoise: SeededNoise;
  private infernoNoises: InfernoNoises | null = null;
  private voidNoises: VoidNoises | null = null;
  private endNoises: EndNoises | null = null;
  private exitPortalOpen = false;

  private chunks = new Map<string, Chunk>();
  private modifiedBlocks = new Map<string, BlockType>();
  private modifiedByChunk = new Map<
    string,
    Array<{ lx: number; wy: number; lz: number; type: BlockType }>
  >();
  private torchPositions = new Map<string, THREE.Vector3>();

  public readonly group = new THREE.Group();
  private opaqueMaterial: THREE.MeshStandardMaterial;
  private waterMaterial: THREE.MeshStandardMaterial;
  private lavaMaterial: THREE.MeshBasicMaterial;
  public suppressFlatPortalQuads = false;
  private portalMaterial: THREE.ShaderMaterial;
  private portalUniforms = {
    uTime: { value: 0 },
  };
  private endPortalMaterial: THREE.ShaderMaterial;
  private endPortalUniforms = {
    uTime: { value: 0 },
  };
  private waterTexture: THREE.CanvasTexture;
  private lavaTexture: THREE.CanvasTexture;
  private waterUniforms = {
    uTime: { value: 0 },
    uWaveAmp: { value: 0.045 },
    uFresnelStrength: { value: 0.45 },
    uSkyReflectColor: { value: new THREE.Color('#9ad7ff') },
    uSunDir: { value: new THREE.Vector3(0.45, 0.82, -0.3).normalize() },
    uSunColor: { value: new THREE.Color('#fff5d6') },
    uUnderwater: { value: 0.0 },
    uExposureMask: { value: 1.0 },
  };
  private waterColorDay = new THREE.Color('#c8ecff');
  private waterColorDusk = new THREE.Color('#ffc498');
  private waterColorNight = new THREE.Color('#1a3868');
  private waterColorRain = new THREE.Color('#5e7994');
  private castShadows = true;
  private aoStrength = 0.21;
  private foliageDetail = true;
  private waterReflections = true;
  private animatedWater = true;
  private waterWaves = true;
  private waterWaveAmp = 0.045;
  private waterFresnelStrength = 0.45;
  private waterBaseOpacity = 0.74;
  private customFoliageTint: THREE.Color | null = null;
  private addonStructures: Array<{
    id: string;
    biomes: BiomeType[];
    rarity: number;
    blocks: Array<{ dx: number; dy: number; dz: number; block: BlockType }>;
  }> = [];

  constructor(
    seed: number,
    atlasTexture: THREE.CanvasTexture,
    castShadows: boolean,
    initialModified?: Array<[string, number]>,
    waterTexture?: THREE.CanvasTexture,
    dimension: DimensionId = 'overworld'
  ) {
    this.seed = seed;
    this.dimension = dimension;
    this.castShadows = castShadows;
    this.noise = new SeededNoise(seed);
    this.biomeNoise = new SeededNoise(seed + 7919);
    this.caveNoise = new SeededNoise(seed + 31337);
    this.continentNoise = new SeededNoise(seed + 104729);
    this.tempNoise = new SeededNoise(seed + 224737);
    this.moistNoise = new SeededNoise(seed + 350377);
    this.warpNoise = new SeededNoise(seed + 479909);
    this.volcanoNoise = new SeededNoise(seed + 611953);
    this.islandNoise = new SeededNoise(seed + 55773);
    if (dimension === 'inferno') {
      this.infernoNoises = createInfernoNoises(seed);
    } else if (dimension === 'void') {
      this.voidNoises = createVoidNoises(seed);
    } else if (dimension === 'end') {
      this.endNoises = createEndNoises(seed);
    }
    this.waterTexture = waterTexture ?? atlasTexture;
    this.lavaTexture = createAnimatedLavaTexture().texture;

    this.lavaMaterial = new THREE.MeshBasicMaterial({
      map: this.lavaTexture,
      color: new THREE.Color('#ffddc2'),
      side: THREE.DoubleSide,
    });

    this.portalMaterial = new THREE.ShaderMaterial({
      uniforms: this.portalUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.x += sin(uv.y * 6.2831 + uTime * 2.6) * 0.025;
          p.z += cos(uv.y * 6.2831 - uTime * 2.2) * 0.025;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        uniform float uTime;
        void main() {
          vec2 uv = vUv;
          float t = uTime * 1.6;
          float swirl = sin((uv.x * 7.0 + sin(uv.y * 5.0 + t)) * 1.4 + t);
          float pulse = 0.5 + 0.5 * sin(uv.y * 8.0 - t * 1.8 + vWorldPos.x * 0.9);
          float ring = abs(sin((uv.x - 0.5) * 6.2 + t * 0.7) * cos((uv.y - 0.5) * 6.2 - t * 0.9));
          vec3 deepViolet = vec3(0.36, 0.08, 0.54);
          vec3 crimson = vec3(0.86, 0.16, 0.34);
          vec3 ember = vec3(1.0, 0.56, 0.12);
          vec3 col = mix(deepViolet, crimson, clamp(swirl * 0.5 + 0.5, 0.0, 1.0));
          col = mix(col, ember, clamp(ring * pulse * 0.95, 0.0, 1.0));
          float alpha = 0.62 + 0.24 * pulse;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    // Mesmerizing deep purple-black parallax starfield shader for End Portals
    this.endPortalMaterial = new THREE.ShaderMaterial({
      uniforms: this.endPortalUniforms,
      transparent: false,
      depthWrite: true,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        uniform float uTime;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float starLayer(vec2 uv, float scale, float speed) {
          vec2 g = uv * scale + vec2(uTime * speed, -uTime * speed * 0.6);
          vec2 id = floor(g);
          vec2 f = fract(g) - 0.5;
          float h = hash21(id);
          float d = length(f - vec2(sin(h * 19.3) * 0.28, cos(h * 27.1) * 0.28));
          float spark = smoothstep(0.11, 0.012, d) * step(0.84, h);
          float twinkle = 0.65 + 0.35 * sin(uTime * (2.5 + h * 4.0) + h * 50.0);
          return spark * twinkle;
        }

        void main() {
          vec2 p = vWorldPos.xz * 0.35;
          float t = uTime * 0.38;
          float neb1 = sin(p.x * 2.1 + sin(p.y * 1.9 + t)) * 0.5 + 0.5;
          float neb2 = cos(p.y * 2.6 - sin(p.x * 2.3 - t * 1.2)) * 0.5 + 0.5;
          float swirl = neb1 * neb2;

          vec3 abyss = vec3(0.025, 0.008, 0.065);
          vec3 deepViolet = vec3(0.24, 0.05, 0.42);
          vec3 cyanMist = vec3(0.09, 0.46, 0.52);

          vec3 col = mix(abyss, deepViolet, swirl * 0.85);
          col += cyanMist * pow(neb1 * (1.0 - neb2), 2.2) * 0.65;

          // Parallax cosmic star layers
          float s1 = starLayer(vWorldPos.xz, 3.2, 0.14);
          float s2 = starLayer(vWorldPos.xz + 17.3, 6.1, -0.22);
          float s3 = starLayer(vWorldPos.xz - 9.7, 9.5, 0.09);

          col += vec3(0.86, 0.72, 1.0) * s1 * 1.25;
          col += vec3(0.45, 0.96, 0.92) * s2 * 1.05;
          col += vec3(1.0, 1.0, 1.0) * s3 * 0.7;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    // Mesmerizing deep purple-black parallax starfield shader for End Portals
    this.endPortalMaterial = new THREE.ShaderMaterial({
      uniforms: this.endPortalUniforms,
      transparent: false,
      depthWrite: true,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        uniform float uTime;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float starLayer(vec2 uv, float scale, float speed) {
          vec2 g = uv * scale + vec2(uTime * speed, -uTime * speed * 0.6);
          vec2 id = floor(g);
          vec2 f = fract(g) - 0.5;
          float h = hash21(id);
          float d = length(f - vec2(sin(h * 19.3) * 0.28, cos(h * 27.1) * 0.28));
          float spark = smoothstep(0.11, 0.012, d) * step(0.84, h);
          float twinkle = 0.65 + 0.35 * sin(uTime * (2.5 + h * 4.0) + h * 50.0);
          return spark * twinkle;
        }

        void main() {
          vec2 p = vWorldPos.xz * 0.35;
          float t = uTime * 0.38;
          float neb1 = sin(p.x * 2.1 + sin(p.y * 1.9 + t)) * 0.5 + 0.5;
          float neb2 = cos(p.y * 2.6 - sin(p.x * 2.3 - t * 1.2)) * 0.5 + 0.5;
          float swirl = neb1 * neb2;

          vec3 abyss = vec3(0.025, 0.008, 0.065);
          vec3 deepViolet = vec3(0.24, 0.05, 0.42);
          vec3 cyanMist = vec3(0.09, 0.46, 0.52);

          vec3 col = mix(abyss, deepViolet, swirl * 0.85);
          col += cyanMist * pow(neb1 * (1.0 - neb2), 2.2) * 0.65;

          // Parallax cosmic star layers
          float s1 = starLayer(vWorldPos.xz, 3.2, 0.14);
          float s2 = starLayer(vWorldPos.xz + 17.3, 6.1, -0.22);
          float s3 = starLayer(vWorldPos.xz - 9.7, 9.5, 0.09);

          col += vec3(0.86, 0.72, 1.0) * s1 * 1.25;
          col += vec3(0.45, 0.96, 0.92) * s2 * 1.05;
          col += vec3(1.0, 1.0, 1.0) * s3 * 0.7;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.opaqueMaterial = new THREE.MeshStandardMaterial({
      map: atlasTexture,
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.04,
      envMapIntensity: 0.42,
      alphaTest: 0.12,
      side: THREE.FrontSide,
    });

    this.waterMaterial = new THREE.MeshStandardMaterial({
      map: this.waterTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.74,
      roughness: 0.09,
      metalness: 0.26,
      envMapIntensity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.waterMaterial.customProgramCacheKey = () => 'blockverse-water-v2';
    this.waterMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterUniforms.uTime;
      shader.uniforms.uWaveAmp = this.waterUniforms.uWaveAmp;
      shader.uniforms.uFresnelStrength = this.waterUniforms.uFresnelStrength;
      shader.uniforms.uSkyReflectColor = this.waterUniforms.uSkyReflectColor;
      shader.uniforms.uSunDir = this.waterUniforms.uSunDir;
      shader.uniforms.uSunColor = this.waterUniforms.uSunColor;
      shader.uniforms.uUnderwater = this.waterUniforms.uUnderwater;
      shader.uniforms.uExposureMask = this.waterUniforms.uExposureMask;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uWaveAmp;
          varying vec3 vWaterWorldPos;
          varying float vWaterTop;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec4 bvWp = modelMatrix * vec4(transformed, 1.0);
          float bvTop = step(0.5, normal.y);
          float bvWaveA = sin(bvWp.x * 1.12 + uTime * 1.75) * cos(bvWp.z * 0.88 + uTime * 1.28);
          float bvWaveB = sin((bvWp.x - bvWp.z) * 1.65 - uTime * 2.05) * 0.45;
          float bvWaveC = cos(bvWp.x * 2.4 + bvWp.z * 1.95 + uTime * 2.65) * 0.22;
          float bvWaveH = (bvWaveA + bvWaveB + bvWaveC) * 0.58 * uWaveAmp * bvTop;
          transformed.y += bvWaveH;
          vWaterWorldPos = bvWp.xyz + vec3(0.0, bvWaveH, 0.0);
          vWaterTop = bvTop;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uFresnelStrength;
          uniform vec3 uSkyReflectColor;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uUnderwater;
          uniform float uExposureMask;
          varying vec3 vWaterWorldPos;
          varying float vWaterTop;`
        )
        .replace(
          '#include <opaque_fragment>',
          `if (vWaterTop > 0.5 && uFresnelStrength > 0.01) {
            float wx = vWaterWorldPos.x;
            float wz = vWaterWorldPos.z;
            float dX = cos(wx * 1.12 + uTime * 1.75) * cos(wz * 0.88 + uTime * 1.28) * 0.11
                     + cos((wx - wz) * 1.65 - uTime * 2.05) * 0.08
                     - sin(wx * 2.4 + wz * 1.95 + uTime * 2.65) * 0.05;
            float dZ = -sin(wx * 1.12 + uTime * 1.75) * sin(wz * 0.88 + uTime * 1.28) * 0.09
                     - cos((wx - wz) * 1.65 - uTime * 2.05) * 0.08
                     - sin(wx * 2.4 + wz * 1.95 + uTime * 2.65) * 0.04;
            vec3 wN = normalize(vec3(-dX * (0.65 + uFresnelStrength), 1.0, -dZ * (0.65 + uFresnelStrength)));
            vec3 wV = normalize(cameraPosition - vWaterWorldPos);
            float aboveWater = 1.0 - uUnderwater * 0.85;
            float ndotv = clamp(dot(wN, wV), 0.0, 1.0);
            float fresnel = pow(1.0 - ndotv, 3.2);
            float reflectAmt = clamp(fresnel * uFresnelStrength * uExposureMask * aboveWater, 0.0, 0.66);
            outgoingLight = mix(outgoingLight, uSkyReflectColor, reflectAmt);

            // Crisp sunlit wave specular glint
            vec3 reflSun = reflect(-normalize(uSunDir), wN);
            float spec = pow(max(dot(reflSun, wV), 0.0), 44.0);
            outgoingLight += uSunColor * spec * (0.52 * uFresnelStrength * uExposureMask * aboveWater);

            // Subtle grazing opacity boost so distant waves read rich & reflective while shallow water stays clear
            diffuseColor.a = clamp(diffuseColor.a + fresnel * 0.18 * uExposureMask * aboveWater, 0.42, 0.94);
          }
          #include <opaque_fragment>`
        );
    };

    if (initialModified) {
      for (const [k, v] of initialModified) {
        const bt = v as BlockType;
        this.modifiedBlocks.set(k, bt);
        const parts = k.split(',');
        const x = Number(parts[0]);
        const y = Number(parts[1]);
        const z = Number(parts[2]);
        this.indexModifiedBlock(x, y, z, bt);
        if (BLOCK_DEFS[bt]?.lightEmit) {
          this.torchPositions.set(k, new THREE.Vector3(x + 0.5, y + 0.75, z + 0.5));
        }
      }
    }
  }

  private indexModifiedBlock(wx: number, wy: number, wz: number, type: BlockType) {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return;
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const cKey = VoxelWorld.chunkKey(cx, cz);
    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    let bucket = this.modifiedByChunk.get(cKey);
    if (!bucket) {
      bucket = [];
      this.modifiedByChunk.set(cKey, bucket);
    }
    for (let i = 0; i < bucket.length; i++) {
      const entry = bucket[i];
      if (entry.lx === lx && entry.wy === wy && entry.lz === lz) {
        entry.type = type;
        return;
      }
    }
    bucket.push({ lx, wy, lz, type });
  }

  public setWaterTexture(tex: THREE.CanvasTexture) {
    this.waterTexture = tex;
    this.waterMaterial.map = tex;
    this.waterMaterial.needsUpdate = true;
  }

  public setGraphicsOptions(opts: {
    aoStrength: number;
    foliageDetail: boolean;
    waterReflections: boolean;
    animatedWater: boolean;
    waterWaves?: boolean;
    waterWaveAmplitude?: number;
    waterFresnelStrength?: number;
    waterOpacity: number;
    envMapIntensity: number;
    sunBounceStrength?: number;
  }) {
    const aoChanged = Math.abs(this.aoStrength - opts.aoStrength) > 0.015;
    const foliageChanged = this.foliageDetail !== opts.foliageDetail;
    this.aoStrength = opts.aoStrength;
    this.foliageDetail = opts.foliageDetail;
    this.waterReflections = opts.waterReflections;
    this.animatedWater = opts.animatedWater;
    this.waterWaves = opts.waterWaves ?? opts.animatedWater;
    this.waterWaveAmp = this.waterWaves ? (opts.waterWaveAmplitude ?? 0.045) : 0;
    this.waterFresnelStrength = this.waterReflections ? (opts.waterFresnelStrength ?? 0.45) : 0;
    this.waterBaseOpacity = opts.waterOpacity;
    const bounce = opts.sunBounceStrength ?? 0.32;
    this.opaqueMaterial.envMapIntensity = opts.envMapIntensity * (0.28 + bounce * 0.4);
    this.waterMaterial.envMapIntensity = opts.waterReflections ? opts.envMapIntensity * 1.15 : 0.1;
    this.waterMaterial.metalness = opts.waterReflections ? 0.3 : 0.04;
    this.waterMaterial.roughness = opts.waterReflections ? 0.09 : 0.38;
    this.waterUniforms.uWaveAmp.value = this.waterWaveAmp;
    this.waterUniforms.uFresnelStrength.value = this.waterFresnelStrength;
    if (aoChanged || foliageChanged) {
      for (const chunk of this.chunks.values()) {
        chunk.dirty = true;
      }
    }
  }

  public setFoliageTint(hex?: string | null) {
    if (hex && /^#[0-9a-fA-F]{6}$/.test(hex)) {
      this.customFoliageTint = new THREE.Color(hex);
    } else {
      this.customFoliageTint = null;
    }
    for (const chunk of this.chunks.values()) {
      chunk.dirty = true;
    }
  }

  public setAddonStructures(
    structures: Array<{
      id: string;
      biomes: BiomeType[];
      rarity: number;
      blocks: Array<{ dx: number; dy: number; dz: number; block: BlockType }>;
    }>
  ) {
    this.addonStructures = structures;
  }

  public updateWater(
    elapsedSec: number,
    dayFactor = 1,
    isRaining = false,
    sunColor?: THREE.Color,
    skyReflectColor?: THREE.Color,
    sunDir?: THREE.Vector3,
    underwaterBlend = 0,
    skyExposure = 1
  ) {
    const pulse = Math.sin(elapsedSec * 1.85);
    this.portalUniforms.uTime.value = elapsedSec;
    this.endPortalUniforms.uTime.value = elapsedSec;
    this.endPortalUniforms.uTime.value = elapsedSec;
    this.waterUniforms.uTime.value = this.animatedWater ? elapsedSec : 0;
    this.waterUniforms.uWaveAmp.value = this.animatedWater && this.waterWaves ? this.waterWaveAmp : 0;
    this.waterUniforms.uFresnelStrength.value = this.waterReflections ? this.waterFresnelStrength : 0;
    this.waterUniforms.uUnderwater.value = underwaterBlend;
    this.waterUniforms.uExposureMask.value = 0.14 + skyExposure * 0.86;
    if (skyReflectColor) {
      this.waterUniforms.uSkyReflectColor.value.copy(skyReflectColor);
    } else {
      this.waterUniforms.uSkyReflectColor.value
        .copy(this.waterColorNight)
        .lerp(this.waterColorDay, dayFactor);
    }
    if (sunDir) {
      this.waterUniforms.uSunDir.value.copy(sunDir).normalize();
    }
    if (sunColor) {
      this.waterUniforms.uSunColor.value.copy(sunColor);
    }

    // Smooth flowing UV offset scroll on seamless dedicated water & lava textures
    if (this.animatedWater && this.waterTexture.wrapS === THREE.RepeatWrapping) {
      this.waterTexture.offset.x = (elapsedSec * 0.038) % 1;
      this.waterTexture.offset.y = (elapsedSec * 0.024 + Math.sin(elapsedSec * 0.52) * 0.014) % 1;
    }
    this.lavaTexture.offset.x = (elapsedSec * 0.022) % 1;
    this.lavaTexture.offset.y = (elapsedSec * 0.015 + Math.cos(elapsedSec * 0.4) * 0.01) % 1;

    this.waterMaterial.opacity =
      this.waterBaseOpacity + (this.animatedWater ? pulse * 0.028 : 0);
    if (this.waterReflections) {
      this.waterMaterial.roughness = 0.08 + Math.cos(elapsedSec * 1.35) * 0.028;
      // Reflect warm dawn/dusk sunlight and cool night sky smoothly
      this.waterMaterial.color
        .copy(this.waterColorNight)
        .lerp(this.waterColorDay, dayFactor);
      if (sunColor && dayFactor > 0.12 && dayFactor < 0.85) {
        this.waterMaterial.color.lerp(this.waterColorDusk, 0.3);
      }
      if (isRaining) {
        this.waterMaterial.color.lerp(this.waterColorRain, 0.45);
      }
    } else {
      this.waterMaterial.color.set('#b8e2ff');
    }
  }

  /**
   * Zero-allocation sky-exposure probe (0 = sealed cave/interior, 1 = open sky).
   * Dappled leaves let partial daylight through; solid roofs and rock enclose cleanly.
   */
  public sampleSkyExposure(wx: number, wy: number, wz: number): number {
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);

    const checkColumn = (cx: number, cz: number): number => {
      let transmit = 1.0;
      const top = Math.min(CHUNK_HEIGHT - 1, iy + 28);
      for (let y = Math.max(1, iy + 1); y <= top; y++) {
        const b = this.getBlock(cx, y, cz);
        if (b === BlockType.AIR || b === BlockType.WATER || b === BlockType.GLASS) continue;
        if (b === BlockType.LEAVES) {
          transmit *= 0.68;
          if (transmit < 0.25) return 0.25;
          continue;
        }
        const def = BLOCK_DEFS[b];
        if (def && !def.transparent) {
          return 0.0;
        }
      }
      return transmit;
    };

    const center = checkColumn(ix, iz);
    const n = checkColumn(ix, iz - 1);
    const s = checkColumn(ix, iz + 1);
    const e = checkColumn(ix + 1, iz);
    const w = checkColumn(ix - 1, iz);
    let exposure = center * 0.4 + (n + s + e + w) * 0.15;

    // Gentle extra cavern grounding when deeply underneath solid terrain ceiling
    if (center === 0 && iy < WATER_LEVEL - 2) {
      exposure *= 0.55;
    }
    return THREE.MathUtils.clamp(exposure, 0, 1);
  }

  public setShadowsEnabled(enabled: boolean) {
    this.castShadows = enabled;
    for (const chunk of this.chunks.values()) {
      if (chunk.opaqueMesh) {
        chunk.opaqueMesh.castShadow = enabled;
        chunk.opaqueMesh.receiveShadow = enabled;
      }
    }
  }

  public getChunkCount(): number {
    return this.chunks.size;
  }

  public getTorchPositions(): THREE.Vector3[] {
    return Array.from(this.torchPositions.values());
  }

  public exportModifiedBlocks(): Array<[string, number]> {
    return Array.from(this.modifiedBlocks.entries());
  }

  private static chunkKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  private static blockKey(x: number, y: number, z: number): string {
    return `${x},${y},${z}`;
  }

  private static index(lx: number, y: number, lz: number): number {
    return (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
  }

  /**
   * Samples coherent large-scale climate & tectonic fields (400–900 block regions).
   * Zero grid or ring artifacts; purely domain-warped seeded FBM.
   */
  private sampleClimate(wx: number, wz: number) {
    const warpX = this.warpNoise.fbm2D(wx * 0.00095, wz * 0.00095, 2) * 140;
    const warpZ = this.warpNoise.fbm2D((wx + 317) * 0.00095, (wz - 419) * 0.00095, 2) * 140;
    const sx = wx + warpX;
    const sz = wz + warpZ;

    // Coherent continent/ocean scale matching typical survival exploration (~130-340 block ocean crossings)
    let cont = this.continentNoise.fbm2D(sx * 0.00145, sz * 0.00145, 3);
    // Natural multi-scale island/archipelago uplift inside ocean basins (no endless empty water)
    const rawDeep = cont < -0.17;
    if (cont < 0.02) {
      const isl = this.islandNoise.fbm2D(sx * 0.0046, sz * 0.0046, 3);
      const ridgeIsl = this.islandNoise.fbm2D((sx + 911) * 0.0072, (sz - 613) * 0.0072, 2);
      const lift = Math.max(0, isl - 0.03) * 1.45 + Math.max(0, ridgeIsl - 0.14) * 1.1;
      cont += lift * (rawDeep ? 1.15 : 0.85);
    }
    if (cont < -0.26) {
      cont = -0.26 + (cont + 0.26) * 0.45;
    }

    const temp = this.tempNoise.fbm2D((sx + 1200) * 0.00058, (sz - 900) * 0.00058, 3);
    const moist = this.moistNoise.fbm2D((sx - 1800) * 0.00062, (sz + 1400) * 0.00062, 3);
    const ridge = this.noise.fbm2D((sx - 400) * 0.00105, (sz + 600) * 0.00105, 3);
    const riverRaw = Math.abs(this.noise.fbm2D(sx * 0.00095, sz * 0.00095, 2));
    // Rare isolated volcano hotspot field (~1-2% of land area)
    const volcanoRaw = this.volcanoNoise.fbm2D((sx + 2700) * 0.00115, (sz + 1900) * 0.00115, 2);
    return { cont, temp, moist, ridge, riverRaw, volcanoRaw };
  }

  private getBiomeFromClimate(c: {
    cont: number;
    temp: number;
    moist: number;
    ridge: number;
    riverRaw: number;
    volcanoRaw: number;
  }): BiomeType {
    // 1. Oceans & Deep Oceans (bounded realistic basins with natural islands)
    if (c.cont < -0.165) return 'Deep Ocean';
    if (c.cont < -0.05) return 'Ocean';

    // 2. Coastal Beach ribbon smoothly bordering land & islands
    if (c.cont < -0.005) return 'Beach';

    // 3. Rare Volcano peaks (only inland on solid continents, ~1–2% land)
    if (c.cont > 0.06 && c.volcanoRaw > 0.415) return 'Volcano';

    // 4. Winding continental Rivers
    if (c.riverRaw < 0.018 && c.ridge < 0.24) return 'River';

    // 5. Mountain ranges & Snowy Mountains
    if (c.ridge > 0.24) {
      return c.temp < -0.02 ? 'Snowy Mountains' : 'Mountains';
    }

    // 6. Climate-matched overland biomes (smooth geographical neighbors)
    if (c.temp < -0.14) {
      return c.moist > 0.0 ? 'Taiga' : 'Snowy Plains';
    }
    if (c.temp < 0.01) {
      if (c.moist > 0.1) return 'Taiga';
      if (c.moist > -0.04) return 'Forest';
      return 'Plains';
    }
    if (c.temp > 0.12) {
      if (c.moist < -0.05) return 'Desert';
      if (c.moist < 0.08) return 'Savanna';
      return 'Jungle';
    }
    // Temperate band
    if (c.moist > 0.11) return 'Dense Forest';
    if (c.moist > 0.02) return c.temp > 0.025 ? 'Swamp' : 'Forest';
    if (c.moist < -0.08) return 'Savanna';
    return 'Plains';
  }

  public getBiomeAt(wx: number, wz: number): BiomeType {
    if (this.dimension === 'void') {
      return 'Void Expanse';
    }
    if (this.dimension === 'end') {
      return 'The End';
    }
    if (this.dimension === 'inferno' && this.infernoNoises) {
      return getInfernoBiomeFromClimate(sampleInfernoClimate(wx, wz, this.infernoNoises));
    }
    return this.getBiomeFromClimate(this.sampleClimate(wx, wz));
  }

  private getTerrainHeightFromClimate(
    wx: number,
    wz: number,
    c: {
      cont: number;
      temp: number;
      moist: number;
      ridge: number;
      riverRaw: number;
      volcanoRaw: number;
    },
    biome: BiomeType
  ): number {
    const base = this.noise.fbm2D(wx * 0.0085, wz * 0.0085, 4, 0.5, 2.02);
    const detail = this.noise.fbm2D(wx * 0.028, wz * 0.028, 2) * 3.0;

    let h: number;

    const shorelineBaseH = WATER_LEVEL - 0.5 + base * 3.8 + detail * 0.45;
    const beachTargetH = WATER_LEVEL + 0.6 + detail * 0.25;
    const coastSeamH = THREE.MathUtils.lerp(shorelineBaseH, beachTargetH, 0.65);

    if (c.cont < -0.005) {
      // Smooth seafloor shelf -> Ocean -> Deep Ocean -> Beach ramp (zero vertical walls)
      const oceanT = THREE.MathUtils.clamp((c.cont + 0.005) / -0.28, 0, 1);
      h = WATER_LEVEL - 0.5 - oceanT * 21 + base * 3.8 + detail * 0.45;
      // Ensure coastal beach edges gently slope near sea level
      if (c.cont > -0.05) {
        const beachT = THREE.MathUtils.clamp((c.cont + 0.05) / 0.045, 0, 1);
        h = THREE.MathUtils.lerp(h, beachTargetH, beachT * 0.65);
      }
      return Math.max(24, Math.min(CHUNK_HEIGHT - 16, Math.floor(h)));
    }

    // Continental landmass base elevation (smoothstep blend from exact beach edge into inland terrain)
    const landRamp = THREE.MathUtils.clamp((c.cont + 0.005) / 0.18, 0, 1);
    const ridgeBoost = Math.max(0, (c.ridge - 0.14) * 2.5);
    const mountainHeight = ridgeBoost * ridgeBoost * 24;

    h = WATER_LEVEL + 1.2 + landRamp * 7.8 + base * 8.6 + detail + mountainHeight;

    // Gentle swamp basin flattening near sea level
    if (biome === 'Swamp') {
      h = THREE.MathUtils.lerp(h, WATER_LEVEL + 0.5 + detail * 0.4, 0.65);
    } else if (biome === 'Plains' || biome === 'Savanna') {
      h = THREE.MathUtils.lerp(h, WATER_LEVEL + 6.5 + base * 5.5 + detail * 0.4, 0.42);
    } else if (biome === 'Desert') {
      // Subtle wind-swept dunes + occasional sandstone canyon ridges
      const dune = Math.sin(wx * 0.075 + detail * 0.5) * 2.0;
      h += dune;
    }

    // Smooth winding river carving
    if (c.riverRaw < 0.046 && c.ridge < 0.25 && c.volcanoRaw <= 0.43) {
      const t = 1 - c.riverRaw / 0.046;
      const carve = t * t * (h - (WATER_LEVEL - 5.5));
      h -= Math.max(0, carve);
    }

    // Conical volcano peak with concave lava caldera crater
    if (c.cont > 0.07 && c.volcanoRaw > 0.39) {
      const vT = THREE.MathUtils.clamp((c.volcanoRaw - 0.39) / 0.14, 0, 1);
      const cone = vT * vT * 38;
      // Crater depression right at the volcanic summit
      const crater = c.volcanoRaw > 0.485 ? ((c.volcanoRaw - 0.485) / 0.09) * 14 : 0;
      h += cone - crater;
    }

    // Smoothstep coastal transition from beach seam (cont == -0.005) into inland terrain
    if (c.cont < 0.055 && biome !== 'River') {
      const ct = THREE.MathUtils.clamp((c.cont + 0.005) / 0.06, 0, 1);
      const smooth = ct * ct * (3 - 2 * ct);
      h = THREE.MathUtils.lerp(coastSeamH, h, smooth);
    }

    return Math.max(24, Math.min(CHUNK_HEIGHT - 12, Math.floor(h)));
  }

  public getTerrainHeight(wx: number, wz: number): number {
    if (this.dimension === 'void' && this.voidNoises) {
      const s = sampleVoidColumn(wx, wz, this.voidNoises);
      return s.hasTerrain ? s.topY : 0;
    }
    if (this.dimension === 'end' && this.endNoises) {
      const s = sampleEndColumn(wx, wz, this.endNoises);
      return s.hasTerrain ? s.topY : 0;
    }
    if (this.dimension === 'end' && this.endNoises) {
      const s = sampleEndColumn(wx, wz, this.endNoises);
      return s.hasTerrain ? s.topY : 0;
    }
    if (this.dimension === 'inferno' && this.infernoNoises) {
      const c = sampleInfernoClimate(wx, wz, this.infernoNoises);
      const biome = getInfernoBiomeFromClimate(c);
      return getInfernoTerrainHeightFromClimate(
        wx,
        wz,
        c,
        biome,
        this.infernoNoises,
        WATER_LEVEL,
        CHUNK_HEIGHT
      );
    }
    const c = this.sampleClimate(wx, wz);
    return this.getTerrainHeightFromClimate(wx, wz, c, this.getBiomeFromClimate(c));
  }

  public isChunkLoadedAt(wx: number, wz: number): boolean {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    return this.chunks.has(VoxelWorld.chunkKey(cx, cz));
  }

  public getInfernoStructuresNear(x: number, z: number, radius: number): InfernoStructureSite[] {
    if (this.dimension !== 'inferno') return [];
    return getInfernoStructuresNear(x, z, radius, {
      seed: this.seed,
      dimension: this.dimension,
      getBiomeAt: (wx, wz) => this.getBiomeAt(wx, wz),
      getTerrainHeight: (wx, wz) => this.getTerrainHeight(wx, wz),
      waterLevel: WATER_LEVEL,
      chunkSize: CHUNK_SIZE,
      chunkHeight: CHUNK_HEIGHT,
    });
  }

  public ensureChunkLoadedAt(wx: number, wz: number): void {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const key = VoxelWorld.chunkKey(cx, cz);
    if (!this.chunks.has(key)) {
      const chunk = this.generateChunk(cx, cz);
      this.chunks.set(key, chunk);
      this.markDirty(cx - 1, cz);
      this.markDirty(cx + 1, cz);
      this.markDirty(cx, cz - 1);
      this.markDirty(cx, cz + 1);
    }
  }

  private isSafeGroundBlock(b: BlockType): boolean {
    if (!isBlockSolid(b)) return false;
    return (
      b !== BlockType.LEAVES &&
      b !== BlockType.JUNGLE_LEAVES &&
      b !== BlockType.ACACIA_LEAVES &&
      b !== BlockType.SPRUCE_LEAVES &&
      b !== BlockType.PALM_LEAVES &&
      b !== BlockType.SWAMP_LEAVES &&
      b !== BlockType.CACTUS &&
      b !== BlockType.CAMPFIRE &&
      b !== BlockType.TORCH &&
      b !== BlockType.WATER &&
      b !== BlockType.LAVA &&
      b !== BlockType.MAGMA
    );
  }

  public isStandingSpaceClear(wx: number, wy: number, wz: number, hw = 0.28): boolean {
    if (wy < 1 || wy + 2 >= CHUNK_HEIGHT) return false;
    const minX = Math.floor(wx - hw);
    const maxX = Math.floor(wx + hw);
    const minZ = Math.floor(wz - hw);
    const maxZ = Math.floor(wz + hw);
    for (let bx = minX; bx <= maxX; bx++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        this.ensureChunkLoadedAt(bx, bz);
        for (let by = wy; by <= wy + 1; by++) {
          const b = this.getBlock(bx, by, bz);
          if (isBlockSolid(b) || b === BlockType.WATER || b === BlockType.CAMPFIRE) {
            return false;
          }
        }
      }
    }
    return true;
  }

  public findSafeStandingY(
    wx: number,
    wz: number,
    preferY?: number,
    allowSurfaceFallback = true
  ): number | null {
    const ix = Math.floor(wx);
    const iz = Math.floor(wz);
    this.ensureChunkLoadedAt(ix, iz);

    // If a preferred Y is provided (e.g. underground mine/base), search strictly nearby first
    if (preferY !== undefined) {
      const baseY = Math.max(1, Math.min(CHUNK_HEIGHT - 3, Math.floor(preferY)));
      const maxRise = allowSurfaceFallback ? 8 : 3;
      for (let dy = 0; dy <= maxRise; dy++) {
        const y = baseY + dy;
        const below = this.getBlock(ix, y - 1, iz);
        if (this.isSafeGroundBlock(below) && this.isStandingSpaceClear(wx, y, wz, 0.28)) {
          return y + 0.02;
        }
      }
      if (!allowSurfaceFallback) {
        return null;
      }
    }

    // Otherwise scan from sky down to find open natural ground (ignoring tree canopies!)
    for (let y = CHUNK_HEIGHT - 3; y >= WATER_LEVEL + 1; y--) {
      const b = this.getBlock(ix, y - 1, iz);
      if (this.isSafeGroundBlock(b) && this.isStandingSpaceClear(wx, y, wz, 0.28)) {
        return y + 0.02;
      }
    }
    return null;
  }

  public findSafeSpawnPosition(preferX = 0, preferZ = 0): THREE.Vector3 {
    // Search outward for a dry, flat, unobstructed surface column (never inside trees, leaves, cactus, or water)
    let fallback: THREE.Vector3 | null = null;
    for (let r = 0; r <= 40; r += 2) {
      const steps = r === 0 ? 1 : Math.max(8, Math.min(24, r * 2));
      for (let s = 0; s < steps; s++) {
        const angle = (s / steps) * Math.PI * 2;
        const ix = Math.round(preferX + Math.cos(angle) * r);
        const iz = Math.round(preferZ + Math.sin(angle) * r);
        const wx = ix + 0.5;
        const wz = iz + 0.5;
        const safeY = this.findSafeStandingY(wx, wz);
        if (safeY === null) continue;
        const gy = Math.floor(safeY) - 1;
        if (gy < WATER_LEVEL + 1 || gy > 36 + DEPTH_SHIFT) continue;

        const groundBlock = this.getBlock(ix, gy, iz);
        // Check that immediate cardinal neighbors aren't sheer cliffs or water pits
        const n1 = this.getTerrainHeight(ix + 2, iz);
        const n2 = this.getTerrainHeight(ix - 2, iz);
        const n3 = this.getTerrainHeight(ix, iz + 2);
        const n4 = this.getTerrainHeight(ix, iz - 2);
        const maxSlope = Math.max(
          Math.abs(n1 - gy),
          Math.abs(n2 - gy),
          Math.abs(n3 - gy),
          Math.abs(n4 - gy)
        );
        const candidate = new THREE.Vector3(wx, safeY, wz);
        if (!fallback) fallback = candidate;
        if (
          maxSlope <= 3 &&
          (groundBlock === BlockType.GRASS ||
            groundBlock === BlockType.SAND ||
            groundBlock === BlockType.DIRT)
        ) {
          return candidate;
        }
      }
    }
    if (fallback) return fallback;
    const h = Math.max(WATER_LEVEL + 2, this.getTerrainHeight(Math.floor(preferX), Math.floor(preferZ)));
    return new THREE.Vector3(Math.floor(preferX) + 0.5, h + 1.05, Math.floor(preferZ) + 0.5);
  }

  public getSpawnPosition(): THREE.Vector3 {
    // Search outward up to 640 blocks for dry continental land above water (unbiased procedural world!)
    for (let r = 0; r <= 640; r += 16) {
      const steps = r === 0 ? 1 : 16;
      for (let angle = 0; angle < steps; angle++) {
        const wx = Math.round(Math.cos((angle * Math.PI * 2) / steps) * r);
        const wz = Math.round(Math.sin((angle * Math.PI * 2) / steps) * r);
        const biome = this.getBiomeAt(wx, wz);
        if (biome === 'Ocean' || biome === 'Deep Ocean' || biome === 'Infernal Ocean' || biome === 'Volcano') continue;
        const h = this.getTerrainHeight(wx, wz);
        if (h >= WATER_LEVEL + 2 && h <= 34 + DEPTH_SHIFT) {
          return new THREE.Vector3(wx + 0.5, h + 1.05, wz + 0.5);
        }
      }
    }
    if (this.dimension === 'end') {
      return END_ARRIVAL_SPAWN.clone();
    }
    const fallbackH = Math.max(WATER_LEVEL + 2, this.getTerrainHeight(0, 0));
    return new THREE.Vector3(0.5, fallbackH + 1.05, 0.5);
  }

  private generateChunk(cx: number, cz: number): Chunk {
    const blocks = new Uint8Array(CHUNK_SIZE * CHUNK_HEIGHT * CHUNK_SIZE);
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;

    const heights = new Int16Array(CHUNK_SIZE * CHUNK_SIZE);
    const biomes: BiomeType[] = new Array(CHUNK_SIZE * CHUNK_SIZE);

    // 1. Terrain column generation
    if (this.dimension === 'void' && this.voidNoises) {
      const vn = this.voidNoises;
      const samples: VoidColumnSample[] = new Array(CHUNK_SIZE * CHUNK_SIZE);
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const wx = baseX + lx;
          const wz = baseZ + lz;
          const s = sampleVoidColumn(wx, wz, vn);
          samples[lz * CHUNK_SIZE + lx] = s;
          heights[lz * CHUNK_SIZE + lx] = s.hasTerrain ? s.topY : 0;
          biomes[lz * CHUNK_SIZE + lx] = 'Void Expanse';
          fillVoidColumn(
            blocks,
            VoxelWorld.index,
            lx,
            lz,
            wx,
            wz,
            s,
            vn,
            CHUNK_HEIGHT,
            (gx, gy, gz) => {
              this.torchPositions.set(
                VoxelWorld.blockKey(gx, gy, gz),
                new THREE.Vector3(gx + 0.5, gy + 0.65, gz + 0.5)
              );
            }
          );
        }
      }
      populateVoidStructures(
        blocks,
        VoxelWorld.index,
        baseX,
        baseZ,
        samples,
        vn,
        CHUNK_SIZE,
        CHUNK_HEIGHT,
        (gx, gy, gz) => {
          this.torchPositions.set(
            VoxelWorld.blockKey(gx, gy, gz),
            new THREE.Vector3(gx + 0.5, gy + 0.65, gz + 0.5)
          );
        }
      );
    } else if (this.dimension === 'end' && this.endNoises) {
      const en = this.endNoises;
      const samples: EndColumnSample[] = new Array(CHUNK_SIZE * CHUNK_SIZE);
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const wx = baseX + lx;
          const wz = baseZ + lz;
          const s = sampleEndColumn(wx, wz, en);
          samples[lz * CHUNK_SIZE + lx] = s;
          heights[lz * CHUNK_SIZE + lx] = s.hasTerrain ? s.topY : 0;
          biomes[lz * CHUNK_SIZE + lx] = 'The End';
          fillEndColumn(blocks, VoxelWorld.index, lx, lz, wx, wz, s, en, CHUNK_HEIGHT);
        }
      }
      populateEndStructures(
        blocks,
        VoxelWorld.index,
        baseX,
        baseZ,
        samples,
        en,
        CHUNK_SIZE,
        CHUNK_HEIGHT,
        this.exitPortalOpen
      );
    } else if (this.dimension === 'inferno' && this.infernoNoises) {
      const inf = this.infernoNoises;
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const wx = baseX + lx;
          const wz = baseZ + lz;
          const c = sampleInfernoClimate(wx, wz, inf);
          const biome = getInfernoBiomeFromClimate(c);
          const h = getInfernoTerrainHeightFromClimate(wx, wz, c, biome, inf, WATER_LEVEL, CHUNK_HEIGHT);
          heights[lz * CHUNK_SIZE + lx] = h;
          biomes[lz * CHUNK_SIZE + lx] = biome;
          fillInfernoColumn(
            blocks,
            VoxelWorld.index,
            lx,
            lz,
            wx,
            wz,
            h,
            biome,
            c,
            inf,
            WATER_LEVEL,
            CHUNK_HEIGHT,
            (gx, gy, gz) => {
              this.torchPositions.set(VoxelWorld.blockKey(gx, gy, gz), new THREE.Vector3(gx + 0.5, gy + 0.85, gz + 0.5));
            }
          );
        }
      }
      populateInfernoFlora(
        blocks,
        VoxelWorld.index,
        heights,
        biomes,
        baseX,
        baseZ,
        inf,
        WATER_LEVEL,
        CHUNK_SIZE,
        CHUNK_HEIGHT
      );
    } else {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        const wz = baseZ + lz;
        const c = this.sampleClimate(wx, wz);
        const biome = this.getBiomeFromClimate(c);
        const h = this.getTerrainHeightFromClimate(wx, wz, c, biome);
        heights[lz * CHUNK_SIZE + lx] = h;
        biomes[lz * CHUNK_SIZE + lx] = biome;

        const isVolcanoCrater = biome === 'Volcano' && c.volcanoRaw > 0.495;
        const lavaLevel = 92;

        for (let y = 0; y < CHUNK_HEIGHT; y++) {
          let block = BlockType.AIR;

          if (y === 0) {
            block = BlockType.BEDROCK;
          } else if (y <= h) {
            if (y === h) {
              const snowLine = 36 + DEPTH_SHIFT + Math.floor(this.noise.noise2D(wx * 0.08, wz * 0.08) * 3);
              const rockyLine = 26 + DEPTH_SHIFT + Math.floor(this.noise.noise2D(wx * 0.07 + 40, wz * 0.07) * 2.5);
              if (biome === 'Volcano') {
                const ashRoll = this.noise.hash2D(wx, wz);
                if (isVolcanoCrater && h < lavaLevel) {
                  block = BlockType.MAGMA;
                } else if (ashRoll > 0.72) {
                  block = BlockType.VOLCANIC_ASH;
                } else if (ashRoll > 0.48) {
                  block = BlockType.VOLCANIC_ROCK;
                } else if (c.volcanoRaw > 0.475 && ashRoll < 0.25) {
                  block = BlockType.MAGMA;
                } else {
                  block = BlockType.BASALT;
                }
              } else if (h <= WATER_LEVEL - 1) {
                const bedRoll = this.noise.hash2D(wx, wz);
                if (biome === 'Swamp') {
                  block = BlockType.MUD;
                } else if (biome === 'Deep Ocean') {
                  block = bedRoll > 0.6 ? BlockType.GRAVEL : BlockType.STONE;
                } else if (biome === 'Ocean') {
                  block = bedRoll > 0.76 ? BlockType.CLAY : BlockType.SAND;
                } else {
                  block = bedRoll > 0.65 ? BlockType.CLAY : BlockType.GRAVEL;
                }
              } else if (biome === 'Beach' || (h <= WATER_LEVEL + 1 && biome !== 'Mountains' && biome !== 'Snowy Mountains' && biome !== 'Swamp')) {
                block = this.noise.hash2D(wx + 7, wz - 3) > 0.88 ? BlockType.GRAVEL : BlockType.SAND;
              } else if (biome === 'Desert') {
                block = this.noise.noise2D(wx * 0.03, wz * 0.03) > 0.35 ? BlockType.RED_SAND : BlockType.SAND;
              } else if (biome === 'Snowy Plains' || biome === 'Snowy Mountains' || h >= snowLine) {
                block = biome === 'Snowy Mountains' && this.noise.hash2D(wx, wz) > 0.86 ? BlockType.PACKED_ICE : BlockType.SNOW;
              } else if (biome === 'Mountains' && h >= rockyLine) {
                block = this.noise.hash2D(wx, wz) > 0.82 ? BlockType.ANDESITE : BlockType.STONE;
              } else if (biome === 'Swamp') {
                block = this.noise.hash2D(wx, wz) > 0.52 ? BlockType.MUD : BlockType.GRASS;
              } else if (biome === 'Jungle' && this.noise.hash2D(wx + 5, wz - 5) > 0.78) {
                block = BlockType.MOSS;
              } else {
                block = BlockType.GRASS;
              }
            } else if (y >= h - 3) {
              if (biome === 'Volcano') {
                block = y === h - 1 ? BlockType.BASALT : BlockType.VOLCANIC_ROCK;
              } else if (biome === 'Desert' || biome === 'Beach' || h <= WATER_LEVEL + 1) {
                block = biome === 'Desert' && y <= h - 2 ? BlockType.SANDSTONE : BlockType.SAND;
              } else if (biome === 'Swamp') {
                block = BlockType.MUD;
              } else if ((biome === 'Mountains' || biome === 'Snowy Mountains') && h >= 27 + DEPTH_SHIFT) {
                block = BlockType.STONE;
              } else {
                block = BlockType.DIRT;
              }
            } else {
              // Multi-layer underground geology with distinct strata + 6-tier ore veins + Volcanic Ore
              block = biome === 'Volcano' && y > h - 16 ? BlockType.VOLCANIC_ROCK : BlockType.STONE;
              const strataN = this.caveNoise.noise3D(wx * 0.07 - 30, y * 0.11, wz * 0.07 + 30);
              const oreN = this.caveNoise.noise3D(wx * 0.16, y * 0.16, wz * 0.16);
              const deepN = this.caveNoise.noise3D(wx * 0.22 + 50, y * 0.22, wz * 0.22);
              const gemN = this.caveNoise.noise3D(wx * 0.27 - 90, y * 0.27 + 40, wz * 0.27);

              if (y <= 20) {
                if (y <= 14 && gemN > 0.56) {
                  block = BlockType.CRYSTAL_ORE;
                } else if (biome === 'Volcano' && oreN > 0.44) {
                  block = BlockType.VOLCANIC_ORE;
                } else if (y <= 18 && gemN < -0.52) {
                  block = BlockType.DIAMOND_ORE;
                } else if ((biome === 'Mountains' || biome === 'Snowy Mountains') && deepN < -0.55) {
                  block = BlockType.EMERALD_ORE;
                } else if (deepN > 0.52) {
                  block = BlockType.GOLD_ORE;
                } else if (oreN > 0.53) {
                  block = BlockType.REDSTONE_ORE;
                } else if (gemN > 0.51) {
                  block = BlockType.LAPIS_ORE;
                } else if (y <= 10 && strataN > 0.52) {
                  block = BlockType.OBSIDIAN;
                } else if (strataN < -0.28) {
                  block = BlockType.ANDESITE;
                } else if (strataN > 0.34) {
                  block = BlockType.GRANITE;
                } else if (oreN < -0.49) {
                  block = BlockType.IRON_ORE;
                }
              } else if (y <= 44) {
                if (biome === 'Volcano' && oreN > 0.48) {
                  block = BlockType.VOLCANIC_ORE;
                } else if (y <= 26 && gemN < -0.56) {
                  block = BlockType.DIAMOND_ORE;
                } else if (y <= 34 && (biome === 'Mountains' || biome === 'Snowy Mountains') && deepN < -0.57) {
                  block = BlockType.EMERALD_ORE;
                } else if (y <= 36 && deepN > 0.54) {
                  block = BlockType.GOLD_ORE;
                } else if (y <= 38 && oreN > 0.54) {
                  block = BlockType.REDSTONE_ORE;
                } else if (y <= 42 && gemN > 0.52) {
                  block = BlockType.LAPIS_ORE;
                } else if (oreN < -0.46) {
                  block = BlockType.IRON_ORE;
                } else if (deepN > 0.47) {
                  block = BlockType.COPPER_ORE;
                } else if (strataN < -0.34) {
                  block = BlockType.DIORITE;
                } else if (strataN > 0.36) {
                  block = BlockType.GRANITE;
                } else if (gemN < -0.36 && gemN > -0.43) {
                  block = BlockType.ANDESITE;
                }
              } else {
                if (oreN < -0.47) {
                  block = BlockType.IRON_ORE;
                } else if (deepN > 0.47) {
                  block = BlockType.COPPER_ORE;
                } else if (oreN > 0.41) {
                  block = BlockType.COAL_ORE;
                } else if (strataN > 0.44 && y >= h - 14) {
                  block = BlockType.GRAVEL;
                } else if (strataN < -0.46 && y >= h - 12) {
                  block = BlockType.DIRT;
                } else if (biome === 'River' && y >= h - 9 && deepN < -0.38) {
                  block = BlockType.CLAY;
                } else if (oreN < -0.34 && oreN > -0.4) {
                  block = BlockType.GRANITE;
                } else if (deepN < -0.38 && deepN > -0.44) {
                  block = BlockType.DIORITE;
                } else if (gemN < -0.35 && gemN > -0.41) {
                  block = BlockType.ANDESITE;
                }
              }
            }

            // Deep multi-level 3D cave network + magma chamber lava pools at y <= 10
            if (y > 2 && y < h - 2 && y < WATER_LEVEL + 10) {
              const c1 = this.caveNoise.noise3D(wx * 0.048, y * 0.068, wz * 0.048);
              const c2 = this.caveNoise.noise3D((wx + 120) * 0.055, y * 0.072, (wz - 80) * 0.055);
              const caveWidth = y < 32 ? 0.068 : 0.056;
              const caveHeight = y < 32 ? 0.088 : 0.075;
              const isRiverOrOcean = (biome === 'River' || biome === 'Ocean' || biome === 'Deep Ocean') && y > h - 6;
              if (!isRiverOrOcean && Math.abs(c1) < caveWidth && Math.abs(c2) < caveHeight) {
                block = y <= 9 ? BlockType.LAVA : BlockType.AIR;
              }
            }
          } else if (isVolcanoCrater && y <= lavaLevel) {
            block = BlockType.LAVA;
          } else if (y <= WATER_LEVEL) {
            block = BlockType.WATER;
          }

          blocks[VoxelWorld.index(lx, y, lz)] = block;
          if (block === BlockType.LAVA && y === lavaLevel) {
            // Register surface crater lava glow sparingly for warm volcanic light
            if ((wx & 3) === 0 && (wz & 3) === 0) {
              this.torchPositions.set(VoxelWorld.blockKey(wx, y, wz), new THREE.Vector3(wx + 0.5, y + 0.85, wz + 0.5));
            }
          }
        }
      }
    }

    // 2. Biome-adapted trees, coral reefs, kelp, cacti, wildflowers, reeds, lily pads & glow flora
    for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
      for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
        const wx = baseX + lx;
        const wz = baseZ + lz;
        const h = heights[lz * CHUNK_SIZE + lx];
        const biome = biomes[lz * CHUNK_SIZE + lx];
        const r = this.noise.hash2D(wx, wz);

        // Underwater ocean ecosystems (Kelp & Coral Reefs)
        if ((biome === 'Ocean' || biome === 'Deep Ocean') && h < WATER_LEVEL - 2) {
          if (biome === 'Ocean' && h > WATER_LEVEL - 14 && r > 0.935) {
            const coralPick = this.noise.hash2D(wx + 11, wz - 7);
            blocks[VoxelWorld.index(lx, h, lz)] =
              coralPick > 0.66 ? BlockType.CORAL_PINK : coralPick > 0.33 ? BlockType.CORAL_BLUE : BlockType.CORAL_GOLD;
          } else if (r < 0.08) {
            const kelpH = Math.min(WATER_LEVEL - h - 1, 2 + Math.floor(r * 50));
            for (let dy = 1; dy <= kelpH; dy++) {
              const idx = VoxelWorld.index(lx, h + dy, lz);
              if (blocks[idx] === BlockType.WATER) blocks[idx] = BlockType.KELP;
            }
          }
          continue;
        }

        // Floating Swamp & River Lily Pads
        if ((biome === 'Swamp' || biome === 'River') && h < WATER_LEVEL && blocks[VoxelWorld.index(lx, WATER_LEVEL, lz)] === BlockType.WATER && r > 0.93) {
          if (blocks[VoxelWorld.index(lx, WATER_LEVEL + 1, lz)] === BlockType.AIR) {
            blocks[VoxelWorld.index(lx, WATER_LEVEL + 1, lz)] = BlockType.LILY_PAD;
          }
          continue;
        }

        if (h <= WATER_LEVEL || h >= CHUNK_HEIGHT - 12) continue;

        const surf = blocks[VoxelWorld.index(lx, h, lz)];

        // Arid Desert flora
        if (biome === 'Desert') {
          if (r > 0.986 && (surf === BlockType.SAND || surf === BlockType.RED_SAND)) {
            const cHeight = 2 + Math.floor(this.noise.hash2D(wx + 13, wz) * 2);
            for (let dy = 1; dy <= cHeight; dy++) {
              blocks[VoxelWorld.index(lx, h + dy, lz)] = BlockType.CACTUS;
            }
          } else if (r < 0.015) {
            blocks[VoxelWorld.index(lx, h + 1, lz)] = BlockType.DEAD_BUSH;
          }
          continue;
        }

        // Volcanic embers & glowing flora pockets
        if (biome === 'Volcano') {
          if (r < 0.008 && surf !== BlockType.MAGMA) {
            blocks[VoxelWorld.index(lx, h + 1, lz)] = BlockType.DEAD_BUSH;
          }
          continue;
        }

        // Beach palms & waterside reeds
        if (biome === 'Beach' && surf === BlockType.SAND) {
          if (r > 0.984 && h >= WATER_LEVEL + 1) {
            const palmH = 5 + Math.floor(this.noise.hash2D(wx + 7, wz) * 3);
            for (let dy = 1; dy <= palmH; dy++) {
              blocks[VoxelWorld.index(lx, h + dy, lz)] = BlockType.PALM_WOOD;
            }
            const topY = h + palmH;
            for (const [dx, dz] of [[-2, 0], [-1, 0], [1, 0], [2, 0], [0, -2], [0, -1], [0, 1], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
              const tx = lx + dx;
              const tz = lz + dz;
              if (tx >= 0 && tx < CHUNK_SIZE && tz >= 0 && tz < CHUNK_SIZE) {
                const ty = topY + (Math.abs(dx) + Math.abs(dz) > 2 ? 0 : 1);
                if (blocks[VoxelWorld.index(tx, ty, tz)] === BlockType.AIR) {
                  blocks[VoxelWorld.index(tx, ty, tz)] = BlockType.PALM_LEAVES;
                }
              }
            }
          } else if (r < 0.025 && h === WATER_LEVEL + 1) {
            blocks[VoxelWorld.index(lx, h + 1, lz)] = BlockType.REEDS;
          }
          continue;
        }

        // Biome-driven trees
        const bDef = BIOME_DEFS[biome];
        const canGrowTree =
          bDef.treeDensity > 0 &&
          (surf === BlockType.GRASS || surf === BlockType.DIRT || surf === BlockType.MOSS || surf === BlockType.MUD || surf === BlockType.SNOW);

        if (canGrowTree && r > 1 - bDef.treeDensity) {
          let trunkType = bDef.woodType;
          let leafType = bDef.leafType;
          if (biome === 'Forest') {
            const woodRoll = this.noise.hash2D(wx + 99, wz - 31);
            if (woodRoll > 0.72) trunkType = BlockType.BIRCH_WOOD;
          }

          const isJungle = biome === 'Jungle';
          const isTaiga = biome === 'Taiga' || biome === 'Snowy Plains' || biome === 'Snowy Mountains';
          const trunkHeight = isJungle
            ? 7 + Math.floor(this.noise.hash2D(wx - 7, wz + 19) * 4)
            : 4 + Math.floor(this.noise.hash2D(wx - 7, wz + 19) * 3);

          for (let dy = 1; dy <= trunkHeight; dy++) {
            const ty = h + dy;
            if (ty < CHUNK_HEIGHT - 1) {
              blocks[VoxelWorld.index(lx, ty, lz)] = trunkType;
            }
          }

          const topY = h + trunkHeight;
          for (let dy = -1; dy <= 2; dy++) {
            const radius = isTaiga ? (dy === 2 ? 0 : dy === 1 ? 1 : 2) : dy === 2 ? 1 : 2;
            for (let dz = -radius; dz <= radius; dz++) {
              for (let dx = -radius; dx <= radius; dx++) {
                if (dx === 0 && dz === 0 && dy <= 0) continue;
                if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && (dy === 0 || (dx + dz) % 2 === 0)) continue;
                const tx = lx + dx;
                const ty = topY + dy;
                const tz = lz + dz;
                if (tx >= 0 && tx < CHUNK_SIZE && tz >= 0 && tz < CHUNK_SIZE && ty > 0 && ty < CHUNK_HEIGHT) {
                  const idx = VoxelWorld.index(tx, ty, tz);
                  if (blocks[idx] === BlockType.AIR) blocks[idx] = leafType;
                }
              }
            }
          }
          continue;
        }

        // Ground flora (tall grass, ferns, wildflowers, reeds, bioluminescent glow flora)
        if (surf === BlockType.GRASS || surf === BlockType.MOSS || surf === BlockType.MUD) {
          if ((biome === 'Swamp' || biome === 'River') && h === WATER_LEVEL + 1 && r < 0.08) {
            blocks[VoxelWorld.index(lx, h + 1, lz)] = BlockType.REEDS;
          } else if ((biome === 'Swamp' || biome === 'Jungle' || biome === 'Dense Forest') && r < 0.012) {
            blocks[VoxelWorld.index(lx, h + 1, lz)] = BlockType.GLOW_FLORA;
          } else if ((biome === 'Jungle' || biome === 'Taiga' || biome === 'Dense Forest') && r < 0.075) {
            blocks[VoxelWorld.index(lx, h + 1, lz)] = BlockType.FERN;
          } else if ((biome === 'Plains' || biome === 'Forest' || biome === 'Jungle') && r < 0.018) {
            blocks[VoxelWorld.index(lx, h + 1, lz)] = BlockType.WILDFLOWER;
          } else if ((biome === 'Plains' || biome === 'Savanna' || biome === 'Forest' || biome === 'Jungle') && r < 0.11) {
            blocks[VoxelWorld.index(lx, h + 1, lz)] = BlockType.TALL_GRASS;
          } else if (r < 0.004 && (biome === 'Plains' || biome === 'Forest' || biome === 'Jungle')) {
            blocks[VoxelWorld.index(lx, h + 1, lz)] = r < 0.002 ? BlockType.PUMPKIN : BlockType.MELON;
          }
        }
      }
    }
    }

    // 2a. Deterministic macro-grid landmark structures (Overworld 16 biomes / Inferno 8 biomes; Void & End use dedicated populators)
    const structBlocks =
      this.dimension === 'void' || this.dimension === 'end'
        ? []
        : getChunkStructureBlocks(cx, cz, {
            seed: this.seed,
            dimension: this.dimension,
            getBiomeAt: (wx, wz) => this.getBiomeAt(wx, wz),
            getTerrainHeight: (wx, wz) => this.getTerrainHeight(wx, wz),
            waterLevel: WATER_LEVEL,
            chunkSize: CHUNK_SIZE,
            chunkHeight: CHUNK_HEIGHT,
          });
    for (let i = 0; i < structBlocks.length; i++) {
      const sb = structBlocks[i];
      const lx = sb.wx - baseX;
      const lz = sb.wz - baseZ;
      if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE && sb.wy >= 1 && sb.wy < CHUNK_HEIGHT - 1) {
        blocks[VoxelWorld.index(lx, sb.wy, lz)] = sb.block;
        if (BLOCK_DEFS[sb.block]?.lightEmit) {
          this.torchPositions.set(
            VoxelWorld.blockKey(sb.wx, sb.wy, sb.wz),
            new THREE.Vector3(sb.wx + 0.5, sb.wy + 0.75, sb.wz + 0.5)
          );
        }
      }
    }

    // 2b. Optional Add-on surface structures (safe interior placement, never touches saved blocks)
    if (this.addonStructures.length > 0) {
      const lx = 7;
      const lz = 7;
      const h = heights[lz * CHUNK_SIZE + lx];
      const biome = biomes[lz * CHUNK_SIZE + lx];
      if (h > WATER_LEVEL + 1 && h < CHUNK_HEIGHT - 16) {
        const structHash = this.noise.hash2D(cx * 31 + 17, cz * 47 - 23);
        for (let i = 0; i < this.addonStructures.length; i++) {
          const st = this.addonStructures[i];
          if (st.biomes.length > 0 && !st.biomes.includes(biome)) continue;
          const threshold = 1 - Math.max(0.01, Math.min(0.25, st.rarity));
          const roll = (structHash + i * 0.173) % 1;
          if (roll > threshold) {
            for (const part of st.blocks) {
              const tx = lx + part.dx;
              const ty = h + part.dy;
              const tz = lz + part.dz;
              if (
                tx >= 0 && tx < CHUNK_SIZE &&
                tz >= 0 && tz < CHUNK_SIZE &&
                ty > 1 && ty < CHUNK_HEIGHT - 1
              ) {
                blocks[VoxelWorld.index(tx, ty, tz)] = part.block;
                if (BLOCK_DEFS[part.block]?.lightEmit) {
                  const wx = baseX + tx;
                  const wz = baseZ + tz;
                  this.torchPositions.set(
                    VoxelWorld.blockKey(wx, ty, wz),
                    new THREE.Vector3(wx + 0.5, ty + 0.75, wz + 0.5)
                  );
                }
              }
            }
            break;
          }
        }
      }
    }

    // 2c. Deterministic Overworld underground Stronghold End Portal Rooms
    if (this.dimension === 'overworld') {
      stampStrongholdInChunk(
        this.seed,
        blocks,
        VoxelWorld.index,
        baseX,
        baseZ,
        CHUNK_SIZE,
        CHUNK_HEIGHT
      );
    }

    // 3. Apply any player-modified blocks in this chunk via O(1) chunk bucket lookup
    const cKey = VoxelWorld.chunkKey(cx, cz);
    const chunkMods = this.modifiedByChunk.get(cKey);
    if (chunkMods) {
      for (let i = 0; i < chunkMods.length; i++) {
        const m = chunkMods[i];
        blocks[VoxelWorld.index(m.lx, m.wy, m.lz)] = m.type;
      }
    }

    return {
      cx,
      cz,
      key: cKey,
      blocks,
      opaqueMesh: null,
      waterMesh: null,
      lavaMesh: null,
      portalMesh: null,
      endPortalMesh: null,
      dirty: true,
    };
  }

  public getBlock(wx: number, wy: number, wz: number): BlockType {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return BlockType.AIR;
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const chunk = this.chunks.get(VoxelWorld.chunkKey(cx, cz));
    if (!chunk) {
      // Quick fallback check in modified map
      const mod = this.modifiedBlocks.get(VoxelWorld.blockKey(wx, wy, wz));
      if (mod !== undefined) return mod;
      return BlockType.AIR;
    }
    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return chunk.blocks[VoxelWorld.index(lx, wy, lz)] as BlockType;
  }

  public setBlock(wx: number, wy: number, wz: number, type: BlockType): boolean {
    if (wy < 1 || wy >= CHUNK_HEIGHT - 1) return false;
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const key = VoxelWorld.chunkKey(cx, cz);
    const chunk = this.chunks.get(key);
    if (!chunk) return false;

    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const idx = VoxelWorld.index(lx, wy, lz);
    const prev = chunk.blocks[idx] as BlockType;
    if (prev === type) return false;

    chunk.blocks[idx] = type;
    chunk.dirty = true;

    const bKey = VoxelWorld.blockKey(wx, wy, wz);
    this.modifiedBlocks.set(bKey, type);
    this.indexModifiedBlock(wx, wy, wz, type);

    if (BLOCK_DEFS[type]?.lightEmit) {
      this.torchPositions.set(bKey, new THREE.Vector3(wx + 0.5, wy + 0.75, wz + 0.5));
    } else if (BLOCK_DEFS[prev]?.lightEmit) {
      this.torchPositions.delete(bKey);
    }

    // Mark adjacent chunks dirty if editing on border
    if (lx === 0) this.markDirty(cx - 1, cz);
    if (lx === CHUNK_SIZE - 1) this.markDirty(cx + 1, cz);
    if (lz === 0) this.markDirty(cx, cz - 1);
    if (lz === CHUNK_SIZE - 1) this.markDirty(cx, cz + 1);

    // Rebuild edited chunk (plus border neighbors if touched) immediately for responsive breaks/places
    this.rebuildDirtyChunks(3, cx, cz);
    return true;
  }

  private markDirty(cx: number, cz: number) {
    const c = this.chunks.get(VoxelWorld.chunkKey(cx, cz));
    if (c) c.dirty = true;
  }

  private isOpaqueOccluder(wx: number, wy: number, wz: number): boolean {
    const b = this.getBlock(wx, wy, wz);
    return b !== BlockType.AIR && !isBlockTransparent(b);
  }

  private buildChunkMesh(chunk: Chunk) {
    const oPos: number[] = [];
    const oNorm: number[] = [];
    const oUv: number[] = [];
    const oCol: number[] = [];
    const oIdx: number[] = [];

    const wPos: number[] = [];
    const wNorm: number[] = [];
    const wUv: number[] = [];
    const wCol: number[] = [];
    const wIdx: number[] = [];

    const lPos: number[] = [];
    const lUv: number[] = [];
    const lIdx: number[] = [];

    const pPos: number[] = [];
    const pUv: number[] = [];
    const pIdx: number[] = [];

    const epPos: number[] = [];
    const epUv: number[] = [];
    const epIdx: number[] = [];

    const baseX = chunk.cx * CHUNK_SIZE;
    const baseZ = chunk.cz * CHUNK_SIZE;
    const blocks = chunk.blocks;

    // Cache 3x3 chunk block arrays once per rebuild (zero string allocs / Map lookups in inner loop)
    const neighborBlocks: Array<Uint8Array | null> = new Array(9);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) {
          neighborBlocks[4] = blocks;
        } else {
          const nc = this.chunks.get(VoxelWorld.chunkKey(chunk.cx + dx, chunk.cz + dz));
          neighborBlocks[(dz + 1) * 3 + (dx + 1)] = nc ? nc.blocks : null;
        }
      }
    }

    const sampleLocalBlock = (sx: number, sy: number, sz: number): BlockType => {
      if (sy < 0 || sy >= CHUNK_HEIGHT) return BlockType.AIR;
      let gx = 1;
      let gz = 1;
      if (sx < 0) {
        gx = 0;
        sx += CHUNK_SIZE;
      } else if (sx >= CHUNK_SIZE) {
        gx = 2;
        sx -= CHUNK_SIZE;
      }
      if (sz < 0) {
        gz = 0;
        sz += CHUNK_SIZE;
      } else if (sz >= CHUNK_SIZE) {
        gz = 2;
        sz -= CHUNK_SIZE;
      }
      const target = neighborBlocks[gz * 3 + gx];
      if (!target) return BlockType.AIR;
      return target[VoxelWorld.index(sx, sy, sz)] as BlockType;
    };

    const isLocalOpaqueOccluder = (sx: number, sy: number, sz: number): number => {
      const b = sampleLocalBlock(sx, sy, sz);
      return b !== BlockType.AIR && !isBlockTransparent(b) ? 1 : 0;
    };

    // Lazy per-column biome cache avoids up to 4x redundant noise samples per grass/leaf face
    const colBiomes = new Array<BiomeType | undefined>(CHUNK_SIZE * CHUNK_SIZE);
    const getColBiome = (lx: number, lz: number, wx: number, wz: number): BiomeType => {
      const ci = lz * CHUNK_SIZE + lx;
      let b = colBiomes[ci];
      if (b === undefined) {
        b = this.getBiomeAt(wx, wz);
        colBiomes[ci] = b;
      }
      return b;
    };

    let oVertCount = 0;
    let wVertCount = 0;
    let lVertCount = 0;
    let pVertCount = 0;
    let epVertCount = 0;

    for (let y = 0; y < CHUNK_HEIGHT; y++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const type = blocks[VoxelWorld.index(lx, y, lz)] as BlockType;
          if (type === BlockType.AIR) continue;

          const wx = baseX + lx;
          const wz = baseZ + lz;
          const def = BLOCK_DEFS[type];

          // Special miniature 3D geometry for Torches
          if (type === BlockType.TORCH) {
            const [u0, v0, u1, v1] = getTileUVs(def.tiles.side);
            const minX = lx + 0.41;
            const maxX = lx + 0.59;
            const minZ = lz + 0.41;
            const maxZ = lz + 0.59;
            const minY = y;
            const maxY = y + 0.68;

            const torchFaces: Array<{ n: [number, number, number]; v: Array<[number, number, number]> }> = [
              { n: [0, 0, 1], v: [[minX, minY, maxZ], [maxX, minY, maxZ], [maxX, maxY, maxZ], [minX, maxY, maxZ]] },
              { n: [0, 0, -1], v: [[maxX, minY, minZ], [minX, minY, minZ], [minX, maxY, minZ], [maxX, maxY, minZ]] },
              { n: [1, 0, 0], v: [[maxX, minY, maxZ], [maxX, minY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ]] },
              { n: [-1, 0, 0], v: [[minX, minY, minZ], [minX, minY, maxZ], [minX, maxY, maxZ], [minX, maxY, minZ]] },
              { n: [0, 1, 0], v: [[minX, maxY, maxZ], [maxX, maxY, maxZ], [maxX, maxY, minZ], [minX, maxY, minZ]] },
            ];

            for (const tf of torchFaces) {
              for (let c = 0; c < 4; c++) {
                oPos.push(tf.v[c][0], tf.v[c][1], tf.v[c][2]);
                oNorm.push(tf.n[0], tf.n[1], tf.n[2]);
                oCol.push(1.15, 1.08, 0.95);
              }
              oUv.push(u0, v0, u1, v0, u1, v1, u0, v1);
              oIdx.push(oVertCount, oVertCount + 1, oVertCount + 2, oVertCount, oVertCount + 2, oVertCount + 3);
              oVertCount += 4;
            }
            continue;
          }

          // Animated double-sided Inferno Portal curtain (fallback only when 3D PortalVisualSystem is not mounted)
          if (type === BlockType.INFERNO_PORTAL) {
            if (!this.suppressFlatPortalQuads) {
              const adjX =
                this.getBlock(wx - 1, y, wz) === BlockType.INFERNO_PORTAL ||
                this.getBlock(wx + 1, y, wz) === BlockType.INFERNO_PORTAL ||
                this.getBlock(wx - 1, y, wz) === BlockType.OBSIDIAN ||
                this.getBlock(wx + 1, y, wz) === BlockType.OBSIDIAN;
              if (adjX) {
                // Sheet spans X axis, centered in Z
                const pz = lz + 0.5;
                pPos.push(lx, y, pz, lx + 1, y, pz, lx + 1, y + 1, pz, lx, y + 1, pz);
              } else {
                // Sheet spans Z axis, centered in X
                const px = lx + 0.5;
                pPos.push(px, y, lz, px, y, lz + 1, px, y + 1, lz + 1, px, y + 1, lz);
              }
              pUv.push(0, 0, 1, 0, 1, 1, 0, 1);
              pIdx.push(pVertCount, pVertCount + 1, pVertCount + 2, pVertCount, pVertCount + 2, pVertCount + 3);
              pVertCount += 4;
            }
            continue;
          }

          // Void Portal interior is rendered exclusively by the 3D world-space PortalVisualSystem
          if (type === BlockType.VOID_PORTAL) {
            continue;
          }

          // Animated horizontal End Portal starfield plane (sits flush inside 0.8125-tall frames)
          if (type === BlockType.END_PORTAL) {
            const py = y + 0.72;
            epPos.push(lx, py, lz + 1, lx + 1, py, lz + 1, lx + 1, py, lz, lx, py, lz);
            epUv.push(0, 0, 1, 0, 1, 1, 0, 1);
            epIdx.push(epVertCount, epVertCount + 1, epVertCount + 2, epVertCount, epVertCount + 2, epVertCount + 3);
            epVertCount += 4;
            continue;
          }

          // End Portal Frame authentic 13/16-height pedestal block
          if (type === BlockType.END_PORTAL_FRAME) {
            const hTop = y + 0.8125;
            for (let f = 0; f < FACES.length; f++) {
              const face = FACES[f];
              const [u0, v0, u1, v1] = getTileUVs(def.tiles[face.slot]);
              for (let c = 0; c < 4; c++) {
                const corner = face.corners[c];
                const cy = corner[1] === 1 ? hTop : y;
                oPos.push(lx + corner[0], cy, lz + corner[2]);
                oNorm.push(face.dir[0], face.dir[1], face.dir[2]);
                oUv.push(
                  face.uvs[c][0] === 0 ? u0 : u1,
                  face.uvs[c][1] === 0 ? v0 : v1
                );
                oCol.push(face.shade * 1.04, face.shade * 1.04, face.shade * 1.04);
              }
              oIdx.push(oVertCount, oVertCount + 1, oVertCount + 2, oVertCount, oVertCount + 2, oVertCount + 3);
              oVertCount += 4;
            }
            continue;
          }

          // Crossed-quad decorative flora & kelp
          if (
            type === BlockType.TALL_GRASS ||
            type === BlockType.FERN ||
            type === BlockType.WILDFLOWER ||
            type === BlockType.DEAD_BUSH ||
            type === BlockType.REEDS ||
            type === BlockType.KELP ||
            type === BlockType.GLOW_FLORA ||
            type === BlockType.GLOW_CAP ||
            type === BlockType.ASH_SHRUB ||
            type === BlockType.INFERNAL_FLOWER ||
            type === BlockType.SULFUR_REED ||
            type === BlockType.FROST_FERN
          ) {
            const [u0, v0, u1, v1] = getTileUVs(def.tiles.side);
            const p0 = [lx + 0.14, y, lz + 0.14];
            const p1 = [lx + 0.86, y, lz + 0.86];
            const p2 = [lx + 0.86, y + 0.92, lz + 0.86];
            const p3 = [lx + 0.14, y + 0.92, lz + 0.14];
            const q0 = [lx + 0.86, y, lz + 0.14];
            const q1 = [lx + 0.14, y, lz + 0.86];
            const q2 = [lx + 0.14, y + 0.92, lz + 0.86];
            const q3 = [lx + 0.86, y + 0.92, lz + 0.14];
            const glowBoost =
              type === BlockType.GLOW_FLORA ||
              type === BlockType.GLOW_CAP ||
              type === BlockType.INFERNAL_FLOWER ||
              type === BlockType.FROST_FERN
                ? 1.28
                : 0.96;
            const emitDoubleQuad = (a: number[], b: number[], c: number[], d: number[]) => {
              oPos.push(...a, ...b, ...c, ...d);
              oNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
              oUv.push(u0, v0, u1, v0, u1, v1, u0, v1);
              oCol.push(glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost);
              oIdx.push(oVertCount, oVertCount + 1, oVertCount + 2, oVertCount, oVertCount + 2, oVertCount + 3);
              oVertCount += 4;
              // Backface so plant is visible from all angles inside FrontSide atlas pass
              oPos.push(...b, ...a, ...d, ...c);
              oNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
              oUv.push(u1, v0, u0, v0, u0, v1, u1, v1);
              oCol.push(glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost, glowBoost);
              oIdx.push(oVertCount, oVertCount + 1, oVertCount + 2, oVertCount, oVertCount + 2, oVertCount + 3);
              oVertCount += 4;
            };
            emitDoubleQuad(p0, p1, p2, p3);
            emitDoubleQuad(q0, q1, q2, q3);
            continue;
          }

          // Flat floating Lily Pad quad
          if (type === BlockType.LILY_PAD) {
            const [u0, v0, u1, v1] = getTileUVs(def.tiles.top);
            const py = y + 0.04;
            oPos.push(lx + 0.06, py, lz + 0.94, lx + 0.94, py, lz + 0.94, lx + 0.94, py, lz + 0.06, lx + 0.06, py, lz + 0.06);
            oNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
            oUv.push(u0, v0, u1, v0, u1, v1, u0, v1);
            oCol.push(0.95, 1.0, 0.92, 0.95, 1.0, 0.92, 0.95, 1.0, 0.92, 0.95, 1.0, 0.92);
            oIdx.push(oVertCount, oVertCount + 1, oVertCount + 2, oVertCount, oVertCount + 2, oVertCount + 3);
            oVertCount += 4;
            continue;
          }

          const isWater = type === BlockType.WATER;
          const isLava = type === BlockType.LAVA;

          for (let f = 0; f < FACES.length; f++) {
            const face = FACES[f];
            const nlx = lx + face.dir[0];
            const ny = y + face.dir[1];
            const nlz = lz + face.dir[2];

            const neighbor = sampleLocalBlock(nlx, ny, nlz);

            if (isWater) {
              // Only render water faces next to AIR (or top face if above is not water)
              if (neighbor === BlockType.WATER) continue;
              if (neighbor !== BlockType.AIR && face.dir[1] <= 0) continue;

              const useDedicatedWater = this.waterTexture !== this.opaqueMaterial.map;
              const [u0, v0, u1, v1] = useDedicatedWater
                ? [0, 0, 1, 1]
                : getTileUVs(def.tiles[face.slot]);
              const yOffset = face.dir[1] === 1 ? -0.12 : 0;
              for (let c = 0; c < 4; c++) {
                const corner = face.corners[c];
                const cy = corner[1] === 1 ? y + 1 + yOffset : y;
                wPos.push(lx + corner[0], cy, lz + corner[2]);
                wNorm.push(face.dir[0], face.dir[1], face.dir[2]);
                const cu = useDedicatedWater
                  ? face.uvs[c][0]
                  : face.uvs[c][0] === 0
                    ? u0
                    : u1;
                const cv = useDedicatedWater
                  ? face.uvs[c][1]
                  : face.uvs[c][1] === 0
                    ? v0
                    : v1;
                wUv.push(cu, cv);
                wCol.push(face.shade, face.shade, face.shade);
              }
              wIdx.push(wVertCount, wVertCount + 1, wVertCount + 2, wVertCount, wVertCount + 2, wVertCount + 3);
              wVertCount += 4;
            } else if (isLava) {
              if (neighbor === BlockType.LAVA) continue;
              if (neighbor !== BlockType.AIR && face.dir[1] <= 0) continue;
              const yOffset = face.dir[1] === 1 ? -0.1 : 0;
              for (let c = 0; c < 4; c++) {
                const corner = face.corners[c];
                const cy = corner[1] === 1 ? y + 1 + yOffset : y;
                lPos.push(lx + corner[0], cy, lz + corner[2]);
                lUv.push(face.uvs[c][0], face.uvs[c][1]);
              }
              lIdx.push(lVertCount, lVertCount + 1, lVertCount + 2, lVertCount, lVertCount + 2, lVertCount + 3);
              lVertCount += 4;
            } else {
              // Cull hidden faces between opaque neighbors
              if (neighbor !== BlockType.AIR) {
                const nDef = BLOCK_DEFS[neighbor];
                if (!nDef.transparent) continue;
                // Avoid interior faces between identical glass blocks
                if (type === BlockType.GLASS && neighbor === BlockType.GLASS) continue;
              }

              const tileIdx = def.tiles[face.slot];
              const [u0, v0, u1, v1] = getTileUVs(tileIdx);

              // Compute smooth vertex ambient occlusion for each of the 4 corners
              const aoValues: [number, number, number, number] = [1, 1, 1, 1];
              for (let c = 0; c < 4; c++) {
                const corner = face.corners[c];
                // Determine sign along U and V axes (-1 or +1)
                const su = face.uvs[c][0] === 0 ? -1 : 1;
                const sv = face.uvs[c][1] === 0 ? -1 : 1;

                const s1 = isLocalOpaqueOccluder(
                  nlx + face.aoAxisU[0] * su,
                  ny + face.aoAxisU[1] * su,
                  nlz + face.aoAxisU[2] * su
                );
                const s2 = isLocalOpaqueOccluder(
                  nlx + face.aoAxisV[0] * sv,
                  ny + face.aoAxisV[1] * sv,
                  nlz + face.aoAxisV[2] * sv
                );
                const cr =
                  s1 && s2
                    ? 1
                    : isLocalOpaqueOccluder(
                        nlx + face.aoAxisU[0] * su + face.aoAxisV[0] * sv,
                        ny + face.aoAxisU[1] * su + face.aoAxisV[1] * sv,
                        nlz + face.aoAxisU[2] * su + face.aoAxisV[2] * sv
                      );

                const occ = s1 + s2 + cr; // 0..3
                aoValues[c] = Math.max(0.32, 1 - occ * this.aoStrength);

                oPos.push(lx + corner[0], y + corner[1], lz + corner[2]);
                oNorm.push(face.dir[0], face.dir[1], face.dir[2]);
                const cu = face.uvs[c][0] === 0 ? u0 : u1;
                const cv = face.uvs[c][1] === 0 ? v0 : v1;
                oUv.push(cu, cv);

                const light = face.shade * aoValues[c];
                // Natural biome tint on grass top and canopy leaves + tinted timber planks
                if (
                  (type === BlockType.GRASS && face.slot === 'top') ||
                  type === BlockType.LEAVES ||
                  type === BlockType.JUNGLE_LEAVES ||
                  type === BlockType.ACACIA_LEAVES ||
                  type === BlockType.SPRUCE_LEAVES ||
                  type === BlockType.PALM_LEAVES ||
                  type === BlockType.SWAMP_LEAVES
                ) {
                  const biomeDef = BIOME_DEFS[getColBiome(lx, lz, wx, wz)];
                  const tArr = type === BlockType.GRASS ? biomeDef.grassTint : biomeDef.foliageTint;
                  const variation = this.foliageDetail
                    ? Math.sin(wx * 0.37 + wz * 0.53) * 0.03
                    : 0;
                  let tintR = THREE.MathUtils.clamp(tArr[0] + variation, 0.65, 1.18);
                  let tintG = THREE.MathUtils.clamp(tArr[1] + variation, 0.65, 1.2);
                  let tintB = THREE.MathUtils.clamp(tArr[2], 0.5, 1.08);
                  if (this.customFoliageTint) {
                    tintR = tintR * 0.45 + this.customFoliageTint.r * 0.72;
                    tintG = tintG * 0.45 + this.customFoliageTint.g * 0.72;
                    tintB = tintB * 0.45 + this.customFoliageTint.b * 0.72;
                  }
                  oCol.push(light * tintR, light * tintG, light * tintB);
                } else if (type === BlockType.ACACIA_PLANKS) {
                  oCol.push(light * 1.06, light * 0.64, light * 0.44);
                } else if (type === BlockType.SWAMP_PLANKS) {
                  oCol.push(light * 0.62, light * 0.56, light * 0.46);
                } else if (type === BlockType.PALM_PLANKS) {
                  oCol.push(light * 1.08, light * 0.96, light * 0.72);
                } else if (type === BlockType.MAGMA || type === BlockType.VOLCANIC_ORE || type === BlockType.IGNITE_ORE) {
                  const boost = 1.24;
                  oCol.push(Math.min(1.32, light * boost), light * 0.94, light * 0.82);
                } else if (type === BlockType.GLOWING_OBSIDIAN || type === BlockType.EMBER_LAMP || type === BlockType.EMBER_LEAVES) {
                  oCol.push(Math.min(1.35, light * 1.28), Math.min(1.2, light * 1.05), light * 0.88);
                } else if (type === BlockType.CRIMSON_CRYSTAL) {
                  oCol.push(Math.min(1.35, light * 1.3), light * 0.88, Math.min(1.2, light * 1.02));
                } else if (type === BlockType.RIME_ICE || type === BlockType.FROST_OBSIDIAN) {
                  oCol.push(light * 0.92, Math.min(1.28, light * 1.16), Math.min(1.35, light * 1.32));
                } else {
                  oCol.push(light, light, light);
                }
              }

              // Flip quad diagonal to eliminate AO interpolation artifacts
              if (aoValues[0] + aoValues[2] > aoValues[1] + aoValues[3]) {
                oIdx.push(oVertCount, oVertCount + 1, oVertCount + 2, oVertCount, oVertCount + 2, oVertCount + 3);
              } else {
                oIdx.push(oVertCount + 1, oVertCount + 2, oVertCount + 3, oVertCount + 1, oVertCount + 3, oVertCount);
              }
              oVertCount += 4;
            }
          }
        }
      }
    }

    // Dispose old meshes
    if (chunk.opaqueMesh) {
      this.group.remove(chunk.opaqueMesh);
      chunk.opaqueMesh.geometry.dispose();
      chunk.opaqueMesh = null;
    }
    if (chunk.waterMesh) {
      this.group.remove(chunk.waterMesh);
      chunk.waterMesh.geometry.dispose();
      chunk.waterMesh = null;
    }
    if (chunk.lavaMesh) {
      this.group.remove(chunk.lavaMesh);
      chunk.lavaMesh.geometry.dispose();
      chunk.lavaMesh = null;
    }
    if (chunk.portalMesh) {
      this.group.remove(chunk.portalMesh);
      chunk.portalMesh.geometry.dispose();
      chunk.portalMesh = null;
    }
    if (chunk.endPortalMesh) {
      this.group.remove(chunk.endPortalMesh);
      chunk.endPortalMesh.geometry.dispose();
      chunk.endPortalMesh = null;
    }

    if (oPos.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(oPos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(oNorm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(oUv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(oCol, 3));
      geo.setIndex(oIdx);
      geo.computeBoundingSphere();

      const mesh = new THREE.Mesh(geo, this.opaqueMaterial);
      mesh.position.set(baseX, 0, baseZ);
      mesh.castShadow = this.castShadows;
      mesh.receiveShadow = this.castShadows;
      this.group.add(mesh);
      chunk.opaqueMesh = mesh;
    }

    if (wPos.length > 0) {
      const wGeo = new THREE.BufferGeometry();
      wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
      wGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wNorm, 3));
      wGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
      wGeo.setAttribute('color', new THREE.Float32BufferAttribute(wCol, 3));
      wGeo.setIndex(wIdx);
      wGeo.computeBoundingSphere();

      const wMesh = new THREE.Mesh(wGeo, this.waterMaterial);
      wMesh.position.set(baseX, 0, baseZ);
      wMesh.renderOrder = 2;
      this.group.add(wMesh);
      chunk.waterMesh = wMesh;
    }

    if (lPos.length > 0) {
      const lGeo = new THREE.BufferGeometry();
      lGeo.setAttribute('position', new THREE.Float32BufferAttribute(lPos, 3));
      lGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lUv, 2));
      lGeo.setIndex(lIdx);
      lGeo.computeBoundingSphere();

      const lMesh = new THREE.Mesh(lGeo, this.lavaMaterial);
      lMesh.position.set(baseX, 0, baseZ);
      lMesh.renderOrder = 1;
      this.group.add(lMesh);
      chunk.lavaMesh = lMesh;
    }

    if (pPos.length > 0) {
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.Float32BufferAttribute(pPos, 3));
      pGeo.setAttribute('uv', new THREE.Float32BufferAttribute(pUv, 2));
      pGeo.setIndex(pIdx);
      pGeo.computeBoundingSphere();

      const pMesh = new THREE.Mesh(pGeo, this.portalMaterial);
      pMesh.position.set(baseX, 0, baseZ);
      pMesh.renderOrder = 3;
      this.group.add(pMesh);
      chunk.portalMesh = pMesh;
    }

    if (epPos.length > 0) {
      const epGeo = new THREE.BufferGeometry();
      epGeo.setAttribute('position', new THREE.Float32BufferAttribute(epPos, 3));
      epGeo.setAttribute('uv', new THREE.Float32BufferAttribute(epUv, 2));
      epGeo.setIndex(epIdx);
      epGeo.computeBoundingSphere();

      const epMesh = new THREE.Mesh(epGeo, this.endPortalMaterial);
      epMesh.position.set(baseX, 0, baseZ);
      epMesh.renderOrder = 3;
      this.group.add(epMesh);
      chunk.endPortalMesh = epMesh;
    }

    chunk.dirty = false;
  }

  public updateChunksAround(
    playerPos: THREE.Vector3,
    renderDistance: number,
    maxBuildsPerFrame = 2,
    velocity?: THREE.Vector3,
    frameBudgetMs?: number
  ) {
    const pcx = Math.floor(playerPos.x / CHUNK_SIZE);
    const pcz = Math.floor(playerPos.z / CHUNK_SIZE);
    const speedSq = velocity ? velocity.x * velocity.x + velocity.z * velocity.z : 0;
    const isMovingFast = speedSq > 36;
    const velLen = isMovingFast ? Math.sqrt(speedSq) : 1;
    const vnx = isMovingFast && velocity ? velocity.x / velLen : 0;
    const vnz = isMovingFast && velocity ? velocity.z / velLen : 0;

    // 1. Prioritize closest missing chunks (biased ahead along velocity when flying/sprinting)
    const missingCoords: Array<{ cx: number; cz: number; score: number }> = [];
    for (let dz = -renderDistance; dz <= renderDistance; dz++) {
      for (let dx = -renderDistance; dx <= renderDistance; dx++) {
        const distSq = dx * dx + dz * dz;
        if (distSq > renderDistance * renderDistance + 1) continue;
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = VoxelWorld.chunkKey(cx, cz);
        if (!this.chunks.has(key)) {
          let score = distSq;
          if (isMovingFast && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const align = (dx * vnx + dz * vnz) / dist;
            // Prioritize forward flight cone without starving chunks directly beneath player
            score -= align * Math.min(dist * 1.4, 5.5);
          }
          missingCoords.push({ cx, cz, score });
        }
      }
    }

    const frameStartMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const budgetMs = frameBudgetMs ?? (isMovingFast ? 6.0 : 8.5);

    missingCoords.sort((a, b) => a.score - b.score);
    const maxGenerate = isMovingFast
      ? Math.max(1, maxBuildsPerFrame)
      : Math.max(1, maxBuildsPerFrame === 1 ? 1 : maxBuildsPerFrame + 1);
    for (let i = 0; i < Math.min(maxGenerate, missingCoords.length); i++) {
      if (i > 0 && typeof performance !== 'undefined' && performance.now() - frameStartMs >= budgetMs) {
        break;
      }
      const { cx, cz } = missingCoords[i];
      const chunk = this.generateChunk(cx, cz);
      this.chunks.set(chunk.key, chunk);
      // Only mark loaded adjacent chunks dirty so seam faces get culled properly
      this.markDirty(cx - 1, cz);
      this.markDirty(cx + 1, cz);
      this.markDirty(cx, cz - 1);
      this.markDirty(cx, cz + 1);
    }

    // 2. Unload far chunks (larger hysteresis buffer while flying fast to prevent thrashing)
    const unloadPad = isMovingFast ? 3 : 2;
    const unloadRadiusSq = (renderDistance + unloadPad) * (renderDistance + unloadPad);
    for (const [key, chunk] of this.chunks.entries()) {
      const dx = chunk.cx - pcx;
      const dz = chunk.cz - pcz;
      if (dx * dx + dz * dz > unloadRadiusSq) {
        if (chunk.opaqueMesh) {
          this.group.remove(chunk.opaqueMesh);
          chunk.opaqueMesh.geometry.dispose();
        }
        if (chunk.waterMesh) {
          this.group.remove(chunk.waterMesh);
          chunk.waterMesh.geometry.dispose();
        }
        if (chunk.lavaMesh) {
          this.group.remove(chunk.lavaMesh);
          chunk.lavaMesh.geometry.dispose();
        }
        if (chunk.portalMesh) {
          this.group.remove(chunk.portalMesh);
          chunk.portalMesh.geometry.dispose();
        }
        if (chunk.endPortalMesh) {
          this.group.remove(chunk.endPortalMesh);
          chunk.endPortalMesh.geometry.dispose();
        }
        this.chunks.delete(key);
      }
    }

    // 3. Rebuild dirty chunks within the remaining frame-time budget (always allows >=1 closest chunk)
    this.rebuildDirtyChunks(maxBuildsPerFrame, pcx, pcz, frameStartMs, budgetMs + 2.0);
  }

  public pregenerateAround(pos: THREE.Vector3, radius: number) {
    const pcx = Math.floor(pos.x / CHUNK_SIZE);
    const pcz = Math.floor(pos.z / CHUNK_SIZE);
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dz * dz > radius * radius + 1) continue;
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = VoxelWorld.chunkKey(cx, cz);
        if (!this.chunks.has(key)) {
          this.chunks.set(key, this.generateChunk(cx, cz));
        }
      }
    }
    this.rebuildDirtyChunks(999, pcx, pcz);
  }

  /**
   * Generates up to `maxChunks` missing chunks around `pos` without blocking the frame,
   * returning how many chunks are loaded versus required within `radius`.
   */
  public stepPregenerateAround(
    pos: THREE.Vector3,
    radius: number,
    maxChunks = 2
  ): { loaded: number; total: number; done: boolean } {
    const pcx = Math.floor(pos.x / CHUNK_SIZE);
    const pcz = Math.floor(pos.z / CHUNK_SIZE);
    const missing: Array<{ cx: number; cz: number; distSq: number }> = [];
    let total = 0;
    let loaded = 0;
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const distSq = dx * dx + dz * dz;
        if (distSq > radius * radius + 1) continue;
        total++;
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = VoxelWorld.chunkKey(cx, cz);
        if (this.chunks.has(key)) {
          loaded++;
        } else {
          missing.push({ cx, cz, distSq });
        }
      }
    }
    missing.sort((a, b) => a.distSq - b.distSq);
    const buildCount = Math.min(maxChunks, missing.length);
    for (let i = 0; i < buildCount; i++) {
      const { cx, cz } = missing[i];
      const chunk = this.generateChunk(cx, cz);
      this.chunks.set(chunk.key, chunk);
      this.markDirty(cx - 1, cz);
      this.markDirty(cx + 1, cz);
      this.markDirty(cx, cz - 1);
      this.markDirty(cx, cz + 1);
      loaded++;
    }
    let hasDirtyInRadius = false;
    if (buildCount > 0 || loaded === total) {
      this.rebuildDirtyChunks(
        loaded >= total ? 999 : Math.max(2, buildCount + 1),
        pcx,
        pcz
      );
    }
    if (loaded >= total) {
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dz * dz > radius * radius + 1) continue;
          const c = this.chunks.get(VoxelWorld.chunkKey(pcx + dx, pcz + dz));
          if (c?.dirty) {
            hasDirtyInRadius = true;
            break;
          }
        }
        if (hasDirtyInRadius) break;
      }
      if (hasDirtyInRadius) {
        this.rebuildDirtyChunks(999, pcx, pcz);
      }
    }
    return { loaded, total, done: loaded >= total && !hasDirtyInRadius };
  }

  public getLoadedChunkCountAround(pos: THREE.Vector3, radius: number): { loaded: number; total: number } {
    const pcx = Math.floor(pos.x / CHUNK_SIZE);
    const pcz = Math.floor(pos.z / CHUNK_SIZE);
    let total = 0;
    let loaded = 0;
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dz * dz > radius * radius + 1) continue;
        total++;
        if (this.chunks.has(VoxelWorld.chunkKey(pcx + dx, pcz + dz))) loaded++;
      }
    }
    return { loaded, total };
  }

  /**
   * Animates the ACTUAL loaded destination chunk meshes assembling outward from
   * `(centerX, centerZ)` in layered radial waves. Pass `active = false` to snap
   * every chunk back to exact `(0, 0, 0)` gameplay coordinates.
   */
  public setMaterialisationWave(
    progress: number,
    centerX: number,
    centerZ: number,
    active: boolean
  ) {
    if (!active) {
      for (const chunk of this.chunks.values()) {
        const baseX = chunk.cx * CHUNK_SIZE;
        const baseZ = chunk.cz * CHUNK_SIZE;
        for (const m of [chunk.opaqueMesh, chunk.waterMesh, chunk.lavaMesh, chunk.portalMesh, chunk.endPortalMesh]) {
          if (!m) continue;
          m.position.set(baseX, 0, baseZ);
          m.scale.set(1, 1, 1);
          m.visible = true;
        }
      }
      return;
    }

    const p = Math.max(0, Math.min(1, progress));
    for (const chunk of this.chunks.values()) {
      const baseX = chunk.cx * CHUNK_SIZE;
      const baseZ = chunk.cz * CHUNK_SIZE;
      const wx = (chunk.cx + 0.5) * CHUNK_SIZE;
      const wz = (chunk.cz + 0.5) * CHUNK_SIZE;
      const dist = Math.hypot(wx - centerX, wz - centerZ);
      const normDist = Math.min(1, dist / 96);
      // Outer rings emerge slightly after inner core so the world unfolds dramatically from the rift
      const delay = normDist * 0.48;
      const local = Math.max(0, Math.min(1, (p - delay) / Math.max(0.18, 0.52)));
      // Smooth cubic overshoot-free ease-out settle
      const eased = 1 - Math.pow(1 - local, 3);
      const yOffset = (1 - eased) * (-26 - normDist * 22);
      const scaleY = Math.max(0.08, 0.12 + 0.88 * eased);
      const vis = local > 0.01;

      for (const m of [chunk.opaqueMesh, chunk.waterMesh, chunk.lavaMesh, chunk.portalMesh, chunk.endPortalMesh]) {
        if (!m) continue;
        m.visible = vis;
        if (vis) {
          m.position.set(baseX, yOffset, baseZ);
          m.scale.set(1, scaleY, 1);
        }
      }
    }
  }

  private rebuildDirtyChunks(
    limit: number,
    pcx = 0,
    pcz = 0,
    frameStartMs = 0,
    budgetMs = Infinity
  ) {
    const dirtyList: Array<{ chunk: Chunk; distSq: number }> = [];
    for (const chunk of this.chunks.values()) {
      if (chunk.dirty) {
        const dx = chunk.cx - pcx;
        const dz = chunk.cz - pcz;
        dirtyList.push({ chunk, distSq: dx * dx + dz * dz });
      }
    }
    if (dirtyList.length === 0) return;
    dirtyList.sort((a, b) => a.distSq - b.distSq);

    const count = Math.min(limit, dirtyList.length);
    for (let i = 0; i < count; i++) {
      if (
        i > 0 &&
        budgetMs < Infinity &&
        typeof performance !== 'undefined' &&
        performance.now() - frameStartMs >= budgetMs
      ) {
        break;
      }
      this.buildChunkMesh(dirtyList[i].chunk);
    }
  }

  // Exact Amanatides & Woo 3D DDA voxel raycast
  public raycastVoxel(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDistance = 5.5
  ): VoxelRaycastHit | null {
    const dx = direction.x;
    const dy = direction.y;
    const dz = direction.z;

    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);

    const stepX = dx >= 0 ? 1 : -1;
    const stepY = dy >= 0 ? 1 : -1;
    const stepZ = dz >= 0 ? 1 : -1;

    const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : 1e9;
    const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : 1e9;
    const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : 1e9;

    let tMaxX = dx !== 0 ? ((dx > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX) : 1e9;
    let tMaxY = dy !== 0 ? ((dy > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY) : 1e9;
    let tMaxZ = dz !== 0 ? ((dz > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ) : 1e9;

    let dist = 0;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    for (let i = 0; i < 64; i++) {
      if (dist > maxDistance) break;
      const b = this.getBlock(x, y, z);
      if (b !== BlockType.AIR && b !== BlockType.WATER && b !== BlockType.LAVA) {
        return {
          hit: true,
          blockPos: new THREE.Vector3(x, y, z),
          normal: new THREE.Vector3(nx, ny, nz),
          blockType: b,
          distance: dist,
        };
      }

      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) {
          dist = tMaxX;
          x += stepX;
          tMaxX += tDeltaX;
          nx = -stepX;
          ny = 0;
          nz = 0;
        } else {
          dist = tMaxZ;
          z += stepZ;
          tMaxZ += tDeltaZ;
          nx = 0;
          ny = 0;
          nz = -stepZ;
        }
      } else {
        if (tMaxY < tMaxZ) {
          dist = tMaxY;
          y += stepY;
          tMaxY += tDeltaY;
          nx = 0;
          ny = -stepY;
          nz = 0;
        } else {
          dist = tMaxZ;
          z += stepZ;
          tMaxZ += tDeltaZ;
          nx = 0;
          ny = 0;
          nz = -stepZ;
        }
      }
    }
    return null;
  }

  public getSurfaceY(wx: number, wz: number): number {
    const ix = Math.floor(wx);
    const iz = Math.floor(wz);
    for (let y = CHUNK_HEIGHT - 2; y >= 1; y--) {
      const b = this.getBlock(ix, y, iz);
      if (isBlockSolid(b)) {
        return y + 1;
      }
    }
    return WATER_LEVEL + 1;
  }

  public dispose() {
    for (const chunk of this.chunks.values()) {
      if (chunk.opaqueMesh) {
        this.group.remove(chunk.opaqueMesh);
        chunk.opaqueMesh.geometry.dispose();
      }
      if (chunk.waterMesh) {
        this.group.remove(chunk.waterMesh);
        chunk.waterMesh.geometry.dispose();
      }
      if (chunk.lavaMesh) {
        this.group.remove(chunk.lavaMesh);
        chunk.lavaMesh.geometry.dispose();
      }
      if (chunk.portalMesh) {
        this.group.remove(chunk.portalMesh);
        chunk.portalMesh.geometry.dispose();
      }
      if (chunk.endPortalMesh) {
        this.group.remove(chunk.endPortalMesh);
        chunk.endPortalMesh.geometry.dispose();
      }
    }
    this.chunks.clear();
    this.opaqueMaterial.dispose();
    this.waterMaterial.dispose();
    this.lavaMaterial.dispose();
    this.portalMaterial.dispose();
    this.endPortalMaterial.dispose();
    this.lavaTexture.dispose();
  }

  public setExitPortalOpen(open: boolean) {
    this.exitPortalOpen = open;
  }
}
