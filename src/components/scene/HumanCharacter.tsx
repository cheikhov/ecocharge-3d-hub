import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';

export type CharacterPose = 'bike-user' | 'scooter-user' | 'phone-user' | 'laptop-user';

interface HumanCharacterProps {
  pose: CharacterPose;
  position: [number, number, number];
  rotationY: number;
  jacketColor?: string;
  pantsColor?: string;
  skinColor?: string;
  hairColor?: string;
  hasBackpack?: boolean;
  chargingActive?: boolean;
}

// Shared sculpted architectural scale-figure geometries (built once, zero per-instance allocation)
function buildTorsoSilhouetteGeo(): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve([
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.132, 0.02),
    new THREE.Vector2(0.138, 0.09),
    new THREE.Vector2(0.118, 0.21),
    new THREE.Vector2(0.146, 0.36),
    new THREE.Vector2(0.156, 0.44),
    new THREE.Vector2(0.092, 0.5),
    new THREE.Vector2(0.044, 0.54),
    new THREE.Vector2(0.041, 0.59),
    new THREE.Vector2(0.001, 0.6),
  ]);
  const geo = new THREE.LatheGeometry(curve.getPoints(22), 22);
  // Natural anatomical elliptical torso cross-section (broader shoulders X, slender profile Z)
  geo.scale(1.16, 1.0, 0.74);
  geo.computeVertexNormals();
  return geo;
}

function buildSculptedHeadGeo(): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve([
    new THREE.Vector2(0.001, -0.105),
    new THREE.Vector2(0.056, -0.09),
    new THREE.Vector2(0.086, -0.03),
    new THREE.Vector2(0.096, 0.04),
    new THREE.Vector2(0.084, 0.1),
    new THREE.Vector2(0.042, 0.132),
    new THREE.Vector2(0.001, 0.14),
  ]);
  const geo = new THREE.LatheGeometry(curve.getPoints(18), 20);
  geo.scale(0.92, 1.0, 1.04);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a smooth tapered limb segment pivoting from joint origin (0, 0, 0) downward to (0, -len, 0).
 */
function buildTaperedLimbGeo(rTop: number, rMid: number, rBot: number, len: number): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve([
    new THREE.Vector2(0.001, rTop * 0.85),
    new THREE.Vector2(rTop * 0.92, rTop * 0.35),
    new THREE.Vector2(rTop, -0.02),
    new THREE.Vector2(rMid, -len * 0.48),
    new THREE.Vector2(rBot, -len * 0.94),
    new THREE.Vector2(rBot * 0.72, -len),
    new THREE.Vector2(0.001, -len - rBot * 0.45),
  ]);
  const geo = new THREE.LatheGeometry(curve.getPoints(16), 16);
  geo.computeVertexNormals();
  return geo;
}

const TORSO_GEO = buildTorsoSilhouetteGeo();
const HEAD_GEO = buildSculptedHeadGeo();
const STANDING_LEG_GEO = buildTaperedLimbGeo(0.078, 0.062, 0.046, 0.84);
const THIGH_GEO = buildTaperedLimbGeo(0.078, 0.068, 0.056, 0.38);
const SHIN_GEO = buildTaperedLimbGeo(0.056, 0.05, 0.042, 0.42);
const UPPER_ARM_GEO = buildTaperedLimbGeo(0.052, 0.045, 0.039, 0.27);
const FOREARM_GEO = buildTaperedLimbGeo(0.039, 0.035, 0.03, 0.25);

/**
 * Sleek, minimalist frosted architectural scale figure (studio maquette / architectural visualization style)
 * paired with crisp anodized & illuminated interactive device props (Smartphone / Laptop).
 */
export const HumanCharacter: React.FC<HumanCharacterProps> = React.memo(({
  pose,
  position,
  rotationY,
  hasBackpack = false,
  chargingActive = true,
}) => {
  const upperBodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const rightShoulderRef = useRef<THREE.Group>(null);
  const leftShoulderRef = useRef<THREE.Group>(null);

  const isSeated = pose === 'laptop-user';

  // Subtle frosted alabaster/ice-pearl material matching high-end architectural product renders
  const frostedMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#eef3f8',
        roughness: 0.26,
        metalness: 0.04,
        clearcoat: 0.48,
        clearcoatRoughness: 0.3,
        sheen: 0.65,
        sheenRoughness: 0.35,
        sheenColor: new THREE.Color('#ffffff'),
        emissive: new THREE.Color('#cad6e4'),
        emissiveIntensity: 0.09,
        envMapIntensity: 1.15,
      }),
    []
  );

  const frostedAccentMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#dde5ef',
        roughness: 0.3,
        metalness: 0.06,
        clearcoat: 0.4,
        clearcoatRoughness: 0.34,
        emissive: new THREE.Color('#bfcddc'),
        emissiveIntensity: 0.07,
        envMapIntensity: 1.1,
      }),
    []
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const baseHipY = isSeated ? 0.51 : 0.86;
    if (upperBodyRef.current) {
      upperBodyRef.current.position.y = baseHipY + Math.sin(t * 1.6 + position[0]) * 0.004;
    }
    if (headRef.current) {
      headRef.current.rotation.y = Math.sin(t * 0.75 + position[0]) * 0.07;
      headRef.current.rotation.x =
        pose === 'phone-user' || pose === 'laptop-user'
          ? 0.24 + Math.sin(t * 1.2) * 0.02
          : 0.1 + Math.sin(t * 1.1) * 0.025;
    }
    if (rightShoulderRef.current) {
      if (pose === 'bike-user') {
        rightShoulderRef.current.rotation.x = -0.44 + Math.sin(t * 1.5) * 0.035;
      } else if (pose === 'scooter-user') {
        rightShoulderRef.current.rotation.x = -0.48 + Math.sin(t * 1.7) * 0.035;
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
      {/* SCULPTED ARCHITECTURAL LOWER BODY */}
      {isSeated ? (
        <group>
          {/* Seated thighs extending forward from stool */}
          <mesh
            geometry={THIGH_GEO}
            material={frostedMat}
            position={[-0.088, 0.54, 0.02]}
            rotation={[-Math.PI / 2 + 0.06, 0, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={THIGH_GEO}
            material={frostedMat}
            position={[0.088, 0.54, 0.02]}
            rotation={[-Math.PI / 2 + 0.06, 0, 0]}
            castShadow
            receiveShadow
          />
          {/* Seated shins descending cleanly to plinth */}
          <mesh
            geometry={SHIN_GEO}
            material={frostedMat}
            position={[-0.088, 0.51, 0.39]}
            rotation={[0.05, 0, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={SHIN_GEO}
            material={frostedMat}
            position={[0.088, 0.51, 0.39]}
            rotation={[-0.02, 0, 0]}
            castShadow
            receiveShadow
          />
          {/* Minimalist sculpted architectural shoes */}
          <RoundedBox
            args={[0.088, 0.058, 0.19]}
            radius={0.026}
            smoothness={3}
            position={[-0.088, 0.032, 0.44]}
            material={frostedAccentMat}
            castShadow
          />
          <RoundedBox
            args={[0.088, 0.058, 0.19]}
            radius={0.026}
            smoothness={3}
            position={[0.088, 0.032, 0.42]}
            material={frostedAccentMat}
            castShadow
          />
        </group>
      ) : (
        <group>
          {/* Natural architectural contrapposto standing legs */}
          <mesh
            geometry={STANDING_LEG_GEO}
            material={frostedMat}
            position={[-0.084, 0.88, 0]}
            rotation={[0.03, 0, -0.015]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={STANDING_LEG_GEO}
            material={frostedMat}
            position={[0.084, 0.88, -0.015]}
            rotation={[-0.04, 0, 0.018]}
            castShadow
            receiveShadow
          />
          {/* Minimalist sculpted architectural shoes */}
          <RoundedBox
            args={[0.088, 0.058, 0.195]}
            radius={0.026}
            smoothness={3}
            position={[-0.086, 0.032, 0.045]}
            material={frostedAccentMat}
            castShadow
          />
          <RoundedBox
            args={[0.088, 0.058, 0.195]}
            radius={0.026}
            smoothness={3}
            position={[0.088, 0.032, 0.015]}
            rotation={[0, 0.08, 0]}
            material={frostedAccentMat}
            castShadow
          />
        </group>
      )}

      {/* SCULPTED TORSO, HEAD & CONTINUOUS TAPERED ARMS */}
      <group ref={upperBodyRef} position={[0, isSeated ? 0.51 : 0.86, 0]}>
        <mesh geometry={TORSO_GEO} material={frostedMat} castShadow receiveShadow />

        {/* Minimalist Frosted Architectural Commuter Pack */}
        {hasBackpack && (
          <RoundedBox
            args={[0.23, 0.33, 0.11]}
            radius={0.044}
            smoothness={3}
            position={[0, 0.3, -0.13]}
            material={frostedAccentMat}
            castShadow
          />
        )}

        {/* Featureless Sculpted Ovoid Architectural Head */}
        <group ref={headRef} position={[0, 0.68, 0.01]}>
          <mesh geometry={HEAD_GEO} material={frostedMat} castShadow receiveShadow />
        </group>

        {/* Left Sculpted Arm (Upper Arm + Articulated Forearm) */}
        <group
          ref={leftShoulderRef}
          position={[-0.175, 0.44, 0]}
          rotation={[0, 0, -0.06]}
        >
          <mesh geometry={UPPER_ARM_GEO} material={frostedMat} castShadow />
          <group
            position={[0, -0.26, 0]}
            rotation={[
              pose === 'laptop-user' ? -0.92 : -0.18,
              pose === 'laptop-user' ? 0.16 : 0.05,
              0,
            ]}
          >
            <mesh geometry={FOREARM_GEO} material={frostedMat} castShadow />
          </group>
        </group>

        {/* Right Sculpted Arm + Interactive 3D Smartphone */}
        <group
          ref={rightShoulderRef}
          position={[0.175, 0.44, 0]}
          rotation={[-0.56, 0, 0.06]}
        >
          <mesh geometry={UPPER_ARM_GEO} material={frostedMat} castShadow />
          <group
            position={[0, -0.26, 0]}
            rotation={[
              pose === 'laptop-user' ? -0.92 : -0.82,
              pose === 'laptop-user' ? -0.16 : -0.34,
              0,
            ]}
          >
            <mesh geometry={FOREARM_GEO} material={frostedMat} castShadow />

            {/* Anodized 3D Smartphone in Hand for Bike (NFC), Scooter (QR), and Phone (USB-C) Scenarios */}
            {(pose === 'bike-user' || pose === 'scooter-user' || pose === 'phone-user') && (
              <group position={[-0.02, -0.26, 0.03]} rotation={[Math.PI * 0.42, 0, 0.15]}>
                <RoundedBox args={[0.076, 0.146, 0.011]} radius={0.008} smoothness={3} castShadow>
                  <meshStandardMaterial color="#181e27" metalness={0.85} roughness={0.26} />
                </RoundedBox>
                <mesh position={[0, 0, 0.0065]}>
                  <planeGeometry args={[0.066, 0.13]} />
                  <meshStandardMaterial
                    color={chargingActive ? '#38bdf8' : '#22c55e'}
                    emissive={chargingActive ? '#38bdf8' : '#22c55e'}
                    emissiveIntensity={1.65}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            )}
          </group>
        </group>

        {/* Open 3D Brushed Aluminum Laptop on Lap for Laptop 220V Scenario */}
        {pose === 'laptop-user' && (
          <group position={[0, 0.09, 0.27]}>
            <RoundedBox args={[0.33, 0.013, 0.22]} radius={0.006} smoothness={3} castShadow>
              <meshStandardMaterial color="#cfd7e2" metalness={0.86} roughness={0.24} />
            </RoundedBox>
            <mesh position={[0, 0.0075, -0.015]}>
              <boxGeometry args={[0.27, 0.003, 0.115]} />
              <meshStandardMaterial color="#151b24" roughness={0.5} metalness={0.4} />
            </mesh>
            <group position={[0, 0.007, -0.105]} rotation={[-0.34, 0, 0]}>
              <RoundedBox args={[0.33, 0.215, 0.008]} radius={0.005} smoothness={3} position={[0, 0.108, 0]} castShadow>
                <meshStandardMaterial color="#cfd7e2" metalness={0.86} roughness={0.24} />
              </RoundedBox>
              <mesh position={[0, 0.108, 0.0055]}>
                <planeGeometry args={[0.305, 0.188]} />
                <meshStandardMaterial
                  color="#bae6fd"
                  emissive={chargingActive ? '#38bdf8' : '#64748b'}
                  emissiveIntensity={chargingActive ? 1.45 : 0.4}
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
