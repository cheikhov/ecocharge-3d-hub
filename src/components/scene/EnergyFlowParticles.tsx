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
  const { showEnergyFlow, viewMode, sunIntensity, powerOutage, bike, scooter, powerBanks, explodeAmount } =
    useStationStore();
  const bikeStage = bike.stage;
  const scooterStage = scooter.stage;
  const anyPbRecharging = powerBanks.some((p) => p.status === 'recharging');

  const branches = useMemo<FlowBranch[]>(() => {
    const pvActive = !powerOutage && sunIntensity > 5;
    const busActive = !powerOutage;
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
          new THREE.Vector3(-0.14, 1.25, 0.04),
          new THREE.Vector3(0, 0.85, 0.14 + explodeAmount * 0.75),
        ]),
        color: '#38bdf8',
        count: 3,
        speed: 0.45,
        active: busActive,
      },
      // Underground conduit inside concrete plinth (y = 0.08, well below y = 0.31 asphalt deck!) -> rises cleanly inside Bike Bay wall
      {
        id: 'bat-bike',
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.12, 0.48, -0.06),
          new THREE.Vector3(-0.18, 0.08, -0.06),
          new THREE.Vector3(-2.12, 0.08, -0.06),
          new THREE.Vector3(-2.12, 0.56, -0.06),
        ]),
        color: '#4ade80',
        count: 4,
        speed: 0.65,
        active: busActive && bikeStage === 'charging',
      },
      // Underground conduit inside concrete plinth (y = 0.08) -> rises cleanly inside Scooter Bay wall
      {
        id: 'bat-scooter',
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.12, 0.48, -0.06),
          new THREE.Vector3(0.18, 0.08, -0.06),
          new THREE.Vector3(2.14, 0.08, -0.06),
          new THREE.Vector3(2.14, 0.54, -0.06),
        ]),
        color: '#4ade80',
        count: 4,
        speed: 0.65,
        active: busActive && scooterStage === 'charging',
      },
      // Underground conduit inside concrete plinth (y = 0.08) -> rises cleanly inside Power Bank Locker base
      {
        id: 'bat-pb',
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.15, 0.48, -0.14),
          new THREE.Vector3(0.24, 0.08, -0.14),
          new THREE.Vector3(3.72, 0.08, -0.14),
          new THREE.Vector3(3.72, 0.58, -0.14),
        ]),
        color: '#60a5fa',
        count: 3,
        speed: anyPbRecharging ? 0.55 : 0.25,
        active: busActive,
      },
      // Underground conduit feeding the right-wing EcoMedia™ 75" Smart DOOH Totem & 4G Edge SSD controller
      {
        id: 'bat-ecomedia',
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.18, 0.48, 0.12),
          new THREE.Vector3(0.26, 0.08, 0.18),
          new THREE.Vector3(4.78, 0.08, 0.52),
          new THREE.Vector3(4.86, 0.54, 0.56),
        ]),
        color: '#f59e0b',
        count: 4,
        speed: 0.42,
        active: busActive,
      },
    ];
  }, [anyPbRecharging, bikeStage, explodeAmount, powerOutage, scooterStage, sunIntensity]);

  // Keep underground electrical conduits hidden in normal view; only reveal in X-Ray or Exploded inspection modes!
  if (!showEnergyFlow || (viewMode !== 'xray' && explodeAmount < 0.05)) return null;

  return (
    <group>
      {branches.map((b) => (
        <ParticleTrack key={b.id} branch={b} />
      ))}
    </group>
  );
};
