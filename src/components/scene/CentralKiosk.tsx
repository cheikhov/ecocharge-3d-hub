import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Line, RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { easing } from 'maath';
import { useStationStore } from '../../store/useStationStore';
import { LIVE_PAYMENT_STATE } from '../../utils/collisionHitboxes';
import {
  createSchukoLabelTexture,
  createUsbModuleLabelTexture,
  drawKioskPaymentOverlay,
  drawKioskScreen,
  drawKioskTpeScreen,
} from '../../utils/textures';
import { NfcRadarRing } from './CustomShaders';
import { InternalElectronics } from './InternalElectronics';

// Exact hardware port offsets in CentralKiosk local space (group mounted at station [0, 0, -0.22]):
// - Left Type-F Schuko 220V wall socket face: station [-0.22, 0.72, 0.14] -> local [-0.22, 0.72, 0.36]
// - Right USB-C PD 30W phone port face:       station [+0.22, 0.90, 0.14] -> local [+0.22, 0.90, 0.36]
const SCHUKO_LOCAL_POS: [number, number, number] = [-0.22, 0.72, 0.36];
const USB_LOCAL_POS: [number, number, number] = [0.22, 0.90, 0.36];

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
  const nfcPadRing1Ref = useRef<THREE.MeshStandardMaterial>(null);
  const nfcPadRing2Ref = useRef<THREE.MeshStandardMaterial>(null);
  const insertedCardRef = useRef<THREE.Mesh>(null);
  const insertedCashRef = useRef<THREE.Mesh>(null);
  const schukoFlapPivotRef = useRef<THREE.Group>(null);
  const schukoLedMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const usbHaloMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const usbLedMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const overlayMeshRef = useRef<THREE.Mesh>(null);

  const lastOverlaySigRef = useRef('');
  const lastOverlayRedrawRef = useRef(0);
  const lastTpeSigRef = useRef('');

  const isXray = viewMode === 'xray';

  const { screenCanvas, screenTexture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 900;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { screenCanvas: c, screenTexture: tex };
  }, []);

  // Dedicated transparent live payment overlay canvas (avoids redrawing full OLED canvas during animations!)
  const { overlayCanvas, overlayTexture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 900;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { overlayCanvas: c, overlayTexture: tex };
  }, []);

  // Live mini TPE terminal display canvas
  const { tpeCanvas, tpeTexture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 96;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { tpeCanvas: c, tpeTexture: tex };
  }, []);

  const schukoLabelTex = useMemo(() => createSchukoLabelTexture(), []);
  const usbLabelTex = useMemo(() => createUsbModuleLabelTexture(lang), [lang]);

  useEffect(() => {
    return () => {
      screenTexture.dispose();
      overlayTexture.dispose();
      tpeTexture.dispose();
      schukoLabelTex.dispose();
    };
  }, [screenTexture, overlayTexture, tpeTexture, schukoLabelTex]);

  useEffect(() => {
    return () => {
      usbLabelTex.dispose();
    };
  }, [usbLabelTex]);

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
    // Reset overlay/TPE signatures so lang/powerOutage refreshes immediately
    lastOverlaySigRef.current = '';
    lastTpeSigRef.current = '';
  }, [lang, solarWatts, batterySoc, bike, scooter, powerOutage, tamperAlarm, screenCanvas, screenTexture]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const now = state.clock.elapsedTime;
    if (frontDoorRef.current) {
      easing.damp(frontDoorRef.current.position, 'z', explodeAmount * 0.85, 0.16, dt);
    }

    // 1. Hinged IP54 weatherproof translucent flap flips UP automatically when laptop plug enters!
    if (schukoFlapPivotRef.current) {
      const targetAngle = LIVE_PAYMENT_STATE.schukoFlapTarget > 0.05 ? -1.82 : 0;
      schukoFlapPivotRef.current.rotation.x = THREE.MathUtils.damp(
        schukoFlapPivotRef.current.rotation.x,
        targetAngle,
        10.0,
        dt
      );
    }
    if (schukoLedMatRef.current) {
      const engaged = LIVE_PAYMENT_STATE.schukoFlapTarget > 0.5;
      schukoLedMatRef.current.color.set(powerOutage ? '#334155' : engaged ? '#38bdf8' : '#22c55e');
      schukoLedMatRef.current.emissive.set(powerOutage ? '#000000' : engaged ? '#38bdf8' : '#22c55e');
      schukoLedMatRef.current.emissiveIntensity = powerOutage ? 0.05 : engaged ? 2.2 : 1.45;
    }

    // 2. USB-C PD 30W port halo glow intensifies when actively charging phone
    const usbEngaged = LIVE_PAYMENT_STATE.usbPortActive;
    if (usbHaloMatRef.current) {
      const pulse = usbEngaged ? 1.85 + Math.sin(now * 4.5) * 0.45 : 1.25;
      usbHaloMatRef.current.color.set(powerOutage ? '#334155' : usbEngaged ? '#34d399' : '#10b981');
      usbHaloMatRef.current.emissive.set(powerOutage ? '#000000' : usbEngaged ? '#34d399' : '#10b981');
      usbHaloMatRef.current.emissiveIntensity = powerOutage ? 0.04 : pulse;
    }
    if (usbLedMatRef.current) {
      usbLedMatRef.current.emissive.set(powerOutage ? '#000000' : usbEngaged ? '#38bdf8' : '#22c55e');
      usbLedMatRef.current.emissiveIntensity = powerOutage ? 0.05 : usbEngaged ? 2.1 : 1.3;
    }

    // 3. Live OLED Payment Overlay & Mini TPE Screen (zero per-frame redraw when idle!)
    const stage = LIVE_PAYMENT_STATE.kioskPaymentStage;
    const method = LIVE_PAYMENT_STATE.kioskMethod;
    const service = LIVE_PAYMENT_STATE.kioskSelectedService;
    const approved = stage === 'approved';
    const active = stage === 'active' || stage === 'processing';

    if (overlayMeshRef.current) {
      overlayMeshRef.current.visible = stage !== 'idle' && !powerOutage && !tamperAlarm && !isXray;
    }
    const overlaySig = `${lang}|${stage}|${method}|${service}|${powerOutage ? 1 : 0}`;
    const needOverlayPulse = active && now - lastOverlayRedrawRef.current > 0.075;
    if (overlaySig !== lastOverlaySigRef.current || needOverlayPulse) {
      lastOverlaySigRef.current = overlaySig;
      lastOverlayRedrawRef.current = now;
      const pulse = 0.5 + 0.5 * Math.sin(now * 4.2);
      drawKioskPaymentOverlay(overlayCanvas, {
        lang,
        stage,
        method,
        service,
        pulse,
        powerOutage,
      });
      overlayTexture.needsUpdate = true;
    }

    const tpeSig = `${lang}|${stage}|${method}|${powerOutage ? 1 : 0}`;
    if (tpeSig !== lastTpeSigRef.current) {
      lastTpeSigRef.current = tpeSig;
      drawKioskTpeScreen(tpeCanvas, { lang, stage, method, powerOutage });
      tpeTexture.needsUpdate = true;
    }

    // 4. Live Credit Card, Cash DZD & Contactless NFC Payment Terminal LED feedback
    if (payScreenMatRef.current) {
      payScreenMatRef.current.emissiveIntensity = powerOutage
        ? 0.06
        : approved
          ? 1.55
          : active
            ? 1.35 + Math.sin(now * 6) * 0.2
            : 0.92;
    }
    if (paySlotLedMatRef.current) {
      const isCard = method === 'card' && active;
      paySlotLedMatRef.current.emissive.set(approved ? '#22c55e' : isCard ? '#f59e0b' : '#38bdf8');
      paySlotLedMatRef.current.emissiveIntensity = powerOutage ? 0.06 : approved || isCard ? 2.4 : 1.25;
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
      const isCash = method === 'cash' && active;
      cashSlotLedMatRef.current.emissive.set(approved ? '#22c55e' : isCash ? '#facc15' : '#10b981');
      cashSlotLedMatRef.current.emissiveIntensity = powerOutage ? 0.06 : isCash || approved ? 2.4 : 1.15;
    }
    if (nfcPadRing1Ref.current && nfcPadRing2Ref.current) {
      const isNfc = method === 'nfc' && active;
      const col = approved ? '#22c55e' : isNfc ? '#38bdf8' : '#38bdf8';
      const intensity = powerOutage ? 0.06 : approved ? 2.6 : isNfc ? 2.2 + Math.sin(now * 8) * 0.5 : 1.4;
      nfcPadRing1Ref.current.emissive.set(col);
      nfcPadRing1Ref.current.emissiveIntensity = intensity;
      nfcPadRing2Ref.current.emissive.set(approved ? '#4ade80' : '#22c55e');
      nfcPadRing2Ref.current.emissiveIntensity = powerOutage ? 0.06 : approved ? 2.4 : isNfc ? 2.0 : 1.1;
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

      {/* Structural kiosk shells & doors rendered by unified Draco /models/station.glb */}
      {/* Synchronized Interactive OLED Screen, Payment Terminal, Type-F Schuko & USB-C PD 30W Bay */}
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

        {/* Lightweight Live Payment Status Overlay ("LECTURE EN COURS..." / "PAIEMENT ACCEPTÉ ✓") */}
        <mesh ref={overlayMeshRef} position={[0, 2.02, 0.336]} renderOrder={10} visible={false}>
          <planeGeometry args={[0.73, 1.44]} />
          <meshBasicMaterial
            map={overlayTexture}
            transparent
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-6}
            polygonOffsetUnits={-6}
            toneMapped={false}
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
            <mesh position={[0.048, -0.004, 0.009]}>
              <boxGeometry args={[0.008, 0.036, 0.006]} />
              <meshStandardMaterial color="#020617" roughness={0.5} />
            </mesh>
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
              map={tpeTexture}
              emissiveMap={tpeTexture}
              emissive="#ffffff"
              emissiveIntensity={0.92}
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
                emissiveIntensity={1.25}
                toneMapped={false}
              />
            </mesh>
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
              <meshStandardMaterial
                ref={nfcPadRing1Ref}
                color="#38bdf8"
                emissive="#38bdf8"
                emissiveIntensity={1.4}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 0, 0.005]}>
              <ringGeometry args={[0.030, 0.036, 20]} />
              <meshStandardMaterial
                ref={nfcPadRing2Ref}
                color="#22c55e"
                emissive="#22c55e"
                emissiveIntensity={1.1}
                toneMapped={false}
              />
            </mesh>
          </group>
        </group>

        {/* ==================== UNIFIED LOWER HARDWARE OUTLET BAY ==================== */}
        {!isXray && (
          <group>
            {/* Dark Anodized Service Backplate bridging cleanly from GLB door (z=0.295) to flush trim */}
            <RoundedBox args={[0.78, 0.50, 0.050]} radius={0.012} smoothness={2} position={[0, 0.80, 0.312]} castShadow receiveShadow>
              <meshStandardMaterial color="#151b23" metalness={0.78} roughness={0.34} />
            </RoundedBox>
            {/* Chamfered Satin Silver Perimeter Trim */}
            <RoundedBox args={[0.74, 0.46, 0.012]} radius={0.008} smoothness={2} position={[0, 0.80, 0.334]}>
              <meshStandardMaterial color="#64748b" metalness={0.86} roughness={0.26} />
            </RoundedBox>
            {/* Inner Matte Obsidian Recess Face */}
            <mesh position={[0, 0.80, 0.341]}>
              <boxGeometry args={[0.71, 0.43, 0.004]} />
              <meshStandardMaterial color="#0f151d" roughness={0.55} metalness={0.35} />
            </mesh>
            {/* 4 Stainless Hex Fastener Screws */}
            {[
              [-0.335, 0.99],
              [0.335, 0.99],
              [-0.335, 0.61],
              [0.335, 0.61],
            ].map(([sx, sy], idx) => (
              <mesh key={idx} position={[sx, sy, 0.344]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.007, 0.007, 0.006, 6]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
              </mesh>
            ))}

            {/* 1. LEFT-SIDE REALISTIC RECESSED 220V TYPE-F SCHUKO WALL SOCKET (station [-0.22, 0.72, 0.14]) */}
            <group position={SCHUKO_LOCAL_POS}>
              {/* Outer Brushed Anthracite Frame (spans backward cleanly into mounting plate) */}
              <RoundedBox args={[0.162, 0.162, 0.028]} radius={0.012} smoothness={3} position={[0, 0, -0.012]} castShadow>
                <meshStandardMaterial color="#232b36" metalness={0.78} roughness={0.32} />
              </RoundedBox>
              {/* Satin Anodized Bevel Trim Collar */}
              <RoundedBox args={[0.146, 0.146, 0.008]} radius={0.009} smoothness={2} position={[0, 0, 0.001]}>
                <meshStandardMaterial color="#7b8794" metalness={0.86} roughness={0.24} />
              </RoundedBox>
              {/* Labeled Anthracite Faceplate */}
              <mesh position={[0, 0, 0.0055]}>
                <planeGeometry args={[0.136, 0.136]} />
                <meshStandardMaterial map={schukoLabelTex} roughness={0.42} metalness={0.48} />
              </mesh>

              {/* Circular Recessed Well Cavity Ring (creates unmistakable real 3D socket depth) */}
              <mesh position={[0, 0, 0.003]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.044, 0.040, 0.010, 28]} />
                <meshStandardMaterial color="#10151c" roughness={0.78} metalness={0.18} />
              </mesh>
              {/* Metallic Chamfered Rim around Circular Well */}
              <mesh position={[0, 0, 0.0068]}>
                <torusGeometry args={[0.043, 0.0032, 10, 32]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
              </mesh>
              {/* Dark Recessed Socket Bottom Disk */}
              <mesh position={[0, 0, -0.001]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.039, 0.039, 0.004, 28]} />
                <meshStandardMaterial color="#070a0f" roughness={0.88} metalness={0.1} />
              </mesh>

              {/* Two Dark Round Schuko Pin Holes (19 mm spacing = ±0.0095 m) + Brass Contact Collars */}
              {[-0.0095, 0.0095].map((px, i) => (
                <group key={i} position={[px, 0, 0.0022]}>
                  <mesh rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.0046, 0.0046, 0.004, 16]} />
                    <meshStandardMaterial color="#020305" roughness={0.95} />
                  </mesh>
                  <mesh position={[0, 0, 0.0022]}>
                    <torusGeometry args={[0.0048, 0.0009, 6, 16]} />
                    <meshStandardMaterial color="#c99a3f" metalness={0.92} roughness={0.22} />
                  </mesh>
                </group>
              ))}

              {/* Top & Bottom Brass Type-F Earthing Clips */}
              {[-1, 1].map((sign) => (
                <group key={sign} position={[0, sign * 0.0345, 0.0025]}>
                  <mesh>
                    <boxGeometry args={[0.011, 0.007, 0.008]} />
                    <meshStandardMaterial color="#d4a64a" metalness={0.94} roughness={0.18} />
                  </mesh>
                  <mesh position={[0, -sign * 0.0025, 0.004]}>
                    <boxGeometry args={[0.009, 0.004, 0.0025]} />
                    <meshStandardMaterial color="#e0b860" metalness={0.95} roughness={0.16} />
                  </mesh>
                </group>
              ))}

              {/* Left & Right Schuko Side Guide Key Notches */}
              {[-1, 1].map((sign) => (
                <mesh key={sign} position={[sign * 0.037, 0, 0.0025]}>
                  <boxGeometry args={[0.006, 0.012, 0.007]} />
                  <meshStandardMaterial color="#1f2937" roughness={0.7} />
                </mesh>
              ))}

              {/* Tiny Recessed Status Indicator LED (top-right corner of frame) */}
              <mesh position={[0.056, 0.056, 0.007]}>
                <sphereGeometry args={[0.0048, 12, 12]} />
                <meshStandardMaterial
                  ref={schukoLedMatRef}
                  color="#22c55e"
                  emissive="#22c55e"
                  emissiveIntensity={1.45}
                  toneMapped={false}
                />
              </mesh>

              {/* Slim Hinged IP54 Weatherproof Translucent Protective Flap (flips UP on plug-in!) */}
              <group position={[0, 0.054, 0.009]} ref={schukoFlapPivotRef}>
                {/* Twin Stainless Hinge Knuckles */}
                {[-0.034, 0.034].map((hx, i) => (
                  <mesh key={i} position={[hx, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.0042, 0.0042, 0.022, 10]} />
                    <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
                  </mesh>
                ))}
                {/* Dark Rubber IP54 Perimeter Seal Rim */}
                <RoundedBox args={[0.108, 0.108, 0.004]} radius={0.012} smoothness={2} position={[0, -0.054, 0.001]}>
                  <meshStandardMaterial color="#0f172a" roughness={0.85} metalness={0.05} />
                </RoundedBox>
                {/* Translucent Smoked Polycarbonate Flap Cover */}
                <RoundedBox args={[0.100, 0.100, 0.006]} radius={0.010} smoothness={3} position={[0, -0.054, 0.0045]}>
                  <meshPhysicalMaterial
                    color="#d8e6f2"
                    transparent
                    opacity={0.40}
                    roughness={0.14}
                    metalness={0.08}
                    clearcoat={1}
                    clearcoatRoughness={0.06}
                    reflectivity={0.9}
                  />
                </RoundedBox>
                {/* Lower Finger-Lift Lip Tab */}
                <RoundedBox args={[0.036, 0.008, 0.011]} radius={0.002} smoothness={2} position={[0, -0.104, 0.007]}>
                  <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.4} />
                </RoundedBox>
              </group>
            </group>

            {/* 2. RIGHT-SIDE USB-C PD 30W / USB-A PHONE CHARGING MODULE (station [+0.22, 0.90, 0.14]) */}
            <group position={[USB_LOCAL_POS[0], USB_LOCAL_POS[1] - 0.022, USB_LOCAL_POS[2]]}>
              {/* Outer Brushed Anthracite Frame */}
              <RoundedBox args={[0.162, 0.172, 0.028]} radius={0.012} smoothness={3} position={[0, 0, -0.012]} castShadow>
                <meshStandardMaterial color="#232b36" metalness={0.78} roughness={0.32} />
              </RoundedBox>
              {/* Brushed Aluminum Bezel Collar */}
              <RoundedBox args={[0.146, 0.156, 0.008]} radius={0.009} smoothness={2} position={[0, 0, 0.001]}>
                <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />
              </RoundedBox>
              {/* High-Res Legend Faceplate ("USB-C PD 30W" / "USB-A QC 3.0 · 18W" / "IP54") */}
              <mesh position={[0, 0, 0.0055]}>
                <planeGeometry args={[0.136, 0.146]} />
                <meshStandardMaterial map={usbLabelTex} roughness={0.30} metalness={0.72} />
              </mesh>

              {/* Primary USB-C PD 30W Port — CENTERED EXACTLY AT local [+0.22, 0.90, 0.36] (station [+0.22, 0.90, 0.14])! */}
              <group position={[0, 0.022, 0.005]}>
                {/* Glowing Emerald Port Halo */}
                <RoundedBox args={[0.044, 0.022, 0.004]} radius={0.008} smoothness={3} position={[0, 0, 0.001]}>
                  <meshStandardMaterial
                    ref={usbHaloMatRef}
                    color="#10b981"
                    emissive="#10b981"
                    emissiveIntensity={1.25}
                    toneMapped={false}
                  />
                </RoundedBox>
                {/* Brushed Steel Outer Collar */}
                <RoundedBox args={[0.036, 0.0155, 0.006]} radius={0.006} smoothness={3} position={[0, 0, 0.002]}>
                  <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.18} />
                </RoundedBox>
                {/* Deep Recessed USB-C Slot Cavity */}
                <RoundedBox args={[0.029, 0.010, 0.006]} radius={0.004} smoothness={2} position={[0, 0, 0.0032]}>
                  <meshStandardMaterial color="#030508" roughness={0.9} metalness={0.1} />
                </RoundedBox>
                {/* Inner USB-C Center Contact Tongue */}
                <mesh position={[0, 0, 0.0045]}>
                  <boxGeometry args={[0.022, 0.0022, 0.004]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.22} />
                </mesh>
              </group>

              {/* Secondary USB-A QC 3.0 Port */}
              <group position={[0, -0.044, 0.005]}>
                <RoundedBox args={[0.046, 0.021, 0.005]} radius={0.003} smoothness={2} position={[0, 0, 0.0015]}>
                  <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />
                </RoundedBox>
                <mesh position={[0, 0, 0.0028]}>
                  <boxGeometry args={[0.038, 0.014, 0.005]} />
                  <meshStandardMaterial color="#05080d" roughness={0.88} />
                </mesh>
                {/* Classic QC Blue Tongue Bar */}
                <mesh position={[0, 0.0032, 0.004]}>
                  <boxGeometry args={[0.034, 0.0038, 0.003]} />
                  <meshStandardMaterial color="#0284c7" roughness={0.4} metalness={0.2} />
                </mesh>
              </group>

              {/* Tiny Emerald Power Indicator LED */}
              <mesh position={[0.056, 0.062, 0.007]}>
                <sphereGeometry args={[0.0045, 12, 12]} />
                <meshStandardMaterial
                  ref={usbLedMatRef}
                  color="#22c55e"
                  emissive="#22c55e"
                  emissiveIntensity={1.3}
                  toneMapped={false}
                />
              </mesh>
            </group>
          </group>
        )}
      </group>
    </group>
  );
};
