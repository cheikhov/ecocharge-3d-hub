import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useStationStore } from '../../store/useStationStore';
import { EnergyConduitTube } from './CustomShaders';
import { HumanCharacter } from './HumanCharacter';

const OakChargingStool: React.FC<{ position: [number, number, number]; rotationY?: number }> = ({
  position,
  rotationY = 0,
}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    {/* Warm slatted oak seat */}
    <RoundedBox args={[0.42, 0.045, 0.34]} radius={0.014} smoothness={3} position={[0, 0.47, 0]} castShadow receiveShadow>
      <meshStandardMaterial color="#c28e5c" roughness={0.62} metalness={0.05} />
    </RoundedBox>
    {/* Matte charcoal steel pedestal & base plate */}
    <mesh position={[0, 0.24, 0]} castShadow>
      <cylinderGeometry args={[0.032, 0.038, 0.44, 16]} />
      <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.35} />
    </mesh>
    <RoundedBox args={[0.32, 0.02, 0.28]} radius={0.008} smoothness={2} position={[0, 0.01, 0]} receiveShadow>
      <meshStandardMaterial color="#181e24" metalness={0.75} roughness={0.4} />
    </RoundedBox>
  </group>
);

export const UseScenarios: React.FC = () => {
  const { activeScenario, powerOutage, bike, scooter, explodeAmount } = useStationStore();

  const showBikeUser = activeScenario === 'all' || activeScenario === 'bike';
  const showScooterUser = activeScenario === 'all' || activeScenario === 'scooter';
  const showPhoneUser = activeScenario === 'all' || activeScenario === 'phone';
  const showLaptopUser = activeScenario === 'all' || activeScenario === 'laptop';

  // Realistic curved USB-C cable from Kiosk USB port to Phone User's hand
  const usbCableGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.2, 0.75, 0.25 + explodeAmount * 0.85),
      new THREE.Vector3(0.3, 0.64, 0.56),
      new THREE.Vector3(0.46, 0.9, 0.8),
      new THREE.Vector3(0.5, 1.18, 0.86),
    ]);
    return new THREE.TubeGeometry(curve, 28, 0.008, 8, false);
  }, [explodeAmount]);

  // Realistic curved 220V power cord + adapter brick from Kiosk 220V outlet to Laptop User
  const acCableGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.2, 0.78, 0.25 + explodeAmount * 0.85),
      new THREE.Vector3(-0.28, 0.48, 0.48),
      new THREE.Vector3(-0.46, 0.34, 0.72),
      new THREE.Vector3(-0.56, 0.72, 0.96),
      new THREE.Vector3(-0.62, 0.9, 0.88),
    ]);
    return new THREE.TubeGeometry(curve, 32, 0.009, 8, false);
  }, [explodeAmount]);

  if (activeScenario === 'none') return null;

  return (
    <group>
      {/* 1. E-Bike Rider tapping NFC / checking charge beside Left Bay */}
      {showBikeUser && (
        <HumanCharacter
          pose="bike-user"
          position={[-2.08, 0.31, 0.62]}
          rotationY={0.62}
          jacketColor="#2e6f56"
          pantsColor="#1f2937"
          hairColor="#271c15"
          hasBackpack
          chargingActive={bike.stage === 'charging' && !powerOutage}
        />
      )}

      {/* 2. E-Scooter Rider scanning QR Code beside Right Bay */}
      {showScooterUser && (
        <HumanCharacter
          pose="scooter-user"
          position={[1.95, 0.31, 0.64]}
          rotationY={-0.68}
          jacketColor="#b45309"
          pantsColor="#1e293b"
          hairColor="#111827"
          hasBackpack
          chargingActive={scooter.stage === 'charging' && !powerOutage}
        />
      )}

      {/* 3. Smartphone User charging via USB-C PD from Central Kiosk */}
      {showPhoneUser && (
        <group>
          <HumanCharacter
            pose="phone-user"
            position={[0.56, 0.31, 0.96]}
            rotationY={-1.95}
            jacketColor="#334155"
            pantsColor="#475569"
            skinColor="#d49b7d"
            hairColor="#18181b"
            chargingActive={!powerOutage}
          />
          <EnergyConduitTube
            geometry={usbCableGeo}
            color="#38bdf8"
            speed={0.95}
            active={!powerOutage}
          />
        </group>
      )}

      {/* 4. Laptop User seated on Oak Charging Stool plugged into 220V AC Inverter */}
      {showLaptopUser && (
        <group>
          <OakChargingStool position={[-0.6, 0.31, 1.12]} rotationY={2.58} />
          <HumanCharacter
            pose="laptop-user"
            position={[-0.6, 0.31, 1.12]}
            rotationY={2.58}
            jacketColor="#d6d3d1"
            pantsColor="#1e293b"
            skinColor="#e2b49a"
            hairColor="#3f2e21"
            chargingActive={!powerOutage}
          />
          <EnergyConduitTube
            geometry={acCableGeo}
            color="#22c55e"
            speed={0.85}
            active={!powerOutage}
          />
          {/* Small matte-black laptop power adapter brick resting on floor */}
          <RoundedBox args={[0.09, 0.032, 0.05]} radius={0.008} smoothness={2} position={[-0.46, 0.335, 0.72]} castShadow>
            <meshStandardMaterial color="#0f172a" roughness={0.45} />
          </RoundedBox>
        </group>
      )}
    </group>
  );
};
