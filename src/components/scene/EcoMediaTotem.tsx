import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { AdCampaign, useStationStore } from '../../store/useStationStore';
import { NORMAL_MED, NORMAL_SUBTLE, useAnodizedBrushedMetalPbr, useCachedImagePbrSet } from '../../utils/pbrMaps';

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const normalized = text.replace(/\s+([%:;!?»])/g, '\u00A0$1');
  const words = normalized.split(' ');
  let line = '';
  let curY = y;
  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function drawEcoMediaPoster(
  canvas: HTMLCanvasElement,
  campaign: AdCampaign,
  lang: 'fr' | 'en',
  uploadedImg: HTMLImageElement | null,
  slotIndex: number,
  totalSlots: number
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;

  // Rich vertical gradient backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, campaign.bgTop);
  grad.addColorStop(0.58, campaign.bgBottom);
  grad.addColorStop(1, '#04080e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural radial glow
  const rad = ctx.createRadialGradient(w * 0.5, h * 0.28, 30, w * 0.5, h * 0.28, w * 0.72);
  rad.addColorStop(0, `${campaign.accent}44`);
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // Decorative geometric diagonal accent lines
  ctx.save();
  ctx.strokeStyle = `${campaign.accent}26`;
  ctx.lineWidth = 3;
  for (let i = -3; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(-80 + i * 165, h * 0.14);
    ctx.lineTo(140 + i * 165, h * 0.52);
    ctx.stroke();
  }
  ctx.restore();

  // If user uploaded a custom poster image, render it crisp center-cropped with a subtle header/footer frame!
  if (uploadedImg && uploadedImg.naturalWidth > 0) {
    const imgRatio = uploadedImg.naturalWidth / uploadedImg.naturalHeight;
    const boxW = w - 64;
    const boxH = h - 300;
    const boxX = 32;
    const boxY = 128;
    const boxRatio = boxW / boxH;

    let sx = 0;
    let sy = 0;
    let sw = uploadedImg.naturalWidth;
    let sh = uploadedImg.naturalHeight;
    if (imgRatio > boxRatio) {
      sw = uploadedImg.naturalHeight * boxRatio;
      sx = (uploadedImg.naturalWidth - sw) * 0.5;
    } else {
      sh = uploadedImg.naturalWidth / boxRatio;
      sy = (uploadedImg.naturalHeight - sh) * 0.5;
    }

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 28);
    ctx.clip();
    ctx.drawImage(uploadedImg, sx, sy, sw, sh, boxX, boxY, boxW, boxH);
    ctx.restore();

    ctx.strokeStyle = `${campaign.accent}aa`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 28);
    ctx.stroke();
  } else {
    // Top category pill
    ctx.fillStyle = `${campaign.accent}24`;
    ctx.strokeStyle = `${campaign.accent}88`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(56, 152, w - 112, 64, 32);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = campaign.accent;
    ctx.font = '700 26px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(campaign.badgeText.toUpperCase(), w * 0.5, 193);

    // Center hero emblem ring
    ctx.save();
    ctx.translate(w * 0.5, 415);
    ctx.beginPath();
    ctx.arc(0, 0, 126, 0, Math.PI * 2);
    ctx.fillStyle = `${campaign.accent}1e`;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = campaign.accent;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    const initials = campaign.sponsor
      .split(' ')
      .slice(0, 2)
      .map((s) => s.slice(0, 3))
      .join('·');
    ctx.fillText(initials, 0, 15);
    ctx.restore();

    // Sponsor Brand Title
    ctx.fillStyle = campaign.accent;
    ctx.font = '800 34px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(campaign.sponsor, w * 0.5, 622);

    // Main Headline
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 62px Inter, system-ui, sans-serif';
    const headline = lang === 'fr' ? campaign.headlineFr : campaign.headlineEn;
    const nextY = wrapCanvasText(ctx, headline, w * 0.5, 718, w - 120, 74);

    // Subline copy
    ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
    ctx.font = '500 31px Inter, system-ui, sans-serif';
    const subline = lang === 'fr' ? campaign.sublineFr : campaign.sublineEn;
    wrapCanvasText(ctx, subline, w * 0.5, nextY + 34, w - 130, 44);

    // Bottom Call-to-Action Button + Simulated QR Box
    const ctaY = 1095;
    ctx.fillStyle = campaign.accent;
    ctx.beginPath();
    ctx.roundRect(68, ctaY, w - 270, 114, 28);
    ctx.fill();

    ctx.fillStyle = '#041019';
    ctx.font = '800 34px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    const cta = lang === 'fr' ? campaign.ctaFr : campaign.ctaEn;
    ctx.fillText(cta, 68 + (w - 270) * 0.5, ctaY + 69);

    // Crisp QR badge on right
    const qrX = w - 182;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(qrX, ctaY, 114, 114, 20);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    for (let gx = 0; gx < 5; gx++) {
      for (let gy = 0; gy < 5; gy++) {
        if ((gx + gy * 3 + slotIndex) % 2 === 0 || (gx === 0 && gy === 0) || (gx === 4 && gy === 0) || (gx === 0 && gy === 4)) {
          ctx.fillRect(qrX + 17 + gx * 16, ctaY + 17 + gy * 16, 13, 13);
        }
      }
    }
  }

  // Top EcoMedia™ Cloud-Edge Broadcast Header Bar
  ctx.fillStyle = 'rgba(4, 10, 18, 0.86)';
  ctx.fillRect(0, 0, w, 96);
  ctx.fillStyle = '#10b981';
  ctx.beginPath();
  ctx.arc(46, 48, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 26px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ECOMEDIA™ DOOH', 70, 57);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.92)';
  ctx.font = '600 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('4G LTE CLOUD · EDGE SSD · 100% SOLAIRE', w - 38, 56);

  // Bottom Sponsor Revenue & Slot Indicator Footer
  ctx.fillStyle = 'rgba(4, 10, 18, 0.92)';
  ctx.fillRect(0, h - 134, w, 134);
  ctx.fillStyle = campaign.accent;
  ctx.fillRect(0, h - 134, w, 4);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 25px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    lang === 'fr' ? `ANNONCEUR : ${campaign.sponsor}` : `SPONSOR: ${campaign.sponsor}`,
    42,
    h - 76
  );
  ctx.fillStyle = '#34d399';
  ctx.font = '600 23px Inter, system-ui, sans-serif';
  ctx.fillText(
    lang === 'fr'
      ? `Cliquez l’écran pour remplacer l’affiche · ${campaign.monthlyDzd.toLocaleString('fr-FR')} DA/mois`
      : `Click screen to replace ad · ${campaign.monthlyDzd.toLocaleString('en-US')} DZD/mo`,
    42,
    h - 34
  );

  // Pagination dots
  for (let i = 0; i < totalSlots; i++) {
    ctx.fillStyle = i === slotIndex ? campaign.accent : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.roundRect(w - 46 - (totalSlots - 1 - i) * 28, h - 78, i === slotIndex ? 22 : 12, 12, 6);
    ctx.fill();
  }
}

const SIDE_FIN_X = [-0.474, 0.474] as const;
const LOUVER_Y = [-0.03, 0, 0.03] as const;

/**
 * EcoMedia™ Smart 75" Portrait DOOH Digital Ad Totem
 * Visibly integrated onto the station's right architectural wing (x = +4.88, z = 0.58)
 * with zero clutter and zero obstruction of ramps, stairs, or lockers.
 * Powered by the solar canopy & synced via 4G Cloud CMS + Local Edge SSD Cache.
 */
export const EcoMediaTotem: React.FC = React.memo(() => {
  const {
    lang,
    powerOutage,
    adCampaigns,
    activeAdId,
    setShowAdModal,
    setActivePreset,
    viewMode,
    explodeAmount,
  } = useStationStore();

  const metalPbr = useAnodizedBrushedMetalPbr(1, 2);
  const stoneWingPbr = useCachedImagePbrSet('/textures/travertine.jpg', {
    strength: 1.2,
    repeatX: 1,
    repeatY: 1,
    roughnessMin: 0.88,
    roughnessMax: 0.99,
    fallbackColor: '#d9cbb5',
  });

  const activeIndex = Math.max(
    0,
    adCampaigns.findIndex((c) => c.id === activeAdId)
  );
  const activeCampaign = adCampaigns[activeIndex] ?? adCampaigns[0];

  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!activeCampaign?.imageDataUrl) {
      setLoadedImg(null);
      return;
    }
    let alive = true;
    const img = new Image();
    img.onload = () => {
      if (alive) setLoadedImg(img);
    };
    img.src = activeCampaign.imageDataUrl;
    return () => {
      alive = false;
    };
  }, [activeCampaign?.imageDataUrl]);

  const maxAnisotropy = useThree((s) => s.gl.capabilities.getMaxAnisotropy());
  const screenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1440;
    screenCanvasRef.current = canvas;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, maxAnisotropy);
    return tex;
  }, [maxAnisotropy]);

  useEffect(() => {
    const canvas = screenCanvasRef.current;
    if (!canvas) return;
    drawEcoMediaPoster(
      canvas,
      activeCampaign,
      lang,
      loadedImg,
      activeIndex,
      adCampaigns.length
    );
    screenTex.needsUpdate = true;
  }, [activeCampaign, activeIndex, adCampaigns.length, lang, loadedImg, screenTex]);

  useEffect(() => {
    return () => {
      screenTex.dispose();
    };
  }, [screenTex]);

  const handleTotemClick = useCallback(
    (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      setActivePreset('ecomedia');
      setShowAdModal(true);
    },
    [setActivePreset, setShowAdModal]
  );

  const isXray = viewMode === 'xray';
  const explodeX = explodeAmount * 0.65;

  return (
    <group position={[4.88 + explodeX, 0, 0.56]} rotation={[0, -0.22, 0]}>
      {/* Integrated Matte Natural Stone Plinth Wing linking flush with the main station plinth */}
      <RoundedBox
        args={[1.08, 0.42, 0.84]}
        radius={0.022}
        smoothness={2}
        position={[-0.08, 0.10, -0.02]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#ddd0ba"
          map={stoneWingPbr.map}
          normalMap={stoneWingPbr.normalMap}
          normalScale={NORMAL_MED}
          roughnessMap={stoneWingPbr.roughnessMap}
          roughness={0.95}
          metalness={0.0}
          envMapIntensity={0.28}
        />
      </RoundedBox>

      {/* Brushed Anodized Steel Anchor Base Flange */}
      <RoundedBox
        args={[0.92, 0.055, 0.34]}
        radius={0.014}
        smoothness={2}
        position={[0, 0.335, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#1b222c"
          map={metalPbr.map}
          normalMap={metalPbr.normalMap}
          normalScale={NORMAL_SUBTLE}
          roughnessMap={metalPbr.roughnessMap}
          metalness={0.85}
          roughness={0.28}
        />
      </RoundedBox>

      {/* Main Anodized Obsidian 75" Portrait DOOH Monolith Body */}
      <group
        position={[0, 1.38, 0]}
        onClick={handleTotemClick}
      >
        <RoundedBox args={[0.94, 2.04, 0.14]} radius={0.032} smoothness={3} castShadow receiveShadow>
          <meshStandardMaterial
            color="#151b24"
            map={metalPbr.map}
            normalMap={metalPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={metalPbr.roughnessMap}
            metalness={0.86}
            roughness={0.26}
            transparent={isXray}
            opacity={isXray ? 0.28 : 1}
          />
        </RoundedBox>

        {/* Subtle Recessed Emerald Side Status Fin */}
        {SIDE_FIN_X.map((sx, idx) => (
          <mesh key={idx} position={[sx, 0, 0]}>
            <boxGeometry args={[0.010, 1.82, 0.036]} />
            <meshStandardMaterial
              color="#10b981"
              emissive="#22c55e"
              emissiveIntensity={powerOutage ? 0.05 : 1.35}
              toneMapped={false}
            />
          </mesh>
        ))}

        {/* Front Inner Bezel Frame */}
        <RoundedBox args={[0.86, 1.92, 0.016]} radius={0.02} smoothness={2} position={[0, 0, 0.068]}>
          <meshStandardMaterial color="#0b1017" metalness={0.75} roughness={0.22} />
        </RoundedBox>

        {/* High-Brightness 3,500-nit Anti-Reflective QLED Ad Screen (Clickable -> Live Ad Replacement!) */}
        <mesh position={[0, -0.02, 0.079]}>
          <planeGeometry args={[0.80, 1.28]} />
          <meshPhysicalMaterial
            map={screenTex}
            emissiveMap={screenTex}
            emissive="#ffffff"
            emissiveIntensity={powerOutage ? 0.06 : 1.08}
            roughness={0.14}
            clearcoat={0.88}
            clearcoatRoughness={0.08}
            toneMapped={false}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>

        {/* Top Illuminated Architectural Header Badge ("ECOMEDIA™ · CLOUD 4G") */}
        <RoundedBox args={[0.80, 0.14, 0.012]} radius={0.012} smoothness={2} position={[0, 0.78, 0.078]}>
          <meshStandardMaterial color="#0d1722" metalness={0.6} roughness={0.28} />
        </RoundedBox>
        <mesh position={[0, 0.78, 0.086]}>
          <planeGeometry args={[0.74, 0.022]} />
          <meshStandardMaterial
            color="#34d399"
            emissive="#10b981"
            emissiveIntensity={powerOutage ? 0.05 : 1.5}
            toneMapped={false}
          />
        </mesh>

        {/* Bottom Ambient Light Sensor + 4G LTE Edge Sync Status Indicator + Ventilation Louvers */}
        <group position={[0, -0.80, 0.077]}>
          <RoundedBox args={[0.80, 0.15, 0.010]} radius={0.01} smoothness={2}>
            <meshStandardMaterial color="#101722" metalness={0.78} roughness={0.32} />
          </RoundedBox>
          {LOUVER_Y.map((ly, i) => (
            <mesh key={i} position={[0, ly, 0.006]}>
              <boxGeometry args={[0.58, 0.008, 0.004]} />
              <meshStandardMaterial color="#283344" metalness={0.85} roughness={0.3} />
            </mesh>
          ))}
        </group>

        {/* X-Ray Internal Edge IoT Player (Raspberry Pi CM4 + 32GB NVMe Cache + 4G LTE M2M Modem) */}
        {isXray && (
          <group position={[0, -0.25, 0]}>
            <mesh>
              <boxGeometry args={[0.32, 0.24, 0.05]} />
              <meshStandardMaterial color="#0284c7" emissive="#0ea5e9" emissiveIntensity={1.4} toneMapped={false} />
            </mesh>
          </group>
        )}
      </group>

      {/* Sleek Brushed-Aluminum Solar Power & Data Conduit Arm Linking Totem to Station Right Column */}
      <mesh position={[-0.46, 2.26, -0.46]} rotation={[0, 0.56, 0]} castShadow>
        <boxGeometry args={[0.78, 0.055, 0.055]} />
        <meshStandardMaterial
          color="#202733"
          map={metalPbr.map}
          metalness={0.86}
          roughness={0.28}
        />
      </mesh>
    </group>
  );
});
