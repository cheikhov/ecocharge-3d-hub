import * as THREE from 'three';
import { Lang } from '../i18n/translations';
import { VehicleState } from '../store/useStationStore';
import { buildPbrMapsFromSource, PbrTextureSet } from './pbrMaps';

function setupTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawLeaf(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, fill = '#22c55e') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.28);
  const grad = ctx.createLinearGradient(-size * 0.5, -size * 0.6, size * 0.5, size * 0.6);
  grad.addColorStop(0, '#4ade80');
  grad.addColorStop(1, fill);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.72);
  ctx.bezierCurveTo(size * 0.55, -size * 0.3, size * 0.55, size * 0.45, 0, size * 0.65);
  ctx.bezierCurveTo(-size * 0.55, size * 0.45, -size * 0.55, -size * 0.3, 0, -size * 0.72);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = Math.max(1.5, size * 0.055);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.68);
  ctx.quadraticCurveTo(size * 0.05, 0, 0, -size * 0.45);
  ctx.stroke();
  ctx.restore();
}

function drawPadlock(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color = '#ffffff') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.14);
  ctx.beginPath();
  ctx.arc(0, -size * 0.18, size * 0.28, Math.PI, 0, false);
  ctx.stroke();

  drawRoundedRect(ctx, -size * 0.42, -size * 0.12, size * 0.84, size * 0.66, size * 0.12);
  ctx.fill();

  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(0, size * 0.14, size * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-size * 0.045, size * 0.14, size * 0.09, size * 0.22);
  ctx.restore();
}

export function createSolarPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#091a3a';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 6;
  const rows = 10;
  const pad = 10;
  const cellW = (512 - pad * 2) / cols;
  const cellH = (512 - pad * 2) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = pad + c * cellW;
      const y = pad + r * cellH;
      const shade = ((r * 7 + c * 13) % 5) * 3;
      ctx.fillStyle = `rgb(${12 + shade}, ${38 + shade}, ${96 + shade * 2})`;
      ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);

      // Silver busbars (3 vertical per cell)
      ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
      for (let b = 1; b <= 3; b++) {
        ctx.fillRect(x + (cellW * b) / 4 - 0.6, y + 2, 1.2, cellH - 4);
      }

      // Fine horizontal fingers
      ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
      for (let f = 1; f < 6; f++) {
        ctx.fillRect(x + 2, y + (cellH * f) / 6, cellW - 4, 0.7);
      }
    }
  }

  // White diamond intersections between cells (classic monocrystalline look)
  ctx.fillStyle = '#dbeafe';
  for (let r = 1; r < rows; r++) {
    for (let c = 1; c < cols; c++) {
      const ix = pad + c * cellW;
      const iy = pad + r * cellH;
      ctx.beginPath();
      ctx.moveTo(ix, iy - 4.5);
      ctx.lineTo(ix + 4.5, iy);
      ctx.lineTo(ix, iy + 4.5);
      ctx.lineTo(ix - 4.5, iy);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Grid gaps
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, pad, 512 - pad * 2, 512 - pad * 2);

  return setupTexture(canvas);
}

export function createSolarPanelPbrSet(): PbrTextureSet {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#091a3a';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 6;
  const rows = 10;
  const pad = 10;
  const cellW = (512 - pad * 2) / cols;
  const cellH = (512 - pad * 2) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = pad + c * cellW;
      const y = pad + r * cellH;
      const shade = ((r * 7 + c * 13) % 5) * 3;
      ctx.fillStyle = `rgb(${12 + shade}, ${38 + shade}, ${96 + shade * 2})`;
      ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);

      ctx.fillStyle = 'rgba(203, 213, 225, 0.58)';
      for (let b = 1; b <= 3; b++) {
        ctx.fillRect(x + (cellW * b) / 4 - 0.6, y + 2, 1.2, cellH - 4);
      }

      ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
      for (let f = 1; f < 6; f++) {
        ctx.fillRect(x + 2, y + (cellH * f) / 6, cellW - 4, 0.7);
      }
    }
  }

  ctx.fillStyle = '#dbeafe';
  for (let r = 1; r < rows; r++) {
    for (let c = 1; c < cols; c++) {
      const ix = pad + c * cellW;
      const iy = pad + r * cellH;
      ctx.beginPath();
      ctx.moveTo(ix, iy - 4.5);
      ctx.lineTo(ix + 4.5, iy);
      ctx.lineTo(ix, iy + 4.5);
      ctx.lineTo(ix - 4.5, iy);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, pad, 512 - pad * 2, 512 - pad * 2);

  return buildPbrMapsFromSource(canvas, {
    strength: 2.0,
    invertRoughness: true,
    roughnessMin: 0.1,
    roughnessMax: 0.34,
    normalSize: 256,
  });
}

export function createAsphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#272c33');
  grad.addColorStop(0.5, '#333942');
  grad.addColorStop(1, '#252930');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle asphalt aggregate noise
  for (let i = 0; i < 14000; i++) {
    const x = (i * 97) % 1024;
    const y = ((i * 53 + (i % 19) * 11) % 512);
    const v = 35 + (i % 28);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp white lane markings matching the reference photos
  ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
  // Horizontal dashed lines across bays
  const dashes = [90, 240, 390, 620, 770, 910];
  for (const dx of dashes) {
    ctx.fillRect(dx, 355, 70, 12);
  }
  // Vertical center divider dash
  ctx.fillRect(506, 225, 12, 65);
  ctx.fillRect(506, 405, 12, 55);

  return setupTexture(canvas);
}

export function createPlinthFrontTexture(lang: Lang): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#f1f5f9');
  bg.addColorStop(1, '#dce3ec');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 2048, 256);

  // Top & bottom thin border lines
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 2048, 8);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 244, 2048, 12);

  // Left & right city skyline silhouettes in emerald green matching reference photo #2
  const drawSkyline = (startX: number, dir: 1 | -1) => {
    const heights = [62, 110, 78, 138, 92, 122, 70, 102, 58, 88, 65];
    ctx.fillStyle = '#16a34a';
    heights.forEach((h, idx) => {
      const w = 36;
      const x = dir === 1 ? startX + idx * 40 : startX - (idx + 1) * 40;
      ctx.fillRect(x, 244 - h, w - 4, h);
      // Tiny window dots
      ctx.fillStyle = '#dcfce7';
      for (let wy = 244 - h + 12; wy < 230; wy += 18) {
        ctx.fillRect(x + 7, wy, 6, 7);
        ctx.fillRect(x + 18, wy, 6, 7);
      }
      ctx.fillStyle = '#16a34a';
    });
  };
  drawSkyline(20, 1);
  drawSkyline(2028, -1);

  // Leaf icons flanking the center text
  drawLeaf(ctx, 560, 128, 72, '#16a34a');
  drawLeaf(ctx, 1490, 128, 72, '#16a34a');

  // Main title ECOCHARGE
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 88px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ECOCHARGE', 1024, 96);

  // Subtitle
  ctx.fillStyle = '#334155';
  ctx.font = '600 38px Inter, Arial, sans-serif';
  const sub =
    lang === 'fr'
      ? 'Une solution intelligente pour une mobilité durable'
      : 'A smart solution for sustainable mobility';
  ctx.fillText(sub, 1024, 178);

  return setupTexture(canvas);
}

export function createCanopyHeaderTextures(lang: Lang): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  // Exact 24:1 aspect ratio (3072 x 128) matching the 8.40m x 0.35m fascia sign (zero horizontal stretching!)
  const W = 3072;
  const H = 128;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = W;
  colorCanvas.height = H;
  const ctx = colorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = W;
  emCanvas.height = H;
  const ectx = emCanvas.getContext('2d')!;

  // Matte architectural obsidian aluminum backing with subtle vertical sheen
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#141b24');
  bgGrad.addColorStop(0.5, '#0d131a');
  bgGrad.addColorStop(1, '#090e14');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);

  // Subtle top silver hairline + crisp emerald bottom accent bar
  ctx.fillStyle = 'rgba(148, 163, 184, 0.38)';
  ctx.fillRect(28, 8, W - 56, 3);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(28, H - 12, W - 56, 5);
  ectx.fillStyle = '#10b981';
  ectx.fillRect(28, H - 12, W - 56, 5);

  // Crisp Leaf emblem on left (true 1:1 proportions!)
  drawLeaf(ctx, 130, 62, 54, '#22c55e');
  drawLeaf(ectx, 130, 62, 54, '#22c55e');

  // Un-stretched bold architectural wordmark: ECO (emerald) + CHARGE (pure white)
  const drawTitle = (c: CanvasRenderingContext2D) => {
    c.font = '800 66px Space Grotesk, Inter, Arial, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = '#22c55e';
    c.fillText('ECO', 194, 64);
    const ecoW = c.measureText('ECO').width;
    c.fillStyle = '#ffffff';
    c.fillText('CHARGE', 194 + ecoW + 2, 64);
  };
  drawTitle(ctx);
  drawTitle(ectx);

  // Subtle vertical divider & solar badge in middle
  ctx.fillStyle = 'rgba(148, 163, 184, 0.30)';
  ctx.fillRect(676, 32, 3, 62);
  ctx.font = '600 28px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#94a3b8';
  const subMid = lang === 'fr' ? 'STATION SOLAIRE AUTONOME · 100% ÉNERGIE PROPRE' : 'AUTONOMOUS SOLAR HUB · 100% CLEAN ENERGY';
  ctx.fillText(subMid, 712, 64);
  ectx.font = '600 28px Inter, Arial, sans-serif';
  ectx.textAlign = 'left';
  ectx.textBaseline = 'middle';
  ectx.fillStyle = '#475569';
  ectx.fillText(subMid, 712, 64);

  // Right tagline pill + icons text
  const tagline = lang === 'fr' ? 'RECHARGE  •  SÉCURISÉ  •  DURABLE' : 'CHARGE  •  SECURED  •  SUSTAINABLE';
  ctx.font = '700 32px Inter, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(tagline, W - 72, 64);

  ectx.font = '700 32px Inter, Arial, sans-serif';
  ectx.textAlign = 'right';
  ectx.textBaseline = 'middle';
  ectx.fillStyle = '#94a3b8';
  ectx.fillText(tagline, W - 72, 64);

  return {
    map: setupTexture(colorCanvas),
    emissiveMap: setupTexture(emCanvas),
  };
}

export function createBaySignTexture(type: 'bike' | 'scooter', lang: Lang): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181e24';
  ctx.fillRect(0, 0, 512, 176);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  drawRoundedRect(ctx, 6, 6, 500, 164, 20);
  ctx.stroke();

  drawPadlock(ctx, 84, 88, 66, '#f8fafc');

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 42px Inter, Arial, sans-serif';

  if (type === 'bike') {
    const l1 = lang === 'fr' ? 'Vélo' : 'Secured';
    const l2 = lang === 'fr' ? 'Sécurisé' : 'E-Bike';
    ctx.fillText(l1, 154, 64);
    ctx.fillText(l2, 154, 118);
  } else {
    const l1 = lang === 'fr' ? 'Trottinette' : 'Secured';
    const l2 = lang === 'fr' ? 'Sécurisée' : 'E-Scooter';
    ctx.fillText(l1, 154, 64);
    ctx.fillText(l2, 154, 118);
  }

  return setupTexture(canvas);
}

export function createPowerBankHeaderTexture(lang: Lang): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#161b22';
  ctx.fillRect(0, 0, 512, 192);

  // Glowing green battery outline with lightning bolt
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 7;
  drawRoundedRect(ctx, 42, 46, 64, 108, 12);
  ctx.stroke();
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(62, 32, 24, 14);

  // Lightning bolt
  ctx.fillStyle = '#86efac';
  ctx.beginPath();
  ctx.moveTo(80, 68);
  ctx.lineTo(58, 102);
  ctx.lineTo(74, 102);
  ctx.lineTo(66, 134);
  ctx.lineTo(92, 96);
  ctx.lineTo(75, 96);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Power Bank', 135, 78);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 32px Inter, Arial, sans-serif';
  ctx.fillText(lang === 'fr' ? '(À emporter)' : '(To Go)', 135, 132);

  return setupTexture(canvas);
}

export function createEcoTotemTexture(lang: Lang): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#12181d';
  ctx.fillRect(0, 0, 512, 1024);

  // Outer emerald neon border
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 10;
  drawRoundedRect(ctx, 18, 18, 476, 988, 36);
  ctx.stroke();

  // 1. Sun Icon + Énergie Solaire
  ctx.save();
  ctx.translate(256, 150);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 8;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 46, Math.sin(a) * 46);
    ctx.lineTo(Math.cos(a) * 66, Math.sin(a) * 66);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.font = 'bold 40px Inter, Arial, sans-serif';
  ctx.fillText(lang === 'fr' ? 'Énergie' : 'Solar', 256, 255);
  ctx.fillText(lang === 'fr' ? 'Solaire' : 'Energy', 256, 305);

  // 2. Battery Icon + Stockage Intelligent
  ctx.save();
  ctx.translate(256, 455);
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 8;
  drawRoundedRect(ctx, -34, -52, 68, 104, 12);
  ctx.stroke();
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(-14, -66, 28, 14);
  ctx.fillRect(-20, 14, 40, 24);
  ctx.fillRect(-20, -18, 40, 24);
  ctx.fillStyle = '#86efac';
  ctx.fillRect(-20, -40, 40, 14);
  ctx.restore();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 40px Inter, Arial, sans-serif';
  ctx.fillText(lang === 'fr' ? 'Stockage' : 'Smart', 256, 560);
  ctx.fillText(lang === 'fr' ? 'Intelligent' : 'Storage', 256, 610);

  // 3. Eco Globe + Leaf + Pour une ville verte
  ctx.save();
  ctx.translate(256, 760);
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 12, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 12, 20, 42, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-42, 12);
  ctx.lineTo(42, 12);
  ctx.stroke();
  drawLeaf(ctx, 18, -28, 48, '#22c55e');
  ctx.restore();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 38px Inter, Arial, sans-serif';
  ctx.fillText(lang === 'fr' ? 'Pour une' : 'For a', 256, 868);
  ctx.fillText(lang === 'fr' ? 'ville verte' : 'Green City', 256, 918);

  return setupTexture(canvas);
}

export function createGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#365e24';
  ctx.fillRect(0, 0, 256, 256);

  const greens = ['#4d7c0f', '#65a30d', '#3f6212', '#84cc16', '#2e4e1c'];
  for (let i = 0; i < 3600; i++) {
    const x = (i * 73) % 256;
    const y = (i * 131 + (i % 7) * 5) % 256;
    ctx.fillStyle = greens[i % greens.length];
    ctx.fillRect(x, y, 2, 4);
  }
  return setupTexture(canvas, 2, 2);
}

export function createPcbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, 512, 512);

  // Copper traces
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 3;
  for (let i = 0; i < 24; i++) {
    const y = 24 + i * 20;
    ctx.beginPath();
    ctx.moveTo(20, y);
    ctx.lineTo(140 + (i % 5) * 35, y);
    ctx.lineTo(180 + (i % 5) * 35, y + 18);
    ctx.lineTo(480, y + 18);
    ctx.stroke();
  }
  // Solder pads
  ctx.fillStyle = '#fbbf24';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.beginPath();
      ctx.arc(52 + c * 58, 52 + r * 58, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return setupTexture(canvas);
}

export interface KioskPaymentOverlayParams {
  lang: Lang;
  stage: 'idle' | 'active' | 'processing' | 'approved';
  method: 'card' | 'nfc' | 'cash';
  service: 'none' | 'phone' | 'laptop' | 'bike' | 'scooter' | 'powerbank';
  pulse?: number; // 0..1 gentle pulse phase
  powerOutage?: boolean;
}

export interface KioskDrawParams {
  lang: Lang;
  solarWatts: number;
  batterySoc: number;
  bike: VehicleState;
  scooter: VehicleState;
  powerOutage: boolean;
  tamperAlarm: boolean;
  payment?: KioskPaymentOverlayParams;
}

function drawServiceIcon(
  ctx: CanvasRenderingContext2D,
  service: KioskPaymentOverlayParams['service'],
  cx: number,
  cy: number,
  color: string,
  scale = 1
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (service === 'phone' || service === 'powerbank') {
    drawRoundedRect(ctx, -16, -25, 32, 50, 6);
    ctx.stroke();
    ctx.fillRect(-4, 17, 8, 3.5);
  } else if (service === 'laptop') {
    drawRoundedRect(ctx, -24, -19, 48, 31, 4);
    ctx.stroke();
    ctx.fillRect(-30, 14, 60, 5);
  } else if (service === 'bike') {
    ctx.beginPath();
    ctx.arc(-19, 10, 12, 0, Math.PI * 2);
    ctx.arc(19, 10, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-19, 10);
    ctx.lineTo(-4, -11);
    ctx.lineTo(14, -11);
    ctx.lineTo(19, 10);
    ctx.moveTo(-4, -11);
    ctx.lineTo(2, 10);
    ctx.stroke();
  } else if (service === 'scooter') {
    ctx.beginPath();
    ctx.arc(-17, 13, 8.5, 0, Math.PI * 2);
    ctx.arc(17, 13, 8.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-17, 9);
    ctx.lineTo(12, 9);
    ctx.lineTo(17, -18);
    ctx.lineTo(7, -18);
    ctx.stroke();
  } else {
    // Generic lightning charge emblem
    ctx.beginPath();
    ctx.moveTo(4, -22);
    ctx.lineTo(-14, 2);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5, 22);
    ctx.lineTo(14, -2);
    ctx.lineTo(0, -2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function getServiceLabel(service: KioskPaymentOverlayParams['service'], lang: Lang): string {
  if (service === 'bike') return lang === 'fr' ? 'Vélo électrique' : 'E-Bike';
  if (service === 'scooter') return lang === 'fr' ? 'Trottinette' : 'E-Scooter';
  if (service === 'laptop') return lang === 'fr' ? 'PC Portable · 220V' : 'Laptop · 220V';
  if (service === 'phone') return lang === 'fr' ? 'Téléphone · USB-C' : 'Phone · USB-C';
  if (service === 'powerbank') return lang === 'fr' ? 'Power Bank' : 'Power Bank';
  return lang === 'fr' ? 'Recharge' : 'Charging';
}

function getMethodLabel(method: KioskPaymentOverlayParams['method'], lang: Lang): string {
  if (method === 'card') return lang === 'fr' ? 'CARTE CIB / EDAHABIA' : 'CARD PAYMENT';
  if (method === 'cash') return lang === 'fr' ? 'ESPÈCES · DZD (DA)' : 'CASH · DZD (DA)';
  return lang === 'fr' ? 'NFC SANS CONTACT' : 'CONTACTLESS NFC';
}

function drawPaymentCardOnContext(ctx: CanvasRenderingContext2D, w: number, params: KioskPaymentOverlayParams) {
  const { lang, stage, method, service } = params;
  if (stage === 'idle') return;

  const isApproved = stage === 'approved';
  const pulse = Math.max(0, Math.min(1, params.pulse ?? 0.5));
  const isCash = method === 'cash';

  const cardX = 28;
  const cardY = 264;
  const cardW = w - 56;
  const cardH = 312;

  // Frosted dark glass backdrop covering the 2x2 tiles cleanly while keeping header & QR visible
  ctx.save();
  ctx.fillStyle = isApproved ? 'rgba(4, 28, 19, 0.94)' : 'rgba(11, 18, 30, 0.94)';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fill();

  const accentHex = isApproved ? '#22c55e' : isCash ? '#f59e0b' : '#38bdf8';
  const accentSoft = isApproved
    ? 'rgba(34, 197, 94, 0.20)'
    : isCash
      ? `rgba(245, 158, 11, ${0.14 + pulse * 0.14})`
      : `rgba(56, 189, 248, ${0.14 + pulse * 0.14})`;

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = isApproved ? 5 : 3.5 + pulse * 2;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.stroke();

  // Top method pill
  ctx.fillStyle = accentSoft;
  drawRoundedRect(ctx, w / 2 - 156, cardY + 20, 312, 38, 19);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = 'bold 18px Inter, Arial, sans-serif';
  ctx.fillStyle = isApproved ? '#86efac' : isCash ? '#fde68a' : '#bae6fd';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(getMethodLabel(method, lang), w / 2, cardY + 39);

  // Center badge: Checkmark circle on approved, animated pulse ring + service icon when reading
  const iconCx = w / 2;
  const iconCy = cardY + 132;
  if (isApproved) {
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.arc(iconCx, iconCy, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#bbf7d0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(iconCx, iconCy, 46, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp checkmark
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(iconCx - 20, iconCy + 2);
    ctx.lineTo(iconCx - 5, iconCy + 17);
    ctx.lineTo(iconCx + 22, iconCy - 14);
    ctx.stroke();
  } else {
    // Pulsing outer ring
    ctx.strokeStyle = isCash
      ? `rgba(251, 191, 36, ${0.35 + pulse * 0.5})`
      : `rgba(56, 189, 248, ${0.35 + pulse * 0.5})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(iconCx, iconCy, 42 + pulse * 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = accentSoft;
    ctx.beginPath();
    ctx.arc(iconCx, iconCy, 38, 0, Math.PI * 2);
    ctx.fill();
    drawServiceIcon(ctx, service, iconCx, iconCy, '#f8fafc', 0.92);
  }

  // Main headline
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (isApproved) {
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 28px Space Grotesk, Inter, Arial, sans-serif';
    ctx.fillText(lang === 'fr' ? 'PAIEMENT ACCEPTÉ ✓' : 'PAYMENT APPROVED ✓', w / 2, cardY + 210);

    // Emerald confirmation sub-banner
    ctx.fillStyle = '#15803d';
    drawRoundedRect(ctx, cardX + 26, cardY + 240, cardW - 52, 50, 14);
    ctx.fill();
    ctx.fillStyle = '#ecfdf5';
    ctx.font = 'bold 21px Inter, Arial, sans-serif';
    ctx.fillText(
      lang === 'fr' ? 'RECHARGE EN COURS' : 'CHARGING IN PROGRESS',
      w / 2,
      cardY + 265
    );
  } else {
    ctx.fillStyle = isCash ? '#fcd34d' : '#7dd3fc';
    ctx.font = 'bold 26px Space Grotesk, Inter, Arial, sans-serif';
    ctx.fillText(lang === 'fr' ? 'LECTURE EN COURS...' : 'READING PAYMENT...', w / 2, cardY + 206);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 19px Inter, Arial, sans-serif';
    ctx.fillText(getServiceLabel(service, lang), w / 2, cardY + 236);

    // Animated slim progress bar
    const barW = cardW - 96;
    const barX = cardX + 48;
    const barY = cardY + 262;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    drawRoundedRect(ctx, barX, barY, barW, 12, 6);
    ctx.fill();

    const segW = barW * 0.42;
    const travel = barW - segW;
    ctx.fillStyle = accentHex;
    drawRoundedRect(ctx, barX + travel * pulse, barY, segW, 12, 6);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Lightweight transparent overlay canvas (512x900) drawn on top of the main kiosk OLED screen
 * ONLY when a live payment is active/approved — avoids redrawing the entire OLED scene every frame!
 */
export function drawKioskPaymentOverlay(canvas: HTMLCanvasElement, params: KioskPaymentOverlayParams) {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (params.stage === 'idle' || params.powerOutage) return;
  drawPaymentCardOnContext(ctx, canvas.width, params);
}

/**
 * Crisp 256x96 mini TPE terminal display updated dynamically on payment state changes.
 */
export function drawKioskTpeScreen(
  canvas: HTMLCanvasElement,
  params: { lang: Lang; stage: 'idle' | 'active' | 'processing' | 'approved'; method: 'card' | 'nfc' | 'cash'; powerOutage: boolean }
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (params.powerOutage) {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  const isApproved = params.stage === 'approved';
  const isActive = params.stage === 'active' || params.stage === 'processing';
  const isCash = params.method === 'cash';

  ctx.fillStyle = isApproved ? '#052e16' : isActive ? (isCash ? '#451a03' : '#082f49') : '#0b1e33';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = isApproved ? '#22c55e' : isActive ? (isCash ? '#f59e0b' : '#38bdf8') : '#0284c7';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (isApproved) {
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 26px Inter, Arial, sans-serif';
    ctx.fillText(params.lang === 'fr' ? 'ACCEPTÉ ✓' : 'APPROVED ✓', w / 2, h * 0.40);
    ctx.fillStyle = '#bbf7d0';
    ctx.font = '600 15px Inter, Arial, sans-serif';
    ctx.fillText(params.lang === 'fr' ? 'RECHARGE EN COURS' : 'CHARGING READY', w / 2, h * 0.72);
  } else if (isActive) {
    ctx.fillStyle = isCash ? '#fcd34d' : '#7dd3fc';
    ctx.font = 'bold 24px Inter, Arial, sans-serif';
    ctx.fillText(params.lang === 'fr' ? 'LECTURE...' : 'READING...', w / 2, h * 0.40);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 15px Inter, Arial, sans-serif';
    const m =
      params.method === 'cash'
        ? params.lang === 'fr' ? 'ESPÈCES DA' : 'CASH DZD'
        : params.method === 'card'
          ? params.lang === 'fr' ? 'CARTE CIB' : 'CARD'
          : 'NFC';
    ctx.fillText(m, w / 2, h * 0.72);
  } else {
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 22px Inter, Arial, sans-serif';
    ctx.fillText(params.lang === 'fr' ? 'PRÊT • PAIEMENT' : 'READY • PAY', w / 2, h * 0.38);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px Inter, Arial, sans-serif';
    ctx.fillText('NFC · CIB · DA', w / 2, h * 0.70);
  }
}

/**
 * Brushed anodized faceplate legend for the right-side USB-C PD 30W / USB-A charging module.
 */
export function createUsbModuleLabelTexture(lang: Lang): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Matte satin brushed aluminum base
  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, '#cfd6de');
  g.addColorStop(0.5, '#b8c2ce');
  g.addColorStop(1, '#c6cfd9');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle horizontal brushed lines
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let y = 0; y < 512; y += 3) {
    ctx.fillRect(0, y, 512, 1);
  }

  // Border inset groove
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 6;
  drawRoundedRect(ctx, 18, 18, 476, 476, 32);
  ctx.stroke();

  // Top header badge
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, 76, 44, 360, 58, 14);
  ctx.fill();
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 28px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('USB-C PD 30W', 256, 74);

  // Tiny lightning glyph beside header
  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.moveTo(108, 56);
  ctx.lineTo(94, 75);
  ctx.lineTo(104, 75);
  ctx.lineTo(100, 92);
  ctx.lineTo(116, 72);
  ctx.lineTo(106, 72);
  ctx.closePath();
  ctx.fill();

  // Subtle guide text between USB-C slot (y=256) and USB-A slot (y=380)
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.fillText('USB-A QC 3.0 · 18W', 256, 336);

  // Bottom IP54 rating
  ctx.fillStyle = '#475569';
  ctx.font = '600 18px JetBrains Mono, monospace';
  ctx.fillText(lang === 'fr' ? '5V/9V/12V • IP54' : '5V/9V/12V • IP54', 256, 468);

  return setupTexture(canvas);
}

/**
 * Crisp faceplate markings for the left-side recessed European Type-F Schuko 220V outlet.
 */
export function createSchukoLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, '#2a323d');
  g.addColorStop(0.5, '#20262f');
  g.addColorStop(1, '#2d3642');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle hairline brushed grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 512; y += 3) {
    ctx.fillRect(0, y, 512, 1);
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.30)';
  ctx.lineWidth = 6;
  drawRoundedRect(ctx, 18, 18, 476, 476, 28);
  ctx.stroke();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 28px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('220V AC · 16A', 256, 56);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px JetBrains Mono, monospace';
  ctx.fillText('SCHUKO TYPE-F · IP54', 256, 462);

  return setupTexture(canvas);
}

export function drawKioskScreen(canvas: HTMLCanvasElement, params: KioskDrawParams) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  // Deep slate-black OLED screen background
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#070b0f');
  bg.addColorStop(1, '#0d141b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Header leaf + ECOCHARGE + Welcome
  drawLeaf(ctx, w / 2, 74, 64, '#22c55e');

  ctx.textAlign = 'center';
  ctx.font = 'bold 48px Space Grotesk, Inter, Arial, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('ECOCHARGE', w / 2, 152);

  ctx.font = '600 30px Inter, Arial, sans-serif';
  ctx.fillStyle = '#86efac';
  ctx.fillText(params.lang === 'fr' ? 'Bienvenue !' : 'Welcome!', w / 2, 198);

  ctx.font = '500 20px Inter, Arial, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(
    params.lang === 'fr' ? 'Rechargez • Protégez • Avancez' : 'Charge • Protect • Move Forward',
    w / 2,
    232
  );

  // 2x2 glowing blue service tiles matching Reference Photo #2
  const tiles = [
    {
      label: params.lang === 'fr' ? 'Téléphones' : 'Phones',
      active: !params.powerOutage,
      icon: 'phone',
    },
    {
      label: params.lang === 'fr' ? 'Ordinateurs' : 'Laptops',
      active: !params.powerOutage,
      icon: 'laptop',
    },
    {
      label: params.lang === 'fr' ? 'Vélos' : 'E-Bikes',
      active: params.bike.stage === 'charging',
      icon: 'bike',
    },
    {
      label: params.lang === 'fr' ? 'Trottinettes' : 'Scooters',
      active: params.scooter.stage === 'charging',
      icon: 'scooter',
    },
  ];

  const tileW = 200;
  const tileH = 136;
  const startX = 44;
  const startY = 266;
  const gapX = 24;
  const gapY = 22;

  tiles.forEach((t, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = startX + col * (tileW + gapX);
    const ty = startY + row * (tileH + gapY);

    ctx.fillStyle = t.active ? 'rgba(14, 165, 233, 0.14)' : 'rgba(15, 23, 42, 0.7)';
    drawRoundedRect(ctx, tx, ty, tileW, tileH, 16);
    ctx.fill();

    ctx.strokeStyle = t.active ? '#38bdf8' : '#334155';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Draw clean crisp vector icon inside tile
    const cx = tx + tileW / 2;
    const cy = ty + 54;
    ctx.strokeStyle = t.active ? '#7dd3fc' : '#64748b';
    ctx.fillStyle = t.active ? '#7dd3fc' : '#64748b';
    ctx.lineWidth = 3.5;

    if (t.icon === 'phone') {
      drawRoundedRect(ctx, cx - 18, cy - 28, 36, 56, 6);
      ctx.stroke();
      ctx.fillRect(cx - 5, cy + 19, 10, 4);
    } else if (t.icon === 'laptop') {
      drawRoundedRect(ctx, cx - 28, cy - 22, 56, 36, 4);
      ctx.stroke();
      ctx.fillRect(cx - 34, cy + 16, 68, 6);
    } else if (t.icon === 'bike') {
      ctx.beginPath();
      ctx.arc(cx - 22, cy + 12, 14, 0, Math.PI * 2);
      ctx.arc(cx + 22, cy + 12, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 22, cy + 12);
      ctx.lineTo(cx - 4, cy - 12);
      ctx.lineTo(cx + 16, cy - 12);
      ctx.lineTo(cx + 22, cy + 12);
      ctx.moveTo(cx - 4, cy - 12);
      ctx.lineTo(cx + 2, cy + 12);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx - 20, cy + 16, 10, 0, Math.PI * 2);
      ctx.arc(cx + 20, cy + 16, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 20, cy + 10);
      ctx.lineTo(cx + 14, cy + 10);
      ctx.lineTo(cx + 20, cy - 22);
      ctx.lineTo(cx + 8, cy - 22);
      ctx.stroke();
    }

    ctx.font = '600 22px Inter, Arial, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.fillText(t.label, cx, ty + 112);
  });

  // QR Code block (bottom-left) — slightly soft white so selective Bloom (1.1) never blurs QR modules
  const qrX = 56;
  const qrY = 602;
  const qrSize = 164;
  ctx.fillStyle = '#e5ecf4';
  drawRoundedRect(ctx, qrX, qrY, qrSize, qrSize, 10);
  ctx.fill();

  const cells = 11;
  const cSize = (qrSize - 20) / cells;
  ctx.fillStyle = '#0f172a';
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const inTL = r < 3 && c < 3;
      const inTR = r < 3 && c >= cells - 3;
      const inBL = r >= cells - 3 && c < 3;
      const pattern = (r * 5 + c * 3 + r * c) % 2 === 0;
      if (inTL || inTR || inBL || pattern) {
        ctx.fillRect(qrX + 10 + c * cSize, qrY + 10 + r * cSize, cSize - 1, cSize - 1);
      }
    }
  }

  // NFC Contactless Icon (bottom-right)
  const nfcX = 368;
  const nfcY = 674;
  ctx.strokeStyle = params.bike.authMethod === 'nfc' || params.scooter.authMethod === 'nfc' ? '#22c55e' : '#f8fafc';
  ctx.lineWidth = 6;
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.arc(nfcX - 30, nfcY, i * 16, -0.75, 0.75);
    ctx.stroke();
  }
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 28px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NFC', nfcX, 756);

  // Dynamic Live Telemetry / Alert Footer Strip
  const footY = 790;
  if (params.tamperAlarm) {
    ctx.fillStyle = '#991b1b';
    drawRoundedRect(ctx, 28, footY, w - 56, 86, 12);
    ctx.fill();
    ctx.fillStyle = '#fecaca';
    ctx.font = 'bold 24px Inter, Arial, sans-serif';
    ctx.fillText(params.lang === 'fr' ? '⚠ ALARME ANTI-ARRACHEMENT' : '⚠ ANTI-TAMPER ALARM', w / 2, footY + 34);
    ctx.font = '600 18px Inter, Arial, sans-serif';
    ctx.fillText(params.lang === 'fr' ? 'Verrous maintenus fermés' : 'Locks secured', w / 2, footY + 64);
  } else if (params.powerOutage) {
    ctx.fillStyle = '#78350f';
    drawRoundedRect(ctx, 28, footY, w - 56, 86, 12);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 22px Inter, Arial, sans-serif';
    ctx.fillText(params.lang === 'fr' ? 'COUPURE • MODE FAIL-SECURE' : 'OUTAGE • FAIL-SECURE ACTIVE', w / 2, footY + 34);
    ctx.font = '600 18px Inter, Arial, sans-serif';
    ctx.fillText(params.lang === 'fr' ? 'Verrouillage mécanique actif' : 'Mechanical lock maintained', w / 2, footY + 64);
  } else {
    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    drawRoundedRect(ctx, 28, footY, w - 56, 86, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 20px JetBrains Mono, monospace';
    ctx.fillText(`PV ${params.solarWatts}W  •  Stockage ${params.batterySoc.toFixed(0)}%`, w / 2, footY + 28);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 15px Inter, Arial, sans-serif';
    const bikeStr = `${params.lang === 'fr' ? 'Vélo' : 'Bike'}: ${Math.round(params.bike.batteryPct)}%`;
    const scootStr = `${params.lang === 'fr' ? 'Trott' : 'Scoot'}: ${Math.round(params.scooter.batteryPct)}%`;
    ctx.fillText(`${bikeStr}  |  ${scootStr}  •  Power Banks OK`, w / 2, footY + 52);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 13px Inter, Arial, sans-serif';
    ctx.fillText(
      params.lang === 'fr'
        ? 'Chargeurs d’origine compatibles • Info & Espace Partenaires'
        : 'Use compatible original chargers • Info & Local Partners',
      w / 2,
      footY + 74
    );
  }

  // Optional inline payment card overlay when caller supplies live payment state directly
  if (params.payment && params.payment.stage !== 'idle' && !params.powerOutage && !params.tamperAlarm) {
    drawPaymentCardOnContext(ctx, w, params.payment);
  }
}

let cachedLeafTexture: THREE.DataTexture | null = null;

/**
 * Alpha-tested 256x256 botanical leaf-sprig cluster texture for InstancedMesh trees & planter shrubs.
 * Uses DataTexture with edge-color bleeding into alpha=0 pixels so alphaTest (0.42) has zero dark mipmap fringes.
 */
export function createArchitecturalLeafTexture(): THREE.DataTexture {
  if (cachedLeafTexture) return cachedLeafTexture;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Delicate woody twig forks radiating from cluster center-base
  ctx.strokeStyle = '#4e3f30';
  ctx.lineCap = 'round';
  const branches: Array<[number, number, number, number, number]> = [
    [128, 226, 128, 62, 3.2],
    [128, 184, 62, 92, 2.4],
    [128, 178, 196, 88, 2.4],
    [128, 134, 78, 52, 1.8],
    [128, 130, 180, 48, 1.8],
  ];
  for (const [x1, y1, x2, y2, lw] of branches) {
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) * 0.5 + 6, (y1 + y2) * 0.5, x2, y2);
    ctx.stroke();
  }

  // Layered ovate-lanceolate architectural foliage leaves (shaded interior -> sunlit tips)
  const palette: Array<[string, string]> = [
    ['#29592e', '#3c7a40'],
    ['#326c37', '#4e944b'],
    ['#3f8042', '#62ab58'],
    ['#4f944d', '#78bf66'],
  ];

  const drawBotanicalBlade = (
    cx: number,
    cy: number,
    len: number,
    wid: number,
    angle: number,
    c0: string,
    c1: string
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    const g = ctx.createLinearGradient(0, len * 0.5, 0, -len * 0.55);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;

    ctx.beginPath();
    ctx.moveTo(0, len * 0.5);
    ctx.bezierCurveTo(wid, len * 0.18, wid * 0.92, -len * 0.24, 0, -len * 0.55);
    ctx.bezierCurveTo(-wid * 0.92, -len * 0.24, -wid, len * 0.18, 0, len * 0.5);
    ctx.closePath();
    ctx.fill();

    // Crisp botanical central midrib highlight
    ctx.strokeStyle = 'rgba(215, 245, 198, 0.38)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(0, len * 0.42);
    ctx.lineTo(0, -len * 0.4);
    ctx.stroke();

    ctx.restore();
  };

  // 38 deterministic natural leaf blades arranged in an airy multi-directional spray
  for (let i = 0; i < 38; i++) {
    const ring = i < 12 ? 0 : i < 26 ? 1 : 2;
    const t = ring === 0 ? i / 12 : ring === 1 ? (i - 12) / 14 : (i - 26) / 12;
    const theta = t * Math.PI * 2 + ring * 0.55;
    const radius = ring === 0 ? 24 + (i % 3) * 8 : ring === 1 ? 54 + (i % 4) * 7 : 80 + (i % 3) * 6;
    const lx = 128 + Math.cos(theta) * radius * 0.92;
    const ly = 126 + Math.sin(theta) * radius * 0.88;
    const len = ring === 0 ? 54 : ring === 1 ? 50 : 44;
    const wid = len * (0.36 + (i % 3) * 0.04);
    const rot = theta + Math.PI * 0.5 + (((i * 17) % 9) - 4) * 0.08;
    const [c0, c1] = palette[Math.min(3, ring + (i % 2))];
    drawBotanicalBlade(lx, ly, len, wid, rot, c0, c1);
  }

  const imgData = ctx.getImageData(0, 0, size, size);
  const src = imgData.data;
  const out = new Uint8Array(size * size * 4);

  // Copy & bleed leaf chlorophyll RGB into transparent pixels to prevent dark alphaTest mipmap halos
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    const a = src[o + 3];
    if (a < 28) {
      out[o] = 58;
      out[o + 1] = 112;
      out[o + 2] = 56;
      out[o + 3] = 0;
    } else {
      out[o] = src[o];
      out[o + 1] = src[o + 1];
      out[o + 2] = src[o + 2];
      out[o + 3] = Math.min(255, Math.round(a * 1.15));
    }
  }

  const tex = new THREE.DataTexture(out, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = true;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  cachedLeafTexture = tex;
  return tex;
}

let cachedOvercastEnvTex: THREE.CanvasTexture | null = null;

/**
 * Lightweight 512x256 procedural overcast urban architectural equirectangular map
 * used inside <Environment resolution={256} frames={1}> for realistic sky, cloud & city reflections.
 */
export function createOvercastUrbanHdriTexture(): THREE.CanvasTexture {
  if (cachedOvercastEnvTex) return cachedOvercastEnvTex;

  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Sunlit Algerian Mediterranean sky -> bright azure dome -> warm apricot horizon -> sandstone courtyard bounce
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0.0, '#2e74c8');
  skyGrad.addColorStop(0.24, '#79baef');
  skyGrad.addColorStop(0.45, '#e8eef5');
  skyGrad.addColorStop(0.50, '#fff2db');
  skyGrad.addColorStop(0.54, '#e3ccb0');
  skyGrad.addColorStop(0.75, '#bfa588');
  skyGrad.addColorStop(1.0, '#8d755b');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Crisp bright Mediterranean sun specular lobe in upper-right sky (gives solar glass & metal realistic glint!)
  const sunG = ctx.createRadialGradient(w * 0.72, h * 0.23, 2, w * 0.72, h * 0.23, 74);
  sunG.addColorStop(0.0, 'rgba(255, 252, 236, 1.0)');
  sunG.addColorStop(0.28, 'rgba(255, 240, 206, 0.75)');
  sunG.addColorStop(1.0, 'rgba(255, 236, 198, 0.0)');
  ctx.fillStyle = sunG;
  ctx.fillRect(0, 0, w, h * 0.55);

  // Delicate bright Mediterranean cirrus wisps for smooth clearcoat reflections
  for (let i = 0; i < 18; i++) {
    const cx = ((i * 89) % w);
    const cy = 24 + ((i * 23) % 76);
    const rx = 46 + (i % 4) * 18;
    const ry = 8 + (i % 3) * 5;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    g.addColorStop(0, 'rgba(255, 254, 250, 0.45)');
    g.addColorStop(1, 'rgba(255, 254, 250, 0.0)');
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Sunlit Algerian whitewashed & ochre neighborhood facades along horizon (y = 130) for authentic grazing reflections
  const horizonY = 130;
  const wallTones = ['#f4efe6', '#ecd8bc', '#e6c59f', '#f1eadf', '#e4c2a3'];
  for (let i = 0; i < 32; i++) {
    const bx = i * 16;
    const bw = 13 + (i % 3) * 2;
    const bh = 10 + ((i * 19) % 26);
    ctx.fillStyle = wallTones[i % wallTones.length];
    ctx.fillRect(bx, horizonY - bh, bw, bh + 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;

  cachedOvercastEnvTex = tex;
  return tex;
}

const phoneScreenCache = new Map<string, THREE.CanvasTexture>();

/**
 * Crisp 256x512 OLED Smartphone UI CanvasTexture for realistic closeup and overview readability.
 */
export function createSmartphoneScreenTexture(
  mode: 'nfc' | 'qr' | 'charging',
  chargingActive = true
): THREE.CanvasTexture {
  const key = `${mode}|${chargingActive ? 1 : 0}`;
  const existing = phoneScreenCache.get(key);
  if (existing) return existing;

  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich OLED wallpaper gradient
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#09111e');
  bg.addColorStop(0.55, '#0c1f33');
  bg.addColorStop(1, '#071419');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Dynamic Island pill at top
  ctx.fillStyle = '#020617';
  drawRoundedRect(ctx, 84, 14, 88, 22, 11);
  ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(154, 25, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Status bar time & signal
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 14px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('18:30', 22, 30);
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(212, 20, 22, 11);

  if (mode === 'nfc') {
    // ECOCHARGE Mobility Pass NFC Tap Card
    const cardGrad = ctx.createLinearGradient(22, 68, 234, 212);
    cardGrad.addColorStop(0, '#059669');
    cardGrad.addColorStop(1, '#0f766e');
    ctx.fillStyle = cardGrad;
    drawRoundedRect(ctx, 22, 68, 212, 134, 18);
    ctx.fill();

    drawLeaf(ctx, 56, 106, 30, '#86efac');
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Inter, Arial, sans-serif';
    ctx.fillText('ECOCHARGE', 80, 112);
    ctx.font = '500 13px Inter, Arial, sans-serif';
    ctx.fillStyle = '#d1fae5';
    ctx.fillText('MOBILITY PASS • NFC', 38, 178);

    // Contactless ripple indicator
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(128, 305, 16 + i * 18, -Math.PI * 0.78, -Math.PI * 0.22);
      ctx.stroke();
    }
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(128, 305, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px Inter, Arial, sans-serif';
    ctx.fillText(chargingActive ? 'Verrouillé • En Charge' : 'Badge NFC Prêt', 128, 368);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 14px Inter, Arial, sans-serif';
    ctx.fillText('Baie A1 • 420W Solaires', 128, 396);
  } else if (mode === 'qr') {
    // QR Code Scanner HUD
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    drawRoundedRect(ctx, 28, 92, 200, 220, 18);
    ctx.fill();
    ctx.stroke();

    // Glowing cyan corner scanner brackets
    const b = 30;
    const x0 = 52;
    const y0 = 116;
    const x1 = 204;
    const y1 = 288;
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + b); ctx.lineTo(x0, y0); ctx.lineTo(x0 + b, y0);
    ctx.moveTo(x1 - b, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + b);
    ctx.moveTo(x0, y1 - b); ctx.lineTo(x0, y1); ctx.lineTo(x0 + b, y1);
    ctx.moveTo(x1 - b, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - b);
    ctx.stroke();

    // Mini QR pattern in viewfinder
    ctx.fillStyle = '#e2e8f0';
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        if ((r + c * 3) % 2 === 0 || (r < 2 && c < 2)) {
          ctx.fillRect(82 + c * 15, 152 + r * 15, 12, 12);
        }
      }
    }

    ctx.fillStyle = '#10b981';
    drawRoundedRect(ctx, 36, 350, 184, 46, 23);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px Inter, Arial, sans-serif';
    ctx.fillText(chargingActive ? 'Trottinette Active' : 'Scan QR Code', 128, 378);
  } else {
    // Fast USB-C PD Charging Ring UI
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 54px Inter, Arial, sans-serif';
    ctx.fillText('18:30', 128, 126);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 15px Inter, Arial, sans-serif';
    ctx.fillText('Mardi 8 Décembre', 128, 154);

    // Emerald circular charge progress ring
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(128, 286, 68, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = chargingActive ? '#22c55e' : '#38bdf8';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(128, 286, 68, -Math.PI / 2, Math.PI * 1.15);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Inter, Arial, sans-serif';
    ctx.fillText('84%', 128, 294);
    ctx.fillStyle = '#4ade80';
    ctx.font = '600 14px Inter, Arial, sans-serif';
    ctx.fillText(chargingActive ? 'USB-C PD • 22.5W' : 'En Pause', 128, 322);

    ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
    drawRoundedRect(ctx, 24, 396, 208, 62, 16);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 15px Inter, Arial, sans-serif';
    ctx.fillText('100% Énergie Solaire', 128, 432);
  }

  // Home indicator bar
  ctx.fillStyle = 'rgba(248, 250, 252, 0.75)';
  drawRoundedRect(ctx, 84, 492, 88, 5, 2.5);
  ctx.fill();

  const tex = setupTexture(canvas);
  phoneScreenCache.set(key, tex);
  return tex;
}

const laptopScreenCache = new Map<boolean, THREE.CanvasTexture>();

/**
 * Crisp 512x320 Laptop Display CanvasTexture showing workspace telemetry & AC charge status.
 */
export function createLaptopScreenTexture(chargingActive = true): THREE.CanvasTexture {
  const existing = laptopScreenCache.get(chargingActive);
  if (existing) return existing;

  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, w, h);

  // macOS-style top menu bar
  ctx.fillStyle = '#111b2e';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 12px Inter, Arial, sans-serif';
  ctx.fillText('ECOCHARGE Studio', 16, 16);
  ctx.textAlign = 'right';
  ctx.fillStyle = chargingActive ? '#4ade80' : '#94a3b8';
  ctx.fillText(chargingActive ? 'AC 220V • 92%' : 'Batterie 92%', w - 16, 16);

  // App window
  ctx.textAlign = 'left';
  ctx.fillStyle = '#152033';
  drawRoundedRect(ctx, 22, 38, w - 44, h - 62, 12);
  ctx.fill();

  // Window traffic light dots
  ['#ef4444', '#f59e0b', '#22c55e'].forEach((c, idx) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(42 + idx * 16, 56, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Clean telemetry bar chart inside laptop workspace
  const bars = [0.45, 0.62, 0.78, 0.92, 0.85, 0.96, 0.88, 0.72];
  bars.forEach((v, i) => {
    const bx = 56 + i * 50;
    const bh = v * 120;
    ctx.fillStyle = i >= 5 ? '#22c55e' : '#38bdf8';
    drawRoundedRect(ctx, bx, 212 - bh, 32, bh, 5);
    ctx.fill();
  });

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px Inter, Arial, sans-serif';
  ctx.fillText('Rendement Solaire • Onduleur 220V Pur Sinus', 44, 248);

  const tex = setupTexture(canvas);
  laptopScreenCache.set(chargingActive, tex);
  return tex;
}
