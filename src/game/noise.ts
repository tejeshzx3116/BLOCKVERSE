// Fast deterministic seeded 2D & 3D gradient noise (Perlin-style) for infinite voxel terrain

export class SeededNoise {
  private perm: Uint8Array;

  constructor(seed: number) {
    this.perm = new Uint8Array(512);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;

    let s = (seed >>> 0) || 1337;
    for (let i = 255; i > 0; i--) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const j = s % (i + 1);
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255];
    }
  }

  private static fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private static lerp(a: number, b: number, t: number): number {
    return a + t * (b - a);
  }

  private static grad2(hash: number, x: number, y: number): number {
    switch (hash & 7) {
      case 0: return x + y;
      case 1: return -x + y;
      case 2: return x - y;
      case 3: return -x - y;
      case 4: return x;
      case 5: return -x;
      case 6: return y;
      default: return -y;
    }
  }

  private static grad3(hash: number, x: number, y: number, z: number): number {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }

  public noise2D(x: number, y: number): number {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = SeededNoise.fade(xf);
    const v = SeededNoise.fade(yf);

    const p = this.perm;
    const aa = p[p[X] + Y];
    const ab = p[p[X] + Y + 1];
    const ba = p[p[X + 1] + Y];
    const bb = p[p[X + 1] + Y + 1];

    const x1 = SeededNoise.lerp(
      SeededNoise.grad2(aa, xf, yf),
      SeededNoise.grad2(ba, xf - 1, yf),
      u
    );
    const x2 = SeededNoise.lerp(
      SeededNoise.grad2(ab, xf, yf - 1),
      SeededNoise.grad2(bb, xf - 1, yf - 1),
      u
    );
    return SeededNoise.lerp(x1, x2, v);
  }

  public noise3D(x: number, y: number, z: number): number {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const zf = z - Math.floor(z);

    const u = SeededNoise.fade(xf);
    const v = SeededNoise.fade(yf);
    const w = SeededNoise.fade(zf);

    const p = this.perm;
    const A = p[X] + Y;
    const AA = p[A] + Z;
    const AB = p[A + 1] + Z;
    const B = p[X + 1] + Y;
    const BA = p[B] + Z;
    const BB = p[B + 1] + Z;

    return SeededNoise.lerp(
      SeededNoise.lerp(
        SeededNoise.lerp(
          SeededNoise.grad3(p[AA], xf, yf, zf),
          SeededNoise.grad3(p[BA], xf - 1, yf, zf),
          u
        ),
        SeededNoise.lerp(
          SeededNoise.grad3(p[AB], xf, yf - 1, zf),
          SeededNoise.grad3(p[BB], xf - 1, yf - 1, zf),
          u
        ),
        v
      ),
      SeededNoise.lerp(
        SeededNoise.lerp(
          SeededNoise.grad3(p[AA + 1], xf, yf, zf - 1),
          SeededNoise.grad3(p[BA + 1], xf - 1, yf, zf - 1),
          u
        ),
        SeededNoise.lerp(
          SeededNoise.grad3(p[AB + 1], xf, yf - 1, zf - 1),
          SeededNoise.grad3(p[BB + 1], xf - 1, yf - 1, zf - 1),
          u
        ),
        v
      ),
      w
    );
  }

  public fbm2D(x: number, y: number, octaves = 4, persistence = 0.5, lacunarity = 2.0): number {
    let total = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxAmp = 0;
    for (let i = 0; i < octaves; i++) {
      total += this.noise2D(x * frequency, y * frequency) * amplitude;
      maxAmp += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }
    return total / maxAmp;
  }

  public hash2D(x: number, z: number): number {
    let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + this.perm[0] * 1442695041;
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
}
