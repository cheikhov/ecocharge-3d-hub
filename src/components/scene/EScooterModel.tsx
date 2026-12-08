import React from 'react';
import * as THREE from 'three';

export interface EScooterProps {
  charging?: boolean;
  frontWheelRef?: React.RefObject<THREE.Group>;
  rearWheelRef?: React.RefObject<THREE.Group>;
  chassisRef?: React.RefObject<THREE.Group>;
}

export const EScooterModel: React.FC<EScooterProps> = React.memo(({
  charging = false,
  frontWheelRef,
  rearWheelRef,
  chassisRef,
}) => {
  return (
    <group>
      {/* Front Wheel */}
      <group position={[0, 0.14, 0.42]}>
        <group ref={frontWheelRef}>
          <group rotation={[0, Math.PI / 2, 0]}>
            <mesh castShadow>
              <torusGeometry args={[0.11, 0.032, 10, 22]} />
              <meshStandardMaterial color="#171717" roughness={0.85} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.075, 0.075, 0.055, 16]} />
              <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
            </mesh>
          </group>
        </group>
      </group>

      {/* Rear Wheel */}
      <group position={[0, 0.14, -0.4]}>
        <group ref={rearWheelRef}>
          <group rotation={[0, Math.PI / 2, 0]}>
            <mesh castShadow>
              <torusGeometry args={[0.11, 0.032, 10, 22]} />
              <meshStandardMaterial color="#171717" roughness={0.85} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.075, 0.075, 0.055, 16]} />
              <meshStandardMaterial color="#ef4444" metalness={0.65} roughness={0.3} />
            </mesh>
          </group>
        </group>
      </group>

      {/* Chassis + Stem */}
      <group ref={chassisRef}>
        <mesh position={[0, 0.16, 0.01]} castShadow receiveShadow>
          <boxGeometry args={[0.19, 0.055, 0.66]} />
          <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.19, 0.01]}>
          <boxGeometry args={[0.165, 0.008, 0.6]} />
          <meshStandardMaterial color="#090d12" roughness={0.95} />
        </mesh>
        <mesh position={[0.098, 0.16, 0.01]}>
          <boxGeometry args={[0.008, 0.018, 0.54]} />
          <meshStandardMaterial
            color={charging ? '#4ade80' : '#22c55e'}
            emissive={charging ? '#22c55e' : '#000000'}
            emissiveIntensity={charging ? 1.8 : 0}
          />
        </mesh>
        <mesh position={[-0.098, 0.16, 0.01]}>
          <boxGeometry args={[0.008, 0.018, 0.54]} />
          <meshStandardMaterial
            color={charging ? '#4ade80' : '#22c55e'}
            emissive={charging ? '#22c55e' : '#000000'}
            emissiveIntensity={charging ? 1.8 : 0}
          />
        </mesh>

        <mesh position={[0, 0.25, 0.35]} rotation={[0.55, 0, 0]} castShadow>
          <boxGeometry args={[0.07, 0.24, 0.07]} />
          <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.68, 0.31]} rotation={[-0.14, 0, 0]} castShadow>
          <cylinderGeometry args={[0.026, 0.03, 0.94, 12]} />
          <meshStandardMaterial color="#181e24" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.23, 0.39]} rotation={[-0.14, 0, 0]}>
          <boxGeometry args={[0.09, 0.2, 0.05]} />
          <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.13, 0.24]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.016, 0.016, 0.48, 10]} />
          <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.35} />
        </mesh>
        <mesh position={[-0.2, 1.13, 0.24]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.022, 0.022, 0.11, 10]} />
          <meshStandardMaterial color="#111827" roughness={0.85} />
        </mesh>
        <mesh position={[0.2, 1.13, 0.24]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.022, 0.022, 0.11, 10]} />
          <meshStandardMaterial color="#111827" roughness={0.85} />
        </mesh>
        <mesh position={[0, 1.15, 0.245]} rotation={[-0.4, 0, 0]}>
          <boxGeometry args={[0.075, 0.04, 0.02]} />
          <meshStandardMaterial color="#0ea5e9" emissive="#0284c7" emissiveIntensity={0.8} />
        </mesh>
        <mesh position={[0, 1.07, 0.27]}>
          <cylinderGeometry args={[0.018, 0.018, 0.03, 10]} />
          <meshStandardMaterial color="#fef9c3" emissive="#fde047" emissiveIntensity={0.8} />
        </mesh>
      </group>
    </group>
  );
});
