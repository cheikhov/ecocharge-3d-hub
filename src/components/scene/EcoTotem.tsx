import React, { useMemo } from 'react';
import { useStationStore } from '../../store/useStationStore';
import { createEcoTotemTexture } from '../../utils/textures';
import { BlenderModel } from './BlenderModel';

export const EcoTotem: React.FC = React.memo(() => {
  const { lang, powerOutage } = useStationStore();
  const faceTex = useMemo(() => createEcoTotemTexture(lang), [lang]);

  return (
    <group position={[-1.10, 0, 0.08]}>
      {/* Blender-modeled Eco Totem Housing, Planter Tray, Bezel & Neon Halo */}
      <BlenderModel url="/models/ecocharge_totem.glb" powerOutage={powerOutage} />

      {/* Dynamic Bilingual Graphic Faceplate */}
      <mesh position={[-2.92, 1.03, 0.494]}>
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
