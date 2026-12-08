import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import { NORMAL_MED, NORMAL_SOFT, useCachedImagePbrSet } from '../../utils/pbrMaps';
import { createBaySignTexture } from '../../utils/textures';
import { HologramShield } from './CustomShaders';
import { EBikeModel } from './EBikeModel';

export const BikeBay: React.FC = () => {
  const { lang, bike, powerOutage, tamperAlarm } = useStationStore();
  const signTex = useMemo(() => createBaySignTexture('bike', lang), [lang]);
  const metalPbr = useCachedImagePbrSet('/textures/brushed_metal_albedo.jpg', {
    strength: 1.5,
    invertRoughness: true,
    repeatX: 1,
    repeatY: 1,
    roughnessMin: 0.22,
    roughnessMax: 0.48,
    fallbackColor: '#64748b',
  });

  const leftJawRef = useRef<THREE.Mesh>(null);
  const rightJawRef = useRef<THREE.Mesh>(null);
  const bikeGroupRef = useRef<THREE.Group>(null);
  const frontWheelRef = useRef<THREE.Group>(null);
  const rearWheelRef = useRef<THREE.Group>(null);
  const chassisRef = useRef<THREE.Group>(null);
  const shieldRef = useRef<THREE.Group>(null);

  const prevZ = useRef(bike.isParked ? 0.04 : 1.75);
  const settleTimer = useRef(1);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);

    const targetJawX = bike.clampClosed ? 0.095 : 0.24;
    if (leftJawRef.current) {
      leftJawRef.current.position.x = THREE.MathUtils.damp(leftJawRef.current.position.x, -targetJawX, 9, dt);
    }
    if (rightJawRef.current) {
      rightJawRef.current.position.x = THREE.MathUtils.damp(rightJawRef.current.position.x, targetJawX, 9, dt);
    }

    if (bikeGroupRef.current) {
      const targetZ = bike.isParked ? 0.04 : 1.75;
      const nextZ = THREE.MathUtils.damp(bikeGroupRef.current.position.z, targetZ, 6.2, dt);
      const dz = nextZ - prevZ.current;
      prevZ.current = nextZ;
      bikeGroupRef.current.position.z = nextZ;
      bikeGroupRef.current.visible = nextZ < 1.62;

      // Wheel-roll coupling: angle = linear travel / tire radius (0.36m)
      const spin = dz / 0.36;
      if (frontWheelRef.current) frontWheelRef.current.rotation.x += spin;
      if (rearWheelRef.current) rearWheelRef.current.rotation.x += spin;

      // Damped spring suspension dip upon reaching the dock stop
      if (chassisRef.current) {
        if (bike.isParked && Math.abs(targetZ - nextZ) < 0.06) {
          settleTimer.current = Math.min(1, settleTimer.current + dt * 2.4);
          const dip = Math.exp(-settleTimer.current * 7) * Math.sin(settleTimer.current * 24) * 0.022;
          chassisRef.current.position.y = -Math.abs(dip);
        } else {
          settleTimer.current = 0;
          chassisRef.current.position.y = THREE.MathUtils.damp(chassisRef.current.position.y, 0, 10, dt);
        }
      }
    }

    if (shieldRef.current) {
      shieldRef.current.scale.setScalar(
        bike.stage === 'charging' ? 1 + Math.sin(state.clock.elapsedTime * 3.5) * 0.045 : 1
      );
    }
  });

  const statusColor = tamperAlarm
    ? '#ef4444'
    : powerOutage && bike.clampClosed
      ? '#f59e0b'
      : bike.stage === 'detected'
        ? '#f59e0b'
        : bike.stage === 'authorized' || bike.stage === 'empty'
          ? '#38bdf8'
          : '#22c55e';

  const glowIntensity = powerOutage && !tamperAlarm ? 0.45 : 2.3;

  return (
    <group position={[-1.44, 0.3, 0.14]}>
      {/* Overhead Suspended Sign */}
      <group position={[0, 2.02, -0.35]}>
        <mesh position={[0, 0.45, -0.14]}>
          <boxGeometry args={[0.06, 0.9, 0.05]} />
          <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
        </mesh>
        <RoundedBox args={[0.92, 0.34, 0.055]} radius={0.016} smoothness={3} castShadow>
          <meshStandardMaterial color="#181e24" metalness={0.5} roughness={0.4} />
        </RoundedBox>
        <mesh position={[0, 0, 0.03]}>
          <planeGeometry args={[0.88, 0.3]} />
          <meshStandardMaterial
            map={signTex}
            emissiveMap={signTex}
            emissive="#ffffff"
            emissiveIntensity={powerOutage ? 0.1 : 0.45}
          />
        </mesh>
      </group>

      {/* Floor Metallic Wheel Channel */}
      <RoundedBox args={[0.42, 0.04, 1.56]} radius={0.01} smoothness={2} position={[0, 0.02, 0]} receiveShadow>
        <meshStandardMaterial
          color="#94a3b8"
          map={metalPbr.map}
          normalMap={metalPbr.normalMap}
          normalScale={NORMAL_SOFT}
          roughnessMap={metalPbr.roughnessMap}
          metalness={0.78}
          roughness={0.32}
        />
      </RoundedBox>
      <mesh position={[0, 0.045, 0]}>
        <boxGeometry args={[0.16, 0.02, 1.52]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.45} />
      </mesh>

      {/* Glowing Side Rail LED Strips */}
      <mesh position={[-0.17, 0.048, 0]}>
        <boxGeometry args={[0.028, 0.02, 1.5]} />
        <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={glowIntensity} toneMapped={false} />
      </mesh>
      <mesh position={[0.17, 0.048, 0]}>
        <boxGeometry args={[0.028, 0.02, 1.5]} />
        <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={glowIntensity} toneMapped={false} />
      </mesh>

      {/* Beveled Steel Security Side Walls */}
      {[-0.36, 0.36].map((wx, idx) => (
        <group key={idx} position={[wx, 0.45, 0.25]}>
          <RoundedBox args={[0.1, 0.88, 0.82]} radius={0.018} smoothness={2} castShadow receiveShadow>
            <meshStandardMaterial
              color="#556272"
              map={metalPbr.map}
              normalMap={metalPbr.normalMap}
              normalScale={NORMAL_MED}
              roughnessMap={metalPbr.roughnessMap}
              metalness={0.75}
              roughness={0.36}
            />
          </RoundedBox>
          <mesh position={[0, 0, 0.415]}>
            <boxGeometry args={[0.045, 0.8, 0.018]} />
            <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={glowIntensity} toneMapped={false} />
          </mesh>
          <RoundedBox args={[0.11, 0.035, 0.84]} radius={0.01} smoothness={2} position={[0, 0.45, 0]}>
            <meshStandardMaterial color="#22c55e" roughness={0.4} metalness={0.3} />
          </RoundedBox>
        </group>
      ))}

      {/* Animated Electromechanical Clamping Jaws */}
      <RoundedBox ref={leftJawRef} args={[0.14, 0.16, 0.24]} radius={0.015} smoothness={2} position={[-0.095, 0.42, 0.42]} castShadow>
        <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.25} />
      </RoundedBox>
      <RoundedBox ref={rightJawRef} args={[0.14, 0.16, 0.24]} radius={0.015} smoothness={2} position={[0.095, 0.42, 0.42]} castShadow>
        <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.25} />
      </RoundedBox>

      {/* Proximity Presence Sensor Pad */}
      <mesh position={[0, 0.056, 0.56]}>
        <boxGeometry args={[0.14, 0.015, 0.1]} />
        <meshStandardMaterial
          color={bike.stage === 'detected' ? '#f59e0b' : statusColor}
          emissive={bike.stage === 'detected' ? '#f59e0b' : statusColor}
          emissiveIntensity={2.0}
          toneMapped={false}
        />
      </mesh>

      {/* GLSL Holographic Scanline Shield + Padlock Badge */}
      <group ref={shieldRef} position={[0, 0.46, 0.68]}>
        <HologramShield color={statusColor} intensity={glowIntensity} />
      </group>

      {/* 3D Electric Mountain Bike with Wheel Kinematics */}
      <group ref={bikeGroupRef} position={[0, 0.03, 0.04]}>
        <EBikeModel
          charging={bike.stage === 'charging' && !powerOutage}
          frontWheelRef={frontWheelRef}
          rearWheelRef={rearWheelRef}
          chassisRef={chassisRef}
        />
      </group>
    </group>
  );
};
