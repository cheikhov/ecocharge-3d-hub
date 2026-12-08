import React, { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import { useStationStore } from '../../store/useStationStore';
import {
  NORMAL_SOFT,
  NORMAL_SUBTLE,
  useAnodizedBrushedMetalPbr,
  useCachedImagePbrSet,
} from '../../utils/pbrMaps';
import { createEcoTotemTexture } from '../../utils/textures';

export const EcoTotem: React.FC = React.memo(() => {
  const { lang, powerOutage } = useStationStore();
  const faceTex = useMemo(() => createEcoTotemTexture(lang), [lang]);
  const concretePbr = useCachedImagePbrSet('/textures/concrete_plinth_albedo.jpg', {
    strength: 1.8,
    invertRoughness: true,
    repeatX: 1,
    repeatY: 2,
    roughnessMin: 0.36,
    roughnessMax: 0.65,
    fallbackColor: '#e2e8f0',
  });
  const anodizedPbr = useAnodizedBrushedMetalPbr(1, 2);

  const glow = powerOutage ? 0.08 : 1.75;

  return (
    <group position={[-2.92, 0.31, 0.36]}>
      {/* Beveled architectural precast concrete & anodized trim housing */}
      <RoundedBox args={[0.72, 1.44, 0.24]} radius={0.036} smoothness={3} position={[0, 0.72, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          color="#e5eaf0"
          map={concretePbr.map}
          normalMap={concretePbr.normalMap}
          normalScale={NORMAL_SOFT}
          roughnessMap={concretePbr.roughnessMap}
          roughness={0.46}
          metalness={0.12}
        />
      </RoundedBox>

      {/* Top Anodized Living-Crown Planter Tray (foliage rendered via InstancedPlanterFoliage) */}
      <RoundedBox args={[0.64, 0.045, 0.2]} radius={0.012} smoothness={2} position={[0, 1.45, 0]}>
        <meshStandardMaterial
          color="#1e242d"
          map={anodizedPbr.map}
          normalMap={anodizedPbr.normalMap}
          normalScale={NORMAL_SUBTLE}
          roughnessMap={anodizedPbr.roughnessMap}
          metalness={0.85}
          roughness={0.28}
        />
      </RoundedBox>

      {/* Black anodized recessed frame */}
      <RoundedBox args={[0.64, 1.34, 0.025]} radius={0.02} smoothness={3} position={[0, 0.72, 0.115]}>
        <meshStandardMaterial
          color="#1b2129"
          map={anodizedPbr.map}
          normalMap={anodizedPbr.normalMap}
          normalScale={NORMAL_SUBTLE}
          roughnessMap={anodizedPbr.roughnessMap}
          metalness={0.85}
          roughness={0.28}
        />
      </RoundedBox>

      {/* Neon green LED edge halo (emissiveIntensity > 1.2) */}
      <mesh position={[0, 0.72, 0.125]}>
        <boxGeometry args={[0.66, 1.36, 0.008]} />
        <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={glow} toneMapped={false} />
      </mesh>

      {/* Graphic faceplate */}
      <mesh position={[0, 0.72, 0.132]}>
        <planeGeometry args={[0.61, 1.29]} />
        <meshStandardMaterial
          map={faceTex}
          emissiveMap={faceTex}
          emissive="#ffffff"
          emissiveIntensity={powerOutage ? 0.06 : 0.78}
          roughness={0.25}
        />
      </mesh>
    </group>
  );
});
