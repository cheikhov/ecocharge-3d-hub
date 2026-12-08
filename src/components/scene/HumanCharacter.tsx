import React, { useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';

export type CharacterPose = 'bike-user' | 'scooter-user' | 'phone-user' | 'laptop-user';

interface HumanCharacterProps {
  pose: CharacterPose;
  position: [number, number, number];
  rotationY: number;
  jacketColor: string;
  pantsColor?: string;
  skinColor?: string;
  hairColor?: string;
  hasBackpack?: boolean;
  chargingActive?: boolean;
}

export const HumanCharacter: React.FC<HumanCharacterProps> = React.memo(({
  pose,
  position,
  rotationY,
  jacketColor,
  pantsColor = '#1e293b',
  skinColor = '#e2b49a',
  hairColor = '#1f2937',
  hasBackpack = false,
  chargingActive = true,
}) => {
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);

  const isSeated = pose === 'laptop-user';

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (torsoRef.current) {
      torsoRef.current.position.y = (isSeated ? 0.56 : 0.9) + Math.sin(t * 2.1) * 0.006;
    }
    if (headRef.current) {
      headRef.current.rotation.y = Math.sin(t * 0.9 + position[0]) * 0.1;
      headRef.current.rotation.x = pose === 'phone-user' || pose === 'laptop-user' ? 0.22 + Math.sin(t * 1.4) * 0.03 : Math.sin(t * 1.2) * 0.04;
    }
    if (rightArmRef.current) {
      if (pose === 'bike-user') {
        rightArmRef.current.rotation.x = -0.95 + Math.sin(t * 1.8) * 0.06;
      } else if (pose === 'scooter-user') {
        rightArmRef.current.rotation.x = -1.05 + Math.sin(t * 2.0) * 0.05;
      } else if (pose === 'phone-user') {
        rightArmRef.current.rotation.x = -1.12 + Math.sin(t * 1.5) * 0.03;
      } else {
        rightArmRef.current.rotation.x = -0.88 + Math.sin(t * 7.5) * 0.04;
      }
    }
    if (leftArmRef.current) {
      if (pose === 'laptop-user') {
        leftArmRef.current.rotation.x = -0.88 + Math.cos(t * 7.0) * 0.04;
      } else if (pose === 'phone-user') {
        leftArmRef.current.rotation.x = -0.92;
      } else {
        leftArmRef.current.rotation.x = 0.08 + Math.sin(t * 1.6) * 0.04;
      }
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* LEGS & SNEAKERS */}
      {isSeated ? (
        <group>
          {/* Seated thighs */}
          <mesh position={[-0.085, 0.52, 0.16]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <capsuleGeometry args={[0.062, 0.28, 8, 12]} />
            <meshStandardMaterial color={pantsColor} roughness={0.82} />
          </mesh>
          <mesh position={[0.085, 0.52, 0.16]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <capsuleGeometry args={[0.062, 0.28, 8, 12]} />
            <meshStandardMaterial color={pantsColor} roughness={0.82} />
          </mesh>
          {/* Seated shins */}
          <mesh position={[-0.085, 0.28, 0.34]} castShadow>
            <capsuleGeometry args={[0.054, 0.32, 8, 12]} />
            <meshStandardMaterial color={pantsColor} roughness={0.82} />
          </mesh>
          <mesh position={[0.085, 0.28, 0.34]} castShadow>
            <capsuleGeometry args={[0.054, 0.32, 8, 12]} />
            <meshStandardMaterial color={pantsColor} roughness={0.82} />
          </mesh>
          {/* Sneakers */}
          <RoundedBox args={[0.1, 0.075, 0.2]} radius={0.028} smoothness={3} position={[-0.085, 0.04, 0.39]} castShadow>
            <meshStandardMaterial color="#f1f5f9" roughness={0.65} />
          </RoundedBox>
          <RoundedBox args={[0.1, 0.075, 0.2]} radius={0.028} smoothness={3} position={[0.085, 0.04, 0.39]} castShadow>
            <meshStandardMaterial color="#f1f5f9" roughness={0.65} />
          </RoundedBox>
        </group>
      ) : (
        <group>
          {/* Standing Legs */}
          <mesh position={[-0.085, 0.45, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.68, 8, 12]} />
            <meshStandardMaterial color={pantsColor} roughness={0.82} />
          </mesh>
          <mesh position={[0.085, 0.45, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.68, 8, 12]} />
            <meshStandardMaterial color={pantsColor} roughness={0.82} />
          </mesh>
          {/* Sneakers */}
          <RoundedBox args={[0.1, 0.075, 0.2]} radius={0.028} smoothness={3} position={[-0.085, 0.04, 0.04]} castShadow>
            <meshStandardMaterial color="#f1f5f9" roughness={0.65} />
          </RoundedBox>
          <RoundedBox args={[0.1, 0.075, 0.2]} radius={0.028} smoothness={3} position={[0.085, 0.04, 0.04]} castShadow>
            <meshStandardMaterial color="#f1f5f9" roughness={0.65} />
          </RoundedBox>
        </group>
      )}

      {/* TORSO, HEAD & ARTICULATED ARMS */}
      <group ref={torsoRef} position={[0, isSeated ? 0.56 : 0.9, 0]}>
        {/* Sculpted Torso / Jacket */}
        <mesh position={[0, 0.24, 0]} castShadow>
          <capsuleGeometry args={[0.14, 0.28, 10, 16]} />
          <meshStandardMaterial color={jacketColor} roughness={0.72} />
        </mesh>

        {/* Optional Modern Minimalist Backpack */}
        {hasBackpack && (
          <RoundedBox args={[0.24, 0.34, 0.13]} radius={0.045} smoothness={3} position={[0, 0.26, -0.14]} castShadow>
            <meshStandardMaterial color="#18181b" roughness={0.75} />
          </RoundedBox>
        )}

        {/* Neck & Head */}
        <group ref={headRef} position={[0, 0.54, 0]}>
          <mesh position={[0, -0.05, 0]}>
            <cylinderGeometry args={[0.045, 0.052, 0.08, 12]} />
            <meshStandardMaterial color={skinColor} roughness={0.68} />
          </mesh>
          <mesh position={[0, 0.07, 0]} castShadow>
            <sphereGeometry args={[0.112, 20, 20]} />
            <meshStandardMaterial color={skinColor} roughness={0.68} />
          </mesh>
          {/* Sculpted Hair Cap */}
          <mesh position={[0, 0.11, -0.02]} castShadow>
            <sphereGeometry args={[0.116, 18, 18, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color={hairColor} roughness={0.85} />
          </mesh>
        </group>

        {/* Left Arm */}
        <group ref={leftArmRef} position={[-0.17, 0.41, 0]}>
          <mesh>
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshStandardMaterial color={jacketColor} roughness={0.72} />
          </mesh>
          <mesh position={[0, -0.19, 0]} castShadow>
            <capsuleGeometry args={[0.046, 0.34, 8, 12]} />
            <meshStandardMaterial color={jacketColor} roughness={0.72} />
          </mesh>
          <mesh position={[0, -0.4, 0]}>
            <sphereGeometry args={[0.042, 12, 12]} />
            <meshStandardMaterial color={skinColor} roughness={0.68} />
          </mesh>
        </group>

        {/* Right Arm + Smartphone / NFC Prop */}
        <group ref={rightArmRef} position={[0.17, 0.41, 0]}>
          <mesh>
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshStandardMaterial color={jacketColor} roughness={0.72} />
          </mesh>
          <mesh position={[0, -0.19, 0]} castShadow>
            <capsuleGeometry args={[0.046, 0.34, 8, 12]} />
            <meshStandardMaterial color={jacketColor} roughness={0.72} />
          </mesh>
          <mesh position={[0, -0.4, 0]}>
            <sphereGeometry args={[0.042, 12, 12]} />
            <meshStandardMaterial color={skinColor} roughness={0.68} />
          </mesh>

          {/* 3D Smartphone in hand for Bike (NFC), Scooter (QR), and Phone (USB-C) scenarios */}
          {(pose === 'bike-user' || pose === 'scooter-user' || pose === 'phone-user') && (
            <group position={[-0.04, -0.42, 0.08]} rotation={[Math.PI * 0.38, 0, 0]}>
              <RoundedBox args={[0.08, 0.15, 0.012]} radius={0.008} smoothness={2} castShadow>
                <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.25} />
              </RoundedBox>
              <mesh position={[0, 0, 0.007]}>
                <planeGeometry args={[0.068, 0.132]} />
                <meshStandardMaterial
                  color={chargingActive ? '#38bdf8' : '#22c55e'}
                  emissive={chargingActive ? '#38bdf8' : '#22c55e'}
                  emissiveIntensity={1.6}
                  toneMapped={false}
                />
              </mesh>
            </group>
          )}
        </group>

        {/* Open 3D Aluminum Laptop on Lap for Laptop 220V Scenario */}
        {pose === 'laptop-user' && (
          <group position={[0, 0.04, 0.36]}>
            {/* Laptop Base */}
            <RoundedBox args={[0.34, 0.014, 0.23]} radius={0.006} smoothness={2} castShadow>
              <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
            </RoundedBox>
            {/* Keyboard dark well */}
            <mesh position={[0, 0.008, -0.02]}>
              <boxGeometry args={[0.28, 0.003, 0.12]} />
              <meshStandardMaterial color="#111827" roughness={0.6} />
            </mesh>
            {/* Open Tilted Display Lid */}
            <group position={[0, 0.007, -0.11]} rotation={[-0.36, 0, 0]}>
              <RoundedBox args={[0.34, 0.22, 0.008]} radius={0.005} smoothness={2} position={[0, 0.11, 0]} castShadow>
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
              </RoundedBox>
              {/* Glowing Laptop Screen */}
              <mesh position={[0, 0.11, 0.006]}>
                <planeGeometry args={[0.31, 0.19]} />
                <meshStandardMaterial
                  color="#bae6fd"
                  emissive={chargingActive ? '#38bdf8' : '#64748b'}
                  emissiveIntensity={chargingActive ? 1.35 : 0.4}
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
