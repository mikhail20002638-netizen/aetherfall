import * as THREE from 'three';

export type SurfaceKind = 'sandstone' | 'moss' | 'basalt' | 'gold';

interface SurfacePalette {
  base: number;
  roughness: number;
  bump: number;
  emissive: number;
}

const PALETTES: Record<SurfaceKind, SurfacePalette> = {
  sandstone: { base: 0xd2a46a, roughness: 0.82, bump: 0.34, emissive: 0x382010 },
  moss: { base: 0x477b52, roughness: 0.94, bump: 0.52, emissive: 0x1f6b3b },
  basalt: { base: 0x536273, roughness: 0.91, bump: 0.4, emissive: 0x152333 },
  gold: { base: 0xc99537, roughness: 0.38, bump: 0.16, emissive: 0x4a2d0b },
};

function linearToSrgb(value: number): number {
  const linear = THREE.MathUtils.clamp(value, 0, 1);
  return linear <= 0.0031308
    ? linear * 12.92
    : 1.055 * Math.pow(linear, 1 / 2.4) - 0.055;
}

function seededNoise(x: number, y: number, seed: number): number {
  const wave = Math.sin((x + seed * 13.7) * 0.057) * Math.cos((y - seed * 8.3) * 0.063);
  const grain = Math.sin((x * 11.7 + y * 7.9 + seed * 31.0) * 0.31) *
    Math.cos((y * 14.3 - x * 5.1 + seed * 7.0) * 0.17);
  const fine = Math.sin((x * 31.1 + y * 19.7 + seed) * 0.11);
  return THREE.MathUtils.clamp(0.78 + wave * 0.08 + grain * 0.1 + fine * 0.035, 0.42, 1.18);
}

function createCanvasTexture(
  pixels: Uint8ClampedArray,
  size: number,
  colorSpace: THREE.ColorSpace,
  repeat: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D context is unavailable for procedural textures');
  const image = context.createImageData(size, size);
  image.data.set(pixels);
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

export class TextureFactory {
  static readonly SIZE = 512;

  private readonly textures = new Set<THREE.Texture>();
  private readonly materials = new Set<THREE.MeshStandardMaterial>();
  private readonly cache = new Map<SurfaceKind, THREE.MeshStandardMaterial>();

  createMaterial(kind: SurfaceKind): THREE.MeshStandardMaterial {
    const cached = this.cache.get(kind);
    if (cached) return cached;

    const palette = PALETTES[kind];
    const size = TextureFactory.SIZE;
    const pixelCount = size * size;
    const colorPixels = new Uint8ClampedArray(pixelCount * 4);
    const roughPixels = new Uint8ClampedArray(pixelCount * 4);
    const bumpPixels = new Uint8ClampedArray(pixelCount * 4);
    const aoPixels = new Uint8ClampedArray(pixelCount * 4);
    const emissivePixels = new Uint8ClampedArray(pixelCount * 4);
    const base = new THREE.Color(palette.base);
    const glow = new THREE.Color(palette.emissive);

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const index = (y * size + x) * 4;
        const noise = seededNoise(x, y, kind.length * 17);
        const vein = Math.max(0, Math.sin((x * 0.07 + Math.sin(y * 0.025) * 9) * (kind === 'moss' ? 1.8 : 1.0)));
        const crack = Math.max(0, 0.16 - Math.abs(Math.sin((x + y * 0.7) * 0.029 + kind.length)));
        const shade = noise * (1 - crack * 0.72);
        colorPixels[index] = Math.round(linearToSrgb(base.r * shade) * 255);
        colorPixels[index + 1] = Math.round(linearToSrgb(base.g * shade) * 255);
        colorPixels[index + 2] = Math.round(linearToSrgb(base.b * shade) * 255);
        colorPixels[index + 3] = 255;

        const rough = THREE.MathUtils.clamp(palette.roughness + (noise - 0.8) * 0.4, 0.08, 1);
        const roughValue = Math.round(rough * 255);
        roughPixels[index] = roughValue;
        roughPixels[index + 1] = roughValue;
        roughPixels[index + 2] = roughValue;
        roughPixels[index + 3] = 255;

        const bump = Math.round(THREE.MathUtils.clamp(noise * 150 + vein * 45 + crack * 120, 0, 255));
        bumpPixels[index] = bump;
        bumpPixels[index + 1] = bump;
        bumpPixels[index + 2] = bump;
        bumpPixels[index + 3] = 255;

        const ao = Math.round(THREE.MathUtils.clamp(220 - crack * 610 - Math.abs(0.82 - noise) * 90, 45, 255));
        aoPixels[index] = ao;
        aoPixels[index + 1] = ao;
        aoPixels[index + 2] = ao;
        aoPixels[index + 3] = 255;

        const glowAmount = kind === 'moss' ? (vein * 90) / 255 : 0;
        const emissiveValue = Math.round(linearToSrgb(glowAmount) * 255);
        emissivePixels[index] = emissiveValue;
        emissivePixels[index + 1] = emissiveValue;
        emissivePixels[index + 2] = emissiveValue;
        emissivePixels[index + 3] = 255;
      }
    }

    const colorMap = createCanvasTexture(colorPixels, size, THREE.SRGBColorSpace, kind === 'gold' ? 2 : 3);
    const roughnessMap = createCanvasTexture(roughPixels, size, THREE.NoColorSpace, kind === 'gold' ? 2 : 3);
    const bumpMap = createCanvasTexture(bumpPixels, size, THREE.NoColorSpace, kind === 'gold' ? 2 : 3);
    const aoMap = createCanvasTexture(aoPixels, size, THREE.NoColorSpace, kind === 'gold' ? 2 : 3);
    const emissiveMap = createCanvasTexture(emissivePixels, size, THREE.SRGBColorSpace, kind === 'gold' ? 2 : 3);
    for (const texture of [colorMap, roughnessMap, bumpMap, aoMap, emissiveMap]) this.textures.add(texture);

    const material = new THREE.MeshStandardMaterial({
      map: colorMap,
      roughnessMap,
      bumpMap,
      bumpScale: palette.bump,
      aoMap,
      aoMapIntensity: 0.62,
      roughness: palette.roughness,
      metalness: kind === 'gold' ? 0.76 : kind === 'basalt' ? 0.24 : 0.08,
      emissive: palette.emissive,
      emissiveMap: kind === 'moss' ? emissiveMap : null,
      emissiveIntensity: kind === 'moss' ? 0.72 : kind === 'gold' ? 0.08 : 0.03,
    });
    this.materials.add(material);
    this.cache.set(kind, material);
    return material;
  }

  prepareGeometry<T extends THREE.BufferGeometry>(geometry: T): T {
    const uv = geometry.getAttribute('uv');
    if (uv && !geometry.getAttribute('uv2')) {
      geometry.setAttribute('uv2', uv.clone());
    }
    return geometry;
  }

  dispose(): void {
    for (const material of this.materials) material.dispose();
    for (const texture of this.textures) texture.dispose();
    this.materials.clear();
    this.textures.clear();
    this.cache.clear();
  }
}
