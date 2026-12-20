import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import { createCanopyHeaderTextures } from '../../utils/textures';
import { BlenderModel } from './BlenderModel';

export const SolarCanopy: React.FC = React.memo(() => {
  const { lang, sunIntensity, powerOutage, explodeAmount, viewMode } = useStationStore();
  const roofGroupRef = useRef<THREE.Group>(null);
  const currentLift = useRef(0);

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

  return (
    <group>
      {/* Blender-modeled Structural Columns, Baseplates, Anchor Bolts & Diagonal Braces */}
      <BlenderModel
        url="/models/ecocharge_canopy.glb"
        includePrefixes={['Canopy_Baseplate', 'Canopy_Bolt', 'Canopy_Column', 'Canopy_Brace', 'Canopy_ColLED']}
        isXray={isXray}
        powerOutage={powerOutage}
      />

      {/* Dashed Exploded Alignment Guides */}
      {explodeAmount > 0.1 && (
        <>
          <Line
            points={[
              [-4.06, 3.22, -0.52],
              [-4.06, 3.22 + explodeAmount * 0.72, -0.52],
            ]}
            color="#34d399"
            lineWidth={1.2}
            dashed
            dashSize={0.08}
            gapSize={0.06}
          />
          <Line
            points={[
              [4.06, 3.22, -0.52],
              [4.06, 3.22 + explodeAmount * 0.72, -0.52],
            ]}
            color="#34d399"
            lineWidth={1.2}
            dashed
            dashSize={0.08}
            gapSize={0.06}
          />
        </>
      )}

      {/* Canopy Roof & Monocrystalline Solar Panel Assembly (lifts on Exploded View) */}
      <group ref={roofGroupRef}>
        <BlenderModel
          url="/models/ecocharge_canopy.glb"
          includePrefixes={['Canopy_Roof', 'Canopy_Fascia', 'Canopy_Neon', 'Canopy_Downlight', 'Solar_']}
          isXray={isXray}
          powerOutage={powerOutage}
        />

        {/* Front ECOCHARGE Fascia Graphic (8.60m wide canopy) */}
        <mesh position={[0, 3.36, 1.132]}>
          <planeGeometry args={[8.60, 0.33]} />
          <meshStandardMaterial
            map={headerTex.map}
            emissiveMap={headerTex.emissiveMap}
            emissive="#ffffff"
            emissiveIntensity={powerOutage ? 0.08 : 1.05}
            roughness={0.26}
          />
        </mesh>

        {!powerOutage && sunIntensity < 72 && (
          <pointLight
            position={[0, 2.75, 0.25]}
            color="#fde68a"
            intensity={2.0 * downlightStrength}
            distance={7.5}
            decay={2}
          />
        )}
      </group>
    </group>
  );
});
