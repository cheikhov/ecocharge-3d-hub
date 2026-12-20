import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Line, RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import { LIVE_PAYMENT_STATE } from '../../utils/collisionHitboxes';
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
    setShowKioskModal,
  } = useStationStore();

  const frontDoorRef = useRef<THREE.Group>(null);
  const leftShellRef = useRef<THREE.Group>(null);
  const rightShellRef = useRef<THREE.Group>(null);
  const payScreenMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const paySlotLedMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const insertedCardRef = useRef<THREE.Mesh>(null);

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

    // Live Credit Card & Contactless NFC Payment Terminal feedback
    if (payScreenMatRef.current) {
      const approved = LIVE_PAYMENT_STATE.kioskApproved;
      const active = LIVE_PAYMENT_STATE.kioskActive;
      payScreenMatRef.current.color.set(approved ? '#22c55e' : active ? '#38bdf8' : '#0f2740');
      payScreenMatRef.current.emissive.set(approved ? '#22c55e' : active ? '#38bdf8' : '#0284c7');
      payScreenMatRef.current.emissiveIntensity = powerOutage
        ? 0.08
        : approved
          ? 2.2
          : active
            ? 1.5
            : 0.65;
    }
    if (paySlotLedMatRef.current) {
      const approved = LIVE_PAYMENT_STATE.kioskApproved;
      paySlotLedMatRef.current.emissive.set(approved ? '#22c55e' : '#38bdf8');
      paySlotLedMatRef.current.emissiveIntensity = powerOutage ? 0.06 : approved ? 2.4 : 1.3;
    }
    if (insertedCardRef.current) {
      const depth = LIVE_PAYMENT_STATE.kioskCardInsert;
      insertedCardRef.current.visible = depth > 0.04;
      insertedCardRef.current.position.z = THREE.MathUtils.lerp(0.062, 0.018, depth);
    }
  });

  const nfcActive = bike.authMethod === 'nfc' || scooter.authMethod === 'nfc';

  return (
    <group position={[0, 0, -0.22]}>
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

        {/* Interactive OLED Screen Mesh (clickable -> opens Kiosk Payment & Device Selector!) */}
        <mesh
          position={[0, 2.02, 0.322]}
          onClick={(e) => {
            e.stopPropagation();
            setShowKioskModal(true);
          }}
        >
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
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>

        {/* Animated GLSL Concentric NFC Contactless Wave Shader */}
        {!isXray && (
          <NfcRadarRing position={[0.165, 1.66, 0.326]} activeBoost={nfcActive} powerOutage={powerOutage} />
        )}

        {/* Dedicated Credit Card (CIB / Edahabia / Visa) & Contactless NFC Payment Terminal (TPE) — Clickable! */}
        <group
          position={[0, 1.18, 0.315]}
          onClick={(e) => {
            e.stopPropagation();
            setShowKioskModal(true);
          }}
        >
          <RoundedBox args={[0.56, 0.145, 0.042]} radius={0.012} smoothness={2} castShadow>
            <meshStandardMaterial color="#181f29" metalness={0.82} roughness={0.26} />
          </RoundedBox>
          <RoundedBox args={[0.54, 0.125, 0.014]} radius={0.008} smoothness={2} position={[0, 0, 0.018]}>
            <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.22} />
          </RoundedBox>
          <mesh position={[0, 0, 0.024]}>
            <boxGeometry args={[0.515, 0.105, 0.006]} />
            <meshStandardMaterial color="#0d131b" roughness={0.35} metalness={0.4} />
          </mesh>

          {/* Left: Live TPE Status Screen */}
          <mesh position={[-0.16, 0.012, 0.029]}>
            <planeGeometry args={[0.16, 0.058]} />
            <meshStandardMaterial
              ref={payScreenMatRef}
              color="#0f2740"
              emissive="#0284c7"
              emissiveIntensity={0.65}
              toneMapped={false}
            />
          </mesh>
          {[-0.21, -0.175, -0.14, -0.105].map((kx, i) => (
            <mesh key={i} position={[kx, -0.032, 0.029]}>
              <boxGeometry args={[0.022, 0.014, 0.004]} />
              <meshStandardMaterial color={i === 3 ? '#22c55e' : '#cbd5e1'} roughness={0.35} metalness={0.5} />
            </mesh>
          ))}

          {/* Center: Illuminated Credit Card Slot */}
          <group position={[0.02, 0, 0.027]}>
            <RoundedBox args={[0.125, 0.042, 0.018]} radius={0.005} smoothness={2}>
              <meshStandardMaterial color="#253040" metalness={0.85} roughness={0.24} />
            </RoundedBox>
            <mesh position={[0, 0, 0.009]}>
              <boxGeometry args={[0.095, 0.009, 0.006]} />
              <meshStandardMaterial color="#04070b" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.014, 0.009]}>
              <boxGeometry args={[0.095, 0.005, 0.004]} />
              <meshStandardMaterial
                ref={paySlotLedMatRef}
                color="#38bdf8"
                emissive="#38bdf8"
                emissiveIntensity={1.3}
                toneMapped={false}
              />
            </mesh>
            {/* Bank Card visibly inserting into slot during Credit Card Payment */}
            <mesh ref={insertedCardRef} position={[0, 0, 0.05]} visible={false} castShadow>
              <boxGeometry args={[0.085, 0.003, 0.056]} />
              <meshStandardMaterial color="#d4af37" metalness={0.78} roughness={0.22} />
            </mesh>
          </group>

          {/* Right: Contactless NFC Phone / Card Tap Pad */}
          <group position={[0.18, 0, 0.028]}>
            <RoundedBox args={[0.115, 0.088, 0.008]} radius={0.008} smoothness={2}>
              <meshStandardMaterial color="#162230" roughness={0.2} metalness={0.3} />
            </RoundedBox>
            <mesh position={[0, 0, 0.005]}>
              <ringGeometry args={[0.018, 0.025, 20]} />
              <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.5} toneMapped={false} />
            </mesh>
            <mesh position={[0, 0, 0.005]}>
              <ringGeometry args={[0.030, 0.036, 20]} />
              <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.2} toneMapped={false} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
};
