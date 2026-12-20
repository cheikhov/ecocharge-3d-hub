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
  // Warm natural matte Algerian travertine / limestone stone for stairs (zero metallic sheen!)
  const stoneStepPbr = useCachedImagePbrSet('/textures/travertine.jpg', {
    strength: 1.2,
    repeatX: 3,
    repeatY: 1,
    roughnessMin: 0.88,
    roughnessMax: 0.99,
    fallbackColor: '#d9cbb5',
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

      {/* Wide Low-Rise 3-Step Natural Matte Algerian Limestone/Sandstone Staircase — Center Kiosk Promenade (zero metal!) */}
      <group position={[0, 0, 0]}>
        {/* Step 3 (Upper, top y = 0.205, span z = 1.70..2.08) */}
        <RoundedBox args={[3.22, 0.315, 0.40]} radius={0.016} smoothness={2} position={[0, 0.0475, 1.89]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#e2d5c0"
            map={stoneStepPbr.map}
            normalMap={stoneStepPbr.normalMap}
            normalScale={NORMAL_STRONG}
            roughnessMap={stoneStepPbr.roughnessMap}
            roughness={0.95}
            metalness={0.0}
            envMapIntensity={0.28}
          />
        </RoundedBox>
        {/* Subtle carved stone shadow groove under tread edge (matte stone, zero metal!) */}
        <mesh position={[0, 0.165, 2.088]} receiveShadow>
          <boxGeometry args={[3.18, 0.016, 0.008]} />
          <meshStandardMaterial color="#b2a38d" roughness={0.96} metalness={0.0} envMapIntensity={0.2} />
        </mesh>
        {/* Step 2 (Mid, top y = 0.100, span z = 2.08..2.46) */}
        <RoundedBox args={[3.28, 0.210, 0.40]} radius={0.016} smoothness={2} position={[0, -0.005, 2.27]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#ddd0ba"
            map={stoneStepPbr.map}
            normalMap={stoneStepPbr.normalMap}
            normalScale={NORMAL_STRONG}
            roughnessMap={stoneStepPbr.roughnessMap}
            roughness={0.96}
            metalness={0.0}
            envMapIntensity={0.28}
          />
        </RoundedBox>
        <mesh position={[0, 0.060, 2.468]} receiveShadow>
          <boxGeometry args={[3.24, 0.016, 0.008]} />
          <meshStandardMaterial color="#b2a38d" roughness={0.96} metalness={0.0} envMapIntensity={0.2} />
        </mesh>
        {/* Step 1 (Lower, top y = -0.005, span z = 2.46..2.84) */}
        <RoundedBox args={[3.34, 0.105, 0.40]} radius={0.016} smoothness={2} position={[0, -0.0575, 2.65]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#d8cbb4"
            map={stoneStepPbr.map}
            normalMap={stoneStepPbr.normalMap}
            normalScale={NORMAL_STRONG}
            roughnessMap={stoneStepPbr.roughnessMap}
            roughness={0.96}
            metalness={0.0}
            envMapIntensity={0.28}
          />
        </RoundedBox>
      </group>

      {/* Right Low-Rise 3-Step Natural Matte Algerian Limestone/Sandstone Staircase — Power Bank Locker Entrance (zero metal!) */}
      <group position={[3.84, 0, 0]}>
        <RoundedBox args={[0.84, 0.315, 0.40]} radius={0.016} smoothness={2} position={[0, 0.0475, 1.89]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#e2d5c0"
            map={stoneStepPbr.map}
            normalMap={stoneStepPbr.normalMap}
            normalScale={NORMAL_STRONG}
            roughnessMap={stoneStepPbr.roughnessMap}
            roughness={0.95}
            metalness={0.0}
            envMapIntensity={0.28}
          />
        </RoundedBox>
        <mesh position={[0, 0.165, 2.088]} receiveShadow>
          <boxGeometry args={[0.80, 0.016, 0.008]} />
          <meshStandardMaterial color="#b2a38d" roughness={0.96} metalness={0.0} envMapIntensity={0.2} />
        </mesh>
        <RoundedBox args={[0.88, 0.210, 0.40]} radius={0.016} smoothness={2} position={[0, -0.005, 2.27]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#ddd0ba"
            map={stoneStepPbr.map}
            normalMap={stoneStepPbr.normalMap}
            normalScale={NORMAL_STRONG}
            roughnessMap={stoneStepPbr.roughnessMap}
            roughness={0.96}
            metalness={0.0}
            envMapIntensity={0.28}
          />
        </RoundedBox>
        <mesh position={[0, 0.060, 2.468]} receiveShadow>
          <boxGeometry args={[0.84, 0.016, 0.008]} />
          <meshStandardMaterial color="#b2a38d" roughness={0.96} metalness={0.0} envMapIntensity={0.2} />
        </mesh>
        <RoundedBox args={[0.92, 0.105, 0.40]} radius={0.016} smoothness={2} position={[0, -0.0575, 2.65]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#d8cbb4"
            map={stoneStepPbr.map}
            normalMap={stoneStepPbr.normalMap}
            normalScale={NORMAL_STRONG}
            roughnessMap={stoneStepPbr.roughnessMap}
            roughness={0.96}
            metalness={0.0}
            envMapIntensity={0.28}
          />
        </RoundedBox>
      </group>
    </group>
  );
});
