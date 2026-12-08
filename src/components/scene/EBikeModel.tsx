import React, { useMemo } from 'react';
import * as THREE from 'three';

const BikeWheel = React.forwardRef<THREE.Group, { position: [number, number, number]; isRear?: boolean }>(
  ({ position, isRear = false }, ref) => {
    const spokes = useMemo(() => Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI), []);
    return (
      <group position={position}>
        <group ref={ref}>
          <group rotation={[0, Math.PI / 2, 0]}>
            <mesh castShadow>
              <torusGeometry args={[0.32, 0.042, 12, 32]} />
              <meshStandardMaterial color="#171717" roughness={0.85} />
            </mesh>
            <mesh>
              <torusGeometry args={[0.275, 0.015, 8, 28]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.28} />
            </mesh>
            <mesh position={[0, 0, 0.032]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.095, 0.095, 0.006, 20]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[isRear ? 0.07 : 0.032, isRear ? 0.07 : 0.032, 0.09, 16]} />
              <meshStandardMaterial color={isRear ? '#1e293b' : '#64748b'} metalness={0.85} roughness={0.3} />
            </mesh>
            {spokes.map((angle, i) => (
              <mesh key={i} rotation={[0, 0, angle]}>
                <cylinderGeometry args={[0.003, 0.003, 0.54, 4]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.3} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    );
  }
);

function TubeSegment({
  start,
  end,
  radius = 0.022,
  color = '#1e293b',
}: {
  start: [number, number, number];
  end: [number, number, number];
  radius?: number;
  color?: string;
}) {
  const { pos, quat, len } = useMemo(() => {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const dir = b.clone().sub(a);
    const length = dir.length();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return { pos: [mid.x, mid.y, mid.z] as [number, number, number], quat: q, len: length };
  }, [start, end]);

  return (
    <mesh position={pos} quaternion={quat} castShadow>
      <cylinderGeometry args={[radius, radius, len, 10]} />
      <meshStandardMaterial color={color} metalness={0.65} roughness={0.28} />
    </mesh>
  );
}

export interface EBikeProps {
  charging?: boolean;
  frontWheelRef?: React.RefObject<THREE.Group>;
  rearWheelRef?: React.RefObject<THREE.Group>;
  chassisRef?: React.RefObject<THREE.Group>;
}

export const EBikeModel: React.FC<EBikeProps> = React.memo(({
  charging = false,
  frontWheelRef,
  rearWheelRef,
  chassisRef,
}) => {
  return (
    <group>
      <BikeWheel ref={frontWheelRef} position={[0, 0.36, 0.54]} />
      <BikeWheel ref={rearWheelRef} position={[0, 0.36, -0.54]} isRear />

      <group ref={chassisRef}>
        <TubeSegment start={[0, 0.38, -0.06]} end={[0, 0.86, -0.2]} radius={0.024} color="#181e24" />
        <TubeSegment start={[0, 0.84, -0.18]} end={[0, 0.9, 0.33]} radius={0.024} color="#16a34a" />
        <TubeSegment start={[0, 0.4, -0.04]} end={[0, 0.82, 0.34]} radius={0.042} color="#111827" />
        <TubeSegment start={[0.036, 0.48, 0.04]} end={[0.036, 0.76, 0.28]} radius={0.008} color={charging ? '#4ade80' : '#22c55e'} />
        <TubeSegment start={[-0.036, 0.48, 0.04]} end={[-0.036, 0.76, 0.28]} radius={0.008} color={charging ? '#4ade80' : '#22c55e'} />

        <TubeSegment start={[0.035, 0.38, -0.06]} end={[0.045, 0.36, -0.54]} radius={0.015} color="#1f2937" />
        <TubeSegment start={[-0.035, 0.38, -0.06]} end={[-0.045, 0.36, -0.54]} radius={0.015} color="#1f2937" />
        <TubeSegment start={[0.03, 0.82, -0.18]} end={[0.045, 0.36, -0.54]} radius={0.013} color="#16a34a" />
        <TubeSegment start={[-0.03, 0.82, -0.18]} end={[-0.045, 0.36, -0.54]} radius={0.013} color="#16a34a" />

        <TubeSegment start={[0, 0.78, 0.36]} end={[0, 0.98, 0.29]} radius={0.028} color="#1e293b" />
        <TubeSegment start={[0.055, 0.82, 0.35]} end={[0.055, 0.36, 0.54]} radius={0.019} color="#334155" />
        <TubeSegment start={[-0.055, 0.82, 0.35]} end={[-0.055, 0.36, 0.54]} radius={0.019} color="#334155" />
        <mesh position={[0, 0.76, 0.37]} rotation={[0.35, 0, 0]}>
          <boxGeometry args={[0.14, 0.035, 0.05]} />
          <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} />
        </mesh>

        <TubeSegment start={[0, 0.98, 0.29]} end={[0, 1.07, 0.32]} radius={0.018} color="#1e293b" />
        <mesh position={[0, 1.07, 0.32]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.014, 0.014, 0.62, 10]} />
          <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.35} />
        </mesh>
        <mesh position={[-0.27, 1.07, 0.32]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.02, 0.02, 0.12, 10]} />
          <meshStandardMaterial color="#18181b" roughness={0.9} />
        </mesh>
        <mesh position={[0.27, 1.07, 0.32]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.02, 0.02, 0.12, 10]} />
          <meshStandardMaterial color="#18181b" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.96, 0.36]}>
          <cylinderGeometry args={[0.024, 0.028, 0.04, 12]} />
          <meshStandardMaterial color="#e2e8f0" emissive="#fef08a" emissiveIntensity={0.8} />
        </mesh>

        <TubeSegment start={[0, 0.86, -0.2]} end={[0, 1.02, -0.25]} radius={0.016} color="#475569" />
        <mesh position={[0, 1.04, -0.26]} rotation={[0.08, 0, 0]} castShadow>
          <boxGeometry args={[0.13, 0.045, 0.26]} />
          <meshStandardMaterial color="#111827" roughness={0.75} />
        </mesh>

        <mesh position={[0, 0.38, -0.06]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.075, 0.075, 0.02, 16]} />
          <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0.11, 0.3, -0.06]}>
          <boxGeometry args={[0.09, 0.018, 0.07]} />
          <meshStandardMaterial color="#1e293b" roughness={0.6} />
        </mesh>
        <mesh position={[-0.11, 0.46, -0.06]}>
          <boxGeometry args={[0.09, 0.018, 0.07]} />
          <meshStandardMaterial color="#1e293b" roughness={0.6} />
        </mesh>
      </group>
    </group>
  );
});
