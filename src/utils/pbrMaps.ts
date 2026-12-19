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
export const NORMAL_SUBTLE = new THREE.Vector2(0.15, 0.15);
export const NORMAL_SOFT = new THREE.Vector2(0.24, 0.24);
export const NORMAL_MED = new THREE.Vector2(0.38, 0.38);
export const NORMAL_STRONG = new THREE.Vector2(0.62, 0.62);

const pbrCache = new Map<string, PbrTextureSet>();
const pbrPromiseCache = new Map<string, Promise<PbrTextureSet>>();
const placeholderCache = new Map<string, PbrTextureSet>();

function getInstantPlaceholder(
  hexColor = '#64748b',
  repeatX = 1,
  repeatY = 1,
  roughByte = 210
): PbrTextureSet {
  const key = `${hexColor}|${repeatX}|${repeatY}|${roughByte}`;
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
    roughnessMap: mkTex(`rgb(${roughByte},${roughByte},${roughByte})`, false),
  };
  placeholderCache.set(key, set);
  return set;
}

function configureTex(
  tex: THREE.Texture,
  isSrgb: boolean,
  repeatX: number,
  repeatY: number,
  anisotropy = 4
) {
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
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

  let map: THREE.Texture;
  if (source instanceof HTMLImageElement) {
    map = configureTex(new THREE.Texture(source), true, repeatX, repeatY, 8);
  } else {
    map = configureTex(new THREE.CanvasTexture(source), true, repeatX, repeatY, 8);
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
    normalMap: configureTex(new THREE.CanvasTexture(normCanvas), false, repeatX, repeatY, 4),
    roughnessMap: configureTex(new THREE.CanvasTexture(roughCanvas), false, repeatX, repeatY, 4),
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

/**
 * Lightweight Anodized Brushed Metal PBR Set (256x256).
 * Engineered for dark anodized aluminum frames & locker cabinets (metalness: 0.85, roughness: 0.28).
 * Keeps albedo neutral-light brushed metallic so material `color` controls exact anodized shade
 * while `roughnessMap` (0.74..1.0 * 0.28 -> 0.21..0.28) provides directional micro-roughness variation.
 */
export function useAnodizedBrushedMetalPbr(repeatX = 1, repeatY = 1): PbrTextureSet {
  const cacheKey = `anodized-metal|${repeatX}|${repeatY}`;
  const [pbrSet, setPbrSet] = useState<PbrTextureSet>(
    () => pbrCache.get(cacheKey) ?? getInstantPlaceholder('#d4dbe3', repeatX, repeatY, 224)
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
      promise = loadImage('/textures/brushed_metal_albedo.jpg')
        .catch(() => null)
        .then((img) =>
          deferWork(() => {
            const size = 256;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d')!;

            ctx.fillStyle = '#cfd6de';
            ctx.fillRect(0, 0, size, size);

            if (img) {
              ctx.globalAlpha = 0.45;
              ctx.drawImage(img, 0, 0, size, size);
              ctx.globalAlpha = 1.0;
            }

            // Fine anisotropic horizontal brush streaks + micro-anodized grain
            for (let y = 0; y < size; y++) {
              const band = ((y * 73 + (y % 5) * 19) % 37) - 18;
              ctx.fillStyle =
                band > 0
                  ? `rgba(248, 251, 255, ${(band / 18) * 0.16})`
                  : `rgba(110, 122, 136, ${(-band / 18) * 0.14})`;
              ctx.fillRect(0, y, size, 1);
            }

            // Micro-roughness cellular anodized variation patches
            for (let i = 0; i < 1800; i++) {
              const x = (i * 97) % size;
              const y = (i * 53 + (i % 11) * 7) % size;
              const w = 6 + (i % 18);
              ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(71,85,105,0.07)';
              ctx.fillRect(x, y, w, 1);
            }

            const built = buildPbrMapsFromSource(canvas, {
              strength: 1.15,
              invertRoughness: true,
              repeatX,
              repeatY,
              roughnessMin: 0.74,
              roughnessMax: 1.0,
              normalSize: 256,
            });
            pbrCache.set(cacheKey, built);
            return built;
          })
        );
      pbrPromiseCache.set(cacheKey, promise);
    }

    promise.then((built) => {
      if (active) setPbrSet(built);
    });

    return () => {
      active = false;
    };
  }, [cacheKey, repeatX, repeatY]);

  return pbrSet;
}

/**
 * High-realism Monocrystalline Solar Panel PBR Set (512x512 albedo + 256x256 normal/roughness).
 * Tuned for meshPhysicalMaterial with metalness: 0.9, roughness: 0.15, clearcoat: 1.0.
 */
export function useMonocrystallineSolarPbr(): PbrTextureSet {
  const cacheKey = 'monocrystalline-solar-v2';
  const [pbrSet, setPbrSet] = useState<PbrTextureSet>(
    () => pbrCache.get(cacheKey) ?? getInstantPlaceholder('#1a4488', 1, 1, 215)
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
      promise = loadImage('/textures/solar_panel_albedo.jpg')
        .catch(() => null)
        .then((img) =>
          deferWork(() => {
            const size = 512;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d')!;

            // Dark anodized Tedlar backsheet base
            ctx.fillStyle = '#0d192b';
            ctx.fillRect(0, 0, size, size);

            const cols = 6;
            const rows = 10;
            const pad = 10;
            const cellW = (size - pad * 2) / cols;
            const cellH = (size - pad * 2) / rows;

            for (let r = 0; r < rows; r++) {
              for (let c = 0; c < cols; c++) {
                const x = pad + c * cellW;
                const y = pad + r * cellH;
                const v = ((r * 11 + c * 17) % 7) * 3;

                // Rich sapphire-cobalt silicon wafer (bright enough for F0 reflection at metalness 0.9)
                const grad = ctx.createLinearGradient(x, y, x + cellW, y + cellH);
                grad.addColorStop(0, `rgb(${24 + v}, ${64 + v}, ${136 + v * 2})`);
                grad.addColorStop(0.5, `rgb(${32 + v}, ${78 + v}, ${156 + v * 2})`);
                grad.addColorStop(1, `rgb(${20 + v}, ${56 + v}, ${124 + v * 2})`);
                ctx.fillStyle = grad;

                // Pseudo-square chamfered monocrystalline wafer octagon
                const ch = 5.2;
                const inset = 1.6;
                ctx.beginPath();
                ctx.moveTo(x + inset + ch, y + inset);
                ctx.lineTo(x + cellW - inset - ch, y + inset);
                ctx.lineTo(x + cellW - inset, y + inset + ch);
                ctx.lineTo(x + cellW - inset, y + cellH - inset - ch);
                ctx.lineTo(x + cellW - inset - ch, y + cellH - inset);
                ctx.lineTo(x + inset + ch, y + cellH - inset);
                ctx.lineTo(x + inset, y + cellH - inset - ch);
                ctx.lineTo(x + inset, y + inset + ch);
                ctx.closePath();
                ctx.fill();

                // Fine horizontal collector fingers
                ctx.fillStyle = 'rgba(186, 206, 232, 0.22)';
                for (let f = 1; f < 8; f++) {
                  ctx.fillRect(x + inset + 2, y + (cellH * f) / 8, cellW - inset * 2 - 4, 0.65);
                }

                // 4 precision silver busbars per monocrystalline cell
                ctx.fillStyle = 'rgba(226, 235, 246, 0.78)';
                for (let b = 1; b <= 4; b++) {
                  const bx = x + (cellW * b) / 5 - 0.55;
                  ctx.fillRect(bx, y + inset + 1, 1.1, cellH - inset * 2 - 2);
                }
              }
            }

            // Subtle overlay of Gemini silicon wafer texture for micro-crystalline realism
            if (img) {
              ctx.save();
              ctx.globalAlpha = 0.18;
              ctx.globalCompositeOperation = 'overlay';
              ctx.drawImage(img, 0, 0, size, size);
              ctx.restore();
            }

            // Classic white/silver backsheet diamonds at monocrystalline cell corners
            ctx.fillStyle = '#e2ecfb';
            for (let r = 1; r < rows; r++) {
              for (let c = 1; c < cols; c++) {
                const ix = pad + c * cellW;
                const iy = pad + r * cellH;
                ctx.beginPath();
                ctx.moveTo(ix, iy - 5.2);
                ctx.lineTo(ix + 5.2, iy);
                ctx.lineTo(ix, iy + 5.2);
                ctx.lineTo(ix - 5.2, iy);
                ctx.closePath();
                ctx.fill();
              }
            }

            // Perimeter anodized bus frame line
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = 2;
            ctx.strokeRect(pad - 1, pad - 1, size - (pad - 1) * 2, size - (pad - 1) * 2);

            const built = buildPbrMapsFromSource(canvas, {
              strength: 1.35,
              invertRoughness: false,
              repeatX: 1,
              repeatY: 1,
              roughnessMin: 0.72,
              roughnessMax: 1.0,
              normalSize: 256,
            });
            pbrCache.set(cacheKey, built);
            return built;
          })
        );
      pbrPromiseCache.set(cacheKey, promise);
    }

    promise.then((built) => {
      if (active) setPbrSet(built);
    });

    return () => {
      active = false;
    };
  }, []);

  return pbrSet;
}

/**
 * Station Bay Dark Rolled Asphalt Roadbed with Thermoplastic Markings (1024x512 + 256x256 normal/roughness).
 */
export function useAsphaltRoadImagePbr(url: string): PbrTextureSet {
  const cacheKey = `road-v2|${url}`;
  const [pbrSet, setPbrSet] = useState<PbrTextureSet>(
    () => pbrCache.get(cacheKey) ?? getInstantPlaceholder('#2a3038', 1, 1, 230)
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

          // Rich dark architectural rolled asphalt tone
          ctx.fillStyle = 'rgba(22, 27, 34, 0.28)';
          ctx.fillRect(0, 0, 1024, 512);

          // Mineral aggregate micro-grit
          for (let i = 0; i < 6500; i++) {
            const x = (i * 109) % 1024;
            const y = (i * 67 + (i % 13) * 17) % 512;
            ctx.fillStyle =
              i % 3 === 0 ? 'rgba(203, 213, 225, 0.14)' : 'rgba(15, 23, 42, 0.18)';
            ctx.fillRect(x, y, 2, 2);
          }

          // Crisp thermoplastic white lane dashes
          ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
          const dashes = [90, 240, 390, 620, 770, 910];
          for (const dx of dashes) {
            ctx.fillRect(dx, 355, 70, 12);
          }
          ctx.fillRect(506, 225, 12, 65);
          ctx.fillRect(506, 405, 12, 55);

          const built = buildPbrMapsFromSource(canvas, {
            strength: 2.5,
            invertRoughness: true,
            repeatX: 1,
            repeatY: 1,
            roughnessMin: 0.68,
            roughnessMax: 0.98,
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

/**
 * Tileable Dark Architectural Urban Asphalt Roadway PBR Set (for outer mobility street strip).
 */
export function useDarkAsphaltPlazaPbr(url: string, repeatX = 14, repeatY = 2): PbrTextureSet {
  const cacheKey = `outer-asphalt|${url}|${repeatX}|${repeatY}`;
  const [pbrSet, setPbrSet] = useState<PbrTextureSet>(
    () => pbrCache.get(cacheKey) ?? getInstantPlaceholder('#2d333c', repeatX, repeatY, 228)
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
          ctx.fillStyle = 'rgba(24, 29, 37, 0.25)';
          ctx.fillRect(0, 0, size, size);

          // Fine crushed granite aggregate variation
          for (let i = 0; i < 4500; i++) {
            const x = (i * 83) % size;
            const y = (i * 59 + (i % 17) * 9) % size;
            ctx.fillStyle = i % 4 === 0 ? 'rgba(226, 232, 240, 0.13)' : 'rgba(15, 23, 42, 0.16)';
            ctx.fillRect(x, y, 2, 2);
          }

          const built = buildPbrMapsFromSource(canvas, {
            strength: 2.6,
            invertRoughness: true,
            repeatX,
            repeatY,
            roughnessMin: 0.72,
            roughnessMax: 0.98,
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
  }, [cacheKey, url, repeatX, repeatY]);

  return pbrSet;
}

/**
 * Realistic Staggered Running-Bond Architectural Precast Concrete Paving PBR Set (512x512 + 256x256 normal/roughness).
 * Replaces flat dark grid lines with natural light-warm concrete pavers, slab-to-slab tonal variation,
 * subtle chamfer highlights, and fine recessed mortar seams.
 */
export function usePlazaStoneImagePbr(url: string): PbrTextureSet {
  const repeatX = 16;
  const repeatY = 14;
  const cacheKey = `plaza-pavers-v3|${url}|${repeatX}|${repeatY}`;
  const [pbrSet, setPbrSet] = useState<PbrTextureSet>(
    () => pbrCache.get(cacheKey) ?? getInstantPlaceholder('#8d96a0', repeatX, repeatY, 220)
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

          // Recessed sand-cement mortar joint base
          ctx.fillStyle = '#5e6670';
          ctx.fillRect(0, 0, size, size);

          const rows = 4;
          const cols = 2;
          const rowH = size / rows;
          const slabW = size / cols;
          const joint = 3.0;

          const drawSlab = (sx: number, sy: number, sw: number, sh: number, seed: number) => {
            ctx.save();
            ctx.beginPath();
            ctx.rect(sx + joint * 0.5, sy + joint * 0.5, sw - joint, sh - joint);
            ctx.clip();

            // Sample shifted region of concrete_plinth_albedo.jpg so adjacent slabs never repeat identically
            const ox = ((seed * 137) % 256);
            const oy = ((seed * 93) % 256);
            ctx.drawImage(img, ox, oy, 256, 256, sx, sy, sw, sh);

            // Physical medium-tone architectural precast concrete albedo (prevents daylight blowout & reveals soft shadows)
            const toneShift = ((seed * 29) % 17) - 8;
            const r = 136 + toneShift;
            const g = 142 + toneShift;
            const b = 149 + toneShift;
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.64)`;
            ctx.fillRect(sx, sy, sw, sh);

            // Soft micro-chamfer top/left highlight along slab edge
            ctx.strokeStyle = 'rgba(226, 232, 240, 0.24)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(sx + joint * 0.5 + 0.75, sy + joint * 0.5 + 0.75, sw - joint - 1.5, sh - joint - 1.5);

            ctx.restore();
          };

          for (let r = 0; r < rows; r++) {
            const stagger = r % 2 === 1 ? slabW * 0.5 : 0;
            for (let c = -1; c <= cols; c++) {
              const sx = c * slabW + stagger;
              const sy = r * rowH;
              if (sx + slabW <= 0 || sx >= size) continue;
              // Wrap seed seamlessly at tile boundaries (c === -1 and c === cols - 1 share wrap on odd rows)
              const wrappedCol = ((c % cols) + cols) % cols;
              const seed = r * 7 + wrappedCol * 13 + 3;
              drawSlab(sx, sy, slabW, rowH, seed);
            }
          }

          // Fine weathered architectural granite/sand speckle across pavers
          for (let i = 0; i < 4200; i++) {
            const x = (i * 79) % size;
            const y = (i * 47 + (i % 11) * 13) % size;
            ctx.fillStyle =
              i % 2 === 0 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(71, 85, 105, 0.09)';
            ctx.fillRect(x, y, 1.5, 1.5);
          }

          const built = buildPbrMapsFromSource(canvas, {
            strength: 1.85,
            invertRoughness: true,
            repeatX,
            repeatY,
            roughnessMin: 0.74,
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

const srgbTexCache = new Map<string, THREE.Texture>();
const srgbPromiseCache = new Map<string, Promise<THREE.Texture>>();

/**
 * Loads and caches a single sRGB image texture asynchronously with an instant 4x4 fallback.
 */
export function useCachedSrgbTexture(url: string, fallbackColor = '#0b1c26'): THREE.Texture {
  const [tex, setTex] = useState<THREE.Texture>(
    () => srgbTexCache.get(url) ?? getInstantPlaceholder(fallbackColor, 1, 1).map
  );

  useEffect(() => {
    const cached = srgbTexCache.get(url);
    if (cached) {
      setTex(cached);
      return;
    }

    let active = true;
    let promise = srgbPromiseCache.get(url);
    if (!promise) {
      promise = loadImage(url).then((img) => {
        const loaded = configureTex(new THREE.Texture(img), true, 1, 1, 8);
        loaded.wrapS = THREE.ClampToEdgeWrapping;
        loaded.wrapT = THREE.ClampToEdgeWrapping;
        loaded.repeat.set(1, 1);
        loaded.needsUpdate = true;
        srgbTexCache.set(url, loaded);
        return loaded;
      });
      srgbPromiseCache.set(url, promise);
    }

    promise
      .then((loaded) => {
        if (active) setTex(loaded);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [url]);

  return tex;
}

/**
 * Lightweight 256x256 Woven Textile PBR Set for realistic commuter jackets, hoodies, and denim trousers.
 */
export function useWovenFabricPbr(repeatX = 4, repeatY = 4): PbrTextureSet {
  const cacheKey = `woven-fabric|${repeatX}|${repeatY}`;
  const [pbrSet, setPbrSet] = useState<PbrTextureSet>(() => {
    const existing = pbrCache.get(cacheKey);
    if (existing) return existing;

    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // Neutral light weave base so material `color` controls garment hue accurately
    ctx.fillStyle = '#dde2e8';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 2) {
      for (let x = 0; x < size; x += 2) {
        const checker = ((x >> 1) + (y >> 1)) % 2 === 0;
        ctx.fillStyle = checker ? 'rgba(255,255,255,0.16)' : 'rgba(100,116,139,0.18)';
        ctx.fillRect(x, y, 2, 1);
      }
    }

    const built = buildPbrMapsFromSource(canvas, {
      strength: 1.4,
      invertRoughness: true,
      repeatX,
      repeatY,
      roughnessMin: 0.74,
      roughnessMax: 0.96,
      normalSize: 128,
    });
    pbrCache.set(cacheKey, built);
    return built;
  });

  useEffect(() => {
    const existing = pbrCache.get(cacheKey);
    if (existing) setPbrSet(existing);
  }, [cacheKey]);

  return pbrSet;
}

/**
 * Lightweight 128x128 Knurled Tire Tread PBR Set for realistic e-bike rubber tires.
 */
export function useTireTreadPbr(repeatX = 24, repeatY = 2): PbrTextureSet {
  const cacheKey = `tire-tread|${repeatX}|${repeatY}`;
  const [pbrSet, setPbrSet] = useState<PbrTextureSet>(() => {
    const existing = pbrCache.get(cacheKey);
    if (existing) return existing;

    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#1d2126';
    ctx.fillRect(0, 0, size, size);

    // Directional chevron tread lugs
    ctx.strokeStyle = '#0e1114';
    ctx.lineWidth = 6;
    for (let y = -16; y < size + 32; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size * 0.5, y + 18);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    const built = buildPbrMapsFromSource(canvas, {
      strength: 3.2,
      invertRoughness: true,
      repeatX,
      repeatY,
      roughnessMin: 0.72,
      roughnessMax: 0.94,
      normalSize: 128,
    });
    pbrCache.set(cacheKey, built);
    return built;
  });

  useEffect(() => {
    const existing = pbrCache.get(cacheKey);
    if (existing) setPbrSet(existing);
  }, [cacheKey]);

  return pbrSet;
}

/**
 * Direct PBR loader for pre-baked albedo + normal + optional roughness texture sets
 * (zero runtime Sobel CPU work; full 1024px normal & roughness fidelity).
 */
export function useDirectPbrTextureSet(
  albedoUrl: string,
  normalUrl: string,
  roughnessUrl: string | null,
  repeatX: number,
  repeatY: number,
  fallbackColor = '#d2c2a8'
): PbrTextureSet {
  const cacheKey = `direct|${albedoUrl}|${normalUrl}|${roughnessUrl ?? 'none'}|${repeatX}|${repeatY}`;
  const [pbrSet, setPbrSet] = useState<PbrTextureSet>(
    () => pbrCache.get(cacheKey) ?? getInstantPlaceholder(fallbackColor, repeatX, repeatY, 196)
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
      promise = Promise.all([
        loadImage(albedoUrl),
        loadImage(normalUrl),
        roughnessUrl ? loadImage(roughnessUrl) : Promise.resolve(null),
      ]).then(([albImg, normImg, roughImg]) => {
        const map = configureTex(new THREE.Texture(albImg), true, repeatX, repeatY, 8);
        const normalMap = configureTex(new THREE.Texture(normImg), false, repeatX, repeatY, 8);
        const roughnessMap = roughImg
          ? configureTex(new THREE.Texture(roughImg), false, repeatX, repeatY, 8)
          : getInstantPlaceholder(fallbackColor, repeatX, repeatY, 178).roughnessMap;
        const built: PbrTextureSet = { map, normalMap, roughnessMap };
        pbrCache.set(cacheKey, built);
        return built;
      });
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
  }, [cacheKey, albedoUrl, normalUrl, roughnessUrl, repeatX, repeatY, fallbackColor]);

  return pbrSet;
}

/**
 * High-resolution Mediterranean / Algerian travertine-limestone courtyard paver tiles.
 */
export function useAlgerianPlazaTilesPbr(repeatX = 18, repeatY = 15): PbrTextureSet {
  return useDirectPbrTextureSet(
    '/textures/algerian_plaza_tiles_albedo.jpg',
    '/textures/algerian_plaza_tiles_normal.jpg',
    '/textures/algerian_plaza_tiles_roughness.jpg',
    repeatX,
    repeatY,
    '#d6c6ad'
  );
}

/**
 * Glazed Algerian Zellige geometric ceramic tile border (cobalt, turquoise, ochre, ivory).
 */
export function useAlgerianZelligePbr(repeatX = 14, repeatY = 1): PbrTextureSet {
  return useDirectPbrTextureSet(
    '/textures/algerian_zellige_albedo.jpg',
    '/textures/algerian_zellige_normal.jpg',
    null,
    repeatX,
    repeatY,
    '#2a6a8c'
  );
}
