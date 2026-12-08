import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useStationStore } from '../../store/useStationStore';
import {
  NORMAL_MED,
  NORMAL_SOFT,
  NORMAL_STRONG,
  useAsphaltRoadImagePbr,
  useCachedImagePbrSet,
} from '../../utils/pbrMaps';
import { createPlinthFrontTexture } from '../../utils/textures';

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

const FoliageCluster: React.FC<{ position: [number, number, number]; scale?: number }> = React.memo(
  ({ position, scale = 1 }) => {
    const spheres = useMemo(
      () => [
        { pos: [0, 0.08, 0] as [number, number, number], r: 0.11, color: '#2f6f23' },
        { pos: [0.08, 0.06, 0.04] as [number, number, number], r: 0.085, color: '#3f8f29' },
        { pos: [-0.07, 0.07, -0.04] as [number, number, number], r: 0.09, color: '#4d9f2f' },
        { pos: [0.02, 0.13, -0.02] as [number, number, number], r: 0.08, color: '#65a30d' },
        { pos: [-0.04, 0.05, 0.07] as [number, number, number], r: 0.07, color: '#365314' },
      ],
      []
    );

    return (
      <group position={position} scale={scale}>
        {spheres.map((s, idx) => (
          <mesh key={idx} position={s.pos}>
            <dodecahedronGeometry args={[s.r, 0]} />
            <meshStandardMaterial color={s.color} roughness={0.85} metalness={0.02} />
          </mesh>
        ))}
      </group>
    );
  }
);

const PottedPlant: React.FC<{ position: [number, number, number] }> = React.memo(({ position }) => {
  const leaves = useMemo(() => Array.from({ length: 8 }, (_, i) => i), []);
  return (
    <group position={position}>
      <mesh position={[0, 0.11, 0]}>
        <cylinderGeometry args={[0.14, 0.11, 0.22, 6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.48} metalness={0.05} />
      </mesh>
      <mesh position={[0, 0.205, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.03, 6]} />
        <meshStandardMaterial color="#271c15" roughness={0.95} />
      </mesh>
      {leaves.map((i) => {
        const angle = (i / leaves.length) * Math.PI * 2;
        const tilt = 0.45 + (i % 3) * 0.18;
        return (
          <group key={i} position={[0, 0.22, 0]} rotation={[0, angle, 0]}>
            <mesh position={[0, 0.12, 0.07]} rotation={[tilt, 0, 0]}>
              <coneGeometry args={[0.042, 0.26, 4]} />
              <meshStandardMaterial color={i % 2 === 0 ? '#228b22' : '#4d9f2f'} roughness={0.65} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
});

export const BasePlinth: React.FC = React.memo(() => {
  const { lang, sunIntensity, powerOutage } = useStationStore();

  const asphaltPbr = useAsphaltRoadImagePbr('/textures/asphalt_albedo.jpg');
  const grassPbr = useCachedImagePbrSet('/textures/moss_grass_albedo.jpg', {
    strength: 3.0,
    invertRoughness: true,
    repeatX: 2,
    repeatY: 2,
    roughnessMin: 0.78,
    roughnessMax: 0.98,
    fallbackColor: '#365e24',
  });
  const concretePbr = useCachedImagePbrSet('/textures/concrete_plinth_albedo.jpg', {
    strength: 1.8,
    invertRoughness: true,
    repeatX: 3,
    repeatY: 1,
    roughnessMin: 0.36,
    roughnessMax: 0.65,
    fallbackColor: '#e2e8f0',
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
  const frontTex = useMemo(() => createPlinthFrontTexture(lang), [lang]);

  const plinthGeo = useMemo(() => {
    const shape = createRoundedRectShape(7.0, 2.8, 0.16);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.032,
      bevelThickness: 0.032,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  const subTrayGeo = useMemo(() => {
    const shape = createRoundedRectShape(7.24, 3.04, 0.2);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.022,
      bevelThickness: 0.022,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  const lightGlow = !powerOutage && sunIntensity < 75 ? 2.2 : !powerOutage ? 1.1 : 0.05;

  return (
    <group position={[0, 0, 0]}>
      <mesh geometry={subTrayGeo} position={[0, -0.09, 0]} receiveShadow>
        <meshStandardMaterial
          color="#26303a"
          map={metalPbr.map}
          normalMap={metalPbr.normalMap}
          normalScale={NORMAL_MED}
          roughnessMap={metalPbr.roughnessMap}
          roughness={0.55}
          metalness={0.78}
        />
      </mesh>

      <mesh geometry={plinthGeo} position={[0, 0, 0]} receiveShadow castShadow>
        <meshStandardMaterial
          color="#eef2f6"
          map={concretePbr.map}
          normalMap={concretePbr.normalMap}
          normalScale={NORMAL_SOFT}
          roughnessMap={concretePbr.roughnessMap}
          roughness={0.62}
          metalness={0.06}
        />
      </mesh>

      <RoundedBox args={[0.26, 0.3, 0.24]} radius={0.03} smoothness={2} position={[-3.38, 0.14, 1.32]}>
        <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.65} />
      </RoundedBox>
      <RoundedBox args={[0.26, 0.3, 0.24]} radius={0.03} smoothness={2} position={[3.38, 0.14, 1.32]}>
        <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.65} />
      </RoundedBox>

      <mesh position={[0, 0.135, 1.434]}>
        <planeGeometry args={[6.45, 0.255]} />
        <meshStandardMaterial map={frontTex} roughness={0.35} metalness={0.05} />
      </mesh>

      <mesh position={[0, 0.294, 0.04]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.05, 2.48]} />
        <meshStandardMaterial
          map={asphaltPbr.map}
          normalMap={asphaltPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={asphaltPbr.roughnessMap}
          roughness={0.9}
          metalness={0.08}
        />
      </mesh>

      <RoundedBox args={[0.88, 0.045, 2.44]} radius={0.014} smoothness={2} position={[-2.94, 0.3, 0.06]} receiveShadow>
        <meshStandardMaterial
          map={grassPbr.map}
          normalMap={grassPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={grassPbr.roughnessMap}
          roughness={0.95}
        />
      </RoundedBox>
      <FoliageCluster position={[-3.18, 0.32, 0.95]} scale={1.1} />
      <FoliageCluster position={[-2.62, 0.32, 1.05]} scale={0.85} />
      <FoliageCluster position={[-2.48, 0.32, 0.45]} scale={0.95} />
      <FoliageCluster position={[-3.12, 0.32, -0.75]} scale={1.3} />
      <mesh position={[-2.74, 0.34, 1.08]}>
        <cylinderGeometry args={[0.028, 0.035, 0.05, 8]} />
        <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={lightGlow} toneMapped={false} />
      </mesh>

      <RoundedBox args={[0.88, 0.045, 2.44]} radius={0.014} smoothness={2} position={[2.94, 0.3, 0.06]} receiveShadow>
        <meshStandardMaterial
          map={grassPbr.map}
          normalMap={grassPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={grassPbr.roughnessMap}
          roughness={0.95}
        />
      </RoundedBox>
      <PottedPlant position={[3.04, 0.32, 0.88]} />
      <FoliageCluster position={[2.66, 0.32, 1.02]} scale={0.9} />
      <FoliageCluster position={[3.18, 0.32, 0.48]} scale={1.05} />
      <FoliageCluster position={[3.18, 0.32, -0.68]} scale={1.35} />
      <mesh position={[2.8, 0.34, 1.06]}>
        <cylinderGeometry args={[0.028, 0.035, 0.05, 8]} />
        <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={lightGlow} toneMapped={false} />
      </mesh>
    </group>
  );
});
