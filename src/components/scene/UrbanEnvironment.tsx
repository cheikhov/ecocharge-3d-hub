import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import { buildPbrMapsFromSource } from '../../utils/pbrMaps';

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uBottomColor;
  varying vec3 vWorldPos;

  void main() {
    float h = normalize(vWorldPos).y;
    vec3 col = h > 0.0
      ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.58))
      : mix(uHorizonColor, uBottomColor, clamp(-h * 3.0, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

function createPlazaTilePbr() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3c444d';
  ctx.fillRect(0, 0, size, size);

  const cols = 4;
  const rows = 4;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const shade = 58 + ((r * 5 + c * 11) % 7) * 3;
      ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 9})`;
      ctx.fillRect(c * cellW + 3, r * cellH + 3, cellW - 6, cellH - 6);
    }
  }

  // Subtle architectural stone speckles
  for (let i = 0; i < 4500; i++) {
    const x = (i * 89) % size;
    const y = (i * 137 + (i % 13) * 7) % size;
    const v = 50 + (i % 34);
    ctx.fillStyle = `rgba(${v}, ${v + 3}, ${v + 6}, 0.25)`;
    ctx.fillRect(x, y, 2, 2);
  }

  return buildPbrMapsFromSource(canvas, {
    strength: 2.2,
    invertRoughness: true,
    repeatX: 12,
    repeatY: 12,
    roughnessMin: 0.65,
    roughnessMax: 0.92,
    maxSize: 512,
  });
}

function createCycleLaneTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e5b47';
  ctx.fillRect(0, 0, w, h);

  // Subtle surface grain
  for (let i = 0; i < 5000; i++) {
    const x = (i * 71) % w;
    const y = (i * 43) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp white top/bottom edge lines & center dashes
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.fillRect(0, 10, w, 8);
  ctx.fillRect(0, h - 18, w, 8);

  for (let dx = 40; dx < w; dx += 140) {
    ctx.fillRect(dx, h / 2 - 4, 65, 8);
  }

  // Minimalist white bicycle lane stencil
  const drawStencil = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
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

const UrbanTree: React.FC<{ position: [number, number, number]; scale?: number; phase?: number }> = ({
  position,
  scale = 1,
  phase = 0,
}) => {
  const canopyRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!canopyRef.current) return;
    canopyRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.8 + phase) * 0.025;
  });

  return (
    <group position={position} scale={scale}>
      {/* Beveled stone tree pit curb */}
      <RoundedBox args={[1.05, 0.14, 1.05]} radius={0.03} smoothness={3} position={[0, 0.07, 0]} receiveShadow>
        <meshStandardMaterial color="#64748b" roughness={0.75} />
      </RoundedBox>
      <mesh position={[0, 0.13, 0]}>
        <boxGeometry args={[0.88, 0.04, 0.88]} />
        <meshStandardMaterial color="#271c15" roughness={0.95} />
      </mesh>
      {/* Tapered organic trunk */}
      <mesh position={[0, 1.1, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.12, 2.0, 10]} />
        <meshStandardMaterial color="#5b4333" roughness={0.9} />
      </mesh>
      {/* Sculptural multi-sphere canopy */}
      <group ref={canopyRef} position={[0, 2.25, 0]}>
        <mesh position={[0, 0.1, 0]} castShadow>
          <dodecahedronGeometry args={[0.68, 1]} />
          <meshStandardMaterial color="#2f6f3b" roughness={0.85} />
        </mesh>
        <mesh position={[0.42, -0.08, 0.2]} castShadow>
          <dodecahedronGeometry args={[0.48, 1]} />
          <meshStandardMaterial color="#3d8649" roughness={0.85} />
        </mesh>
        <mesh position={[-0.4, -0.05, -0.18]} castShadow>
          <dodecahedronGeometry args={[0.5, 1]} />
          <meshStandardMaterial color="#4a9655" roughness={0.85} />
        </mesh>
        <mesh position={[0.05, 0.48, -0.1]} castShadow>
          <dodecahedronGeometry args={[0.44, 1]} />
          <meshStandardMaterial color="#58a35f" roughness={0.85} />
        </mesh>
      </group>
    </group>
  );
};

const ParkBench: React.FC<{ position: [number, number, number]; rotationY?: number; glow: number }> = ({
  position,
  rotationY = 0,
  glow,
}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    {/* Concrete base legs */}
    <RoundedBox args={[0.14, 0.36, 0.48]} radius={0.02} smoothness={2} position={[-0.65, 0.18, 0]} castShadow>
      <meshStandardMaterial color="#475569" roughness={0.65} />
    </RoundedBox>
    <RoundedBox args={[0.14, 0.36, 0.48]} radius={0.02} smoothness={2} position={[0.65, 0.18, 0]} castShadow>
      <meshStandardMaterial color="#475569" roughness={0.65} />
    </RoundedBox>
    {/* Warm slatted oak seat & backrest */}
    {[-0.14, 0, 0.14].map((zOff, i) => (
      <RoundedBox key={i} args={[1.65, 0.045, 0.11]} radius={0.012} smoothness={2} position={[0, 0.38, zOff]} castShadow>
        <meshStandardMaterial color="#b98352" roughness={0.68} />
      </RoundedBox>
    ))}
    <RoundedBox args={[1.65, 0.24, 0.045]} radius={0.014} smoothness={2} position={[0, 0.58, -0.2]} rotation={[-0.18, 0, 0]} castShadow>
      <meshStandardMaterial color="#b98352" roughness={0.68} />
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
      <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.32} />
    </mesh>
    {/* Horizontal luminaire arm */}
    <RoundedBox args={[0.75, 0.06, 0.12]} radius={0.015} smoothness={2} position={[0.32, 3.78, 0]} castShadow>
      <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.32} />
    </RoundedBox>
    {/* Warm LED lamp lens */}
    <mesh position={[0.56, 3.74, 0]}>
      <boxGeometry args={[0.24, 0.02, 0.09]} />
      <meshStandardMaterial color="#fffbeb" emissive="#fbbf24" emissiveIntensity={nightGlow} toneMapped={false} />
    </mesh>
    {nightGlow > 0.6 && (
      <pointLight position={[0.56, 3.55, 0]} color="#fde68a" intensity={nightGlow * 1.1} distance={8} decay={2} />
    )}
  </group>
);

export const UrbanEnvironment: React.FC = () => {
  const { sunIntensity, powerOutage } = useStationStore();
  const skyMatRef = useRef<THREE.ShaderMaterial>(null);

  const plazaPbr = useMemo(() => createPlazaTilePbr(), []);
  const cycleTex = useMemo(() => createCycleLaneTexture(), []);

  const sunRatio = sunIntensity / 100;
  const nightGlow = powerOutage ? 0.15 : THREE.MathUtils.clamp((85 - sunIntensity) / 50, 0.25, 2.2);
  const windowEmissive = sunIntensity < 55 ? 0.95 : 0.12;

  const skyUniforms = useMemo(
    () => ({
      uTopColor: { value: new THREE.Color('#2d5a88') },
      uHorizonColor: { value: new THREE.Color('#9cb8d1') },
      uBottomColor: { value: new THREE.Color('#0e141a') },
    }),
    []
  );

  useFrame(() => {
    if (!skyMatRef.current) return;
    if (sunRatio < 0.22) {
      skyMatRef.current.uniforms.uTopColor.value.set('#070d16');
      skyMatRef.current.uniforms.uHorizonColor.value.set('#132133');
    } else if (sunRatio < 0.55) {
      skyMatRef.current.uniforms.uTopColor.value.set('#1e3a5f');
      skyMatRef.current.uniforms.uHorizonColor.value.set('#6b5344');
    } else {
      skyMatRef.current.uniforms.uTopColor.value.set('#2c5c8f');
      skyMatRef.current.uniforms.uHorizonColor.value.set('#8db0cc');
    }
  });

  const buildings = useMemo(
    () => [
      { pos: [-11.5, 2.2, -13.5] as [number, number, number], size: [4.2, 6.8, 3.4] as [number, number, number], col: '#26323f' },
      { pos: [-5.8, 3.1, -15.5] as [number, number, number], size: [4.6, 8.6, 3.8] as [number, number, number], col: '#1f2937' },
      { pos: [0.4, 2.0, -16.2] as [number, number, number], size: [5.4, 6.4, 3.5] as [number, number, number], col: '#2a3644' },
      { pos: [6.8, 3.4, -14.8] as [number, number, number], size: [4.4, 9.2, 3.6] as [number, number, number], col: '#1e293b' },
      { pos: [12.4, 2.4, -13.0] as [number, number, number], size: [4.0, 7.2, 3.4] as [number, number, number], col: '#293543' },
    ],
    []
  );

  return (
    <group>
      {/* Atmospheric Gradient Sky Dome */}
      <mesh scale={[-1, 1, 1]}>
        <sphereGeometry args={[42, 32, 24]} />
        <shaderMaterial
          ref={skyMatRef}
          vertexShader={SKY_VERT}
          fragmentShader={SKY_FRAG}
          uniforms={skyUniforms}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      {/* Expansive Architectural Urban Plaza Stone Ground (y = -1.21) */}
      <mesh position={[0, -1.21, -1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[36, 30]} />
        <meshStandardMaterial
          map={plazaPbr.map}
          normalMap={plazaPbr.normalMap}
          normalScale={new THREE.Vector2(0.45, 0.45)}
          roughnessMap={plazaPbr.roughnessMap}
          roughness={0.85}
          metalness={0.05}
        />
      </mesh>

      {/* Dedicated Emerald Urban Cycle Lane Running Past Front of Hub */}
      <mesh position={[0, -1.204, 2.85]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[28, 1.32]} />
        <meshStandardMaterial map={cycleTex} roughness={0.82} metalness={0.05} />
      </mesh>

      {/* Cycle Lane Safety Bollards */}
      {[-5.2, -3.7, 3.7, 5.2].map((bx, i) => (
        <group key={i} position={[bx, -1.21, 2.08]}>
          <mesh position={[0, 0.34, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.05, 0.68, 12]} />
            <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.56, 0]}>
            <cylinderGeometry args={[0.047, 0.047, 0.07, 12]} />
            <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={1.4} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Park Benches & Eco-Bin Flanking the Hub */}
      <ParkBench position={[-5.35, -1.21, 0.35]} rotationY={0.28} glow={nightGlow} />
      <ParkBench position={[5.35, -1.21, 0.35]} rotationY={-0.28} glow={nightGlow} />

      {/* Stainless Steel Recycling Bin */}
      <group position={[4.25, -1.21, -0.55]}>
        <RoundedBox args={[0.38, 0.76, 0.38]} radius={0.04} smoothness={3} position={[0, 0.38, 0]} castShadow>
          <meshStandardMaterial color="#64748b" metalness={0.78} roughness={0.3} />
        </RoundedBox>
        <mesh position={[0, 0.72, 0.192]}>
          <boxGeometry args={[0.24, 0.08, 0.01]} />
          <meshStandardMaterial color="#10b981" roughness={0.4} />
        </mesh>
      </group>

      {/* Architectural Streetlamps */}
      <StreetLamp position={[-5.9, -1.21, -1.8]} rotationY={0.2} nightGlow={nightGlow} />
      <StreetLamp position={[5.9, -1.21, -1.8]} rotationY={Math.PI - 0.2} nightGlow={nightGlow} />

      {/* Sculptural Urban Trees Around the Plaza */}
      <UrbanTree position={[-5.4, -1.21, -3.8]} scale={1.05} phase={0.2} />
      <UrbanTree position={[-2.4, -1.21, -4.4]} scale={1.18} phase={1.4} />
      <UrbanTree position={[2.4, -1.21, -4.4]} scale={1.12} phase={2.5} />
      <UrbanTree position={[5.4, -1.21, -3.8]} scale={1.0} phase={3.8} />
      <UrbanTree position={[-7.2, -1.21, 1.4]} scale={0.95} phase={4.6} />
      <UrbanTree position={[7.2, -1.21, 1.4]} scale={1.08} phase={5.2} />

      {/* Distant Minimalist Eco-City Backdrop */}
      {buildings.map((b, i) => (
        <group key={i} position={b.pos}>
          <RoundedBox args={b.size} radius={0.12} smoothness={2} receiveShadow>
            <meshStandardMaterial color={b.col} roughness={0.75} metalness={0.25} />
          </RoundedBox>
          {/* Subtle architectural window bands */}
          {[-1.5, -0.2, 1.1, 2.4].map((wy, wi) => (
            <mesh key={wi} position={[0, wy, b.size[2] / 2 + 0.02]}>
              <planeGeometry args={[b.size[0] * 0.78, 0.28]} />
              <meshStandardMaterial
                color="#cbd5e1"
                emissive="#fde68a"
                emissiveIntensity={windowEmissive}
                roughness={0.2}
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
};
