import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import {
  NORMAL_MED,
  NORMAL_STRONG,
  useAnodizedBrushedMetalPbr,
  useDarkAsphaltPlazaPbr,
  usePlazaStoneImagePbr,
} from '../../utils/pbrMaps';
import { InstancedPlazaTrees } from './ArchitecturalFoliage';
import { InstancedBollards } from './InstancedHardware';

export interface SkyPalette {
  zenithHex: string;
  midHex: string;
  horizonHex: string;
  bottomHex: string;
  buildingHex: string;
}

const C_TMP_A = new THREE.Color();
const C_TMP_B = new THREE.Color();

function lerpHex(hexA: string, hexB: string, t: number): string {
  C_TMP_A.set(hexA);
  C_TMP_B.set(hexB);
  C_TMP_A.lerp(C_TMP_B, THREE.MathUtils.clamp(t, 0, 1));
  return `#${C_TMP_A.getHexString()}`;
}

export function computeSkyPalette(sunRatio: number, powerOutage: boolean): SkyPalette {
  if (powerOutage) {
    return {
      zenithHex: '#0a121e',
      midHex: '#121f31',
      horizonHex: '#1b2a3e',
      bottomHex: '#131d2b',
      buildingHex: '#253345',
    };
  }

  // Smooth transition: Night (0.0) -> Golden Dusk (0.4) -> Clean Bright Architectural Daylight (0.75..1.0)
  if (sunRatio < 0.4) {
    const t = sunRatio / 0.4;
    return {
      zenithHex: lerpHex('#0b1526', '#3d6896', t),
      midHex: lerpHex('#15253c', '#8ea3ba', t),
      horizonHex: lerpHex('#1f3149', '#dccfc5', t),
      bottomHex: lerpHex('#141f2e', '#c5beb8', t),
      buildingHex: lerpHex('#263446', '#9aa6b4', t),
    };
  }

  const t = (sunRatio - 0.4) / 0.6;
  return {
    zenithHex: lerpHex('#3d6896', '#67a0d6', t),
    midHex: lerpHex('#8ea3ba', '#acd0ee', t),
    horizonHex: lerpHex('#dccfc5', '#e6eef6', t),
    bottomHex: lerpHex('#c5beb8', '#d6e0ea', t),
    buildingHex: lerpHex('#9aa6b4', '#c2cdd8', t),
  };
}

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uBottomColor;
  uniform vec3 uSunDir;
  uniform float uSunStrength;
  varying vec3 vWorldPos;

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = dir.y;

    vec3 col;
    if (h >= 0.0) {
      float tMid = smoothstep(0.0, 0.34, h);
      float tTop = smoothstep(0.24, 0.88, h);
      col = mix(uHorizonColor, uMidColor, tMid);
      col = mix(col, uZenithColor, tTop);

      // Subtle architectural overcast solar halo
      float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
      col += vec3(1.0, 0.98, 0.93) * pow(sunDot, 14.0) * 0.14 * uSunStrength;
    } else {
      col = mix(uHorizonColor, uBottomColor, clamp(-h * 3.5, 0.0, 1.0));
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

function createCycleLaneTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f644d';
  ctx.fillRect(0, 0, w, h);

  // Fine anti-slip resin aggregate grain
  for (let i = 0; i < 5500; i++) {
    const x = (i * 71) % w;
    const y = (i * 43) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp white top/bottom edge lines & center dashes
  ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
  ctx.fillRect(0, 10, w, 8);
  ctx.fillRect(0, h - 18, w, 8);

  for (let dx = 40; dx < w; dx += 140) {
    ctx.fillRect(dx, h / 2 - 4, 65, 8);
  }

  // Minimalist white bicycle lane stencil
  const drawStencil = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(-26, 12, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(26, 12, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-26, 12);
    ctx.lineTo(-4, -14);
    ctx.lineTo(18, -14);
    ctx.lineTo(26, 12);
    ctx.moveTo(-4, -14);
    ctx.lineTo(2, 12);
    ctx.stroke();
    ctx.restore();
  };
  drawStencil(230, 128);
  drawStencil(790, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

const ParkBench: React.FC<{ position: [number, number, number]; rotationY?: number; glow: number }> = ({
  position,
  rotationY = 0,
  glow,
}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    {/* Brushed dark architectural metal legs */}
    <RoundedBox args={[0.14, 0.36, 0.48]} radius={0.02} smoothness={2} position={[-0.65, 0.18, 0]} castShadow>
      <meshStandardMaterial color="#252c36" metalness={0.85} roughness={0.28} />
    </RoundedBox>
    <RoundedBox args={[0.14, 0.36, 0.48]} radius={0.02} smoothness={2} position={[0.65, 0.18, 0]} castShadow>
      <meshStandardMaterial color="#252c36" metalness={0.85} roughness={0.28} />
    </RoundedBox>
    {/* Warm slatted oak seat & backrest */}
    {[-0.14, 0, 0.14].map((zOff, i) => (
      <RoundedBox key={i} args={[1.65, 0.045, 0.11]} radius={0.012} smoothness={2} position={[0, 0.38, zOff]} castShadow>
        <meshStandardMaterial color="#b98352" roughness={0.64} />
      </RoundedBox>
    ))}
    <RoundedBox args={[1.65, 0.24, 0.045]} radius={0.014} smoothness={2} position={[0, 0.58, -0.2]} rotation={[-0.18, 0, 0]} castShadow>
      <meshStandardMaterial color="#b98352" roughness={0.64} />
    </RoundedBox>
    {/* Under-bench warm ambient LED strip */}
    <mesh position={[0, 0.34, 0.12]}>
      <boxGeometry args={[1.15, 0.015, 0.02]} />
      <meshStandardMaterial color="#fde68a" emissive="#f59e0b" emissiveIntensity={glow} toneMapped={false} />
    </mesh>
  </group>
);

const StreetLamp: React.FC<{ position: [number, number, number]; rotationY?: number; nightGlow: number }> = ({
  position,
  rotationY = 0,
  nightGlow,
}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 1.9, 0]} castShadow>
      <cylinderGeometry args={[0.045, 0.07, 3.8, 12]} />
      <meshStandardMaterial color="#1f252e" metalness={0.85} roughness={0.28} />
    </mesh>
    <RoundedBox args={[0.75, 0.06, 0.12]} radius={0.015} smoothness={2} position={[0.32, 3.78, 0]} castShadow>
      <meshStandardMaterial color="#1f252e" metalness={0.85} roughness={0.28} />
    </RoundedBox>
    <mesh position={[0.56, 3.74, 0]}>
      <boxGeometry args={[0.24, 0.02, 0.09]} />
      <meshStandardMaterial color="#fffbeb" emissive="#fbbf24" emissiveIntensity={nightGlow} toneMapped={false} />
    </mesh>
    {nightGlow > 0.7 && (
      <mesh position={[0.56, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.65, 20]} />
        <meshBasicMaterial color="#fde68a" transparent opacity={0.14} depthWrite={false} />
      </mesh>
    )}
  </group>
);

export const UrbanEnvironment: React.FC = React.memo(() => {
  const { sunIntensity, powerOutage } = useStationStore();
  const skyMatRef = useRef<THREE.ShaderMaterial>(null);

  const plazaPbr = usePlazaStoneImagePbr('/textures/concrete_plinth_albedo.jpg');
  const outerAsphaltPbr = useDarkAsphaltPlazaPbr('/textures/asphalt_albedo.jpg', 14, 2);
  const metalPbr = useAnodizedBrushedMetalPbr(1, 1);
  const cycleTex = useMemo(() => createCycleLaneTexture(), []);

  const sunRatio = sunIntensity / 100;
  const palette = useMemo(() => computeSkyPalette(sunRatio, powerOutage), [sunRatio, powerOutage]);
  const nightGlow = powerOutage ? 0.12 : THREE.MathUtils.clamp((75 - sunIntensity) / 45, 0.18, 2.1);
  const windowEmissive = sunIntensity < 48 ? 1.15 : 0.04;

  const skyUniforms = useMemo(
    () => ({
      uZenithColor: { value: new THREE.Color('#67a0d6') },
      uMidColor: { value: new THREE.Color('#acd0ee') },
      uHorizonColor: { value: new THREE.Color('#e6eef6') },
      uBottomColor: { value: new THREE.Color('#d6e0ea') },
      uSunDir: { value: new THREE.Vector3(3.2, 8.2, 6.2) },
      uSunStrength: { value: 1.0 },
    }),
    []
  );

  useFrame(() => {
    if (!skyMatRef.current) return;
    skyMatRef.current.uniforms.uZenithColor.value.set(palette.zenithHex);
    skyMatRef.current.uniforms.uMidColor.value.set(palette.midHex);
    skyMatRef.current.uniforms.uHorizonColor.value.set(palette.horizonHex);
    skyMatRef.current.uniforms.uBottomColor.value.set(palette.bottomHex);
    skyMatRef.current.uniforms.uSunDir.value.set(-3.2 + sunRatio * 7.8, 4.4 + sunRatio * 4.8, 6.2);
    skyMatRef.current.uniforms.uSunStrength.value = powerOutage ? 0.0 : sunRatio;
  });

  const buildings = useMemo(
    () => [
      { pos: [-13.0, 2.3, -17.5] as [number, number, number], size: [4.6, 7.0, 3.6] as [number, number, number] },
      { pos: [-6.4, 3.3, -19.5] as [number, number, number], size: [4.8, 9.0, 4.0] as [number, number, number] },
      { pos: [0.5, 2.1, -20.5] as [number, number, number], size: [5.8, 6.6, 3.8] as [number, number, number] },
      { pos: [7.4, 3.5, -18.8] as [number, number, number], size: [4.6, 9.4, 3.8] as [number, number, number] },
      { pos: [13.6, 2.5, -17.0] as [number, number, number], size: [4.4, 7.4, 3.6] as [number, number, number] },
    ],
    []
  );

  return (
    <group>
      {/* Clean Bright Architectural Daylight Sky Dome */}
      <mesh scale={[-1, 1, 1]}>
        <sphereGeometry args={[62, 32, 24]} />
        <shaderMaterial
          ref={skyMatRef}
          vertexShader={SKY_VERT}
          fragmentShader={SKY_FRAG}
          uniforms={skyUniforms}
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
        />
      </mesh>

      {/* Expansive Architectural Concrete Paver Plaza (color + normal + roughness maps, zero grid lines) */}
      <mesh position={[0, -1.21, -2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[58, 50]} />
        <meshStandardMaterial
          map={plazaPbr.map}
          normalMap={plazaPbr.normalMap}
          normalScale={NORMAL_MED}
          roughnessMap={plazaPbr.roughnessMap}
          roughness={0.86}
          metalness={0.04}
        />
      </mesh>

      {/* Precast Granite Plaza Curb Separating Cycle Lane & Dark Asphalt Mobility Street */}
      <RoundedBox args={[46, 0.055, 0.18]} radius={0.012} smoothness={2} position={[0, -1.195, 3.62]} receiveShadow>
        <meshStandardMaterial color="#9aa4ae" roughness={0.72} metalness={0.05} />
      </RoundedBox>

      {/* Architectural Dark Rolled Asphalt Urban Mobility Street (color + normal + roughness maps) */}
      <mesh position={[0, -1.206, 5.45]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[48, 3.5]} />
        <meshStandardMaterial
          map={outerAsphaltPbr.map}
          normalMap={outerAsphaltPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={outerAsphaltPbr.roughnessMap}
          roughness={0.88}
          metalness={0.06}
        />
      </mesh>

      {/* Dedicated Emerald Urban Cycle Lane Running Past Front of Hub */}
      <mesh position={[0, -1.204, 2.85]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[38, 1.32]} />
        <meshStandardMaterial map={cycleTex} roughness={0.82} metalness={0.05} />
      </mesh>

      {/* Instanced Anodized Cycle-Lane Safety Bollards (2 draw calls) */}
      <InstancedBollards />

      {/* Instanced Architectural Plaza Trees with Alpha-Tested Botanical Foliage (4 draw calls) */}
      <InstancedPlazaTrees />

      {/* Park Benches & Brushed Anodized Eco-Bin Flanking the Hub */}
      <ParkBench position={[-5.35, -1.21, 0.35]} rotationY={0.28} glow={nightGlow} />
      <ParkBench position={[5.35, -1.21, 0.35]} rotationY={-0.28} glow={nightGlow} />

      <group position={[4.25, -1.21, -0.55]}>
        <RoundedBox args={[0.38, 0.76, 0.38]} radius={0.04} smoothness={3} position={[0, 0.38, 0]} castShadow>
          <meshStandardMaterial
            color="#262e38"
            map={metalPbr.map}
            normalMap={metalPbr.normalMap}
            roughnessMap={metalPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
          />
        </RoundedBox>
        <mesh position={[0, 0.72, 0.192]}>
          <boxGeometry args={[0.24, 0.05, 0.01]} />
          <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={1.4} toneMapped={false} />
        </mesh>
      </group>

      {/* Architectural Streetlamps */}
      <StreetLamp position={[-5.9, -1.21, -1.8]} rotationY={0.2} nightGlow={nightGlow} />
      <StreetLamp position={[5.9, -1.21, -1.8]} rotationY={Math.PI - 0.2} nightGlow={nightGlow} />

      {/* Distant Minimalist Architectural City Massing (softly blended into horizon distance fog) */}
      {buildings.map((b, i) => (
        <group key={i} position={b.pos}>
          <RoundedBox args={b.size} radius={0.14} smoothness={2} receiveShadow>
            <meshStandardMaterial color={palette.buildingHex} roughness={0.78} metalness={0.14} />
          </RoundedBox>
          {[-1.5, -0.2, 1.1, 2.4].map((wy, wi) => (
            <mesh key={wi} position={[0, wy, b.size[2] / 2 + 0.02]}>
              <planeGeometry args={[b.size[0] * 0.76, 0.28]} />
              <meshStandardMaterial
                color={sunIntensity < 48 ? '#fde68a' : '#9ab0c5'}
                emissive="#fde68a"
                emissiveIntensity={windowEmissive}
                roughness={0.22}
                metalness={0.35}
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
});
