import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useStationStore } from '../../store/useStationStore';
import { NORMAL_SUBTLE, useAnodizedBrushedMetalPbr } from '../../utils/pbrMaps';
import { EnergyConduitTube } from './CustomShaders';
import { HumanCharacter } from './HumanCharacter';
import { RocketboxCommuter } from './RocketboxCommuter';

const OakChargingStool: React.FC<{ position: [number, number, number]; rotationY?: number }> = ({
  position,
  rotationY = 0,
}) => {
  const anodizedPbr = useAnodizedBrushedMetalPbr(1, 1);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Warm slatted oak seat */}
      <RoundedBox args={[0.42, 0.045, 0.34]} radius={0.014} smoothness={3} position={[0, 0.47, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#c28e5c" roughness={0.62} metalness={0.05} />
      </RoundedBox>
      {/* Black anodized brushed steel pedestal & base plate */}
      <mesh position={[0, 0.24, 0]} castShadow>
        <cylinderGeometry args={[0.032, 0.038, 0.44, 16]} />
        <meshStandardMaterial
          color="#1f252e"
          map={anodizedPbr.map}
          normalMap={anodizedPbr.normalMap}
          normalScale={NORMAL_SUBTLE}
          roughnessMap={anodizedPbr.roughnessMap}
          metalness={0.85}
          roughness={0.28}
        />
      </mesh>
      <RoundedBox args={[0.32, 0.02, 0.28]} radius={0.008} smoothness={2} position={[0, 0.01, 0]} receiveShadow>
        <meshStandardMaterial
          color="#1c222b"
          map={anodizedPbr.map}
          normalMap={anodizedPbr.normalMap}
          normalScale={NORMAL_SUBTLE}
          roughnessMap={anodizedPbr.roughnessMap}
          metalness={0.85}
          roughness={0.28}
        />
      </RoundedBox>
    </group>
  );
};

export const UseScenarios: React.FC = () => {
  const { activeScenario, powerOutage, bike, scooter, explodeAmount } = useStationStore();

  const showBikeUser = activeScenario === 'all' || activeScenario === 'bike';
  const showScooterUser = activeScenario === 'all' || activeScenario === 'scooter';
  const showPhoneUser = activeScenario === 'all' || activeScenario === 'phone';
  const showLaptopUser = activeScenario === 'all' || activeScenario === 'laptop';

  // Curved USB-C cable connecting Kiosk USB port directly to Phone User's smartphone
  const usbCableGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.2, 0.75, 0.25 + explodeAmount * 0.85),
      new THREE.Vector3(0.24, 0.64, 0.5),
      new THREE.Vector3(0.27, 0.94, 0.65),
      new THREE.Vector3(0.28, 1.24, 0.72),
    ]);
    return new THREE.TubeGeometry(curve, 26, 0.0075, 8, false);
  }, [explodeAmount]);

  // Curved 220V power cord connecting Kiosk 220V outlet through floor adapter brick to Laptop User's side port
  const acCableGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.2, 0.78, 0.25 + explodeAmount * 0.85),
      new THREE.Vector3(-0.27, 0.46, 0.47),
      new THREE.Vector3(-0.36, 0.335, 0.68),
      new THREE.Vector3(-0.35, 0.64, 0.86),
      new THREE.Vector3(-0.33, 0.91, 0.98),
    ]);
    return new THREE.TubeGeometry(curve, 30, 0.0085, 8, false);
  }, [explodeAmount]);

  if (activeScenario === 'none') return null;

  return (
    <group>
      {/* 1. E-Bike Rider (Rocketbox GLB) beside Left Bay */}
      {showBikeUser && (
        <RocketboxCommuter
          avatarId="Male_Adult_04"
          clipName="idle_look_around"
          position={[-2.14, 0.31, 0.56]}
          rotationY={0.78}
          timeOffset={0.4}
          prop="none"
          chargingActive={bike.stage === 'charging' && !powerOutage}
          fallback={
            <HumanCharacter
              pose="bike-user"
              position={[-2.08, 0.31, 0.62]}
              rotationY={0.62}
              jacketColor="#2f7059"
              shirtColor="#f1f5f9"
              pantsColor="#7f8fa2"
              skinColor="#f8e0d1"
              hairColor="#2b1e16"
              hairStyle="helmet"
              sneakerColor="#1e293b"
              hasBackpack
              chargingActive={bike.stage === 'charging' && !powerOutage}
            />
          }
        />
      )}

      {/* 2. E-Scooter Rider (Rocketbox GLB) beside Right Bay */}
      {showScooterUser && (
        <RocketboxCommuter
          avatarId="Female_Adult_14"
          clipName="idle_breathe"
          position={[2.02, 0.31, 0.62]}
          rotationY={-0.78}
          timeOffset={1.7}
          prop="none"
          chargingActive={scooter.stage === 'charging' && !powerOutage}
          fallback={
            <HumanCharacter
              pose="scooter-user"
              position={[1.95, 0.31, 0.64]}
              rotationY={-0.68}
              jacketColor="#b85b30"
              shirtColor="#f8fafc"
              pantsColor="#8ca0b8"
              skinColor="#dfa684"
              hairColor="#191412"
              hairStyle="short-parted"
              sneakerColor="#475569"
              hasBackpack
              chargingActive={scooter.stage === 'charging' && !powerOutage}
            />
          }
        />
      )}

      {/* 3. Smartphone User (Rocketbox GLB) charging via USB-C PD from Central Kiosk */}
      {showPhoneUser && (
        <group>
          <RocketboxCommuter
            avatarId="Female_Adult_06"
            clipName="listen"
            position={[0.56, 0.31, 0.94]}
            rotationY={-2.55}
            timeOffset={2.6}
            prop="none"
            chargingActive={!powerOutage}
            fallback={
              <HumanCharacter
                pose="phone-user"
                position={[0.56, 0.31, 0.96]}
                rotationY={-2.42}
                jacketColor="#354f6c"
                shirtColor="#e2e8f0"
                pantsColor="#9ba8b8"
                skinColor="#a67255"
                hairColor="#141110"
                hairStyle="bob"
                sneakerColor="#0f766e"
                chargingActive={!powerOutage}
              />
            }
          />
          <EnergyConduitTube
            geometry={usbCableGeo}
            color="#38bdf8"
            speed={0.95}
            active={!powerOutage}
          />
        </group>
      )}

      {/* 4. Laptop User (Rocketbox GLB) seated on Oak Charging Stool plugged into 220V AC Inverter */}
      {showLaptopUser && (
        <group>
          <OakChargingStool position={[-0.6, 0.31, 1.12]} rotationY={2.58} />
          <RocketboxCommuter
            avatarId="Male_Adult_08"
            clipName="sit_chair_idle"
            position={[-0.6, 0.31, 1.12]}
            rotationY={2.58}
            timeOffset={1.1}
            prop="laptop"
            chargingActive={!powerOutage}
            fallback={
              <HumanCharacter
                pose="laptop-user"
                position={[-0.6, 0.31, 1.12]}
                rotationY={2.58}
                jacketColor="#7b838e"
                shirtColor="#ffffff"
                pantsColor="#738091"
                skinColor="#fae4d6"
                hairColor="#3c281c"
                hairStyle="tapered-waves"
                sneakerColor="#334155"
                chargingActive={!powerOutage}
              />
            }
          />
          <EnergyConduitTube
            geometry={acCableGeo}
            color="#22c55e"
            speed={0.85}
            active={!powerOutage}
          />
          <RoundedBox args={[0.09, 0.032, 0.05]} radius={0.008} smoothness={2} position={[-0.36, 0.335, 0.68]} castShadow>
            <meshStandardMaterial color="#181e27" metalness={0.6} roughness={0.35} />
          </RoundedBox>
        </group>
      )}
    </group>
  );
};
