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

      {/* Right Architectural Moss/Grass Planter Bed — Tucked Cleanly Behind Power Bank Corridor (z <= 0.36) so Right Steps Enter Onto Open Deck! */}
      <RoundedBox args={[0.92, 0.045, 1.82]} radius={0.014} smoothness={2} position={[4.04, 0.306, -0.55]} receiveShadow>
        <meshStandardMaterial
          map={grassPbr.map}
          normalMap={grassPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={grassPbr.roughnessMap}
          roughness={0.94}
        />
      </RoundedBox>
      <group position={[4.34, 0.32, 1.18]}>
        <mesh position={[0, 0.11, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.135, 0.11, 0.22, 14]} />
          <meshStandardMaterial color="#e5ebf1" roughness={0.42} metalness={0.05} />
        </mesh>
        <mesh position={[0, 0.205, 0]}>
          <cylinderGeometry args={[0.115, 0.115, 0.03, 14]} />
          <meshStandardMaterial color="#271c15" roughness={0.95} />
        </mesh>
      </group>
      <mesh position={[4.34, 0.34, 1.44]}>
        <cylinderGeometry args={[0.028, 0.035, 0.05, 8]} />
        <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={lightGlow} toneMapped={false} />
      </mesh>

      {/* Wide Low-Rise 3-Step Architectural Travertine Staircase — Center Kiosk Promenade (x = -1.62..+1.62, z = 1.70..2.84) */}
      <group position={[0, 0, 0]}>
        {/* Step 3 (Upper, top y = 0.205, span z = 1.70..2.08) */}
        <RoundedBox args={[3.22, 0.315, 0.40]} radius={0.012} smoothness={2} position={[0, 0.0475, 1.89]} castShadow receiveShadow>
          <meshStandardMaterial color="#d2cbc0" roughness={0.68} metalness={0.05} />
        </RoundedBox>
        <mesh position={[0, 0.207, 2.082]}>
          <boxGeometry args={[3.14, 0.012, 0.012]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.06 : 1.35} toneMapped={false} />
        </mesh>
        {/* Step 2 (Mid, top y = 0.100, span z = 2.08..2.46) */}
        <RoundedBox args={[3.28, 0.210, 0.40]} radius={0.012} smoothness={2} position={[0, -0.005, 2.27]} castShadow receiveShadow>
          <meshStandardMaterial color="#cbc4b8" roughness={0.70} metalness={0.05} />
        </RoundedBox>
        <mesh position={[0, 0.102, 2.462]}>
          <boxGeometry args={[3.20, 0.012, 0.012]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.06 : 1.35} toneMapped={false} />
        </mesh>
        {/* Step 1 (Lower, top y = -0.005, span z = 2.46..2.84) */}
        <RoundedBox args={[3.34, 0.105, 0.40]} radius={0.012} smoothness={2} position={[0, -0.0575, 2.65]} castShadow receiveShadow>
          <meshStandardMaterial color="#c3bcb0" roughness={0.72} metalness={0.05} />
        </RoundedBox>
        <mesh position={[0, -0.003, 2.842]}>
          <boxGeometry args={[3.26, 0.012, 0.012]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.06 : 1.35} toneMapped={false} />
        </mesh>
      </group>

      {/* Right Low-Rise 3-Step Architectural Travertine Staircase — Power Bank Locker Entrance (x = 3.84, width = 0.86, z = 1.70..2.84) */}
      <group position={[3.84, 0, 0]}>
        <RoundedBox args={[0.84, 0.315, 0.40]} radius={0.012} smoothness={2} position={[0, 0.0475, 1.89]} castShadow receiveShadow>
          <meshStandardMaterial color="#d2cbc0" roughness={0.68} metalness={0.05} />
        </RoundedBox>
        <mesh position={[0, 0.207, 2.082]}>
          <boxGeometry args={[0.78, 0.012, 0.012]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.06 : 1.35} toneMapped={false} />
        </mesh>
        <RoundedBox args={[0.88, 0.210, 0.40]} radius={0.012} smoothness={2} position={[0, -0.005, 2.27]} castShadow receiveShadow>
          <meshStandardMaterial color="#cbc4b8" roughness={0.70} metalness={0.05} />
        </RoundedBox>
        <mesh position={[0, 0.102, 2.462]}>
          <boxGeometry args={[0.82, 0.012, 0.012]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.06 : 1.35} toneMapped={false} />
        </mesh>
        <RoundedBox args={[0.92, 0.105, 0.40]} radius={0.012} smoothness={2} position={[0, -0.0575, 2.65]} castShadow receiveShadow>
          <meshStandardMaterial color="#c3bcb0" roughness={0.72} metalness={0.05} />
        </RoundedBox>
        <mesh position={[0, -0.003, 2.842]}>
          <boxGeometry args={[0.86, 0.012, 0.012]} />
          <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.06 : 1.35} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
});
