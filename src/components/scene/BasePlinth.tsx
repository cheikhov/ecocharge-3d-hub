import React, { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import { useStationStore } from '../../store/useStationStore';
import {
  NORMAL_STRONG,
  useAsphaltRoadImagePbr,
  useCachedImagePbrSet,
} from '../../utils/pbrMaps';
import { createPlinthFrontTexture } from '../../utils/textures';

export const BasePlinth: React.FC = React.memo(() => {
  const { lang, sunIntensity, powerOutage } = useStationStore();

  const asphaltPbr = useAsphaltRoadImagePbr('/textures/asphalt_albedo.jpg');
  const grassPbr = useCachedImagePbrSet('/textures/moss_grass_albedo.jpg', {
    strength: 2.8,
    invertRoughness: true,
    repeatX: 2,
    repeatY: 2,
    roughnessMin: 0.78,
    roughnessMax: 0.98,
    fallbackColor: '#365e24',
  });
  const frontTex = useMemo(() => createPlinthFrontTexture(lang), [lang]);

  const lightGlow = !powerOutage && sunIntensity < 75 ? 1.9 : !powerOutage ? 1.15 : 0.05;

  return (
    <group position={[0, 0, 0]}>
      {/* Structural concrete plinth rendered by unified Draco /models/station.glb */}
      {/* Front Architectural ECOCHARGE Fascia Plate (9.20m spacious plinth, zero Z-fighting) */}
      <mesh position={[0, 0.135, 1.738]}>
        <planeGeometry args={[8.65, 0.255]} />
        <meshStandardMaterial map={frontTex} roughness={0.42} metalness={0.04} polygonOffset polygonOffsetFactor={-2} />
      </mesh>

      {/* Realistic Dark Rolled Asphalt Mobility Bay Roadbed (cleanly proud of plinth slab, zero Z-fighting) */}
      <mesh position={[0, 0.304, 0.04]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[7.22, 3.04]} />
        <meshStandardMaterial
          map={asphaltPbr.map}
          normalMap={asphaltPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={asphaltPbr.roughnessMap}
          roughness={0.88}
          metalness={0.06}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Left Architectural Moss/Grass Planter Bed */}
      <RoundedBox args={[0.92, 0.045, 3.00]} radius={0.014} smoothness={2} position={[-4.04, 0.306, 0.06]} receiveShadow>
        <meshStandardMaterial
          map={grassPbr.map}
          normalMap={grassPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={grassPbr.roughnessMap}
          roughness={0.94}
        />
      </RoundedBox>
      <mesh position={[-3.84, 0.34, 1.34]}>
        <cylinderGeometry args={[0.028, 0.035, 0.05, 8]} />
        <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={lightGlow} toneMapped={false} />
      </mesh>

      {/* Right Architectural Moss/Grass Planter Bed + Minimalist Architectural Planter Vessel */}
      <RoundedBox args={[0.92, 0.045, 3.00]} radius={0.014} smoothness={2} position={[4.04, 0.306, 0.06]} receiveShadow>
        <meshStandardMaterial
          map={grassPbr.map}
          normalMap={grassPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={grassPbr.roughnessMap}
          roughness={0.94}
        />
      </RoundedBox>
      <group position={[4.12, 0.32, 1.14]}>
        <mesh position={[0, 0.11, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.145, 0.115, 0.22, 14]} />
          <meshStandardMaterial color="#e5ebf1" roughness={0.42} metalness={0.05} />
        </mesh>
        <mesh position={[0, 0.205, 0]}>
          <cylinderGeometry args={[0.125, 0.125, 0.03, 14]} />
          <meshStandardMaterial color="#271c15" roughness={0.95} />
        </mesh>
      </group>
      <mesh position={[3.86, 0.34, 1.32]}>
        <cylinderGeometry args={[0.028, 0.035, 0.05, 8]} />
        <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={lightGlow} toneMapped={false} />
      </mesh>

      {/* Wide Architectural Pedestrian Access Steps — Center Kiosk Promenade (z = 1.70 -> 2.38, zero floating!) */}
      <group position={[0, 0, 0]}>
        {/* Upper step (top y = 0.17, span z = 1.70..2.04) */}
        <RoundedBox args={[2.76, 0.28, 0.36]} radius={0.012} smoothness={2} position={[0, 0.03, 1.88]} castShadow receiveShadow>
          <meshStandardMaterial color="#cfc8bc" roughness={0.68} metalness={0.06} />
        </RoundedBox>
        <mesh position={[0, 0.172, 2.045]}>
          <boxGeometry args={[2.68, 0.014, 0.014]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.06 : 1.35} toneMapped={false} />
        </mesh>
        {/* Lower step (top y = 0.03, span z = 2.04..2.38) */}
        <RoundedBox args={[2.84, 0.14, 0.36]} radius={0.012} smoothness={2} position={[0, -0.04, 2.22]} castShadow receiveShadow>
          <meshStandardMaterial color="#c6bfb2" roughness={0.72} metalness={0.05} />
        </RoundedBox>
        <mesh position={[0, 0.032, 2.385]}>
          <boxGeometry args={[2.76, 0.014, 0.014]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.06 : 1.35} toneMapped={false} />
        </mesh>
      </group>

      {/* Right Pedestrian Access Steps — Power Bank Locker Entrance (x = 3.76, z = 1.70 -> 2.38) */}
      <group position={[3.76, 0, 0]}>
        <RoundedBox args={[1.18, 0.28, 0.36]} radius={0.012} smoothness={2} position={[0, 0.03, 1.88]} castShadow receiveShadow>
          <meshStandardMaterial color="#cfc8bc" roughness={0.68} metalness={0.06} />
        </RoundedBox>
        <mesh position={[0, 0.172, 2.045]}>
          <boxGeometry args={[1.10, 0.014, 0.014]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.06 : 1.35} toneMapped={false} />
        </mesh>
        <RoundedBox args={[1.24, 0.14, 0.36]} radius={0.012} smoothness={2} position={[0, -0.04, 2.22]} castShadow receiveShadow>
          <meshStandardMaterial color="#c6bfb2" roughness={0.72} metalness={0.05} />
        </RoundedBox>
        <mesh position={[0, 0.032, 2.385]}>
          <boxGeometry args={[1.16, 0.014, 0.014]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.06 : 1.35} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
});
