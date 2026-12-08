import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Line, RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import { NORMAL_MED, NORMAL_SOFT, useCachedImagePbrSet } from '../../utils/pbrMaps';
import { drawKioskScreen } from '../../utils/textures';
import { NfcRadarRing } from './CustomShaders';
import { InternalElectronics } from './InternalElectronics';

export const CentralKiosk: React.FC = () => {
  const {
    lang,
    solarWatts,
    batterySoc,
    bike,
    scooter,
    powerOutage,
    tamperAlarm,
    explodeAmount,
    viewMode,
  } = useStationStore();

  const frontDoorRef = useRef<THREE.Group>(null);
  const leftShellRef = useRef<THREE.Group>(null);
  const rightShellRef = useRef<THREE.Group>(null);
  const metalPbr = useCachedImagePbrSet('/textures/brushed_metal_albedo.jpg', {
    strength: 1.5,
    invertRoughness: true,
    repeatX: 1,
    repeatY: 2,
    roughnessMin: 0.22,
    roughnessMax: 0.48,
    fallbackColor: '#cbd5e1',
  });

  const isXray = viewMode === 'xray';

  const { screenCanvas, screenTexture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 900;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return { screenCanvas: c, screenTexture: tex };
  }, []);

  useEffect(() => {
    drawKioskScreen(screenCanvas, {
      lang,
      solarWatts,
      batterySoc,
      bike,
      scooter,
      powerOutage,
      tamperAlarm,
    });
    screenTexture.needsUpdate = true;
  }, [lang, solarWatts, batterySoc, bike, scooter, powerOutage, tamperAlarm, screenCanvas, screenTexture]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (frontDoorRef.current) {
      frontDoorRef.current.position.z = THREE.MathUtils.damp(
        frontDoorRef.current.position.z,
        explodeAmount * 0.85,
        6.5,
        dt
      );
    }
    if (leftShellRef.current) {
      leftShellRef.current.position.x = THREE.MathUtils.damp(
        leftShellRef.current.position.x,
        -explodeAmount * 0.52,
        6.5,
        dt
      );
    }
    if (rightShellRef.current) {
      rightShellRef.current.position.x = THREE.MathUtils.damp(
        rightShellRef.current.position.x,
        explodeAmount * 0.52,
        6.5,
        dt
      );
    }
  });

  const neonGlow = powerOutage ? 0.08 : tamperAlarm ? 2.8 : 2.35;
  const neonColor = tamperAlarm ? '#ef4444' : '#22c55e';
  const nfcActive = bike.authMethod === 'nfc' || scooter.authMethod === 'nfc';

  return (
    <group position={[0, 0, -0.05]}>
      {/* Internal Power Electronics Rack */}
      <InternalElectronics />

      {/* Dashed Exploded Alignment Guides */}
      {explodeAmount > 0.1 && (
        <>
          <Line
            points={[
              [-0.44, 2.75, 0.25],
              [-0.44, 2.75, 0.25 + explodeAmount * 0.85],
            ]}
            color="#34d399"
            lineWidth={1.2}
            dashed
            dashSize={0.07}
            gapSize={0.05}
          />
          <Line
            points={[
              [0.44, 2.75, 0.25],
              [0.44, 2.75, 0.25 + explodeAmount * 0.85],
            ]}
            color="#34d399"
            lineWidth={1.2}
            dashed
            dashSize={0.07}
            gapSize={0.05}
          />
        </>
      )}

      {/* Rear Structural Pillar Core */}
      <RoundedBox args={[0.98, 2.86, 0.16]} radius={0.025} smoothness={2} position={[0, 1.72, -0.22]} castShadow receiveShadow>
        <meshStandardMaterial
          color="#cbd5e1"
          map={metalPbr.map}
          normalMap={metalPbr.normalMap}
          normalScale={NORMAL_MED}
          roughnessMap={metalPbr.roughnessMap}
          roughness={0.42}
          metalness={0.62}
          transparent={isXray}
          opacity={isXray ? 0.2 : 1}
        />
      </RoundedBox>

      {/* Left Side Cladding Shell */}
      <group ref={leftShellRef}>
        <RoundedBox args={[0.1, 2.86, 0.52]} radius={0.02} smoothness={2} position={[-0.48, 1.72, 0]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#d8dee6"
            map={metalPbr.map}
            normalMap={metalPbr.normalMap}
            normalScale={NORMAL_MED}
            roughnessMap={metalPbr.roughnessMap}
            roughness={0.4}
            metalness={0.58}
            transparent={isXray}
            opacity={isXray ? 0.18 : 1}
            wireframe={isXray}
          />
        </RoundedBox>
        <mesh position={[-0.535, 1.72, 0.18]}>
          <boxGeometry args={[0.02, 2.74, 0.025]} />
          <meshStandardMaterial color={neonColor} emissive={neonColor} emissiveIntensity={neonGlow} toneMapped={false} />
        </mesh>
      </group>

      {/* Right Side Cladding Shell */}
      <group ref={rightShellRef}>
        <RoundedBox args={[0.1, 2.86, 0.52]} radius={0.02} smoothness={2} position={[0.48, 1.72, 0]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#d8dee6"
            map={metalPbr.map}
            normalMap={metalPbr.normalMap}
            normalScale={NORMAL_MED}
            roughnessMap={metalPbr.roughnessMap}
            roughness={0.4}
            metalness={0.58}
            transparent={isXray}
            opacity={isXray ? 0.18 : 1}
            wireframe={isXray}
          />
        </RoundedBox>
        <mesh position={[0.535, 1.72, 0.18]}>
          <boxGeometry args={[0.02, 2.74, 0.025]} />
          <meshStandardMaterial color={neonColor} emissive={neonColor} emissiveIntensity={neonGlow} toneMapped={false} />
        </mesh>
      </group>

      {/* Base Under-Glow LED Skirt */}
      <mesh position={[0, 0.31, 0.04]}>
        <boxGeometry args={[1.08, 0.035, 0.58]} />
        <meshStandardMaterial color={neonColor} emissive={neonColor} emissiveIntensity={neonGlow * 0.9} toneMapped={false} />
      </mesh>

      {/* Front Kiosk Door & Hardware Assembly */}
      <group ref={frontDoorRef}>
        <RoundedBox args={[0.96, 2.84, 0.08]} radius={0.024} smoothness={2} position={[0, 1.72, 0.25]} castShadow receiveShadow>
          <meshStandardMaterial
            color="#dbe2ea"
            map={metalPbr.map}
            normalMap={metalPbr.normalMap}
            normalScale={NORMAL_SOFT}
            roughnessMap={metalPbr.roughnessMap}
            roughness={0.36}
            metalness={0.62}
            transparent={isXray}
            opacity={isXray ? 0.16 : 1}
          />
        </RoundedBox>

        {/* Glowing LED Border Frame around Digital Screen */}
        <RoundedBox args={[0.84, 1.56, 0.02]} radius={0.02} smoothness={3} position={[0, 2.02, 0.292]}>
          <meshStandardMaterial color={neonColor} emissive={neonColor} emissiveIntensity={neonGlow} toneMapped={false} />
        </RoundedBox>

        {/* Dark glass screen recess */}
        <mesh position={[0, 2.02, 0.3]}>
          <boxGeometry args={[0.78, 1.5, 0.02]} />
          <meshStandardMaterial
            color="#090d12"
            roughness={0.18}
            metalness={0.2}
            transparent={isXray}
            opacity={isXray ? 0.14 : 1}
          />
        </mesh>

        {/* Interactive OLED Screen Mesh */}
        <mesh position={[0, 2.02, 0.312]}>
          <planeGeometry args={[0.73, 1.44]} />
          <meshStandardMaterial
            map={screenTexture}
            emissiveMap={screenTexture}
            emissive="#ffffff"
            emissiveIntensity={powerOutage ? 0.3 : 0.92}
            roughness={0.18}
            transparent={isXray}
            opacity={isXray ? 0.22 : 1}
          />
        </mesh>

        {/* Animated GLSL Concentric NFC Contactless Wave Shader */}
        {!isXray && (
          <NfcRadarRing position={[0.165, 1.66, 0.316]} activeBoost={nfcActive} powerOutage={powerOutage} />
        )}

        {/* Lower Hardware Outlet Panel (220V AC Socket + Dual USB-A / USB-C) */}
        <group position={[0, 0.78, 0.295]}>
          <RoundedBox args={[0.8, 0.56, 0.026]} radius={0.014} smoothness={2}>
            <meshStandardMaterial
              color="#cbd5e1"
              map={metalPbr.map}
              normalMap={metalPbr.normalMap}
              normalScale={NORMAL_SOFT}
              roughness={0.34}
              metalness={0.68}
              transparent={isXray}
              opacity={isXray ? 0.25 : 1}
            />
          </RoundedBox>

          {/* LEFT: 220V AC Type-E / Schuko Recessed Outlet */}
          <group position={[-0.2, 0.02, 0.018]}>
            <RoundedBox args={[0.28, 0.28, 0.02]} radius={0.012} smoothness={3}>
              <meshStandardMaterial color="#111827" roughness={0.45} metalness={0.3} />
            </RoundedBox>
            <mesh position={[0, 0, 0.012]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.095, 0.095, 0.02, 24]} />
              <meshStandardMaterial color="#020617" roughness={0.7} />
            </mesh>
            <mesh position={[-0.036, 0, 0.022]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.012, 0.012, 0.01, 12]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.8} />
            </mesh>
            <mesh position={[0.036, 0, 0.022]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.012, 0.012, 0.01, 12]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.8} />
            </mesh>
            <mesh position={[0, 0.046, 0.026]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.008, 0.008, 0.03, 10]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[0.1, 0.1, 0.015]}>
              <sphereGeometry args={[0.012, 10, 10]} />
              <meshStandardMaterial
                color={powerOutage ? '#ef4444' : '#22c55e'}
                emissive={powerOutage ? '#ef4444' : '#22c55e'}
                emissiveIntensity={2.0}
                toneMapped={false}
              />
            </mesh>
          </group>

          {/* RIGHT: Dual USB-A / USB-C Fast Charging Module */}
          <group position={[0.2, 0.02, 0.018]}>
            <RoundedBox args={[0.28, 0.28, 0.02]} radius={0.012} smoothness={3}>
              <meshStandardMaterial color="#f8fafc" roughness={0.35} metalness={0.15} />
            </RoundedBox>
            <mesh position={[0, 0.06, 0.014]}>
              <boxGeometry args={[0.12, 0.045, 0.015]} />
              <meshStandardMaterial color="#0f172a" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.06, 0.02]}>
              <boxGeometry args={[0.09, 0.014, 0.008]} />
              <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={powerOutage ? 0 : 1.1} />
            </mesh>
            <mesh position={[0, -0.045, 0.014]}>
              <boxGeometry args={[0.12, 0.045, 0.015]} />
              <meshStandardMaterial color="#0f172a" roughness={0.5} />
            </mesh>
            <mesh position={[0, -0.045, 0.02]}>
              <boxGeometry args={[0.09, 0.014, 0.008]} />
              <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={powerOutage ? 0 : 1.1} />
            </mesh>
            <mesh position={[0.1, 0.1, 0.015]}>
              <sphereGeometry args={[0.012, 10, 10]} />
              <meshStandardMaterial
                color={powerOutage ? '#ef4444' : '#22c55e'}
                emissive={powerOutage ? '#ef4444' : '#22c55e'}
                emissiveIntensity={2.0}
                toneMapped={false}
              />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
};
