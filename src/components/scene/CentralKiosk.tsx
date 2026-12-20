import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Line, RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { easing } from 'maath';
import { useStationStore } from '../../store/useStationStore';
import { LIVE_PAYMENT_STATE } from '../../utils/collisionHitboxes';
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
    setShowKioskModal,
  } = useStationStore();

  const frontDoorRef = useRef<THREE.Group>(null);
  const payScreenMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const paySlotLedMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const cashSlotLedMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const insertedCardRef = useRef<THREE.Mesh>(null);
  const insertedCashRef = useRef<THREE.Mesh>(null);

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
      easing.damp(frontDoorRef.current.position, 'z', explodeAmount * 0.85, 0.16, dt);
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
    if (insertedCashRef.current) {
      const cDepth = LIVE_PAYMENT_STATE.kioskCashInsert;
      insertedCashRef.current.visible = cDepth > 0.04;
      insertedCashRef.current.position.z = THREE.MathUtils.lerp(0.072, 0.016, cDepth);
    }
    if (cashSlotLedMatRef.current) {
      const isCash = LIVE_PAYMENT_STATE.kioskMethod === 'cash' && LIVE_PAYMENT_STATE.kioskActive;
      const approved = LIVE_PAYMENT_STATE.kioskApproved;
      cashSlotLedMatRef.current.emissive.set(approved ? '#22c55e' : isCash ? '#facc15' : '#10b981');
      cashSlotLedMatRef.current.emissiveIntensity = powerOutage ? 0.06 : isCash || approved ? 2.4 : 1.15;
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

      {/* Structural kiosk shells, doors & outlets rendered by unified Draco /models/station.glb */}
      {/* Synchronized Interactive OLED Screen & TPE Payment Terminal Overlay */}
      <group ref={frontDoorRef}>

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

        {/* Dedicated 3-in-1 Payment Terminal (Cash DZD Bills/Coins + Credit Card CIB/Edahabia + Contactless NFC) */}
        <group
          position={[0, 1.18, 0.315]}
          onClick={(e) => {
            e.stopPropagation();
            setShowKioskModal(true);
          }}
        >
          <RoundedBox args={[0.74, 0.148, 0.042]} radius={0.012} smoothness={2} castShadow>
            <meshStandardMaterial color="#181f29" metalness={0.82} roughness={0.26} />
          </RoundedBox>
          <RoundedBox args={[0.72, 0.128, 0.014]} radius={0.008} smoothness={2} position={[0, 0, 0.018]}>
            <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.22} />
          </RoundedBox>
          <mesh position={[0, 0, 0.024]}>
            <boxGeometry args={[0.695, 0.108, 0.006]} />
            <meshStandardMaterial color="#0d131b" roughness={0.35} metalness={0.4} />
          </mesh>

          {/* Far-Left: Cash Acceptor (DZD Banknotes & Coins) */}
          <group position={[-0.255, 0, 0.027]}>
            <RoundedBox args={[0.145, 0.088, 0.016]} radius={0.006} smoothness={2}>
              <meshStandardMaterial color="#1e293b" metalness={0.82} roughness={0.26} />
            </RoundedBox>
            {/* Banknote bill-acceptor mouth */}
            <mesh position={[-0.014, 0.016, 0.009]}>
              <boxGeometry args={[0.092, 0.012, 0.006]} />
              <meshStandardMaterial color="#030712" roughness={0.6} />
            </mesh>
            <mesh position={[-0.014, 0.028, 0.009]}>
              <boxGeometry args={[0.092, 0.005, 0.004]} />
              <meshStandardMaterial
                ref={cashSlotLedMatRef}
                color="#10b981"
                emissive="#10b981"
                emissiveIntensity={1.15}
                toneMapped={false}
              />
            </mesh>
            {/* Vertical DZD Coin Slot */}
            <mesh position={[0.048, -0.004, 0.009]}>
              <boxGeometry args={[0.008, 0.036, 0.006]} />
              <meshStandardMaterial color="#020617" roughness={0.5} />
            </mesh>
            {/* Animated DZD Banknote inserting during Cash Payment */}
            <mesh ref={insertedCashRef} position={[-0.014, 0.016, 0.06]} visible={false} castShadow>
              <boxGeometry args={[0.078, 0.002, 0.068]} />
              <meshStandardMaterial color="#4ade80" roughness={0.62} metalness={0.08} />
            </mesh>
          </group>

          {/* Mid-Left: Live TPE Status Screen & Keypad */}
          <mesh position={[-0.085, 0.014, 0.029]}>
            <planeGeometry args={[0.14, 0.054]} />
            <meshStandardMaterial
              ref={payScreenMatRef}
              color="#0f2740"
              emissive="#0284c7"
              emissiveIntensity={0.65}
              toneMapped={false}
            />
          </mesh>
          {[-0.135, -0.102, -0.068, -0.035].map((kx, i) => (
            <mesh key={i} position={[kx, -0.030, 0.029]}>
              <boxGeometry args={[0.020, 0.014, 0.004]} />
              <meshStandardMaterial color={i === 3 ? '#22c55e' : '#cbd5e1'} roughness={0.35} metalness={0.5} />
            </mesh>
          ))}

          {/* Mid-Right: Illuminated Credit Card Slot (CIB / Edahabia / Visa) */}
          <group position={[0.075, 0, 0.027]}>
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

          {/* Far-Right: Contactless NFC Phone / Card Tap Pad */}
          <group position={[0.245, 0, 0.028]}>
            <RoundedBox args={[0.125, 0.088, 0.008]} radius={0.008} smoothness={2}>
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
