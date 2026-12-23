import React from 'react';
import { RoundedBox } from '@react-three/drei';
import { useStationStore } from '../../store/useStationStore';
import { NORMAL_SUBTLE, useAnodizedBrushedMetalPbr } from '../../utils/pbrMaps';

/**
 * Dual-seat architectural European oak & anodized brushed steel Phone Charging Lounge Bench.
 * Positioned in the open bay between the Central Kiosk (+0.56) and E-Scooter Bay (+2.04)
 * at station [1.22, 0.31, 0.14], leaving >1.0m front promenade clearance.
 * Seat top sits at exact local y = 0.47 m to match OakChargingStationSet & Rocketbox sit_chair_idle.
 */
export const PhoneLoungeBench: React.FC<{ position?: [number, number, number] }> = ({
  position = [1.22, 0.31, 0.14],
}) => {
  const { powerOutage, viewMode } = useStationStore();
  const isXray = viewMode === 'xray';
  const anodizedPbr = useAnodizedBrushedMetalPbr(1, 1);

  return (
    <group position={position}>
      {/* Main Solid European Oak Seat Plank (1.04m wide x 0.40m deep, top at y = 0.47m) */}
      <RoundedBox
        args={[1.04, 0.048, 0.40]}
        radius={0.016}
        smoothness={3}
        position={[0, 0.446, 0.02]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#c28e5c"
          roughness={0.58}
          metalness={0.04}
          transparent={isXray}
          opacity={isXray ? 0.25 : 1}
        />
      </RoundedBox>

      {/* Low Architectural Backrest Rail (supports both phone & power bank users comfortably) */}
      <RoundedBox
        args={[1.00, 0.14, 0.036]}
        radius={0.012}
        smoothness={3}
        position={[0, 0.72, -0.155]}
        rotation={[-0.12, 0, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#b88453"
          roughness={0.60}
          metalness={0.04}
          transparent={isXray}
          opacity={isXray ? 0.25 : 1}
        />
      </RoundedBox>

      {/* Twin Anodized Brushed Black Steel Support Legs + Backrest Uprights */}
      {[-0.38, 0.38].map((lx, i) => (
        <group key={i} position={[lx, 0, 0]}>
          {/* Floor mounting base plate */}
          <RoundedBox args={[0.14, 0.018, 0.34]} radius={0.006} smoothness={2} position={[0, 0.009, 0.01]} receiveShadow>
            <meshStandardMaterial
              color="#1b212a"
              metalness={0.85}
              roughness={0.28}
              transparent={isXray}
              opacity={isXray ? 0.25 : 1}
            />
          </RoundedBox>
          {/* Vertical leg column */}
          <RoundedBox args={[0.044, 0.42, 0.048]} radius={0.008} smoothness={2} position={[0, 0.22, 0.02]} castShadow>
            <meshStandardMaterial
              color="#1f252e"
              map={anodizedPbr.map}
              normalMap={anodizedPbr.normalMap}
              normalScale={NORMAL_SUBTLE}
              roughnessMap={anodizedPbr.roughnessMap}
              metalness={0.85}
              roughness={0.28}
              transparent={isXray}
              opacity={isXray ? 0.25 : 1}
            />
          </RoundedBox>
          {/* Rear angled backrest upright */}
          <mesh position={[0, 0.56, -0.12]} rotation={[-0.14, 0, 0]} castShadow>
            <boxGeometry args={[0.032, 0.28, 0.030]} />
            <meshStandardMaterial
              color="#1f252e"
              metalness={0.85}
              roughness={0.28}
              transparent={isXray}
              opacity={isXray ? 0.25 : 1}
            />
          </mesh>
        </group>
      ))}

      {/* Steel Cross-Beam Under Seat + Subtle Emerald Ambient LED Strip */}
      <mesh position={[0, 0.39, 0.02]} castShadow>
        <boxGeometry args={[0.82, 0.032, 0.045]} />
        <meshStandardMaterial color="#1a2029" metalness={0.85} roughness={0.3} transparent={isXray} opacity={isXray ? 0.25 : 1} />
      </mesh>
      <mesh position={[0, 0.415, 0.195]}>
        <boxGeometry args={[0.88, 0.010, 0.008]} />
        <meshStandardMaterial
          color={powerOutage ? '#334155' : '#10b981'}
          emissive={powerOutage ? '#000000' : '#22c55e'}
          emissiveIntensity={powerOutage ? 0.04 : 1.45}
          toneMapped={false}
        />
      </mesh>

      {/* Center Flush Dual-Port Wireless Qi Pad & Small Phone Rest Divider */}
      <group position={[0, 0.472, 0.04]}>
        <RoundedBox args={[0.14, 0.010, 0.24]} radius={0.005} smoothness={2} receiveShadow>
          <meshStandardMaterial color="#181f28" metalness={0.82} roughness={0.26} transparent={isXray} opacity={isXray ? 0.25 : 1} />
        </RoundedBox>
        {[-0.055, 0.055].map((qz, qi) => (
          <mesh key={qi} position={[0, 0.006, qz]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.026, 0.034, 24]} />
            <meshStandardMaterial
              color={powerOutage ? '#334155' : '#34d399'}
              emissive={powerOutage ? '#000000' : '#22c55e'}
              emissiveIntensity={powerOutage ? 0.04 : 1.55}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
};
