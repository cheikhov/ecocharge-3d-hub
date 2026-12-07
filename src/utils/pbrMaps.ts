import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface PbrOptions {
  strength?: number;
  invertRoughness?: boolean;
  repeatX?: number;
  repeatY?: number;
  roughnessMin?: number;
  roughnessMax?: number;
  maxSize?: number;
}

// Fast deterministic seamless hash & tileable value noise
function hash2(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileableNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2(x0, y0, freq, seed);
  const n10 = hash2(x0 + 1, y0, freq, seed);
  const n01 = hash2(x0, y0 + 1, freq, seed);
  const n11 = hash2(x0 + 1, y0 + 1, freq, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbmTileable(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += tileableNoise(u, v, freq, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export function buildPbrMapsFromSource(
  source: HTMLCanvasElement | HTMLImageElement,
  options: PbrOptions = {}
): PbrTextureSet {
  const {
    strength = 2.2,
    invertRoughness = false,
    repeatX = 1,
    repeatY = 1,
    roughnessMin = 0.25,
    roughnessMax = 0.9,
    maxSize = 512,
  } = options;

  const rawW = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const rawH = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;
  const scale = Math.min(1, maxSize / Math.max(rawW || 512, rawH || 512));
  const w = Math.max(64, Math.round((rawW || 512) * scale));
  const h = Math.max(64, Math.round((rawH || 512) * scale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const sCtx = srcCanvas.getContext('2d')!;
  sCtx.drawImage(source, 0, 0, w, h);
  const srcData = sCtx.getImageData(0, 0, w, h).data;

  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    lum[i] = (0.299 * srcData[o] + 0.587 * srcData[o + 1] + 0.114 * srcData[o + 2]) / 255;
  }

  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const nCtx = normCanvas.getContext('2d')!;
  const normImg = nCtx.createImageData(w, h);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;
  const roughImg = rCtx.createImageData(w, h);

  const sample = (x: number, y: number) => lum[((y + h) % h) * w + ((x + w) % w)];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      normImg.data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      normImg.data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      normImg.data[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      normImg.data[idx + 3] = 255;

      const rSample = invertRoughness ? 1 - lum[y * w + x] : lum[y * w + x];
      const rByte = Math.round(
        THREE.MathUtils.clamp(roughnessMin + rSample * (roughnessMax - roughnessMin), 0, 1) * 255
      );
      roughImg.data[idx] = rByte;
      roughImg.data[idx + 1] = rByte;
      roughImg.data[idx + 2] = rByte;
      roughImg.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(normImg, 0, 0);
  rCtx.putImageData(roughImg, 0, 0);

  const configure = (tex: THREE.CanvasTexture, isSrgb: boolean) => {
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 8;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configure(new THREE.CanvasTexture(srcCanvas), true),
    normalMap: configure(new THREE.CanvasTexture(normCanvas), false),
    roughnessMap: configure(new THREE.CanvasTexture(roughCanvas), false),
  };
}

export function createAsphaltRoadPbrSet(): PbrTextureSet {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const macro = fbmTileable(u * 2, v, 8, 3, 11);
      const grit = tileableNoise(u * 2, v, 96, 47);
      const pebble = tileableNoise(u * 2, v, 48, 83);
      const sheen = pebble > 0.78 ? 20 : 0;
      const base = 30 + macro * 18 + grit * 20 + sheen;
      const idx = (y * w + x) * 4;
      img.data[idx] = Math.min(255, Math.round(base * 0.96));
      img.data[idx + 1] = Math.min(255, Math.round(base * 1.0));
      img.data[idx + 2] = Math.min(255, Math.round(base * 1.07));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle ambient gradient across road depth
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(15, 19, 24, 0.28)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.04)');
  grad.addColorStop(1, 'rgba(12, 16, 20, 0.3)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Crisp painted road lane markings matching reference photos
  ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
  const dashes = [90, 240, 390, 620, 770, 910];
  for (const dx of dashes) {
    ctx.fillRect(dx, 355, 70, 12);
  }
  ctx.fillRect(506, 225, 12, 65);
  ctx.fillRect(506, 405, 12, 55);

  return buildPbrMapsFromSource(canvas, {
    strength: 3.0,
    invertRoughness: true,
    repeatX: 1,
    repeatY: 1,
    roughnessMin: 0.68,
    roughnessMax: 0.96,
    maxSize: 1024,
  });
}

export function createBrushedMetalPbrSet(repeatX = 1, repeatY = 1): PbrTextureSet {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const band = tileableNoise(0.2, v, 64, 5);
    const fineBand = tileableNoise(0.4, v, 192, 17);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const streak = tileableNoise(u, v, 12, 29);
      const val = 194 + (band - 0.5) * 26 + (fineBand - 0.5) * 18 + (streak - 0.5) * 14;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(THREE.MathUtils.clamp(val - 3, 140, 242));
      img.data[idx + 1] = Math.round(THREE.MathUtils.clamp(val, 145, 245));
      img.data[idx + 2] = Math.round(THREE.MathUtils.clamp(val + 6, 150, 250));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  return buildPbrMapsFromSource(canvas, {
    strength: 1.5,
    invertRoughness: true,
    repeatX,
    repeatY,
    roughnessMin: 0.22,
    roughnessMax: 0.48,
    maxSize: 512,
  });
}

export function createConcretePlinthPbrSet(repeatX = 2, repeatY = 1): PbrTextureSet {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbmTileable(u, v, 6, 3, 21);
      const pore = tileableNoise(u, v, 72, 67);
      const val = 224 + (macro - 0.5) * 18 - (pore < 0.14 ? 14 : 0) + (pore > 0.88 ? 6 : 0);
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(THREE.MathUtils.clamp(val - 3, 185, 248));
      img.data[idx + 1] = Math.round(THREE.MathUtils.clamp(val, 188, 250));
      img.data[idx + 2] = Math.round(THREE.MathUtils.clamp(val + 5, 192, 252));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  return buildPbrMapsFromSource(canvas, {
    strength: 1.8,
    invertRoughness: true,
    repeatX,
    repeatY,
    roughnessMin: 0.36,
    roughnessMax: 0.65,
    maxSize: 512,
  });
}

export function createMossGrassPbrSet(repeatX = 2, repeatY = 2): PbrTextureSet {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const clump = fbmTileable(u, v, 10, 3, 91);
      const blade = tileableNoise(u, v, 88, 37);
      const r = 38 + clump * 46 + blade * 24;
      const g = 74 + clump * 78 + blade * 42;
      const b = 22 + clump * 22 + blade * 12;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.min(255, Math.round(r));
      img.data[idx + 1] = Math.min(255, Math.round(g));
      img.data[idx + 2] = Math.min(255, Math.round(b));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  return buildPbrMapsFromSource(canvas, {
    strength: 3.4,
    invertRoughness: true,
    repeatX,
    repeatY,
    roughnessMin: 0.78,
    roughnessMax: 0.98,
    maxSize: 512,
  });
}
