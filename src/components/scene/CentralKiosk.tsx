import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import { drawKioskScreen } from '../../utils/textures';
import { NfcRadarRing } from './CustomShaders';
import { InternalElectronics } from './InternalElectronics';
import { BlenderModel } from './BlenderModel';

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

      {/* Rear Core & Base Underglow Skirt (Blender GLB) */}
      <BlenderModel
        url="/models/ecocharge_kiosk.glb"
        position={[0, 0, 0.05]}
        includePrefixes={['Kiosk_RearCore', 'Kiosk_BaseSkirt']}
        isXray={isXray}
        xrayOpacity={0.2}
        powerOutage={powerOutage}
        tamperAlarm={tamperAlarm}
      />

      {/* Left Anodized Side Cladding Shell + Cooling Louvers (Blender GLB) */}
      <group ref={leftShellRef}>
        <BlenderModel
          url="/models/ecocharge_kiosk.glb"
          position={[0, 0, 0.05]}
          includePrefixes={['Kiosk_Shell_Left', 'Kiosk_Neon_Left', 'Kiosk_Louver_Left']}
          isXray={isXray}
          xrayOpacity={0.18}
          powerOutage={powerOutage}
          tamperAlarm={tamperAlarm}
        />
      </group>

      {/* Right Anodized Side Cladding Shell + Cooling Louvers (Blender GLB) */}
      <group ref={rightShellRef}>
        <BlenderModel
          url="/models/ecocharge_kiosk.glb"
          position={[0, 0, 0.05]}
          includePrefixes={['Kiosk_Shell_Right', 'Kiosk_Neon_Right', 'Kiosk_Louver_Right']}
          isXray={isXray}
          xrayOpacity={0.18}
          powerOutage={powerOutage}
          tamperAlarm={tamperAlarm}
        />
      </group>

      {/* Front Kiosk Anodized Door, 220V Schuko & USB-C Hardware Assembly (Blender GLB + Live OLED) */}
      <group ref={frontDoorRef}>
        <BlenderModel
          url="/models/ecocharge_kiosk.glb"
          position={[0, 0, 0.05]}
          includePrefixes={['Kiosk_FrontDoor', 'Kiosk_Screen_', 'Kiosk_Outlet_', 'Kiosk_Schuko_', 'Kiosk_USB_']}
          isXray={isXray}
          xrayOpacity={0.16}
          powerOutage={powerOutage}
          tamperAlarm={tamperAlarm}
        />

        {/* Interactive OLED Screen Mesh (selective Bloom glow via emissiveIntensity > 1.1) */}
        <mesh position={[0, 2.02, 0.318]}>
          <planeGeometry args={[0.73, 1.44]} />
          <meshPhysicalMaterial
            map={screenTexture}
            emissiveMap={screenTexture}
            emissive="#ffffff"
            emissiveIntensity={powerOutage ? 0.28 : 1.18}
            roughness={0.12}
            clearcoat={0.85}
            clearcoatRoughness={0.08}
            toneMapped={false}
            transparent={isXray}
            opacity={isXray ? 0.22 : 1}
          />
        </mesh>

        {/* Animated GLSL Concentric NFC Contactless Wave Shader */}
        {!isXray && (
          <NfcRadarRing position={[0.165, 1.66, 0.322]} activeBoost={nfcActive} powerOutage={powerOutage} />
        )}
      </group>
    </group>
  );
};
