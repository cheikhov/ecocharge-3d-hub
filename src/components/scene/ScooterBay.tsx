import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import { NORMAL_SUBTLE, useAnodizedBrushedMetalPbr } from '../../utils/pbrMaps';
import { createBaySignTexture } from '../../utils/textures';
import { HologramShield } from './CustomShaders';
import { EScooterModel } from './EScooterModel';
import { ColabVehicleGlb } from './ColabVehicleGlb';

export const ScooterBay: React.FC = () => {
  const { lang, scooter, powerOutage, tamperAlarm } = useStationStore();
  const signTex = useMemo(() => createBaySignTexture('scooter', lang), [lang]);
  const anodizedPbr = useAnodizedBrushedMetalPbr(1, 1);

  const leftJawRef = useRef<THREE.Mesh>(null);
  const rightJawRef = useRef<THREE.Mesh>(null);
  const scooterGroupRef = useRef<THREE.Group>(null);
  const frontWheelRef = useRef<THREE.Group>(null);
  const rearWheelRef = useRef<THREE.Group>(null);
  const chassisRef = useRef<THREE.Group>(null);
  const shieldRef = useRef<THREE.Group>(null);

  const prevZ = useRef(scooter.isParked ? 0.12 : 1.7);
  const settleTimer = useRef(1);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetJawX = scooter.clampClosed ? 0.065 : 0.19;
    if (leftJawRef.current) {
      leftJawRef.current.position.x = THREE.MathUtils.damp(leftJawRef.current.position.x, -targetJawX, 9, dt);
    }
    if (rightJawRef.current) {
      rightJawRef.current.position.x = THREE.MathUtils.damp(rightJawRef.current.position.x, targetJawX, 9, dt);
    }

    if (scooterGroupRef.current) {
      const targetZ = scooter.isParked ? 0.12 : 1.7;
      const nextZ = THREE.MathUtils.damp(scooterGroupRef.current.position.z, targetZ, 6.2, dt);
      const dz = nextZ - prevZ.current;
      prevZ.current = nextZ;
      scooterGroupRef.current.position.z = nextZ;
      scooterGroupRef.current.visible = nextZ < 1.56;

      const spin = dz / 0.14;
      if (frontWheelRef.current) frontWheelRef.current.rotation.x += spin;
      if (rearWheelRef.current) rearWheelRef.current.rotation.x += spin;

      if (chassisRef.current) {
        if (scooter.isParked && Math.abs(targetZ - nextZ) < 0.05) {
          settleTimer.current = Math.min(1, settleTimer.current + dt * 2.5);
          const dip = Math.exp(-settleTimer.current * 7) * Math.sin(settleTimer.current * 24) * 0.016;
          chassisRef.current.position.y = -Math.abs(dip);
        } else {
          settleTimer.current = 0;
          chassisRef.current.position.y = THREE.MathUtils.damp(chassisRef.current.position.y, 0, 10, dt);
        }
      }
    }

    if (shieldRef.current) {
      shieldRef.current.scale.setScalar(
        scooter.stage === 'charging' ? 1 + Math.sin(state.clock.elapsedTime * 3.5) * 0.045 : 1
      );
    }
  });

  const statusColor = tamperAlarm
    ? '#ef4444'
    : powerOutage && scooter.clampClosed
      ? '#f59e0b'
      : scooter.stage === 'detected'
        ? '#f59e0b'
        : scooter.stage === 'authorized' || scooter.stage === 'empty'
          ? '#38bdf8'
          : '#22c55e';

  const glowIntensity = powerOutage && !tamperAlarm ? 0.38 : 1.85;

  return (
    <group position={[1.36, 0.3, 0.14]}>
      {/* Overhead Suspended Anodized Sign */}
      <group position={[0, 2.02, -0.35]}>
        <RoundedBox args={[0.06, 0.9, 0.05]} radius={0.01} smoothness={2} position={[0, 0.45, -0.14]}>
          <meshStandardMaterial
            color="#202630"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
          />
        </RoundedBox>
        <RoundedBox args={[0.92, 0.34, 0.055]} radius={0.018} smoothness={3} castShadow>
          <meshStandardMaterial
            color="#1b212a"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
          />
        </RoundedBox>
        <mesh position={[0, 0, 0.03]}>
          <planeGeometry args={[0.88, 0.3]} />
          <meshStandardMaterial
            map={signTex}
            emissiveMap={signTex}
            emissive="#ffffff"
            emissiveIntensity={powerOutage ? 0.08 : 0.55}
          />
        </mesh>
      </group>

      {/* Narrow Anodized Brushed Floor Wheel Track */}
      <RoundedBox args={[0.42, 0.04, 1.56]} radius={0.012} smoothness={3} position={[0, 0.02, 0]} receiveShadow>
        <meshStandardMaterial
          color="#303845"
          map={anodizedPbr.map}
          normalMap={anodizedPbr.normalMap}
          normalScale={NORMAL_SUBTLE}
          roughnessMap={anodizedPbr.roughnessMap}
          metalness={0.85}
          roughness={0.28}
          envMapIntensity={1.2}
        />
      </RoundedBox>
      <mesh position={[0, 0.045, 0]}>
        <boxGeometry args={[0.2, 0.02, 1.52]} />
        <meshStandardMaterial color="#171c23" metalness={0.85} roughness={0.28} />
      </mesh>

      <mesh position={[-0.17, 0.048, 0]}>
        <boxGeometry args={[0.026, 0.02, 1.5]} />
        <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={glowIntensity} toneMapped={false} />
      </mesh>
      <mesh position={[0.17, 0.048, 0]}>
        <boxGeometry args={[0.026, 0.02, 1.5]} />
        <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={glowIntensity} toneMapped={false} />
      </mesh>

      {/* Twin Vertical Black Anodized Security Fins */}
      {[-0.28, 0.28].map((fx, idx) => (
        <group key={idx} position={[fx, 0.45, 0.16]}>
          <RoundedBox args={[0.09, 0.88, 0.72]} radius={0.02} smoothness={3} castShadow receiveShadow>
            <meshStandardMaterial
              color="#222832"
              map={anodizedPbr.map}
              normalMap={anodizedPbr.normalMap}
              normalScale={NORMAL_SUBTLE}
              roughnessMap={anodizedPbr.roughnessMap}
              metalness={0.85}
              roughness={0.28}
              envMapIntensity={1.25}
            />
          </RoundedBox>
          <mesh position={[0, 0, 0.365]}>
            <boxGeometry args={[0.042, 0.8, 0.018]} />
            <meshStandardMaterial color={statusColor} emissive={statusColor} emissiveIntensity={glowIntensity} toneMapped={false} />
          </mesh>
          <RoundedBox args={[0.096, 0.028, 0.73]} radius={0.008} smoothness={2} position={[0, 0.45, 0]}>
            <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.08 : 1.4} toneMapped={false} />
          </RoundedBox>
        </group>
      ))}

      {/* Automated Electromechanical Anodized Stem Clamp */}
      <RoundedBox ref={leftJawRef} args={[0.12, 0.12, 0.16]} radius={0.015} smoothness={3} position={[-0.065, 0.62, 0.43]} castShadow>
        <meshStandardMaterial color="#1c222b" metalness={0.85} roughness={0.28} />
      </RoundedBox>
      <RoundedBox ref={rightJawRef} args={[0.12, 0.12, 0.16]} radius={0.015} smoothness={3} position={[0.065, 0.62, 0.43]} castShadow>
        <meshStandardMaterial color="#1c222b" metalness={0.85} roughness={0.28} />
      </RoundedBox>

      {/* Proximity Presence Sensor */}
      <mesh position={[0, 0.056, 0.56]}>
        <boxGeometry args={[0.14, 0.015, 0.1]} />
        <meshStandardMaterial
          color={scooter.stage === 'detected' ? '#f59e0b' : statusColor}
          emissive={scooter.stage === 'detected' ? '#f59e0b' : statusColor}
          emissiveIntensity={1.7}
          toneMapped={false}
        />
      </mesh>

      {/* GLSL Holographic Scanline Shield + Padlock Badge */}
      <group ref={shieldRef} position={[0, 0.46, 0.62]}>
        <HologramShield color={statusColor} intensity={glowIntensity} scale={0.94} />
      </group>

      {/* 3D Electric Kick-Scooter (Colab Hunyuan3D GLB with procedural fallback) */}
      <group ref={scooterGroupRef} position={[0, 0.03, 0.12]}>
        <ColabVehicleGlb
          url="/models/escooter.glb"
          chassisRef={chassisRef}
          charging={scooter.stage === 'charging' && !powerOutage}
          ledPosition={[0, 0.88, 0.34]}
          fallback={
            <EScooterModel
              charging={scooter.stage === 'charging' && !powerOutage}
              frontWheelRef={frontWheelRef}
              rearWheelRef={rearWheelRef}
              chassisRef={chassisRef}
            />
          }
        />
      </group>
    </group>
  );
};
