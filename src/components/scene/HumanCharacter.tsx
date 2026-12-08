import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import {
  NORMAL_MED,
  NORMAL_SOFT,
  NORMAL_SUBTLE,
  useCachedImagePbrSet,
  useCachedSrgbTexture,
} from '../../utils/pbrMaps';
import { createLaptopScreenTexture } from '../../utils/textures';

export type CharacterPose = 'bike-user' | 'scooter-user' | 'phone-user' | 'laptop-user';
export type HairStyle = 'helmet' | 'short-parted' | 'bob' | 'tapered-waves';

interface HumanCharacterProps {
  pose: CharacterPose;
  position: [number, number, number];
  rotationY: number;
  jacketColor?: string;
  shirtColor?: string;
  pantsColor?: string;
  skinColor?: string;
  hairColor?: string;
  hairStyle?: HairStyle;
  sneakerColor?: string;
  hasBackpack?: boolean;
  chargingActive?: boolean;
}

// Anatomical shared geometries (constructed once at module load for zero runtime overhead)
function buildJacketTorsoGeo(): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve([
    new THREE.Vector2(0.001, -0.015),
    new THREE.Vector2(0.135, 0.015),
    new THREE.Vector2(0.134, 0.085),
    new THREE.Vector2(0.124, 0.21),
    new THREE.Vector2(0.148, 0.36),
    new THREE.Vector2(0.154, 0.435),
    new THREE.Vector2(0.125, 0.475),
    new THREE.Vector2(0.068, 0.5),
    new THREE.Vector2(0.001, 0.495),
  ]);
  const geo = new THREE.LatheGeometry(curve.getPoints(24), 24);
  geo.scale(1.16, 1.0, 0.76);
  geo.computeVertexNormals();
  return geo;
}

function buildHumanHeadGeo(): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve([
    new THREE.Vector2(0.001, -0.092),
    new THREE.Vector2(0.056, -0.078),
    new THREE.Vector2(0.082, -0.028),
    new THREE.Vector2(0.089, 0.032),
    new THREE.Vector2(0.08, 0.088),
    new THREE.Vector2(0.044, 0.118),
    new THREE.Vector2(0.001, 0.126),
  ]);
  const geo = new THREE.LatheGeometry(curve.getPoints(20), 24);
  geo.scale(0.9, 1.0, 1.04);
  geo.computeVertexNormals();
  return geo;
}

function buildTrouserLegGeo(rTop: number, rKnee: number, rCuff: number, len: number): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve([
    new THREE.Vector2(0.001, rTop * 0.7),
    new THREE.Vector2(rTop, 0.0),
    new THREE.Vector2(rTop * 0.96, -len * 0.18),
    new THREE.Vector2(rKnee, -len * 0.5),
    new THREE.Vector2(rCuff * 1.1, -len * 0.85),
    new THREE.Vector2(rCuff, -len * 0.96),
    new THREE.Vector2(rCuff * 0.88, -len),
    new THREE.Vector2(0.001, -len),
  ]);
  const geo = new THREE.LatheGeometry(curve.getPoints(16), 18);
  geo.computeVertexNormals();
  return geo;
}

function buildSleeveSegmentGeo(rTop: number, rMid: number, rCuff: number, len: number): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve([
    new THREE.Vector2(0.001, rTop * 0.82),
    new THREE.Vector2(rTop * 0.96, rTop * 0.3),
    new THREE.Vector2(rTop, -0.02),
    new THREE.Vector2(rMid, -len * 0.48),
    new THREE.Vector2(rCuff, -len * 0.95),
    new THREE.Vector2(0.001, -len - 0.004),
  ]);
  const geo = new THREE.LatheGeometry(curve.getPoints(14), 16);
  geo.computeVertexNormals();
  return geo;
}

const TORSO_GEO = buildJacketTorsoGeo();
const HEAD_GEO = buildHumanHeadGeo();
const STANDING_LEG_GEO = buildTrouserLegGeo(0.082, 0.069, 0.056, 0.85);
const THIGH_GEO = buildTrouserLegGeo(0.082, 0.072, 0.064, 0.37);
const SHIN_GEO = buildTrouserLegGeo(0.064, 0.058, 0.053, 0.42);
const UPPER_ARM_GEO = buildSleeveSegmentGeo(0.054, 0.048, 0.043, 0.25);
const FOREARM_GEO = buildSleeveSegmentGeo(0.043, 0.039, 0.035, 0.23);

/**
 * Detailed Flagship Titanium/Glass Smartphone Prop using Gemini-generated Eco Mobility Pass OLED UI
 * and Frosted Dark Titanium Back Glass PBR maps, Dynamic Island, tactile side buttons, and triple-lens module.
 */
const RealisticSmartphone: React.FC<{
  chargingActive: boolean;
}> = React.memo(({ chargingActive }) => {
  const screenTex = useCachedSrgbTexture('/textures/phone_ui_albedo.jpg', '#0a1f1c');
  const titaniumPbr = useCachedImagePbrSet('/textures/phone_titanium_albedo.jpg', {
    strength: 1.6,
    invertRoughness: true,
    repeatX: 1,
    repeatY: 1,
    roughnessMin: 0.22,
    roughnessMax: 0.44,
    normalSize: 256,
    fallbackColor: '#3a4149',
  });

  return (
    <group>
      {/* Brushed Titanium Perimeter Chassis */}
      <RoundedBox args={[0.078, 0.154, 0.0095]} radius={0.011} smoothness={3} castShadow>
        <meshStandardMaterial
          color="#b8c2cd"
          map={titaniumPbr.map}
          normalMap={titaniumPbr.normalMap}
          normalScale={NORMAL_SUBTLE}
          roughnessMap={titaniumPbr.roughnessMap}
          metalness={0.88}
          roughness={0.26}
        />
      </RoundedBox>
      {/* Frosted Bead-Blasted Dark Titanium Back Glass */}
      <RoundedBox args={[0.073, 0.148, 0.002]} radius={0.009} smoothness={2} position={[0, 0, -0.0046]}>
        <meshPhysicalMaterial
          color="#d2d8de"
          map={titaniumPbr.map}
          normalMap={titaniumPbr.normalMap}
          normalScale={NORMAL_SOFT}
          roughnessMap={titaniumPbr.roughnessMap}
          roughness={0.28}
          metalness={0.45}
          clearcoat={0.92}
          clearcoatRoughness={0.1}
        />
      </RoundedBox>
      {/* Rear Frosted Camera Plateau + Triple Sapphire Lenses + Flash */}
      <RoundedBox args={[0.032, 0.033, 0.0032]} radius={0.006} smoothness={2} position={[-0.017, 0.052, -0.0062]}>
        <meshStandardMaterial color="#1f252e" metalness={0.82} roughness={0.24} />
      </RoundedBox>
      {[
        [-0.023, 0.059],
        [-0.023, 0.045],
        [-0.011, 0.052],
      ].map(([lx, ly], idx) => (
        <group key={idx} position={[lx, ly, -0.008]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0056, 0.0056, 0.0026, 12]} />
          <meshStandardMaterial color="#0b1220" metalness={0.94} roughness={0.12} />
        </group>
      ))}
      <mesh position={[-0.011, 0.061, -0.0076]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.0026, 0.0026, 0.0015, 8]} />
        <meshStandardMaterial color="#fef3c7" emissive="#fde68a" emissiveIntensity={0.25} />
      </mesh>
      {/* Front Deep-Black Bezel */}
      <RoundedBox args={[0.074, 0.15, 0.002]} radius={0.009} smoothness={2} position={[0, 0, 0.0046]}>
        <meshStandardMaterial color="#05080d" roughness={0.12} metalness={0.2} />
      </RoundedBox>
      {/* Crisp Gemini-Generated Flagship OLED Screen UI */}
      <mesh position={[0, 0, 0.0058]}>
        <planeGeometry args={[0.068, 0.143]} />
        <meshPhysicalMaterial
          map={screenTex}
          emissiveMap={screenTex}
          emissive="#ffffff"
          emissiveIntensity={chargingActive ? 1.18 : 0.72}
          roughness={0.05}
          clearcoat={1.0}
          clearcoatRoughness={0.04}
          toneMapped={false}
        />
      </mesh>
      {/* Side Titanium Power & Volume Buttons + Bottom USB-C Port */}
      <mesh position={[0.0395, 0.018, 0]}>
        <boxGeometry args={[0.002, 0.018, 0.003]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[-0.0395, 0.026, 0]}>
        <boxGeometry args={[0.002, 0.014, 0.003]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[-0.0395, 0.005, 0]}>
        <boxGeometry args={[0.002, 0.014, 0.003]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, -0.076, 0]}>
        <boxGeometry args={[0.014, 0.003, 0.005]} />
        <meshStandardMaterial color="#090d14" metalness={0.7} roughness={0.3} />
      </mesh>
    </group>
  );
});

const SculptedHand: React.FC<{ skinMat: THREE.Material; holdingPhone?: boolean }> = React.memo(
  ({ skinMat, holdingPhone = false }) => (
    <group>
      <RoundedBox args={[0.036, 0.052, 0.02]} radius={0.009} smoothness={2} material={skinMat} castShadow />
      <RoundedBox
        args={[0.034, 0.04, 0.018]}
        radius={0.008}
        smoothness={2}
        position={[0, -0.034, holdingPhone ? 0.012 : 0.004]}
        rotation={[holdingPhone ? 0.55 : 0.22, 0, 0]}
        material={skinMat}
        castShadow
      />
      <RoundedBox
        args={[0.015, 0.036, 0.015]}
        radius={0.006}
        smoothness={2}
        position={[holdingPhone ? -0.02 : 0.02, -0.008, 0.012]}
        rotation={[0.42, 0, holdingPhone ? -0.35 : 0.35]}
        material={skinMat}
        castShadow
      />
    </group>
  )
);

const SneakerShoe: React.FC<{ position: [number, number, number]; rotationY?: number; upperColor: string }> =
  React.memo(({ position, rotationY = 0, upperColor }) => (
    <group position={position} rotation={[0, rotationY, 0]}>
      <RoundedBox args={[0.088, 0.024, 0.21]} radius={0.011} smoothness={3} position={[0, 0.012, 0.025]} castShadow receiveShadow>
        <meshStandardMaterial color="#eef2f6" roughness={0.68} />
      </RoundedBox>
      <RoundedBox args={[0.082, 0.044, 0.175]} radius={0.02} smoothness={3} position={[0, 0.038, 0.015]} castShadow>
        <meshStandardMaterial color={upperColor} roughness={0.76} />
      </RoundedBox>
      <RoundedBox args={[0.076, 0.032, 0.082]} radius={0.015} smoothness={2} position={[0, 0.06, -0.022]}>
        <meshStandardMaterial color="#f1f5f9" roughness={0.7} />
      </RoundedBox>
      <mesh position={[0, 0.062, 0.035]} rotation={[0.28, 0, 0]}>
        <boxGeometry args={[0.036, 0.006, 0.065]} />
        <meshStandardMaterial color="#ffffff" roughness={0.8} />
      </mesh>
    </group>
  ));

const HumanHeadWithHair: React.FC<{
  skinMat: THREE.Material;
  hairColor: string;
  hairStyle: HairStyle;
}> = React.memo(({ skinMat, hairColor, hairStyle }) => (
  <group>
    {/* Anatomical Head Base */}
    <mesh geometry={HEAD_GEO} material={skinMat} castShadow receiveShadow />

    {/* Left & Right Sculpted Ears */}
    <mesh position={[-0.082, 0.006, -0.004]} scale={[0.42, 0.95, 0.7]} material={skinMat}>
      <sphereGeometry args={[0.02, 10, 10]} />
    </mesh>
    <mesh position={[0.082, 0.006, -0.004]} scale={[0.42, 0.95, 0.7]} material={skinMat}>
      <sphereGeometry args={[0.02, 10, 10]} />
    </mesh>

    {/* Subtle Rounded Nose Bridge & Tip */}
    <mesh position={[0, 0.004, 0.089]} rotation={[-0.2, 0, 0]} scale={[0.68, 1.35, 0.85]} material={skinMat}>
      <sphereGeometry args={[0.012, 12, 10]} />
    </mesh>

    {/* Realistic Soft Eyes & Eyebrows */}
    {[-0.029, 0.029].map((ex, i) => (
      <group key={i} position={[ex, 0.019, 0.084]}>
        <mesh scale={[1.15, 0.65, 0.45]}>
          <sphereGeometry args={[0.0085, 10, 10]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.0038]} scale={[0.85, 0.85, 0.45]}>
          <sphereGeometry args={[0.0052, 8, 8]} />
          <meshStandardMaterial color="#1f1b18" roughness={0.15} />
        </mesh>
        <mesh position={[0, 0.014, -0.001]} rotation={[0, 0, i === 0 ? 0.06 : -0.06]}>
          <boxGeometry args={[0.021, 0.004, 0.005]} />
          <meshStandardMaterial color={hairColor} roughness={0.85} />
        </mesh>
      </group>
    ))}

    {/* Natural Lips Contour */}
    <mesh position={[0, -0.036, 0.079]} scale={[1.35, 0.38, 0.55]}>
      <sphereGeometry args={[0.0105, 10, 8]} />
      <meshStandardMaterial color="#b37168" roughness={0.56} />
    </mesh>

    {/* Sculpted Realistic Hair & Commuter Helmet Variants */}
    {hairStyle === 'helmet' ? (
      <group>
        {/* Natural Hair Under-Rim & Sideburns */}
        <mesh position={[0, 0.024, -0.022]} scale={[0.92, 0.9, 0.98]}>
          <sphereGeometry args={[0.091, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          <meshStandardMaterial color={hairColor} roughness={0.88} />
        </mesh>
        {/* Sleek Urban Vented Cycling Helmet Shell */}
        <mesh position={[0, 0.044, -0.005]} scale={[0.98, 0.84, 1.15]} castShadow>
          <sphereGeometry args={[0.104, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
          <meshPhysicalMaterial
            color="#202732"
            roughness={0.32}
            metalness={0.18}
            clearcoat={0.55}
            clearcoatRoughness={0.22}
          />
        </mesh>
        {/* Aerodynamic Front Visor Peak */}
        <mesh position={[0, 0.044, 0.092]} rotation={[0.16, 0, 0]} scale={[1.05, 0.28, 0.65]}>
          <cylinderGeometry args={[0.088, 0.094, 0.032, 16, 1, false, -Math.PI * 0.35, Math.PI * 0.7]} />
          <meshStandardMaterial color="#111827" roughness={0.45} />
        </mesh>
        {/* Recessed Ventilation Slots & Rear Safety Light */}
        {[-0.036, 0, 0.036].map((vx, i) => (
          <mesh key={i} position={[vx, 0.116, 0.01]} rotation={[0.15, 0, 0]}>
            <boxGeometry args={[0.012, 0.012, 0.088]} />
            <meshStandardMaterial color="#0b0f16" roughness={0.7} />
          </mesh>
        ))}
        <mesh position={[0, 0.046, -0.114]} rotation={[0.24, 0, 0]}>
          <boxGeometry args={[0.048, 0.012, 0.012]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.3} toneMapped={false} />
        </mesh>
      </group>
    ) : hairStyle === 'bob' ? (
      <group>
        <mesh position={[0, 0.032, -0.01]} scale={[0.94, 1.0, 1.08]} castShadow>
          <sphereGeometry args={[0.095, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
          <meshStandardMaterial color={hairColor} roughness={0.78} />
        </mesh>
        <mesh position={[-0.068, -0.02, -0.008]} rotation={[0.08, 0, 0.14]} scale={[0.52, 1.4, 0.92]} castShadow>
          <sphereGeometry args={[0.05, 14, 14]} />
          <meshStandardMaterial color={hairColor} roughness={0.78} />
        </mesh>
        <mesh position={[0.068, -0.02, -0.008]} rotation={[0.08, 0, -0.14]} scale={[0.52, 1.4, 0.92]} castShadow>
          <sphereGeometry args={[0.05, 14, 14]} />
          <meshStandardMaterial color={hairColor} roughness={0.78} />
        </mesh>
        <mesh position={[0, -0.024, -0.054]} scale={[1.02, 1.2, 0.72]} castShadow>
          <sphereGeometry args={[0.072, 14, 14]} />
          <meshStandardMaterial color={hairColor} roughness={0.78} />
        </mesh>
      </group>
    ) : hairStyle === 'tapered-waves' ? (
      <group>
        {/* Smooth Tapered Curly/Wavy Crown Blending Seamlessly into Skull */}
        <mesh position={[0, 0.036, -0.014]} scale={[0.94, 0.96, 1.08]} castShadow>
          <sphereGeometry args={[0.093, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          <meshStandardMaterial color={hairColor} roughness={0.86} />
        </mesh>
        <mesh position={[0, 0.086, -0.005]} rotation={[-0.1, 0, 0]} scale={[0.96, 0.52, 1.05]} castShadow>
          <sphereGeometry args={[0.082, 18, 14]} />
          <meshStandardMaterial color={hairColor} roughness={0.86} />
        </mesh>
        <mesh position={[0, 0.072, 0.038]} rotation={[0.22, 0, 0]} scale={[1.08, 0.42, 0.78]} castShadow>
          <sphereGeometry args={[0.058, 14, 12]} />
          <meshStandardMaterial color={hairColor} roughness={0.86} />
        </mesh>
      </group>
    ) : (
      <group>
        <mesh position={[0, 0.038, -0.014]} scale={[0.94, 0.95, 1.06]} castShadow>
          <sphereGeometry args={[0.093, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          <meshStandardMaterial color={hairColor} roughness={0.82} />
        </mesh>
        <mesh position={[0.014, 0.094, 0.028]} rotation={[0.25, -0.2, -0.15]} scale={[1.22, 0.5, 0.85]} castShadow>
          <sphereGeometry args={[0.06, 14, 12]} />
          <meshStandardMaterial color={hairColor} roughness={0.82} />
        </mesh>
      </group>
    )}
  </group>
));

/**
 * Realistic, anatomically proportioned urban commuter figure with woven fabric clothing PBR,
 * seamless shoulder transitions, sculpted facial features/hair, articulated hands, and high-detail
 * Titanium Smartphone / Aluminum Laptop props.
 */
export const HumanCharacter: React.FC<HumanCharacterProps> = React.memo(({
  pose,
  position,
  rotationY,
  jacketColor = '#2b4c42',
  shirtColor = '#e2e8f0',
  pantsColor = '#27303d',
  skinColor = '#dfb092',
  hairColor = '#241a14',
  hairStyle = 'short-parted',
  sneakerColor = '#334155',
  hasBackpack = false,
  chargingActive = true,
}) => {
  const upperBodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const rightShoulderRef = useRef<THREE.Group>(null);
  const leftShoulderRef = useRef<THREE.Group>(null);

  const isSeated = pose === 'laptop-user';
  const fabricPbr = useCachedImagePbrSet('/textures/fabric_albedo.jpg', {
    strength: 1.9,
    invertRoughness: true,
    repeatX: 4,
    repeatY: 4,
    roughnessMin: 0.72,
    roughnessMax: 0.96,
    normalSize: 256,
    fallbackColor: '#cfd5dc',
  });
  const denimPbr = useCachedImagePbrSet('/textures/denim_albedo.jpg', {
    strength: 2.1,
    invertRoughness: true,
    repeatX: 4,
    repeatY: 4,
    roughnessMin: 0.78,
    roughnessMax: 0.98,
    normalSize: 256,
    fallbackColor: '#7a8a9c',
  });
  const skinPbr = useCachedImagePbrSet('/textures/skin_albedo.jpg', {
    strength: 1.0,
    invertRoughness: false,
    repeatX: 2,
    repeatY: 2,
    roughnessMin: 0.48,
    roughnessMax: 0.66,
    normalSize: 256,
    fallbackColor: '#edd2c0',
  });
  const laptopTex = useMemo(() => createLaptopScreenTexture(chargingActive), [chargingActive]);

  const skinMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: skinColor,
        map: skinPbr.map,
        normalMap: skinPbr.normalMap,
        normalScale: NORMAL_SUBTLE,
        roughnessMap: skinPbr.roughnessMap,
        roughness: 0.56,
        metalness: 0.0,
        sheen: 0.36,
        sheenRoughness: 0.58,
        sheenColor: new THREE.Color('#ffe8db'),
      }),
    [skinColor, skinPbr]
  );

  const jacketMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: jacketColor,
        map: fabricPbr.map,
        normalMap: fabricPbr.normalMap,
        normalScale: NORMAL_MED,
        roughnessMap: fabricPbr.roughnessMap,
        roughness: 0.88,
        metalness: 0.02,
      }),
    [jacketColor, fabricPbr]
  );

  const pantsMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: pantsColor,
        map: denimPbr.map,
        normalMap: denimPbr.normalMap,
        normalScale: NORMAL_MED,
        roughnessMap: denimPbr.roughnessMap,
        roughness: 0.92,
        metalness: 0.02,
      }),
    [pantsColor, denimPbr]
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const baseHipY = isSeated ? 0.51 : 0.85;
    if (upperBodyRef.current) {
      upperBodyRef.current.position.y = baseHipY + Math.sin(t * 1.6 + position[0]) * 0.004;
    }
    if (headRef.current) {
      headRef.current.rotation.y = Math.sin(t * 0.75 + position[0]) * 0.07;
      headRef.current.rotation.x =
        pose === 'phone-user' || pose === 'laptop-user'
          ? 0.22 + Math.sin(t * 1.2) * 0.02
          : 0.08 + Math.sin(t * 1.1) * 0.02;
    }
    if (rightShoulderRef.current) {
      if (pose === 'bike-user') {
        rightShoulderRef.current.rotation.x = -0.44 + Math.sin(t * 1.5) * 0.03;
      } else if (pose === 'scooter-user') {
        rightShoulderRef.current.rotation.x = -0.48 + Math.sin(t * 1.7) * 0.03;
      } else if (pose === 'phone-user') {
        rightShoulderRef.current.rotation.x = -0.34 + Math.sin(t * 1.4) * 0.01;
      } else {
        rightShoulderRef.current.rotation.x = -0.54 + Math.sin(t * 6.5) * 0.025;
      }
    }
    if (leftShoulderRef.current) {
      if (pose === 'laptop-user') {
        leftShoulderRef.current.rotation.x = -0.54 + Math.cos(t * 6.2) * 0.025;
      } else {
        leftShoulderRef.current.rotation.x = 0.06 + Math.sin(t * 1.3) * 0.025;
      }
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* TAILORED TROUSERS & MULTI-PART SNEAKERS */}
      {isSeated ? (
        <group>
          <mesh
            geometry={THIGH_GEO}
            material={pantsMat}
            position={[-0.088, 0.54, 0.02]}
            rotation={[-Math.PI / 2 + 0.06, 0, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={THIGH_GEO}
            material={pantsMat}
            position={[0.088, 0.54, 0.02]}
            rotation={[-Math.PI / 2 + 0.06, 0, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={SHIN_GEO}
            material={pantsMat}
            position={[-0.088, 0.51, 0.39]}
            rotation={[0.05, 0, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={SHIN_GEO}
            material={pantsMat}
            position={[0.088, 0.51, 0.39]}
            rotation={[-0.02, 0, 0]}
            castShadow
            receiveShadow
          />
          <SneakerShoe position={[-0.088, 0, 0.42]} upperColor={sneakerColor} />
          <SneakerShoe position={[0.088, 0, 0.4]} upperColor={sneakerColor} />
        </group>
      ) : (
        <group>
          <mesh
            geometry={STANDING_LEG_GEO}
            material={pantsMat}
            position={[-0.084, 0.89, 0]}
            rotation={[0.03, 0, -0.015]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={STANDING_LEG_GEO}
            material={pantsMat}
            position={[0.084, 0.89, -0.015]}
            rotation={[-0.04, 0, 0.018]}
            castShadow
            receiveShadow
          />
          <SneakerShoe position={[-0.086, 0, 0.02]} upperColor={sneakerColor} />
          <SneakerShoe position={[0.088, 0, -0.01]} rotationY={0.08} upperColor={sneakerColor} />
        </group>
      )}

      {/* LAYERED JACKET TORSO, SKIN NECK, HEAD & ARTICULATED ARMS */}
      <group ref={upperBodyRef} position={[0, isSeated ? 0.51 : 0.85, 0]}>
        <mesh geometry={TORSO_GEO} material={jacketMat} castShadow receiveShadow />

        {/* Leather Waist Belt */}
        <mesh position={[0, 0.025, 0]} scale={[1.18, 1.0, 0.77]}>
          <cylinderGeometry args={[0.136, 0.136, 0.034, 18]} />
          <meshStandardMaterial color="#1f1814" roughness={0.62} />
        </mesh>

        {/* Inner Crew-Neck T-Shirt Collar */}
        <mesh position={[0, 0.49, 0.005]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.06, 0.016, 8, 18]} />
          <meshStandardMaterial color={shirtColor} roughness={0.85} />
        </mesh>

        {/* Center Jacket Zipper Seam */}
        <mesh position={[0, 0.25, 0.112]}>
          <boxGeometry args={[0.01, 0.42, 0.008]} />
          <meshStandardMaterial color="#1e242d" metalness={0.6} roughness={0.4} />
        </mesh>

        {/* Skin Neck Column (natural proportions) */}
        <mesh position={[0, 0.525, 0.005]} material={skinMat} castShadow>
          <cylinderGeometry args={[0.046, 0.053, 0.078, 16]} />
        </mesh>

        {/* Detailed Urban Commuter Backpack with Integrated Shoulder Straps */}
        {hasBackpack && (
          <group>
            <RoundedBox args={[0.23, 0.33, 0.115]} radius={0.042} smoothness={3} position={[0, 0.28, -0.135]} castShadow>
              <meshStandardMaterial color="#181e26" roughness={0.78} metalness={0.08} />
            </RoundedBox>
            <RoundedBox args={[0.18, 0.15, 0.028]} radius={0.015} smoothness={2} position={[0, 0.21, -0.195]}>
              <meshStandardMaterial color="#252e3a" roughness={0.75} />
            </RoundedBox>
            {[-0.088, 0.088].map((sx, idx) => (
              <RoundedBox
                key={idx}
                args={[0.034, 0.24, 0.14]}
                radius={0.012}
                smoothness={2}
                position={[sx, 0.34, -0.025]}
                rotation={[0.26, 0, 0]}
              >
                <meshStandardMaterial color="#1b222c" roughness={0.82} />
              </RoundedBox>
            ))}
          </group>
        )}

        {/* Realistic Head, Face & Hairstyle */}
        <group ref={headRef} position={[0, 0.625, 0.008]}>
          <HumanHeadWithHair skinMat={skinMat} hairColor={hairColor} hairStyle={hairStyle} />
        </group>

        {/* Left Arm (Seamless Shoulder Deltoid Blend + Sleeve + Sculpted Hand) */}
        <group position={[-0.158, 0.432, 0]}>
          <mesh material={jacketMat} castShadow>
            <sphereGeometry args={[0.056, 14, 14]} />
          </mesh>
          <group ref={leftShoulderRef} rotation={[0, 0, -0.08]}>
            <mesh geometry={UPPER_ARM_GEO} material={jacketMat} castShadow />
            <group
              position={[0, -0.242, 0]}
              rotation={[
                pose === 'laptop-user' ? -0.92 : -0.18,
                pose === 'laptop-user' ? 0.16 : 0.05,
                0,
              ]}
            >
              <mesh geometry={FOREARM_GEO} material={jacketMat} castShadow />
              <group position={[0, -0.238, 0]}>
                <SculptedHand skinMat={skinMat} />
              </group>
            </group>
          </group>
        </group>

        {/* Right Arm (Seamless Shoulder Deltoid Blend + Sleeve + Hand + Flagship Smartphone) */}
        <group position={[0.158, 0.432, 0]}>
          <mesh material={jacketMat} castShadow>
            <sphereGeometry args={[0.056, 14, 14]} />
          </mesh>
          <group ref={rightShoulderRef} rotation={[-0.56, 0, 0.08]}>
            <mesh geometry={UPPER_ARM_GEO} material={jacketMat} castShadow />
            <group
              position={[0, -0.242, 0]}
              rotation={[
                pose === 'laptop-user' ? -0.92 : -0.82,
                pose === 'laptop-user' ? -0.16 : -0.34,
                0,
              ]}
            >
              <mesh geometry={FOREARM_GEO} material={jacketMat} castShadow />
              <group position={[0, -0.238, 0]}>
                <SculptedHand skinMat={skinMat} holdingPhone={pose !== 'laptop-user'} />
              </group>

              {(pose === 'bike-user' || pose === 'scooter-user' || pose === 'phone-user') && (
                <group position={[-0.02, -0.252, 0.028]} rotation={[Math.PI * 0.42, 0, 0.15]}>
                  <RealisticSmartphone chargingActive={chargingActive} />
                </group>
              )}
            </group>
          </group>
        </group>

        {/* Detailed Brushed Aluminum Laptop on Lap for Laptop 220V Scenario */}
        {pose === 'laptop-user' && (
          <group position={[0, 0.09, 0.27]}>
            <RoundedBox args={[0.33, 0.013, 0.22]} radius={0.006} smoothness={3} castShadow>
              <meshStandardMaterial color="#b9c3cf" metalness={0.86} roughness={0.24} />
            </RoundedBox>
            <mesh position={[0, 0.0075, -0.022]}>
              <boxGeometry args={[0.275, 0.003, 0.105]} />
              <meshStandardMaterial color="#151b24" roughness={0.52} metalness={0.35} />
            </mesh>
            <mesh position={[0, 0.0072, 0.065]}>
              <boxGeometry args={[0.105, 0.002, 0.058]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.55} roughness={0.28} />
            </mesh>
            <group position={[0, 0.007, -0.105]} rotation={[-0.34, 0, 0]}>
              <RoundedBox args={[0.33, 0.215, 0.007]} radius={0.005} smoothness={3} position={[0, 0.108, 0]} castShadow>
                <meshStandardMaterial color="#b9c3cf" metalness={0.86} roughness={0.24} />
              </RoundedBox>
              <mesh position={[0, 0.108, 0.0042]}>
                <planeGeometry args={[0.315, 0.198]} />
                <meshStandardMaterial color="#090d14" roughness={0.15} />
              </mesh>
              <mesh position={[0, 0.108, 0.0052]}>
                <planeGeometry args={[0.304, 0.188]} />
                <meshPhysicalMaterial
                  map={laptopTex}
                  emissiveMap={laptopTex}
                  emissive="#ffffff"
                  emissiveIntensity={chargingActive ? 1.15 : 0.45}
                  roughness={0.08}
                  clearcoat={0.9}
                  toneMapped={false}
                />
              </mesh>
            </group>
          </group>
        )}
      </group>
    </group>
  );
});
