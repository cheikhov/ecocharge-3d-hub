import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useStationStore } from '../../store/useStationStore';
import {
  createAsphaltRoadPbrSet,
  createBrushedMetalPbrSet,
  createConcretePlinthPbrSet,
  createMossGrassPbrSet,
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

const FoliageCluster: React.FC<{ position: [number, number, number]; scale?: number }> = ({
  position,
  scale = 1,
}) => {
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
        <mesh key={idx} position={s.pos} castShadow receiveShadow>
          <dodecahedronGeometry args={[s.r, 1]} />
          <meshStandardMaterial color={s.color} roughness={0.85} metalness={0.02} />
        </mesh>
      ))}
    </group>
  );
};

const PottedPlant: React.FC<{ position: [number, number, number] }> = ({ position }) => {
  const leaves = useMemo(() => Array.from({ length: 10 }, (_, i) => i), []);
  return (
    <group position={position}>
      <mesh position={[0, 0.11, 0]} castShadow receiveShadow>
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
            <mesh position={[0, 0.12, 0.07]} rotation={[tilt, 0, 0]} castShadow>
              <coneGeometry args={[0.042, 0.26, 4]} />
              <meshStandardMaterial color={i % 2 === 0 ? '#228b22' : '#4d9f2f'} roughness={0.65} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

export const BasePlinth: React.FC = () => {
  const { lang, sunIntensity, powerOutage } = useStationStore();

  const asphaltPbr = useMemo(() => createAsphaltRoadPbrSet(), []);
  const grassPbr = useMemo(() => createMossGrassPbrSet(2, 2), []);
  const concretePbr = useMemo(() => createConcretePlinthPbrSet(3, 1), []);
  const metalPbr = useMemo(() => createBrushedMetalPbrSet(2, 1), []);
  const frontTex = useMemo(() => createPlinthFrontTexture(lang), [lang]);

  const plinthGeo = useMemo(() => {
    const shape = createRoundedRectShape(7.0, 2.8, 0.16);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelSegments: 4,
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
      bevelSegments: 3,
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
      {/* Dark brushed metallic outer base lip */}
      <mesh geometry={subTrayGeo} position={[0, -0.09, 0]} receiveShadow castShadow>
        <meshStandardMaterial
          color="#26303a"
          map={metalPbr.map}
          normalMap={metalPbr.normalMap}
          normalScale={new THREE.Vector2(0.35, 0.35)}
          roughnessMap={metalPbr.roughnessMap}
          roughness={0.55}
          metalness={0.78}
        />
      </mesh>

      {/* Main architectural precast micro-concrete beveled plinth */}
      <mesh geometry={plinthGeo} position={[0, 0, 0]} receiveShadow castShadow>
        <meshStandardMaterial
          color="#eef2f6"
          map={concretePbr.map}
          normalMap={concretePbr.normalMap}
          normalScale={new THREE.Vector2(0.28, 0.28)}
          roughnessMap={concretePbr.roughnessMap}
          roughness={0.62}
          metalness={0.06}
        />
      </mesh>

      {/* Beveled dark corner bumpers on front-left & front-right */}
      <RoundedBox args={[0.26, 0.3, 0.24]} radius={0.03} smoothness={4} position={[-3.38, 0.14, 1.32]} castShadow>
        <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.65} />
      </RoundedBox>
      <RoundedBox args={[0.26, 0.3, 0.24]} radius={0.03} smoothness={4} position={[3.38, 0.14, 1.32]} castShadow>
        <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.65} />
      </RoundedBox>

      {/* Front branded fascia plate */}
      <mesh position={[0, 0.135, 1.434]}>
        <planeGeometry args={[6.45, 0.255]} />
        <meshStandardMaterial map={frontTex} roughness={0.35} metalness={0.05} />
      </mesh>

      {/* Urban dark asphalt floor with Sobel aggregate normal & roughness */}
      <mesh position={[0, 0.294, 0.04]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.05, 2.48]} />
        <meshStandardMaterial
          map={asphaltPbr.map}
          normalMap={asphaltPbr.normalMap}
          normalScale={new THREE.Vector2(0.65, 0.65)}
          roughnessMap={asphaltPbr.roughnessMap}
          roughness={0.9}
          metalness={0.08}
        />
      </mesh>

      {/* Left mossy planter bed */}
      <RoundedBox args={[0.88, 0.045, 2.44]} radius={0.014} smoothness={3} position={[-2.94, 0.3, 0.06]} receiveShadow>
        <meshStandardMaterial
          map={grassPbr.map}
          normalMap={grassPbr.normalMap}
          normalScale={new THREE.Vector2(0.8, 0.8)}
          roughnessMap={grassPbr.roughnessMap}
          roughness={0.95}
        />
      </RoundedBox>
      <FoliageCluster position={[-3.18, 0.32, 0.95]} scale={1.1} />
      <FoliageCluster position={[-2.62, 0.32, 1.05]} scale={0.85} />
      <FoliageCluster position={[-2.48, 0.32, 0.45]} scale={0.95} />
      <FoliageCluster position={[-3.12, 0.32, -0.75]} scale={1.3} />
      <mesh position={[-2.74, 0.34, 1.08]}>
        <cylinderGeometry args={[0.028, 0.035, 0.05, 12]} />
        <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={lightGlow} toneMapped={false} />
      </mesh>

      {/* Right mossy planter bed */}
      <RoundedBox args={[0.88, 0.045, 2.44]} radius={0.014} smoothness={3} position={[2.94, 0.3, 0.06]} receiveShadow>
        <meshStandardMaterial
          map={grassPbr.map}
          normalMap={grassPbr.normalMap}
          normalScale={new THREE.Vector2(0.8, 0.8)}
          roughnessMap={grassPbr.roughnessMap}
          roughness={0.95}
        />
      </RoundedBox>
      <PottedPlant position={[3.04, 0.32, 0.88]} />
      <FoliageCluster position={[2.66, 0.32, 1.02]} scale={0.9} />
      <FoliageCluster position={[3.18, 0.32, 0.48]} scale={1.05} />
      <FoliageCluster position={[3.18, 0.32, -0.68]} scale={1.35} />
      <mesh position={[2.8, 0.34, 1.06]}>
        <cylinderGeometry args={[0.028, 0.035, 0.05, 12]} />
        <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={lightGlow} toneMapped={false} />
      </mesh>
    </group>
  );
};
