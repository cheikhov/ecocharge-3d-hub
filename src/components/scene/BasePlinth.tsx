import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useStationStore } from '../../store/useStationStore';
import {
  NORMAL_SOFT,
  NORMAL_STRONG,
  NORMAL_SUBTLE,
  useAnodizedBrushedMetalPbr,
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
  const concretePbr = useCachedImagePbrSet('/textures/concrete_plinth_albedo.jpg', {
    strength: 1.8,
    invertRoughness: true,
    repeatX: 3,
    repeatY: 1,
    roughnessMin: 0.42,
    roughnessMax: 0.72,
    fallbackColor: '#e2e8f0',
  });
  const anodizedPbr = useAnodizedBrushedMetalPbr(2, 1);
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

  const lightGlow = !powerOutage && sunIntensity < 75 ? 1.9 : !powerOutage ? 1.15 : 0.05;

  return (
    <group position={[0, 0, 0]}>
      {/* Black Anodized Brushed Sub-Frame Tray */}
      <mesh geometry={subTrayGeo} position={[0, -0.09, 0]} receiveShadow>
        <meshStandardMaterial
          color="#1e242d"
          map={anodizedPbr.map}
          normalMap={anodizedPbr.normalMap}
          normalScale={NORMAL_SUBTLE}
          roughnessMap={anodizedPbr.roughnessMap}
          metalness={0.85}
          roughness={0.28}
        />
      </mesh>

      {/* Architectural Precast Concrete Plinth */}
      <mesh geometry={plinthGeo} position={[0, 0, 0]} receiveShadow castShadow>
        <meshStandardMaterial
          color="#edf1f5"
          map={concretePbr.map}
          normalMap={concretePbr.normalMap}
          normalScale={NORMAL_SOFT}
          roughnessMap={concretePbr.roughnessMap}
          roughness={0.68}
          metalness={0.04}
        />
      </mesh>

      {/* Beveled Black Anodized Corner Bumpers */}
      <RoundedBox args={[0.26, 0.3, 0.24]} radius={0.032} smoothness={3} position={[-3.38, 0.14, 1.32]}>
        <meshStandardMaterial
          color="#1f252e"
          map={anodizedPbr.map}
          normalMap={anodizedPbr.normalMap}
          normalScale={NORMAL_SUBTLE}
          roughnessMap={anodizedPbr.roughnessMap}
          metalness={0.85}
          roughness={0.28}
        />
      </RoundedBox>
      <RoundedBox args={[0.26, 0.3, 0.24]} radius={0.032} smoothness={3} position={[3.38, 0.14, 1.32]}>
        <meshStandardMaterial
          color="#1f252e"
          map={anodizedPbr.map}
          normalMap={anodizedPbr.normalMap}
          normalScale={NORMAL_SUBTLE}
          roughnessMap={anodizedPbr.roughnessMap}
          metalness={0.85}
          roughness={0.28}
        />
      </RoundedBox>

      {/* Front Architectural ECOCHARGE Fascia Plate */}
      <mesh position={[0, 0.135, 1.434]}>
        <planeGeometry args={[6.45, 0.255]} />
        <meshStandardMaterial map={frontTex} roughness={0.42} metalness={0.04} />
      </mesh>

      {/* Realistic Dark Rolled Asphalt Mobility Bay Roadbed */}
      <mesh position={[0, 0.294, 0.04]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.05, 2.48]} />
        <meshStandardMaterial
          map={asphaltPbr.map}
          normalMap={asphaltPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={asphaltPbr.roughnessMap}
          roughness={0.88}
          metalness={0.06}
        />
      </mesh>

      {/* Left Architectural Moss/Grass Planter Bed (shrubs rendered via InstancedPlanterFoliage) */}
      <RoundedBox args={[0.88, 0.045, 2.44]} radius={0.014} smoothness={2} position={[-2.94, 0.3, 0.06]} receiveShadow>
        <meshStandardMaterial
          map={grassPbr.map}
          normalMap={grassPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={grassPbr.roughnessMap}
          roughness={0.94}
        />
      </RoundedBox>
      <mesh position={[-2.74, 0.34, 1.08]}>
        <cylinderGeometry args={[0.028, 0.035, 0.05, 8]} />
        <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={lightGlow} toneMapped={false} />
      </mesh>

      {/* Right Architectural Moss/Grass Planter Bed + Minimalist Architectural Planter Vessel */}
      <RoundedBox args={[0.88, 0.045, 2.44]} radius={0.014} smoothness={2} position={[2.94, 0.3, 0.06]} receiveShadow>
        <meshStandardMaterial
          map={grassPbr.map}
          normalMap={grassPbr.normalMap}
          normalScale={NORMAL_STRONG}
          roughnessMap={grassPbr.roughnessMap}
          roughness={0.94}
        />
      </RoundedBox>
      <group position={[3.04, 0.32, 0.88]}>
        <mesh position={[0, 0.11, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.145, 0.115, 0.22, 14]} />
          <meshStandardMaterial color="#e5ebf1" roughness={0.42} metalness={0.05} />
        </mesh>
        <mesh position={[0, 0.205, 0]}>
          <cylinderGeometry args={[0.125, 0.125, 0.03, 14]} />
          <meshStandardMaterial color="#271c15" roughness={0.95} />
        </mesh>
      </group>
      <mesh position={[2.8, 0.34, 1.06]}>
        <cylinderGeometry args={[0.028, 0.035, 0.05, 8]} />
        <meshStandardMaterial color="#fef3c7" emissive="#f59e0b" emissiveIntensity={lightGlow} toneMapped={false} />
      </mesh>
    </group>
  );
});
