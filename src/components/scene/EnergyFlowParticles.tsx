import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import { EnergyConduitTube } from './CustomShaders';

interface FlowBranch {
  id: string;
  curve: THREE.CatmullRomCurve3;
  color: string;
  count: number;
  speed: number;
  active: boolean;
}

const SHARED_ORB_GEO = new THREE.SphereGeometry(0.036, 8, 8);

const ParticleTrack: React.FC<{ branch: FlowBranch }> = ({ branch }) => {
  const meshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const tubeGeo = useMemo(() => new THREE.TubeGeometry(branch.curve, 20, 0.016, 6, false), [branch.curve]);

  useFrame((state) => {
    if (!branch.active) return;
    const tBase = state.clock.elapsedTime * branch.speed;
    for (let i = 0; i < branch.count; i++) {
      const m = meshRefs.current[i];
      if (!m) continue;
      const u = (tBase + i / branch.count) % 1;
      const pt = branch.curve.getPointAt(u);
      m.position.copy(pt);
    }
  });

  if (!branch.active) return null;

  return (
    <group>
      <EnergyConduitTube
        geometry={tubeGeo}
        color={branch.color}
        speed={branch.speed * 1.4}
        active={branch.active}
      />
      {Array.from({ length: branch.count }, (_, i) => (
        <mesh
          key={i}
          geometry={SHARED_ORB_GEO}
          ref={(el) => {
            meshRefs.current[i] = el;
          }}
        >
          <meshStandardMaterial
            color={branch.color}
            emissive={branch.color}
            emissiveIntensity={2.8}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
};

export const EnergyFlowParticles: React.FC = () => {
  const { showEnergyFlow, sunIntensity, powerOutage, bike, scooter, powerBanks, explodeAmount } =
    useStationStore();

  const branches = useMemo<FlowBranch[]>(() => {
    const pvActive = !powerOutage && sunIntensity > 5;
    const busActive = !powerOutage;
    const anyPbRecharging = powerBanks.some((p) => p.status === 'recharging');
    const yTop = 3.45 + explodeAmount * 0.72;

    return [
      {
        id: 'pv-mppt',
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(-1.4, yTop, -0.1),
          new THREE.Vector3(-0.4, 3.15, -0.08),
          new THREE.Vector3(0, 2.55, -0.04),
        ]),
        color: '#facc15',
        count: 4,
        speed: 0.35 + (sunIntensity / 100) * 0.45,
        active: pvActive,
      },
      {
        id: 'pv-mppt-r',
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.4, yTop, -0.1),
          new THREE.Vector3(0.4, 3.15, -0.08),
          new THREE.Vector3(0, 2.55, -0.04),
        ]),
        color: '#facc15',
        count: 4,
        speed: 0.35 + (sunIntensity / 100) * 0.45,
        active: pvActive,
      },
      {
        id: 'mppt-bat',
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 2.48, -0.03),
          new THREE.Vector3(0, 1.55, -0.03),
          new THREE.Vector3(0, 0.75, -0.03),
        ]),
        color: '#22c55e',
        count: 3,
        speed: 0.48,
        active: pvActive,
      },
      {
        id: 'bat-kiosk',
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.75, -0.03),
          new THREE.Vector3(-0.14, 1.25, 0.08),
          new THREE.Vector3(0, 0.85, 0.25 + explodeAmount * 0.75),
        ]),
        color: '#38bdf8',
        count: 3,
        speed: 0.45,
        active: busActive,
      },
      {
        id: 'bat-bike',
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.1, 0.65, 0),
          new THREE.Vector3(-0.7, 0.36, 0.08),
          new THREE.Vector3(-1.44, 0.38, 0.25),
        ]),
        color: '#4ade80',
        count: 4,
        speed: 0.65,
        active: busActive && bike.stage === 'charging',
      },
      {
        id: 'bat-scooter',
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.1, 0.65, 0),
          new THREE.Vector3(0.7, 0.36, 0.08),
          new THREE.Vector3(1.36, 0.38, 0.25),
        ]),
        color: '#4ade80',
        count: 4,
        speed: 0.65,
        active: busActive && scooter.stage === 'charging',
      },
      {
        id: 'bat-pb',
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.15, 0.65, -0.04),
          new THREE.Vector3(1.4, 0.34, -0.1),
          new THREE.Vector3(2.68, 0.9, -0.05),
        ]),
        color: '#60a5fa',
        count: 3,
        speed: anyPbRecharging ? 0.55 : 0.25,
        active: busActive,
      },
    ];
  }, [bike.stage, explodeAmount, powerBanks, powerOutage, scooter.stage, sunIntensity]);

  if (!showEnergyFlow) return null;

  return (
    <group>
      {branches.map((b) => (
        <ParticleTrack key={b.id} branch={b} />
      ))}
    </group>
  );
};
