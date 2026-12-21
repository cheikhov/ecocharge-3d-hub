import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import {
  NORMAL_MED,
  NORMAL_STRONG,
  useAlgerianPlazaTilesPbr,
  useAlgerianZelligePbr,
  useAnodizedBrushedMetalPbr,
  useDarkAsphaltPlazaPbr,
} from '../../utils/pbrMaps';
import { BlenderModel } from './BlenderModel';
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
      zenithHex: '#08101c',
      midHex: '#101d30',
      horizonHex: '#1a2a3f',
      bottomHex: '#121c29',
      buildingHex: '#253345',
    };
  }

  // Smooth Algerian Mediterranean cycle: Deep Starry Night (0.0) -> Warm Golden Dusk (0.42) -> Vivid Azure Algerian Sun (0.75..1.0)
  if (sunRatio < 0.42) {
    const t = sunRatio / 0.42;
    return {
      zenithHex: lerpHex('#091324', '#2d578c', t),
      midHex: lerpHex('#12223a', '#7da0c4', t),
      horizonHex: lerpHex('#1d2e47', '#f0b887', t),
      bottomHex: lerpHex('#131e2c', '#d5a988', t),
      buildingHex: lerpHex('#263446', '#cbb298', t),
    };
  }

  const t = (sunRatio - 0.42) / 0.58;
  return {
    zenithHex: lerpHex('#2d578c', '#2b71c6', t),
    midHex: lerpHex('#7da0c4', '#79b8ee', t),
    horizonHex: lerpHex('#f0b887', '#f4e8d5', t),
    bottomHex: lerpHex('#d5a988', '#e1cfb8', t),
    buildingHex: lerpHex('#cbb298', '#ece2d4', t),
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
      float tMid = smoothstep(0.0, 0.36, h);
      float tTop = smoothstep(0.22, 0.85, h);
      col = mix(uHorizonColor, uMidColor, tMid);
      col = mix(col, uZenithColor, tTop);

      // Warm Mediterranean golden sun glow & atmospheric bloom halo
      float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
      col += vec3(1.0, 0.94, 0.80) * pow(sunDot, 10.0) * 0.24 * uSunStrength;
      col += vec3(1.0, 0.98, 0.90) * pow(sunDot, 140.0) * 0.72 * uSunStrength;
    } else {
      col = mix(uHorizonColor, uBottomColor, clamp(-h * 3.5, 0.0, 1.0));
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

function createCycleLaneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b5f48';
  ctx.fillRect(0, 0, w, h);

  // Fine anti-slip resin aggregate grain
  for (let i = 0; i < 5500; i++) {
    const x = (i * 71) % w;
    const y = (i * 43) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp white top/bottom edge lines & center dashes
  ctx.fillStyle = 'rgba(248, 250, 252, 0.90)';
  ctx.fillRect(0, 10, w, 8);
  ctx.fillRect(0, h - 18, w, 8);

  for (let dx = 40; dx < w; dx += 140) {
    ctx.fillRect(dx, h / 2 - 4, 65, 8);
  }

  // Minimalist white bicycle lane stencil
  const drawStencil = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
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
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

export const UrbanEnvironment: React.FC = React.memo(() => {
  const { sunIntensity, powerOutage } = useStationStore();
  const skyMatRef = useRef<THREE.ShaderMaterial>(null);

  // Interlocking Algerian Mediterranean limestone/sandstone courtyard tiles + Zellige border
  const plazaTilesPbr = useAlgerianPlazaTilesPbr(19, 16);
  const zelligeFrontPbr = useAlgerianZelligePbr(16, 1);
  const zelligeSidePbr = useAlgerianZelligePbr(1, 9);
  const outerAsphaltPbr = useDarkAsphaltPlazaPbr('/textures/asphalt_albedo.jpg', 12, 2);
  const metalPbr = useAnodizedBrushedMetalPbr(1, 1);
  const maxAnisotropy = useThree((s) => s.gl.capabilities.getMaxAnisotropy());
  const cycleTex = useMemo(() => createCycleLaneTexture(maxAnisotropy), [maxAnisotropy]);

  useEffect(() => {
    return () => {
      cycleTex.dispose();
    };
  }, [cycleTex]);

  const sunRatio = sunIntensity / 100;
  const palette = useMemo(() => computeSkyPalette(sunRatio, powerOutage), [sunRatio, powerOutage]);

  const skyUniforms = useMemo(
    () => ({
      uZenithColor: { value: new THREE.Color(palette.zenithHex) },
      uMidColor: { value: new THREE.Color(palette.midHex) },
      uHorizonColor: { value: new THREE.Color(palette.horizonHex) },
      uBottomColor: { value: new THREE.Color(palette.bottomHex) },
      uSunDir: { value: new THREE.Vector3(-2.5 + sunRatio * 10.5, 4.8 + sunRatio * 6.5, 8.2) },
      uSunStrength: { value: powerOutage ? 0.0 : sunRatio },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Update sky uniforms only when sun intensity or power outage actually changes (zero per-frame work)
  useEffect(() => {
    if (!skyMatRef.current) return;
    skyMatRef.current.uniforms.uZenithColor.value.set(palette.zenithHex);
    skyMatRef.current.uniforms.uMidColor.value.set(palette.midHex);
    skyMatRef.current.uniforms.uHorizonColor.value.set(palette.horizonHex);
    skyMatRef.current.uniforms.uBottomColor.value.set(palette.bottomHex);
    skyMatRef.current.uniforms.uSunDir.value.set(-2.5 + sunRatio * 10.5, 4.8 + sunRatio * 6.5, 8.2);
    skyMatRef.current.uniforms.uSunStrength.value = powerOutage ? 0.0 : sunRatio;
  }, [palette, sunRatio, powerOutage]);

  return (
    <group>
      {/* Sunlit Algerian Mediterranean Sky Dome */}
      <mesh scale={[-1, 1, 1]}>
        <sphereGeometry args={[68, 32, 24]} />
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

      {/* Sunlit Algerian Limestone / Travertine Interlocking Courtyard Paver Tiles */}
      <mesh position={[0, -1.21, -2.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[42, 36]} />
        <meshStandardMaterial
          map={plazaTilesPbr.map}
          normalMap={plazaTilesPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={plazaTilesPbr.roughnessMap}
          roughness={0.82}
          metalness={0.03}
        />
      </mesh>

      {/* Ornamental Glazed Algerian Zellige Mosaic Border Ribbon Framing the 9.2m ECOCHARGE Hub */}
      <group position={[0, -1.201, 0]}>
        <mesh position={[0, 0, 2.24]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[10.7, 0.34]} />
          <meshStandardMaterial
            map={zelligeFrontPbr.map}
            normalMap={zelligeFrontPbr.normalMap}
            normalScale={NORMAL_MED}
            roughness={0.26}
            metalness={0.06}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
        <mesh position={[0, 0, -2.24]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[10.7, 0.34]} />
          <meshStandardMaterial
            map={zelligeFrontPbr.map}
            normalMap={zelligeFrontPbr.normalMap}
            normalScale={NORMAL_MED}
            roughness={0.26}
            metalness={0.06}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
        <mesh position={[-5.18, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[0.34, 4.14]} />
          <meshStandardMaterial
            map={zelligeSidePbr.map}
            normalMap={zelligeSidePbr.normalMap}
            normalScale={NORMAL_MED}
            roughness={0.26}
            metalness={0.06}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
        <mesh position={[5.18, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[0.34, 4.14]} />
          <meshStandardMaterial
            map={zelligeSidePbr.map}
            normalMap={zelligeSidePbr.normalMap}
            normalScale={NORMAL_MED}
            roughness={0.26}
            metalness={0.06}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
      </group>

      {/* Warm Beveled Algerian Travertine Stone Curb Separating Plaza, Cycle Lane & Street */}
      <RoundedBox args={[36, 0.065, 0.22]} radius={0.015} smoothness={2} position={[0, -1.186, 4.02]} receiveShadow castShadow>
        <meshStandardMaterial color="#c9b89f" roughness={0.68} metalness={0.03} />
      </RoundedBox>

      {/* Dark Rolled Asphalt Residential Neighborhood Street */}
      <mesh position={[0, -1.20, 6.08]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[38, 3.9]} />
        <meshStandardMaterial
          map={outerAsphaltPbr.map}
          normalMap={outerAsphaltPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={outerAsphaltPbr.roughnessMap}
          roughness={0.86}
          metalness={0.05}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Dedicated Emerald Eco-Mobility Cycle Lane Running Along Front of Placette */}
      <mesh position={[0, -1.196, 3.28]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[28, 1.32]} />
        <meshStandardMaterial map={cycleTex} roughness={0.80} metalness={0.05} polygonOffset polygonOffsetFactor={-3} />
      </mesh>

      {/* Instanced Anodized Cycle-Lane Safety Bollards (2 draw calls) */}
      <InstancedBollards />

      {/* Brushed Anodized Smart Eco-Sorting Bin Flanking the Hub */}
      <group position={[5.72, -1.21, -0.55]}>
        <RoundedBox args={[0.38, 0.76, 0.38]} radius={0.04} smoothness={3} position={[0, 0.38, 0]} castShadow receiveShadow>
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
          <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={powerOutage ? 0.08 : 1.4} toneMapped={false} />
        </mesh>
      </group>

      {/* Blender-Modeled Closed-In Algerian Neighborhood (R+2/R+3 Arcades, Shutters, Balconies, Zellige Wall, Fountain, Lanterns) */}
      <BlenderModel
        url="/models/algerian_neighborhood.glb"
        position={[0, -1.21, 0]}
        powerOutage={powerOutage}
      />

      {/* Blender-Modeled Sculpted Mediterranean Bitter-Orange Courtyard Trees, Date Palms & Bougainvillea */}
      <BlenderModel
        url="/models/algerian_trees.glb"
        position={[0, -1.21, 0]}
      />
    </group>
  );
});
