import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Line, RoundedBox } from '@react-three/drei';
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

      {/* Synchronized Front ECOCHARGE Architectural Signboard (cleanly proud of fascia inset -> zero clipping/glitter!) */}
      <group ref={roofGroupRef}>
        <RoundedBox args={[8.52, 0.37, 0.024]} radius={0.008} smoothness={2} position={[0, 3.36, 1.142]} castShadow>
          <meshStandardMaterial color="#10161e" metalness={0.82} roughness={0.28} />
        </RoundedBox>
        <mesh position={[0, 3.36, 1.156]}>
          <planeGeometry args={[8.40, 0.35]} />
          <meshStandardMaterial
            map={headerTex.map}
            emissiveMap={headerTex.emissiveMap}
            emissive="#ffffff"
            emissiveIntensity={powerOutage ? 0.08 : 0.92}
            roughness={0.32}
            metalness={0.12}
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
