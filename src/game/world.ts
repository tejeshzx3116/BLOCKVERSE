import * as THREE from 'three';
import { BLOCK_DEFS, isBlockSolid, isBlockTransparent } from './blocks';
import { SeededNoise } from './noise';
import { getTileUVs } from './textures';
import { BiomeType, BlockType } from './types';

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
  private noise: SeededNoise;
  private biomeNoise: SeededNoise;
  private caveNoise: SeededNoise;

  private chunks = new Map<string, Chunk>();
  private modifiedBlocks = new Map<string, BlockType>();
  private torchPositions = new Map<string, THREE.Vector3>();

  public readonly group = new THREE.Group();
  private opaqueMaterial: THREE.MeshStandardMaterial;
  private waterMaterial: THREE.MeshStandardMaterial;
  private waterTexture: THREE.CanvasTexture;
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
    waterTexture?: THREE.CanvasTexture
  ) {
    this.seed = seed;
    this.castShadows = castShadows;
    this.noise = new SeededNoise(seed);
    this.biomeNoise = new SeededNoise(seed + 7919);
    this.caveNoise = new SeededNoise(seed + 31337);
    this.waterTexture = waterTexture ?? atlasTexture;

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
        if (BLOCK_DEFS[bt]?.lightEmit) {
          const [x, y, z] = k.split(',').map(Number);
          this.torchPositions.set(k, new THREE.Vector3(x + 0.5, y + 0.75, z + 0.5));
        }
      }
    }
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

    // Smooth flowing UV offset scroll on seamless dedicated water texture
    if (this.animatedWater && this.waterTexture.wrapS === THREE.RepeatWrapping) {
      this.waterTexture.offset.x = (elapsedSec * 0.038) % 1;
      this.waterTexture.offset.y = (elapsedSec * 0.024 + Math.sin(elapsedSec * 0.52) * 0.014) % 1;
    }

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

  public getBiomeAt(wx: number, wz: number): BiomeType {
    const temp = this.biomeNoise.fbm2D(wx * 0.0045, wz * 0.0045, 3);
    const moist = this.biomeNoise.fbm2D((wx + 500) * 0.0045, (wz - 500) * 0.0045, 3);
    const riverVal = Math.abs(this.noise.fbm2D(wx * 0.0065, wz * 0.0065, 2));
    if (riverVal < 0.048) return 'River';

    const ridge = this.noise.fbm2D((wx - 200) * 0.008, (wz + 200) * 0.008, 3);
    if (ridge > 0.34) {
      return temp < -0.05 ? 'Snowy Peaks' : 'Mountains';
    }
    if (temp > 0.24 && moist < 0.05) return 'Desert';
    if (moist > 0.08) return 'Forest';
    return 'Plains';
  }

  public getTerrainHeight(wx: number, wz: number): number {
    const base = this.noise.fbm2D(wx * 0.011, wz * 0.011, 4, 0.5, 2.05);
    const detail = this.noise.fbm2D(wx * 0.035, wz * 0.035, 2) * 3.0;
    const ridgeNoise = this.noise.fbm2D((wx - 200) * 0.008, (wz + 200) * 0.008, 3);
    const mountainFactor = Math.max(0, (ridgeNoise - 0.18) * 2.4);
    const mountainBoost = mountainFactor * mountainFactor * 26;

    // Carve winding river channels
    const riverRaw = Math.abs(this.noise.fbm2D(wx * 0.0065, wz * 0.0065, 2));
    let riverCarve = 0;
    if (riverRaw < 0.095) {
      const t = 1 - riverRaw / 0.095;
      riverCarve = t * t * 11;
    }

    let h = 18 + DEPTH_SHIFT + base * 11 + detail + mountainBoost - riverCarve;
    h = Math.max(WATER_LEVEL - 10, Math.min(CHUNK_HEIGHT - 16, Math.floor(h)));
    return h;
  }

  public isChunkLoadedAt(wx: number, wz: number): boolean {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    return this.chunks.has(VoxelWorld.chunkKey(cx, cz));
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
      b !== BlockType.CACTUS &&
      b !== BlockType.CAMPFIRE &&
      b !== BlockType.TORCH &&
      b !== BlockType.WATER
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
    // Search near origin for dry grassy/sandy land above water level
    for (let r = 0; r <= 48; r += 2) {
      for (let angle = 0; angle < 8; angle++) {
        const wx = Math.round(Math.cos((angle * Math.PI) / 4) * r);
        const wz = Math.round(Math.sin((angle * Math.PI) / 4) * r);
        const h = this.getTerrainHeight(wx, wz);
        if (h >= WATER_LEVEL + 2 && h <= 34 + DEPTH_SHIFT) {
          return new THREE.Vector3(wx + 0.5, h + 1.05, wz + 0.5);
        }
      }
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
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        const wz = baseZ + lz;
        const h = this.getTerrainHeight(wx, wz);
        const biome = this.getBiomeAt(wx, wz);
        heights[lz * CHUNK_SIZE + lx] = h;
        biomes[lz * CHUNK_SIZE + lx] = biome;

        for (let y = 0; y < CHUNK_HEIGHT; y++) {
          let block = BlockType.AIR;

          if (y === 0) {
            // Bedrock strictly at the bottom boundary of the world
            block = BlockType.BEDROCK;
          } else if (y <= h) {
            if (y === h) {
              const snowLine = 32 + DEPTH_SHIFT + Math.floor(this.noise.noise2D(wx * 0.08, wz * 0.08) * 3);
              const rockyLine = 26 + DEPTH_SHIFT + Math.floor(this.noise.noise2D(wx * 0.07 + 40, wz * 0.07) * 2.5);
              if (h <= WATER_LEVEL - 1) {
                block = this.noise.hash2D(wx, wz) > 0.65 ? BlockType.CLAY : BlockType.GRAVEL;
              } else if (h <= WATER_LEVEL + 1 && biome !== 'Mountains' && biome !== 'Snowy Peaks') {
                block = this.noise.hash2D(wx + 7, wz - 3) > 0.85 ? BlockType.GRAVEL : BlockType.SAND;
              } else if (biome === 'Desert') {
                block = this.noise.noise2D(wx * 0.03, wz * 0.03) > 0.35 ? BlockType.RED_SAND : BlockType.SAND;
              } else if (biome === 'Snowy Peaks' || h >= snowLine) {
                block = BlockType.SNOW;
              } else if (biome === 'Mountains' && h >= rockyLine) {
                block = this.noise.hash2D(wx, wz) > 0.82 ? BlockType.ANDESITE : BlockType.STONE;
              } else {
                block = BlockType.GRASS;
              }
            } else if (y >= h - 3) {
              if (biome === 'Desert' || h <= WATER_LEVEL + 1) {
                block = BlockType.SAND;
              } else if (biome === 'Mountains' && h >= 27 + DEPTH_SHIFT) {
                block = BlockType.STONE;
              } else {
                block = BlockType.DIRT;
              }
            } else {
              // Multi-layer underground geology with distinct strata + 6-tier ore veins
              block = BlockType.STONE;
              const strataN = this.caveNoise.noise3D(wx * 0.07 - 30, y * 0.11, wz * 0.07 + 30);
              const oreN = this.caveNoise.noise3D(wx * 0.16, y * 0.16, wz * 0.16);
              const deepN = this.caveNoise.noise3D(wx * 0.22 + 50, y * 0.22, wz * 0.22);
              const gemN = this.caveNoise.noise3D(wx * 0.27 - 90, y * 0.27 + 40, wz * 0.27);

              if (y <= 20) {
                // Deep core stratum: richer rare ores, obsidian veins, and dark volcanic/granite rock bands
                if (y <= 14 && gemN > 0.56) {
                  block = BlockType.CRYSTAL_ORE;
                } else if (y <= 18 && gemN < -0.52) {
                  block = BlockType.DIAMOND_ORE;
                } else if (biome === 'Mountains' && deepN < -0.55) {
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
                // Mid cavern stratum: broad granite/diorite/andesite layers + rich metal & gem ores
                if (y <= 26 && gemN < -0.56) {
                  block = BlockType.DIAMOND_ORE;
                } else if (y <= 34 && biome === 'Mountains' && deepN < -0.57) {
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
                // Upper underground stratum: stone, coal/copper/iron veins, dirt/gravel/clay pockets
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

            // Deep multi-level 3D cave network (keeps bedrock at y=0 and safety rock layer at y=1..2 intact)
            if (y > 2 && y < h - 2 && y < WATER_LEVEL + 10) {
              const c1 = this.caveNoise.noise3D(wx * 0.048, y * 0.068, wz * 0.048);
              const c2 = this.caveNoise.noise3D((wx + 120) * 0.055, y * 0.072, (wz - 80) * 0.055);
              // Balanced cave density: mostly solid multi-layer stone with winding deep caverns
              const caveWidth = y < 32 ? 0.068 : 0.056;
              const caveHeight = y < 32 ? 0.088 : 0.075;
              const isRiverColumn = biome === 'River' && y > h - 6;
              if (!isRiverColumn && Math.abs(c1) < caveWidth && Math.abs(c2) < caveHeight) {
                block = BlockType.AIR;
              }
            }
          } else if (y <= WATER_LEVEL) {
            block = BlockType.WATER;
          }

          blocks[VoxelWorld.index(lx, y, lz)] = block;
        }
      }
    }

    // 2. Trees & Desert Cacti (keep inside interior margin 2..13 so canopies never clip chunk borders)
    for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
      for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
        const wx = baseX + lx;
        const wz = baseZ + lz;
        const h = heights[lz * CHUNK_SIZE + lx];
        const biome = biomes[lz * CHUNK_SIZE + lx];
        if (h <= WATER_LEVEL + 1 || h >= CHUNK_HEIGHT - 9) continue;

        const r = this.noise.hash2D(wx, wz);

        if (biome === 'Desert') {
          if (r > 0.988) {
            const cHeight = 2 + Math.floor(this.noise.hash2D(wx + 13, wz) * 2);
            for (let dy = 1; dy <= cHeight; dy++) {
              blocks[VoxelWorld.index(lx, h + dy, lz)] = BlockType.CACTUS;
            }
          }
          continue;
        }

        const treeThreshold = biome === 'Forest' ? 0.962 : biome === 'Plains' ? 0.991 : 0.996;
        if (r > treeThreshold && blocks[VoxelWorld.index(lx, h, lz)] === BlockType.GRASS) {
          const woodRoll = this.noise.hash2D(wx + 99, wz - 31);
          const trunkType =
            woodRoll > 0.8
              ? BlockType.SPRUCE_WOOD
              : woodRoll > 0.58
                ? BlockType.BIRCH_WOOD
                : BlockType.WOOD;
          const trunkHeight = 4 + Math.floor(this.noise.hash2D(wx - 7, wz + 19) * 3);

          // Trunk
          for (let dy = 1; dy <= trunkHeight; dy++) {
            blocks[VoxelWorld.index(lx, h + dy, lz)] = trunkType;
          }
          // Leaf canopy
          const topY = h + trunkHeight;
          for (let dy = -1; dy <= 2; dy++) {
            const radius = dy === 2 ? 1 : dy === 1 ? 1 : 2;
            for (let dz = -radius; dz <= radius; dz++) {
              for (let dx = -radius; dx <= radius; dx++) {
                if (dx === 0 && dz === 0 && dy <= 0) continue;
                if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && (dy === 0 || (dx + dz) % 2 === 0)) {
                  continue;
                }
                const tx = lx + dx;
                const ty = topY + dy;
                const tz = lz + dz;
                if (
                  tx >= 0 && tx < CHUNK_SIZE &&
                  tz >= 0 && tz < CHUNK_SIZE &&
                  ty > 0 && ty < CHUNK_HEIGHT
                ) {
                  const idx = VoxelWorld.index(tx, ty, tz);
                  if (blocks[idx] === BlockType.AIR) {
                    blocks[idx] = BlockType.LEAVES;
                  }
                }
              }
            }
          }
        } else if (
          r < 0.004 &&
          (biome === 'Plains' || biome === 'Forest') &&
          blocks[VoxelWorld.index(lx, h, lz)] === BlockType.GRASS
        ) {
          // Occasional wild Pumpkin or Melon patch
          blocks[VoxelWorld.index(lx, h + 1, lz)] = r < 0.002 ? BlockType.PUMPKIN : BlockType.MELON;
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

    // 3. Apply any player-modified blocks in this chunk
    for (const [bKey, bVal] of this.modifiedBlocks.entries()) {
      const parts = bKey.split(',');
      const wx = Number(parts[0]);
      const wy = Number(parts[1]);
      const wz = Number(parts[2]);
      const bcx = Math.floor(wx / CHUNK_SIZE);
      const bcz = Math.floor(wz / CHUNK_SIZE);
      if (bcx === cx && bcz === cz && wy >= 0 && wy < CHUNK_HEIGHT) {
        const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        blocks[VoxelWorld.index(lx, wy, lz)] = bVal;
      }
    }

    return {
      cx,
      cz,
      key: VoxelWorld.chunkKey(cx, cz),
      blocks,
      opaqueMesh: null,
      waterMesh: null,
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

    // Rebuild immediately for responsive block breaking/placing
    this.rebuildDirtyChunks(6);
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

    const baseX = chunk.cx * CHUNK_SIZE;
    const baseZ = chunk.cz * CHUNK_SIZE;
    const blocks = chunk.blocks;

    let oVertCount = 0;
    let wVertCount = 0;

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

          const isWater = type === BlockType.WATER;

          for (let f = 0; f < FACES.length; f++) {
            const face = FACES[f];
            const nx = wx + face.dir[0];
            const ny = y + face.dir[1];
            const nz = wz + face.dir[2];

            const neighbor = this.getBlock(nx, ny, nz);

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

                const s1 = this.isOpaqueOccluder(
                  nx + face.aoAxisU[0] * su,
                  ny + face.aoAxisU[1] * su,
                  nz + face.aoAxisU[2] * su
                ) ? 1 : 0;
                const s2 = this.isOpaqueOccluder(
                  nx + face.aoAxisV[0] * sv,
                  ny + face.aoAxisV[1] * sv,
                  nz + face.aoAxisV[2] * sv
                ) ? 1 : 0;
                const cr =
                  s1 && s2
                    ? 1
                    : this.isOpaqueOccluder(
                        nx + face.aoAxisU[0] * su + face.aoAxisV[0] * sv,
                        ny + face.aoAxisU[1] * su + face.aoAxisV[1] * sv,
                        nz + face.aoAxisU[2] * su + face.aoAxisV[2] * sv
                      )
                      ? 1
                      : 0;

                const occ = s1 + s2 + cr; // 0..3
                aoValues[c] = Math.max(0.32, 1 - occ * this.aoStrength);

                oPos.push(lx + corner[0], y + corner[1], lz + corner[2]);
                oNorm.push(face.dir[0], face.dir[1], face.dir[2]);
                const cu = face.uvs[c][0] === 0 ? u0 : u1;
                const cv = face.uvs[c][1] === 0 ? v0 : v1;
                oUv.push(cu, cv);

                const light = face.shade * aoValues[c];
                // Natural vibrant biome tint on grass top and canopy leaves
                if ((type === BlockType.GRASS && face.slot === 'top') || type === BlockType.LEAVES) {
                  const moist = this.biomeNoise.fbm2D((wx + 500) * 0.0045, (wz - 500) * 0.0045, 2);
                  const variation = this.foliageDetail
                    ? Math.sin(wx * 0.37 + wz * 0.53) * 0.03
                    : 0;
                  let tintR = THREE.MathUtils.clamp(0.98 - moist * 0.12 + variation, 0.86, 1.09);
                  let tintG = THREE.MathUtils.clamp(1.04 + moist * 0.09 + variation, 0.95, 1.13);
                  let tintB = THREE.MathUtils.clamp(0.94 - moist * 0.06, 0.87, 1.03);
                  if (this.customFoliageTint) {
                    tintR = tintR * 0.45 + this.customFoliageTint.r * 0.72;
                    tintG = tintG * 0.45 + this.customFoliageTint.g * 0.72;
                    tintB = tintB * 0.45 + this.customFoliageTint.b * 0.72;
                  }
                  oCol.push(light * tintR, light * tintG, light * tintB);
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

    chunk.dirty = false;
  }

  public updateChunksAround(playerPos: THREE.Vector3, renderDistance: number, maxBuildsPerFrame = 2) {
    const pcx = Math.floor(playerPos.x / CHUNK_SIZE);
    const pcz = Math.floor(playerPos.z / CHUNK_SIZE);

    // 1. Ensure chunk data exists in radius (closest first)
    const missingCoords: Array<{ cx: number; cz: number; distSq: number }> = [];
    for (let dz = -renderDistance; dz <= renderDistance; dz++) {
      for (let dx = -renderDistance; dx <= renderDistance; dx++) {
        if (dx * dx + dz * dz > renderDistance * renderDistance + 1) continue;
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = VoxelWorld.chunkKey(cx, cz);
        if (!this.chunks.has(key)) {
          missingCoords.push({ cx, cz, distSq: dx * dx + dz * dz });
        }
      }
    }

    missingCoords.sort((a, b) => a.distSq - b.distSq);
    const generateBudget = Math.max(2, maxBuildsPerFrame * 2);
    for (let i = 0; i < Math.min(generateBudget, missingCoords.length); i++) {
      const { cx, cz } = missingCoords[i];
      const chunk = this.generateChunk(cx, cz);
      this.chunks.set(chunk.key, chunk);
      // Mark neighbors dirty so seam faces get culled properly
      this.markDirty(cx - 1, cz);
      this.markDirty(cx + 1, cz);
      this.markDirty(cx, cz - 1);
      this.markDirty(cx, cz + 1);
    }

    // 2. Unload far chunks
    const unloadRadiusSq = (renderDistance + 2) * (renderDistance + 2);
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
        this.chunks.delete(key);
      }
    }

    // 3. Rebuild dirty chunks (closest first)
    this.rebuildDirtyChunks(maxBuildsPerFrame, pcx, pcz);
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

  private rebuildDirtyChunks(limit: number, pcx = 0, pcz = 0) {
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
      if (b !== BlockType.AIR && b !== BlockType.WATER) {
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
    }
    this.chunks.clear();
    this.opaqueMaterial.dispose();
    this.waterMaterial.dispose();
  }
}
