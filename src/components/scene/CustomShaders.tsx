import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

const HOLO_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const HOLO_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vViewDir;

  void main() {
    float fresnel = pow(1.0 - max(dot(normalize(vNormalW), normalize(vViewDir)), 0.0), 1.9);
    float scanline = 0.78 + 0.22 * sin(vUv.y * 88.0 - uTime * 5.2);
    float sweep = 1.0 - smoothstep(0.0, 0.14, abs(fract(vUv.y * 0.8 - uTime * 0.48) - 0.5));
    float alpha = clamp(0.42 + fresnel * 0.55, 0.35, 0.96) * scanline;
    vec3 col = uColor * uIntensity * (0.9 + sweep * 0.85 + fresnel * 0.6);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const HologramShield: React.FC<{
  color: string;
  intensity?: number;
  scale?: number;
}> = ({ color, intensity = 1.9, scale = 1 }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const shape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.16);
    s.lineTo(0.13, 0.11);
    s.lineTo(0.11, -0.06);
    s.quadraticCurveTo(0, -0.17, 0, -0.17);
    s.quadraticCurveTo(0, -0.17, -0.11, -0.06);
    s.lineTo(-0.13, 0.11);
    s.closePath();
    return s;
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity },
    }),
    []
  );

  useFrame((state) => {
    if (!matRef.current) return;
    matRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    matRef.current.uniforms.uColor.value.set(color);
    matRef.current.uniforms.uIntensity.value = intensity;
  });

  return (
    <group scale={scale}>
      <mesh>
        <shapeGeometry args={[shape]} />
        <shaderMaterial
          ref={matRef}
          vertexShader={HOLO_VERT}
          fragmentShader={HOLO_FRAG}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      {/* Crisp glowing padlock silhouette */}
      <mesh position={[0, -0.02, 0.012]}>
        <boxGeometry args={[0.078, 0.068, 0.012]} />
        <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={1.5} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.036, 0.012]}>
        <torusGeometry args={[0.025, 0.008, 8, 16, Math.PI]} />
        <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={1.5} toneMapped={false} />
      </mesh>
    </group>
  );
};

const CONDUIT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CONDUIT_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform vec3 uColor;
  uniform float uActive;
  varying vec2 vUv;

  void main() {
    float wave = fract(vUv.x * 3.5 - uTime * uSpeed);
    float pulse = smoothstep(0.0, 0.18, wave) * (1.0 - smoothstep(0.18, 0.58, wave));
    vec3 base = uColor * 0.22;
    vec3 glow = uColor * (2.7 * pulse * uActive);
    gl_FragColor = vec4(base + glow, 0.24 + 0.72 * pulse * uActive);
  }
`;

export const EnergyConduitTube: React.FC<{
  geometry: THREE.TubeGeometry;
  color: string;
  speed: number;
  active: boolean;
}> = ({ geometry, color, speed, active }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSpeed: { value: speed },
      uColor: { value: new THREE.Color(color) },
      uActive: { value: active ? 1 : 0 },
    }),
    []
  );

  useFrame((state) => {
    if (!matRef.current) return;
    matRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    matRef.current.uniforms.uSpeed.value = speed;
    matRef.current.uniforms.uColor.value.set(color);
    matRef.current.uniforms.uActive.value = active ? 1 : 0;
  });

  return (
    <mesh geometry={geometry}>
      <shaderMaterial
        ref={matRef}
        vertexShader={CONDUIT_VERT}
        fragmentShader={CONDUIT_FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
};

const NFC_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uBoost;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv - vec2(0.5);
    float d = length(p) * 2.0;
    float ring = smoothstep(0.03, 0.0, abs(fract(d * 2.2 - uTime * 1.1) - 0.5) * 0.22);
    float fade = (1.0 - smoothstep(0.25, 0.98, d)) * step(0.12, d);
    float alpha = ring * fade * (0.55 + uBoost * 0.45);
    gl_FragColor = vec4(uColor * (1.8 + uBoost * 1.6), alpha);
  }
`;

export const NfcRadarRing: React.FC<{
  position: [number, number, number];
  activeBoost?: boolean;
  powerOutage?: boolean;
}> = ({ position, activeBoost = false, powerOutage = false }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#38bdf8') },
      uBoost: { value: 0 },
    }),
    []
  );

  useFrame((state) => {
    if (!matRef.current) return;
    matRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    matRef.current.uniforms.uColor.value.set(activeBoost ? '#22c55e' : '#38bdf8');
    matRef.current.uniforms.uBoost.value = powerOutage ? 0 : activeBoost ? 1 : 0.2;
  });

  if (powerOutage) return null;

  return (
    <mesh position={position}>
      <planeGeometry args={[0.26, 0.26]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={CONDUIT_VERT}
        fragmentShader={NFC_FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
};
