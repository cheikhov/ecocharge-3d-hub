import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Line, RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import {
  NORMAL_SUBTLE,
  useAnodizedBrushedMetalPbr,
  useMonocrystallineSolarPbr,
} from '../../utils/pbrMaps';
import { createCanopyHeaderTextures } from '../../utils/textures';

export const SolarCanopy: React.FC = React.memo(() => {
  const { lang, sunIntensity, powerOutage, explodeAmount, viewMode } = useStationStore();
  const roofGroupRef = useRef<THREE.Group>(null);
  const currentLift = useRef(0);

  const solarPbr = useMonocrystallineSolarPbr();
  const anodizedPbr = useAnodizedBrushedMetalPbr(2, 1);
  const headerTex = useMemo(() => createCanopyHeaderTextures(lang), [lang]);

  const isXray = viewMode === 'xray';

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    currentLift.current = THREE.MathUtils.damp(currentLift.current, explodeAmount * 0.72, 6, dt);
    if (roofGroupRef.current) {
      roofGroupRef.current.position.y = currentLift.current;
    }
  });

  const downlightStrength = powerOutage ? 0 : THREE.MathUtils.clamp((95 - sunIntensity) / 60, 0.22, 1.5);
  const neonStrength = powerOutage ? 0.06 : 1.85;

  const panelPositions = [-2.28, -0.76, 0.76, 2.28];
  const downlightX = [-2.05, -0.95, 0.95, 2.05];

  return (
    <group>
      {/* Left Black Anodized Structural Steel Column + Baseplate + Diagonal Brace */}
      <group position={[-2.96, 0.29, -0.34]}>
        <RoundedBox args={[0.26, 0.032, 0.28]} radius={0.008} smoothness={2} position={[0, 0.016, 0]} receiveShadow>
          <meshStandardMaterial
            color="#1c222b"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
            envMapIntensity={1.25}
          />
        </RoundedBox>
        <RoundedBox args={[0.145, 2.96, 0.165]} radius={0.022} smoothness={3} position={[0, 1.48, 0]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#1e242d"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
            envMapIntensity={1.25}
          />
        </RoundedBox>
        <RoundedBox
          args={[0.092, 0.86, 0.104]}
          radius={0.016}
          smoothness={3}
          position={[-0.14, 2.58, 0.22]}
          rotation={[0.42, 0, -0.34]}
          castShadow
        >
          <meshStandardMaterial
            color="#1c222b"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
            envMapIntensity={1.25}
          />
        </RoundedBox>
        <mesh position={[0.076, 1.48, 0.062]}>
          <boxGeometry args={[0.015, 2.84, 0.024]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={neonStrength} toneMapped={false} />
        </mesh>
      </group>

      {/* Right Black Anodized Structural Steel Column + Baseplate + Diagonal Brace */}
      <group position={[2.96, 0.29, -0.34]}>
        <RoundedBox args={[0.26, 0.032, 0.28]} radius={0.008} smoothness={2} position={[0, 0.016, 0]} receiveShadow>
          <meshStandardMaterial
            color="#1c222b"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
            envMapIntensity={1.25}
          />
        </RoundedBox>
        <RoundedBox args={[0.145, 2.96, 0.165]} radius={0.022} smoothness={3} position={[0, 1.48, 0]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#1e242d"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
            envMapIntensity={1.25}
          />
        </RoundedBox>
        <RoundedBox
          args={[0.092, 0.86, 0.104]}
          radius={0.016}
          smoothness={3}
          position={[0.14, 2.58, 0.22]}
          rotation={[0.42, 0, 0.34]}
          castShadow
        >
          <meshStandardMaterial
            color="#1c222b"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
            envMapIntensity={1.25}
          />
        </RoundedBox>
        <mesh position={[-0.076, 1.48, 0.062]}>
          <boxGeometry args={[0.015, 2.84, 0.024]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={neonStrength} toneMapped={false} />
        </mesh>
      </group>

      {/* Dashed Exploded Alignment Guides */}
      {explodeAmount > 0.1 && (
        <>
          <Line
            points={[
              [-2.96, 3.22, -0.34],
              [-2.96, 3.22 + explodeAmount * 0.72, -0.34],
            ]}
            color="#34d399"
            lineWidth={1.2}
            dashed
            dashSize={0.08}
            gapSize={0.06}
          />
          <Line
            points={[
              [2.96, 3.22, -0.34],
              [2.96, 3.22 + explodeAmount * 0.72, -0.34],
            ]}
            color="#34d399"
            lineWidth={1.2}
            dashed
            dashSize={0.08}
            gapSize={0.06}
          />
        </>
      )}

      {/* Canopy Roof & Monocrystalline Solar Panel Assembly */}
      <group ref={roofGroupRef}>
        <RoundedBox args={[6.48, 0.16, 1.98]} radius={0.028} smoothness={3} position={[0, 3.24, -0.05]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#1d232c"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
            envMapIntensity={1.25}
            transparent={isXray}
            opacity={isXray ? 0.35 : 1}
          />
        </RoundedBox>

        {/* Front Anodized Header Fascia Box */}
        <RoundedBox args={[6.48, 0.36, 0.12]} radius={0.024} smoothness={3} position={[0, 3.36, 0.89]} castShadow>
          <meshStandardMaterial
            color="#181d25"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
            envMapIntensity={1.25}
          />
        </RoundedBox>

        {/* Front ECOCHARGE Fascia Graphic */}
        <mesh position={[0, 3.36, 0.954]}>
          <planeGeometry args={[6.4, 0.33]} />
          <meshStandardMaterial
            map={headerTex.map}
            emissiveMap={headerTex.emissiveMap}
            emissive="#ffffff"
            emissiveIntensity={powerOutage ? 0.08 : 1.05}
            roughness={0.26}
          />
        </mesh>

        {/* Emerald Perimeter Neon LED Strips (emissiveIntensity > 1.2 for selective Bloom) */}
        <mesh position={[0, 3.155, 0.93]}>
          <boxGeometry args={[6.46, 0.022, 0.022]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={neonStrength} toneMapped={false} />
        </mesh>
        <mesh position={[-3.235, 3.155, -0.04]}>
          <boxGeometry args={[0.022, 0.022, 1.96]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={neonStrength} toneMapped={false} />
        </mesh>
        <mesh position={[3.235, 3.155, -0.04]}>
          <boxGeometry args={[0.022, 0.022, 1.96]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={neonStrength} toneMapped={false} />
        </mesh>

        {/* 4 Recessed Warm-White Circular LED Ceiling Downlights */}
        {downlightX.map((x, idx) => (
          <group key={idx} position={[x, 3.155, 0.25]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.11, 0.11, 0.02, 14]} />
              <meshStandardMaterial color="#202630" metalness={0.85} roughness={0.28} />
            </mesh>
            <mesh position={[0, -0.008, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.085, 0.085, 0.012, 14]} />
              <meshStandardMaterial
                color="#fffbeb"
                emissive="#fbbf24"
                emissiveIntensity={powerOutage ? 0.02 : 1.45 * downlightStrength}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
        {!powerOutage && sunIntensity < 72 && (
          <pointLight
            position={[0, 2.75, 0.25]}
            color="#fde68a"
            intensity={2.0 * downlightStrength}
            distance={7.5}
            decay={2}
          />
        )}

        {/* Sloped 4-Panel Monocrystalline Photovoltaic Array (clearcoat 1.0, metalness 0.9, roughness 0.15) */}
        <group position={[0, 3.57, -0.1]} rotation={[0.25, 0, 0]}>
          <RoundedBox args={[6.28, 0.05, 1.78]} radius={0.014} smoothness={3} position={[0, -0.03, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              color="#1b2129"
              map={anodizedPbr.map}
              normalMap={anodizedPbr.normalMap}
              normalScale={NORMAL_SUBTLE}
              roughnessMap={anodizedPbr.roughnessMap}
              metalness={0.85}
              roughness={0.28}
              envMapIntensity={1.2}
            />
          </RoundedBox>

          {panelPositions.map((px, idx) => (
            <group key={idx} position={[px, 0.015, 0]}>
              <RoundedBox args={[1.46, 0.045, 1.66]} radius={0.012} smoothness={3} castShadow receiveShadow>
                <meshStandardMaterial
                  color="#242c37"
                  map={anodizedPbr.map}
                  normalMap={anodizedPbr.normalMap}
                  normalScale={NORMAL_SUBTLE}
                  roughnessMap={anodizedPbr.roughnessMap}
                  metalness={0.85}
                  roughness={0.28}
                  envMapIntensity={1.25}
                />
              </RoundedBox>
              <mesh position={[0, 0.024, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[1.38, 1.58]} />
                <meshPhysicalMaterial
                  map={solarPbr.map}
                  normalMap={solarPbr.normalMap}
                  normalScale={NORMAL_SUBTLE}
                  roughnessMap={solarPbr.roughnessMap}
                  metalness={0.9}
                  roughness={0.15}
                  clearcoat={1.0}
                  clearcoatRoughness={0.05}
                  envMapIntensity={1.35}
                />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
});
