import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Line, RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import { NORMAL_MED, NORMAL_SOFT, useCachedImagePbrSet } from '../../utils/pbrMaps';
import { createCanopyHeaderTextures } from '../../utils/textures';

export const SolarCanopy: React.FC = React.memo(() => {
  const { lang, sunIntensity, powerOutage, explodeAmount, viewMode } = useStationStore();
  const roofGroupRef = useRef<THREE.Group>(null);
  const currentLift = useRef(0);

  const solarPbr = useCachedImagePbrSet('/textures/solar_panel_albedo.jpg', {
    strength: 2.2,
    invertRoughness: true,
    roughnessMin: 0.08,
    roughnessMax: 0.3,
    normalSize: 256,
    fallbackColor: '#0c234d',
  });
  const metalPbr = useCachedImagePbrSet('/textures/brushed_metal_albedo.jpg', {
    strength: 1.5,
    invertRoughness: true,
    repeatX: 2,
    repeatY: 1,
    roughnessMin: 0.22,
    roughnessMax: 0.48,
    fallbackColor: '#475569',
  });
  const headerTex = useMemo(() => createCanopyHeaderTextures(lang), [lang]);

  const isXray = viewMode === 'xray';

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    currentLift.current = THREE.MathUtils.damp(currentLift.current, explodeAmount * 0.72, 6, dt);
    if (roofGroupRef.current) {
      roofGroupRef.current.position.y = currentLift.current;
    }
  });

  const downlightStrength = powerOutage ? 0 : THREE.MathUtils.clamp((105 - sunIntensity) / 60, 0.35, 1.6);
  const neonStrength = powerOutage ? 0.06 : 2.3;

  const panelPositions = [-2.28, -0.76, 0.76, 2.28];
  const downlightX = [-2.05, -0.95, 0.95, 2.05];

  return (
    <group>
      {/* Left Structural Steel Column + Diagonal Brace */}
      <group position={[-2.96, 0.29, -0.34]}>
        <RoundedBox args={[0.14, 2.96, 0.16]} radius={0.018} smoothness={2} position={[0, 1.48, 0]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#2b3542"
            map={metalPbr.map}
            normalMap={metalPbr.normalMap}
            normalScale={NORMAL_SOFT}
            roughnessMap={metalPbr.roughnessMap}
            roughness={0.42}
            metalness={0.8}
          />
        </RoundedBox>
        <RoundedBox
          args={[0.09, 0.85, 0.1]}
          radius={0.014}
          smoothness={3}
          position={[-0.14, 2.58, 0.22]}
          rotation={[0.42, 0, -0.34]}
          castShadow
        >
          <meshStandardMaterial color="#27313d" roughness={0.38} metalness={0.78} />
        </RoundedBox>
        <mesh position={[0.075, 1.48, 0.06]}>
          <boxGeometry args={[0.015, 2.84, 0.025]} />
          <meshStandardMaterial color="#22c55e" emissive="#10b981" emissiveIntensity={neonStrength} toneMapped={false} />
        </mesh>
      </group>

      {/* Right Structural Steel Column + Diagonal Brace */}
      <group position={[2.96, 0.29, -0.34]}>
        <RoundedBox args={[0.14, 2.96, 0.16]} radius={0.018} smoothness={2} position={[0, 1.48, 0]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#2b3542"
            map={metalPbr.map}
            normalMap={metalPbr.normalMap}
            normalScale={NORMAL_SOFT}
            roughnessMap={metalPbr.roughnessMap}
            roughness={0.42}
            metalness={0.8}
          />
        </RoundedBox>
        <RoundedBox
          args={[0.09, 0.85, 0.1]}
          radius={0.014}
          smoothness={3}
          position={[0.14, 2.58, 0.22]}
          rotation={[0.42, 0, 0.34]}
          castShadow
        >
          <meshStandardMaterial color="#27313d" roughness={0.38} metalness={0.78} />
        </RoundedBox>
        <mesh position={[-0.075, 1.48, 0.06]}>
          <boxGeometry args={[0.015, 2.84, 0.025]} />
          <meshStandardMaterial color="#22c55e" emissive="#10b981" emissiveIntensity={neonStrength} toneMapped={false} />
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

      {/* Canopy Roof & Solar Panel Assembly */}
      <group ref={roofGroupRef}>
        <RoundedBox args={[6.48, 0.16, 1.98]} radius={0.024} smoothness={2} position={[0, 3.24, -0.05]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#222a34"
            map={metalPbr.map}
            normalMap={metalPbr.normalMap}
            normalScale={NORMAL_SOFT}
            roughnessMap={metalPbr.roughnessMap}
            roughness={0.44}
            metalness={0.75}
            transparent={isXray}
            opacity={isXray ? 0.35 : 1}
          />
        </RoundedBox>

        {/* Front Header Fascia Box */}
        <RoundedBox args={[6.48, 0.36, 0.12]} radius={0.02} smoothness={3} position={[0, 3.36, 0.89]} castShadow>
          <meshStandardMaterial color="#11161c" roughness={0.35} metalness={0.68} />
        </RoundedBox>

        {/* Front Glowing ECOCHARGE Fascia Graphic */}
        <mesh position={[0, 3.36, 0.954]}>
          <planeGeometry args={[6.4, 0.33]} />
          <meshStandardMaterial
            map={headerTex.map}
            emissiveMap={headerTex.emissiveMap}
            emissive="#ffffff"
            emissiveIntensity={powerOutage ? 0.08 : 1.45}
            roughness={0.25}
          />
        </mesh>

        {/* Emerald Perimeter Neon LED Strip */}
        <mesh position={[0, 3.155, 0.93]}>
          <boxGeometry args={[6.46, 0.022, 0.022]} />
          <meshStandardMaterial color="#4ade80" emissive="#22c55e" emissiveIntensity={neonStrength} toneMapped={false} />
        </mesh>
        <mesh position={[-3.235, 3.155, -0.04]}>
          <boxGeometry args={[0.022, 0.022, 1.96]} />
          <meshStandardMaterial color="#4ade80" emissive="#22c55e" emissiveIntensity={neonStrength} toneMapped={false} />
        </mesh>
        <mesh position={[3.235, 3.155, -0.04]}>
          <boxGeometry args={[0.022, 0.022, 1.96]} />
          <meshStandardMaterial color="#4ade80" emissive="#22c55e" emissiveIntensity={neonStrength} toneMapped={false} />
        </mesh>

        {/* 4 Recessed Warm-White Circular LED Ceiling Downlights (emissive lenses + 1 pooled light) */}
        {downlightX.map((x, idx) => (
          <group key={idx} position={[x, 3.155, 0.25]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.11, 0.11, 0.02, 14]} />
              <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
            </mesh>
            <mesh position={[0, -0.008, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.085, 0.085, 0.012, 14]} />
              <meshStandardMaterial
                color="#fffbeb"
                emissive="#fbbf24"
                emissiveIntensity={powerOutage ? 0.02 : 2.1 * downlightStrength}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
        {!powerOutage && (
          <pointLight
            position={[0, 2.75, 0.25]}
            color="#fde68a"
            intensity={2.4 * downlightStrength}
            distance={7.5}
            decay={2}
          />
        )}

        {/* Sloped 4-Panel Photovoltaic Array on Top */}
        <group position={[0, 3.57, -0.1]} rotation={[0.25, 0, 0]}>
          <RoundedBox args={[6.28, 0.05, 1.78]} radius={0.012} smoothness={2} position={[0, -0.03, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#1e293b" metalness={0.82} roughness={0.32} />
          </RoundedBox>

          {panelPositions.map((px, idx) => (
            <group key={idx} position={[px, 0.015, 0]}>
              <RoundedBox args={[1.46, 0.045, 1.66]} radius={0.01} smoothness={2} castShadow receiveShadow>
                <meshStandardMaterial
                  color="#cbd5e1"
                  map={metalPbr.map}
                  normalMap={metalPbr.normalMap}
                  normalScale={NORMAL_SOFT}
                  metalness={0.88}
                  roughness={0.28}
                />
              </RoundedBox>
              <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[1.38, 1.58]} />
                <meshPhysicalMaterial
                  map={solarPbr.map}
                  normalMap={solarPbr.normalMap}
                  normalScale={NORMAL_MED}
                  roughnessMap={solarPbr.roughnessMap}
                  roughness={0.18}
                  metalness={0.28}
                  clearcoat={1}
                  clearcoatRoughness={0.06}
                  reflectivity={0.92}
                />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
});
