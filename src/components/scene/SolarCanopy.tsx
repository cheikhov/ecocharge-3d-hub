import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { easing } from 'maath';
import { useStationStore } from '../../store/useStationStore';
import { createCanopyHeaderTextures } from '../../utils/textures';

export const SolarCanopy: React.FC = React.memo(() => {
  const { lang, sunIntensity, powerOutage, explodeAmount } = useStationStore();
  const roofGroupRef = useRef<THREE.Group>(null);
  const currentLift = useRef(0);

  const headerTex = useMemo(() => createCanopyHeaderTextures(lang), [lang]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    easing.damp(currentLift, 'current', explodeAmount * 0.72, 0.18, dt);
    if (roofGroupRef.current) {
      roofGroupRef.current.position.y = currentLift.current;
    }
  });

  const downlightStrength = powerOutage ? 0 : THREE.MathUtils.clamp((95 - sunIntensity) / 60, 0.22, 1.5);

  return (
    <group>
      {/* Structural columns, roof deck & 6 solar panels rendered by unified Draco /models/station.glb */}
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

      {/* Synchronized Front ECOCHARGE Fascia Graphic & Evening Downlight */}
      <group ref={roofGroupRef}>
        <mesh position={[0, 3.36, 1.132]}>
          <planeGeometry args={[8.60, 0.33]} />
          <meshStandardMaterial
            map={headerTex.map}
            emissiveMap={headerTex.emissiveMap}
            emissive="#ffffff"
            emissiveIntensity={powerOutage ? 0.08 : 1.05}
            roughness={0.26}
            polygonOffset
            polygonOffsetFactor={-2}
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
