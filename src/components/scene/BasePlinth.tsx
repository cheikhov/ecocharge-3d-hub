import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useStationStore } from '../../store/useStationStore';
import { NORMAL_SUBTLE, NORMAL_STRONG, useCachedImagePbrSet } from '../../utils/pbrMaps';
import { createPlinthFrontTexture } from '../../utils/textures';

const DECK_WIDTH = 7.22;
const DECK_DEPTH = 3.04;
const DECK_CENTER_Z = 0.04;

// Unified architectural product-render palette matching station.glb, BasePlinth deck & ArchitecturalRamp
const ANODIZED_SLATE = '#252c35';
const BRUSHED_TRIM = '#6e7987';
const TREAD_INSERT = '#1b2028';
// Exact honed dark-charcoal basalt step tones matching the station deck (#2c333d..#313944)
const CONCRETE_STEP_TOP = '#3b434f';
const CONCRETE_STEP_MID = '#373f4a';
const CONCRETE_STEP_LOW = '#333b45';

/** Lightweight seeded PRNG so procedural basalt speckles never shimmer or change between builds */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a crisp, seamless 1024x512 dark-charcoal honed basalt / micro-cement pad texture
 * with subtle aggregate variation, architectural slab joints, and razor-sharp bay markings.
 */
function createHonedBasaltDeckTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const W = 1024;
  const H = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = W;
  colorCanvas.height = H;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rCtx = roughCanvas.getContext('2d')!;

  // Smooth honed charcoal basalt gradient (subtle daylight architectural toning)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#2c333d');
  bg.addColorStop(0.55, '#313944');
  bg.addColorStop(1, '#2b313a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  rCtx.fillStyle = 'rgb(218,218,218)'; // ~0.85 honed matte roughness
  rCtx.fillRect(0, 0, W, H);

  const rand = mulberry32(4207);

  // Ultra-subtle micro-cement tonal clouding (zero heavy road asphalt grain)
  for (let i = 0; i < 420; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const rad = 18 + rand() * 54;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.012)' : 'rgba(10,14,20,0.018)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();

    rCtx.fillStyle = bright ? 'rgba(202,202,202,0.08)' : 'rgba(234,234,234,0.08)';
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Fine honed terrazzo/mineral flecks
  for (let i = 0; i < 3600; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const sz = rand() > 0.85 ? 2 : 1;
    const alpha = 0.025 + rand() * 0.04;
    ctx.fillStyle = rand() > 0.45 ? `rgba(215,224,235,${alpha})` : `rgba(18,22,28,${alpha})`;
    ctx.fillRect(x, y, sz, sz);
  }

  // Helper: map station (x, z) onto deck canvas pixels
  const toX = (sx: number) => ((sx + DECK_WIDTH * 0.5) / DECK_WIDTH) * W;
  const toY = (sz: number) => ((sz - (DECK_CENTER_Z - DECK_DEPTH * 0.5)) / DECK_DEPTH) * H;

  // Hairline architectural expansion joints dividing deck into clean large-format precast slabs
  ctx.strokeStyle = 'rgba(15,20,27,0.42)';
  ctx.lineWidth = 1.6;
  for (const sx of [-1.8, 0, 1.8]) {
    const px = Math.round(toX(sx)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, H);
    ctx.stroke();
  }
  for (const sz of [-0.46, 0.58]) {
    const py = Math.round(toY(sz)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(W, py);
    ctx.stroke();
  }
  // Subtle micro-highlight along one edge of expansion joints
  ctx.strokeStyle = 'rgba(226,232,240,0.045)';
  ctx.lineWidth = 1;
  for (const sx of [-1.8, 0, 1.8]) {
    const px = Math.round(toX(sx)) + 2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, H);
    ctx.stroke();
  }

  // Minimalist painted mobility bay zone brackets (exact alignment with BikeBay x=-2.42, ScooterBay x=+2.38)
  const drawBayZone = (centerX: number, halfW: number, accentColor: string) => {
    const x0 = toX(centerX - halfW);
    const x1 = toX(centerX + halfW);
    const y0 = toY(-0.98);
    const y1 = toY(1.42);
    const cx = toX(centerX);
    const tick = 22;

    // Subtle darker inset pad tint inside bay boundary
    ctx.fillStyle = 'rgba(17,22,29,0.22)';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

    // Crisp off-white architectural corner L-brackets
    ctx.strokeStyle = 'rgba(226,232,240,0.48)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'square';
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x0, y0 + tick);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + tick, y0);
    // Top-right
    ctx.moveTo(x1 - tick, y0);
    ctx.lineTo(x1, y0);
    ctx.lineTo(x1, y0 + tick);
    // Bottom-left
    ctx.moveTo(x0, y1 - tick);
    ctx.lineTo(x0, y1);
    ctx.lineTo(x0 + tick, y1);
    // Bottom-right
    ctx.moveTo(x1 - tick, y1);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1, y1 - tick);
    ctx.stroke();

    // Fine dashed centerline guide leading from ramp onto rail
    ctx.strokeStyle = 'rgba(226,232,240,0.20)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(cx, toY(1.40));
    ctx.lineTo(cx, toY(0.18));
    ctx.stroke();
    ctx.setLineDash([]);

    // Minimalist emerald entry threshold bar aligned with ramp mouth
    ctx.fillStyle = accentColor;
    ctx.fillRect(cx - 26, y1 - 5, 52, 4);

    // Slightly smoother satin roughness for painted markings
    rCtx.fillStyle = 'rgb(180,180,180)';
    rCtx.fillRect(cx - 26, y1 - 5, 52, 4);
  };

  drawBayZone(-2.42, 0.56, 'rgba(16,185,129,0.72)');
  drawBayZone(2.38, 0.52, 'rgba(16,185,129,0.72)');

  // Subtle center promenade border lines flanking the kiosk entry corridor
  const pX0 = toX(-1.58);
  const pX1 = toX(1.58);
  const pY0 = toY(0.28);
  const pY1 = toY(1.48);
  ctx.strokeStyle = 'rgba(203,213,225,0.22)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(pX0, pY0);
  ctx.lineTo(pX0, pY1);
  ctx.moveTo(pX1, pY0);
  ctx.lineTo(pX1, pY1);
  ctx.stroke();

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  return { map, roughnessMap };
}

interface StairSetProps {
  positionX: number;
  widths: [number, number, number];
  stepPbr: {
    map: THREE.Texture;
    normalMap: THREE.Texture;
    roughnessMap: THREE.Texture;
  };
  ledColor: string;
  ledIntensity: number;
}

/**
 * Sleek architectural 3-step staircase: honed pale warm-grey concrete treads,
 * slim anodized graphite chamfered steel stringers, recessed dark-slate anti-slip
 * tread inserts, and soft recessed micro LED riser strips tucked under each nose.
 *
 * Exact preserved surface heights & Z spans matching getPedestrianStepFloorY():
 *   Step 3 (Upper): top y = 0.205, z = 1.70..2.08
 *   Step 2 (Mid):   top y = 0.100, z = 2.08..2.46
 *   Step 1 (Lower): top y = -0.005, z = 2.46..2.84
 */
const ArchitecturalStairSet: React.FC<StairSetProps> = React.memo(
  ({ positionX, widths, stepPbr, ledColor, ledIntensity }) => {
    const [wUpper, wMid, wLower] = widths;
    const steps: Array<{
      w: number;
      h: number;
      cy: number;
      cz: number;
      topY: number;
      noseZ: number;
      tint: string;
    }> = [
      { w: wUpper, h: 0.315, cy: 0.0475, cz: 1.89, topY: 0.205, noseZ: 2.08, tint: CONCRETE_STEP_TOP },
      { w: wMid, h: 0.21, cy: -0.005, cz: 2.27, topY: 0.1, noseZ: 2.46, tint: CONCRETE_STEP_MID },
      { w: wLower, h: 0.105, cy: -0.0575, cz: 2.65, topY: -0.005, noseZ: 2.84, tint: CONCRETE_STEP_LOW },
    ];

    return (
      <group position={[positionX, 0, 0]}>
        {steps.map((s, idx) => (
          <group key={idx}>
            {/* Honed architectural warm-grey concrete step body (zero brick, zero beige!) */}
            <RoundedBox
              args={[s.w, s.h, 0.4]}
              radius={0.01}
              smoothness={2}
              position={[0, s.cy, s.cz]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                color={s.tint}
                map={stepPbr.map}
                normalMap={stepPbr.normalMap}
                normalScale={NORMAL_SUBTLE}
                roughnessMap={stepPbr.roughnessMap}
                roughness={0.9}
                metalness={0.04}
                envMapIntensity={0.42}
              />
            </RoundedBox>

            {/* Recessed matte dark-slate anti-slip tread insert near front walking edge */}
            <mesh position={[0, s.topY + 0.001, s.noseZ - 0.065]} receiveShadow>
              <boxGeometry args={[s.w - 0.14, 0.0025, 0.055]} />
              <meshStandardMaterial
                color={TREAD_INSERT}
                roughness={0.92}
                metalness={0.0}
                envMapIntensity={0.22}
                polygonOffset
                polygonOffsetFactor={-1}
              />
            </mesh>

            {/* Slim anodized graphite chamfered steel side stringers wrapping each step */}
            {[-1, 1].map((side) => (
              <RoundedBox
                key={side}
                args={[0.028, s.h + 0.008, 0.408]}
                radius={0.004}
                smoothness={1}
                position={[side * (s.w * 0.5 + 0.012), s.cy + 0.002, s.cz]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  color={ANODIZED_SLATE}
                  roughness={0.34}
                  metalness={0.72}
                  envMapIntensity={0.95}
                />
              </RoundedBox>
            ))}

            {/* Slim brushed anodized aluminum step-nose edge bead */}
            <mesh position={[0, s.topY - 0.006, s.noseZ + 0.011]}>
              <boxGeometry args={[s.w - 0.02, 0.012, 0.008]} />
              <meshStandardMaterial
                color={ANODIZED_SLATE}
                roughness={0.32}
                metalness={0.72}
                envMapIntensity={0.95}
              />
            </mesh>

            {/* Recessed shadow reveal + soft micro LED riser strip tucked cleanly under nose */}
            <mesh position={[0, s.topY - 0.02, s.noseZ + 0.009]}>
              <boxGeometry args={[s.w - 0.12, 0.014, 0.006]} />
              <meshStandardMaterial color="#171c22" roughness={0.9} metalness={0.1} />
            </mesh>
            <mesh position={[0, s.topY - 0.022, s.noseZ + 0.0125]}>
              <boxGeometry args={[s.w - 0.16, 0.0065, 0.004]} />
              <meshStandardMaterial
                color={ledColor}
                emissive={ledColor}
                emissiveIntensity={ledIntensity}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
      </group>
    );
  }
);

export const BasePlinth: React.FC = React.memo(() => {
  const { lang, sunIntensity, powerOutage } = useStationStore();

  // Clean smooth honed concrete micro-cement (zero brick/travertine beige!)
  const concreteStepPbr = useCachedImagePbrSet('/textures/concrete_plinth_albedo.jpg', {
    strength: 0.55,
    repeatX: 2,
    repeatY: 1,
    roughnessMin: 0.85,
    roughnessMax: 0.95,
    fallbackColor: CONCRETE_STEP_TOP,
  });
  const grassPbr = useCachedImagePbrSet('/textures/moss_grass_albedo.jpg', {
    strength: 2.8,
    invertRoughness: true,
    repeatX: 2,
    repeatY: 2,
    roughnessMin: 0.78,
    roughnessMax: 0.98,
    fallbackColor: '#365e24',
  });

  const deckTextures = useMemo(() => createHonedBasaltDeckTextures(), []);
  const frontTex = useMemo(() => createPlinthFrontTexture(lang), [lang]);

  useEffect(() => {
    return () => {
      deckTextures.map.dispose();
      deckTextures.roughnessMap.dispose();
    };
  }, [deckTextures]);

  useEffect(() => {
    return () => {
      frontTex.dispose();
    };
  }, [frontTex]);

  const isDusk = sunIntensity < 75;
  const lightGlow = powerOutage ? 0.0 : isDusk ? 1.65 : 1.15;
  const stepLedColor = isDusk ? '#ecfdf5' : '#6ee7b7';
  const stepLedIntensity = powerOutage ? 0.0 : isDusk ? 1.35 : 1.1;

  return (
    <group position={[0, 0, 0]}>
      {/* Structural concrete plinth rendered by unified Draco /models/station.glb (harmonized in StationModel.tsx) */}

      {/* Front Architectural ECOCHARGE Fascia Plate (9.20m spacious plinth, zero Z-fighting) */}
      <mesh position={[0, 0.135, 1.738]}>
        <planeGeometry args={[8.65, 0.255]} />
        <meshStandardMaterial
          map={frontTex}
          roughness={0.42}
          metalness={0.04}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>

      {/* Seamless Smooth Architectural Dark-Charcoal Honed Basalt / Micro-Cement Deck Pad */}
      <mesh position={[0, 0.304, DECK_CENTER_Z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[DECK_WIDTH, DECK_DEPTH]} />
        <meshStandardMaterial
          map={deckTextures.map}
          roughnessMap={deckTextures.roughnessMap}
          roughness={0.9}
          metalness={0.04}
          envMapIntensity={0.42}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Refined Brushed-Aluminum Flush Perimeter Trim framing the Honed Basalt Deck */}
      <mesh position={[0, 0.3065, DECK_CENTER_Z + DECK_DEPTH * 0.5 + 0.008]} receiveShadow>
        <boxGeometry args={[DECK_WIDTH + 0.036, 0.005, 0.018]} />
        <meshStandardMaterial
          color={BRUSHED_TRIM}
          metalness={0.78}
          roughness={0.3}
          envMapIntensity={1.1}
        />
      </mesh>
      <mesh position={[0, 0.3065, DECK_CENTER_Z - DECK_DEPTH * 0.5 - 0.008]} receiveShadow>
        <boxGeometry args={[DECK_WIDTH + 0.036, 0.005, 0.018]} />
        <meshStandardMaterial
          color={BRUSHED_TRIM}
          metalness={0.78}
          roughness={0.3}
          envMapIntensity={1.1}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (DECK_WIDTH * 0.5 + 0.009), 0.3065, DECK_CENTER_Z]} receiveShadow>
          <boxGeometry args={[0.018, 0.005, DECK_DEPTH]} />
          <meshStandardMaterial
            color={BRUSHED_TRIM}
            metalness={0.78}
            roughness={0.3}
            envMapIntensity={1.1}
          />
        </mesh>
      ))}

      {/* Left Architectural Moss/Grass Planter Bed with Crisp Dark-Graphite Powder-Coated Metal Edging */}
      <group position={[-4.04, 0, 0.06]}>
        <RoundedBox args={[0.92, 0.045, 3.0]} radius={0.012} smoothness={2} position={[0, 0.306, 0]} receiveShadow>
          <meshStandardMaterial
            map={grassPbr.map}
            normalMap={grassPbr.normalMap}
            normalScale={NORMAL_STRONG}
            roughnessMap={grassPbr.roughnessMap}
            roughness={0.94}
          />
        </RoundedBox>
        {/* Crisp metal edging rails */}
        {[-0.468, 0.468].map((ex, i) => (
          <mesh key={i} position={[ex, 0.312, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.022, 0.056, 3.032]} />
            <meshStandardMaterial color={ANODIZED_SLATE} roughness={0.38} metalness={0.68} envMapIntensity={0.9} />
          </mesh>
        ))}
        {[-1.508, 1.508].map((ez, i) => (
          <mesh key={i} position={[0, 0.312, ez]} castShadow receiveShadow>
            <boxGeometry args={[0.958, 0.056, 0.022]} />
            <meshStandardMaterial color={ANODIZED_SLATE} roughness={0.38} metalness={0.68} envMapIntensity={0.9} />
          </mesh>
        ))}
      </group>

      {/* Left Sleek Architectural Micro-Bollard Light */}
      <group position={[-3.84, 0.308, 1.34]}>
        <mesh position={[0, 0.032, 0]} castShadow>
          <cylinderGeometry args={[0.026, 0.028, 0.064, 12]} />
          <meshStandardMaterial color={ANODIZED_SLATE} roughness={0.36} metalness={0.72} envMapIntensity={0.95} />
        </mesh>
        <mesh position={[0, 0.048, 0]}>
          <cylinderGeometry args={[0.027, 0.027, 0.012, 12]} />
          <meshStandardMaterial
            color="#fef3c7"
            emissive="#10b981"
            emissiveIntensity={lightGlow}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Right Architectural Moss/Grass Planter Bed — Tucked Cleanly Behind Power Bank Corridor (z <= 0.36) */}
      <group position={[4.04, 0, -0.55]}>
        <RoundedBox args={[0.92, 0.045, 1.82]} radius={0.012} smoothness={2} position={[0, 0.306, 0]} receiveShadow>
          <meshStandardMaterial
            map={grassPbr.map}
            normalMap={grassPbr.normalMap}
            normalScale={NORMAL_STRONG}
            roughnessMap={grassPbr.roughnessMap}
            roughness={0.94}
          />
        </RoundedBox>
        {[-0.468, 0.468].map((ex, i) => (
          <mesh key={i} position={[ex, 0.312, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.022, 0.056, 1.852]} />
            <meshStandardMaterial color={ANODIZED_SLATE} roughness={0.38} metalness={0.68} envMapIntensity={0.9} />
          </mesh>
        ))}
        {[-0.918, 0.918].map((ez, i) => (
          <mesh key={i} position={[0, 0.312, ez]} castShadow receiveShadow>
            <boxGeometry args={[0.958, 0.056, 0.022]} />
            <meshStandardMaterial color={ANODIZED_SLATE} roughness={0.38} metalness={0.68} envMapIntensity={0.9} />
          </mesh>
        ))}
      </group>

      {/* Right Architectural Powder-Coated Dark-Graphite Planter Box (replaces mismatched white pot) */}
      <group position={[4.34, 0.306, 1.18]}>
        <RoundedBox args={[0.28, 0.24, 0.28]} radius={0.014} smoothness={2} position={[0, 0.12, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={ANODIZED_SLATE} roughness={0.42} metalness={0.58} envMapIntensity={0.85} />
        </RoundedBox>
        <mesh position={[0, 0.242, 0]}>
          <boxGeometry args={[0.268, 0.008, 0.268]} />
          <meshStandardMaterial color={BRUSHED_TRIM} roughness={0.32} metalness={0.76} envMapIntensity={1.0} />
        </mesh>
        <mesh position={[0, 0.244, 0]}>
          <boxGeometry args={[0.23, 0.012, 0.23]} />
          <meshStandardMaterial color="#231c16" roughness={0.96} metalness={0.0} />
        </mesh>
      </group>

      {/* Right Sleek Architectural Micro-Bollard Light */}
      <group position={[4.34, 0.308, 1.44]}>
        <mesh position={[0, 0.032, 0]} castShadow>
          <cylinderGeometry args={[0.026, 0.028, 0.064, 12]} />
          <meshStandardMaterial color={ANODIZED_SLATE} roughness={0.36} metalness={0.72} envMapIntensity={0.95} />
        </mesh>
        <mesh position={[0, 0.048, 0]}>
          <cylinderGeometry args={[0.027, 0.027, 0.012, 12]} />
          <meshStandardMaterial
            color="#fef3c7"
            emissive="#10b981"
            emissiveIntensity={lightGlow}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Wide Low-Rise 3-Step Honed Architectural Concrete Staircase — Center Kiosk Promenade */}
      <ArchitecturalStairSet
        positionX={0}
        widths={[3.22, 3.28, 3.34]}
        stepPbr={concreteStepPbr}
        ledColor={stepLedColor}
        ledIntensity={stepLedIntensity}
      />

      {/* Right Low-Rise 3-Step Honed Architectural Concrete Staircase — Power Bank Locker Entrance */}
      <ArchitecturalStairSet
        positionX={3.84}
        widths={[0.84, 0.88, 0.92]}
        stepPbr={concreteStepPbr}
        ledColor={stepLedColor}
        ledIntensity={stepLedIntensity}
      />
    </group>
  );
});
