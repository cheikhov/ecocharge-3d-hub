import React, { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import { useStationStore } from '../../store/useStationStore';
import { NORMAL_SOFT, useCachedImagePbrSet } from '../../utils/pbrMaps';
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

  const foliage = useMemo(
    () => [
      { pos: [0, 0.14, 0] as [number, number, number], r: 0.24, c: '#2f6f23' },
      { pos: [0.14, 0.1, 0.08] as [number, number, number], r: 0.17, c: '#3f8f29' },
      { pos: [-0.14, 0.11, 0.07] as [number, number, number], r: 0.17, c: '#4d9f2f' },
      { pos: [0.05, 0.12, -0.14] as [number, number, number], r: 0.18, c: '#365314' },
      { pos: [0, 0.28, 0] as [number, number, number], r: 0.15, c: '#65a30d' },
    ],
    []
  );

  const glow = powerOutage ? 0.08 : 1.9;

  return (
    <group position={[-2.92, 0.31, 0.36]}>
      {/* Beveled architectural aluminum/concrete housing */}
      <RoundedBox args={[0.72, 1.44, 0.24]} radius={0.036} smoothness={2} position={[0, 0.72, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          color="#e5eaf0"
          map={concretePbr.map}
          normalMap={concretePbr.normalMap}
          normalScale={NORMAL_SOFT}
          roughnessMap={concretePbr.roughnessMap}
          roughness={0.38}
          metalness={0.22}
        />
      </RoundedBox>

      {/* Dark recessed frame */}
      <RoundedBox args={[0.64, 1.34, 0.025]} radius={0.02} smoothness={3} position={[0, 0.72, 0.115]}>
        <meshStandardMaterial color="#111827" roughness={0.45} metalness={0.5} />
      </RoundedBox>

      {/* Neon green edge halo */}
      <mesh position={[0, 0.72, 0.125]}>
        <boxGeometry args={[0.66, 1.36, 0.008]} />
        <meshStandardMaterial color="#22c55e" emissive="#10b981" emissiveIntensity={glow} toneMapped={false} />
      </mesh>

      {/* Graphic faceplate */}
      <mesh position={[0, 0.72, 0.132]}>
        <planeGeometry args={[0.61, 1.29]} />
        <meshStandardMaterial
          map={faceTex}
          emissiveMap={faceTex}
          emissive="#ffffff"
          emissiveIntensity={powerOutage ? 0.06 : 0.75}
          roughness={0.25}
        />
      </mesh>

      {/* Lush green miniature bush crowning the Eco Totem */}
      <group position={[0, 1.44, 0]}>
        {foliage.map((f, i) => (
          <mesh key={i} position={f.pos}>
            <dodecahedronGeometry args={[f.r, 0]} />
            <meshStandardMaterial color={f.c} roughness={0.85} />
          </mesh>
        ))}
      </group>
    </group>
  );
});
