import { useEffect, useState } from 'react';
import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export interface PbrOptions {
  strength?: number;
  invertRoughness?: boolean;
  repeatX?: number;
  repeatY?: number;
  roughnessMin?: number;
  roughnessMax?: number;
  normalSize?: number;
  fallbackColor?: string;
}

// Static shared normalScale vectors (prevents per-render Vector2 allocations)
export const NORMAL_SOFT = new THREE.Vector2(0.24, 0.24);
export const NORMAL_MED = new THREE.Vector2(0.38, 0.38);
export const NORMAL_STRONG = new THREE.Vector2(0.65, 0.65);

const pbrCache = new Map<string, PbrTextureSet>();
const pbrPromiseCache = new Map<string, Promise<PbrTextureSet>>();
const placeholderCache = new Map<string, PbrTextureSet>();

function getInstantPlaceholder(
  hexColor = '#475569',
  repeatX = 1,
  repeatY = 1
): PbrTextureSet {
  const key = `${hexColor}|${repeatX}|${repeatY}`;
  const existing = placeholderCache.get(key);
  if (existing) return existing;

  const mkTex = (fill: string, isSrgb: boolean) => {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 4;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 4, 4);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.needsUpdate = true;
    return tex;
  };

  const set: PbrTextureSet = {
    map: mkTex(hexColor, true),
    normalMap: mkTex('rgb(128,128,255)', false),
    roughnessMap: mkTex('rgb(160,160,160)', false),
  };
  placeholderCache.set(key, set);
  return set;
}

function configureTex(tex: THREE.Texture, isSrgb: boolean, repeatX: number, repeatY: number) {
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function buildPbrMapsFromSource(
  source: HTMLCanvasElement | HTMLImageElement,
  options: PbrOptions = {}
): PbrTextureSet {
  const {
    strength = 2.0,
    invertRoughness = false,
    repeatX = 1,
    repeatY = 1,
    roughnessMin = 0.25,
    roughnessMax = 0.9,
    normalSize = 256,
  } = options;

  // Keep full-res albedo map directly on GPU without CPU pixel copying when HTMLImageElement
  let map: THREE.Texture;
  if (source instanceof HTMLImageElement) {
    map = configureTex(new THREE.Texture(source), true, repeatX, repeatY);
  } else {
    map = configureTex(new THREE.CanvasTexture(source), true, repeatX, repeatY);
  }

  // Downsample once to lightweight 256x256 buffer for fast Sobel normal + roughness computation
  const w = normalSize;
  const h = normalSize;
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const sCtx = small.getContext('2d')!;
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
      const len = Math.hypot(dx, dy, 1.0);

      const idx = (y * w + x) * 4;
      normImg.data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      normImg.data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      normImg.data[idx + 2] = Math.round(((1.0 / len) * 0.5 + 0.5) * 255);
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

  return {
    map,
    normalMap: configureTex(new THREE.CanvasTexture(normCanvas), false, repeatX, repeatY),
    roughnessMap: configureTex(new THREE.CanvasTexture(roughCanvas), false, repeatX, repeatY),
  };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

function deferWork<T>(fn: () => T): Promise<T> {
  return new Promise((resolve) => {
    window.setTimeout(() => resolve(fn()), 0);
  });
}

export function useCachedImagePbrSet(
  url: string,
  options: PbrOptions = {}
): PbrTextureSet {
  const {
    strength = 2.0,
    invertRoughness = false,
    repeatX = 1,
    repeatY = 1,
    roughnessMin = 0.25,
    roughnessMax = 0.9,
    normalSize = 256,
    fallbackColor = '#64748b',
  } = options;

  const cacheKey = `${url}|${strength}|${invertRoughness}|${repeatX}|${repeatY}|${roughnessMin}|${roughnessMax}|${normalSize}`;
  const [pbrSet, setPbrSet] = useState<PbrTextureSet>(
    () => pbrCache.get(cacheKey) ?? getInstantPlaceholder(fallbackColor, repeatX, repeatY)
  );

  useEffect(() => {
    const cached = pbrCache.get(cacheKey);
    if (cached) {
      setPbrSet(cached);
      return;
    }

    let active = true;
    let promise = pbrPromiseCache.get(cacheKey);
    if (!promise) {
      promise = loadImage(url).then((img) =>
        deferWork(() => {
          const built = buildPbrMapsFromSource(img, {
            strength,
            invertRoughness,
            repeatX,
            repeatY,
            roughnessMin,
            roughnessMax,
            normalSize,
          });
          pbrCache.set(cacheKey, built);
          return built;
        })
      );
      pbrPromiseCache.set(cacheKey, promise);
    }

    promise
      .then((built) => {
        if (active) setPbrSet(built);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [cacheKey, url, strength, invertRoughness, repeatX, repeatY, roughnessMin, roughnessMax, normalSize]);

  return pbrSet;
}

export function useAsphaltRoadImagePbr(url: string): PbrTextureSet {
  const cacheKey = `road|${url}`;
  const [pbrSet, setPbrSet] = useState<PbrTextureSet>(
    () => pbrCache.get(cacheKey) ?? getInstantPlaceholder('#2a3038', 1, 1)
  );

  useEffect(() => {
    const cached = pbrCache.get(cacheKey);
    if (cached) {
      setPbrSet(cached);
      return;
    }

    let active = true;
    let promise = pbrPromiseCache.get(cacheKey);
    if (!promise) {
      promise = loadImage(url).then((img) =>
        deferWork(() => {
          const canvas = document.createElement('canvas');
          canvas.width = 1024;
          canvas.height = 512;
          const ctx = canvas.getContext('2d')!;

          ctx.drawImage(img, 0, 0, 512, 512);
          ctx.drawImage(img, 512, 0, 512, 512);

          ctx.fillStyle = 'rgba(15, 19, 24, 0.34)';
          ctx.fillRect(0, 0, 1024, 512);

          ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
          const dashes = [90, 240, 390, 620, 770, 910];
          for (const dx of dashes) {
            ctx.fillRect(dx, 355, 70, 12);
          }
          ctx.fillRect(506, 225, 12, 65);
          ctx.fillRect(506, 405, 12, 55);

          const built = buildPbrMapsFromSource(canvas, {
            strength: 2.6,
            invertRoughness: true,
            repeatX: 1,
            repeatY: 1,
            roughnessMin: 0.65,
            roughnessMax: 0.96,
            normalSize: 256,
          });
          pbrCache.set(cacheKey, built);
          return built;
        })
      );
      pbrPromiseCache.set(cacheKey, promise);
    }

    promise
      .then((built) => {
        if (active) setPbrSet(built);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [cacheKey, url]);

  return pbrSet;
}

export function usePlazaStoneImagePbr(url: string): PbrTextureSet {
  const cacheKey = `plaza|${url}`;
  const [pbrSet, setPbrSet] = useState<PbrTextureSet>(
    () => pbrCache.get(cacheKey) ?? getInstantPlaceholder('#333b44', 12, 12)
  );

  useEffect(() => {
    const cached = pbrCache.get(cacheKey);
    if (cached) {
      setPbrSet(cached);
      return;
    }

    let active = true;
    let promise = pbrPromiseCache.get(cacheKey);
    if (!promise) {
      promise = loadImage(url).then((img) =>
        deferWork(() => {
          const size = 512;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d')!;

          ctx.drawImage(img, 0, 0, size, size);
          ctx.fillStyle = 'rgba(34, 42, 50, 0.78)';
          ctx.fillRect(0, 0, size, size);

          const cell = size / 4;
          ctx.strokeStyle = 'rgba(18, 22, 27, 0.9)';
          ctx.lineWidth = 4;
          for (let i = 0; i <= 4; i++) {
            ctx.beginPath();
            ctx.moveTo(i * cell, 0);
            ctx.lineTo(i * cell, size);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, i * cell);
            ctx.lineTo(size, i * cell);
            ctx.stroke();
          }

          const built = buildPbrMapsFromSource(canvas, {
            strength: 2.2,
            invertRoughness: true,
            repeatX: 12,
            repeatY: 12,
            roughnessMin: 0.62,
            roughnessMax: 0.92,
            normalSize: 256,
          });
          pbrCache.set(cacheKey, built);
          return built;
        })
      );
      pbrPromiseCache.set(cacheKey, promise);
    }

    promise
      .then((built) => {
        if (active) setPbrSet(built);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [cacheKey, url]);

  return pbrSet;
}
