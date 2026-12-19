import React, { useCallback, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import {
  sampleBikeSequence,
  sampleLaptopSequence,
  samplePhoneSequence,
  sampleScooterSequence,
} from '../../utils/stationChoreographies';
import { NORMAL_SUBTLE, useAnodizedBrushedMetalPbr } from '../../utils/pbrMaps';
import { RocketboxClipName, RocketboxCommuter } from './RocketboxCommuter';

const CORD_SEGS = 16;
const PULSE_CNT = 4;

const P0 = new THREE.Vector3();
const P1 = new THREE.Vector3();
const P2 = new THREE.Vector3();
const P3 = new THREE.Vector3();
const V_A = new THREE.Vector3();
const V_B = new THREE.Vector3();
const V_DIR = new THREE.Vector3();
const V_UP = new THREE.Vector3(0, 1, 0);
const Q_TMP = new THREE.Quaternion();
const S_TMP = new THREE.Vector3(1, 1, 1);
const M_TMP = new THREE.Matrix4();

function evalCubic(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  t: number,
  out: THREE.Vector3
) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  out.set(
    mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
    mt2 * mt * p0.z + 3 * mt2 * t * p1.z + 3 * mt * t2 * p2.z + t2 * t * p3.z
  );
}

function updateInstancedCord(
  mesh: THREE.InstancedMesh | null,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  visible: boolean
) {
  if (!mesh) return;
  mesh.visible = visible;
  if (!visible) return;
  for (let i = 0; i < CORD_SEGS; i++) {
    evalCubic(p0, p1, p2, p3, i / CORD_SEGS, V_A);
    evalCubic(p0, p1, p2, p3, (i + 1) / CORD_SEGS, V_B);
    V_DIR.subVectors(V_B, V_A);
    const len = Math.max(V_DIR.length(), 0.001);
    V_A.lerp(V_B, 0.5);
    Q_TMP.setFromUnitVectors(V_UP, V_DIR.normalize());
    S_TMP.set(1, len * 1.06, 1);
    M_TMP.compose(V_A, Q_TMP, S_TMP);
    mesh.setMatrixAt(i, M_TMP);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function updateInstancedPulses(
  mesh: THREE.InstancedMesh | null,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  active: boolean,
  elapsedTime: number
) {
  if (!mesh) return;
  mesh.visible = active;
  if (!active) return;
  for (let i = 0; i < PULSE_CNT; i++) {
    const u = (elapsedTime * 0.95 + i / PULSE_CNT) % 1.0;
    evalCubic(p0, p1, p2, p3, u, V_A);
    Q_TMP.identity();
    S_TMP.setScalar(0.75 + Math.sin(u * Math.PI) * 0.45);
    M_TMP.compose(V_A, Q_TMP, S_TMP);
    mesh.setMatrixAt(i, M_TMP);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

const OakChargingStationSet: React.FC<{
  position: [number, number, number];
  rotationY: number;
  laptopGroupRef: React.RefObject<THREE.Group>;
  laptopScreenMatRef: React.RefObject<THREE.MeshStandardMaterial>;
}> = ({ position, rotationY, laptopGroupRef, laptopScreenMatRef }) => {
  const anodizedPbr = useAnodizedBrushedMetalPbr(1, 1);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Warm slatted oak stool */}
      <RoundedBox args={[0.42, 0.045, 0.34]} radius={0.014} smoothness={3} position={[0, 0.47, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#c28e5c" roughness={0.62} metalness={0.05} />
      </RoundedBox>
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
        <meshStandardMaterial color="#1c222b" metalness={0.85} roughness={0.28} />
      </RoundedBox>

      {/* Matching Oak & Black Steel Side Laptop Desk Stand (permanently mounted beside stool) */}
      <group position={[0, 0, 0.42]}>
        <mesh position={[0, 0.34, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.026, 0.66, 14]} />
          <meshStandardMaterial color="#1f252e" metalness={0.82} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.012, 0]} receiveShadow>
          <boxGeometry args={[0.28, 0.02, 0.24]} />
          <meshStandardMaterial color="#1c222b" metalness={0.82} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.68, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.026, 0.28]} />
          <meshStandardMaterial color="#c28e5c" roughness={0.58} metalness={0.05} />
        </mesh>

        {/* User's Silver Aluminum Laptop (only appears once user arrives & places it on the desk!) */}
        <group ref={laptopGroupRef} position={[0, 0.702, 0.01]} rotation={[0, Math.PI, 0]} visible={false}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.31, 0.014, 0.21]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.26} />
          </mesh>
          <mesh position={[0, 0.008, -0.01]}>
            <boxGeometry args={[0.26, 0.003, 0.11]} />
            <meshStandardMaterial color="#1e293b" roughness={0.6} />
          </mesh>
          <group position={[0, 0.01, -0.1]} rotation={[-0.24, 0, 0]}>
            <mesh position={[0, 0.1, 0]} castShadow>
              <boxGeometry args={[0.31, 0.2, 0.008]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.84} roughness={0.24} />
            </mesh>
            <mesh position={[0, 0.1, 0.005]}>
              <planeGeometry args={[0.285, 0.175]} />
              <meshStandardMaterial
                ref={laptopScreenMatRef}
                color="#0ea5e9"
                emissive="#1e293b"
                emissiveIntensity={0.35}
                toneMapped={false}
              />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
};

export const UseScenarios: React.FC = () => {
  const {
    activeScenario,
    powerOutage,
    bike,
    scooter,
    bikeAnim,
    scooterAnim,
    laptopAnim,
    phoneAnim,
    explodeAmount,
  } = useStationStore();

  const showBikeUser = activeScenario === 'all' || activeScenario === 'bike';
  const showScooterUser = activeScenario === 'all' || activeScenario === 'scooter';
  const showPhoneUser = activeScenario === 'all' || activeScenario === 'phone';
  const showLaptopUser = activeScenario === 'all' || activeScenario === 'laptop';

  // Laptop user's OWN personal charger & laptop refs (NO station cable hanging out beforehand!)
  const laptopDeskMeshRef = useRef<THREE.Group>(null);
  const laptopScreenMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const laptopCarryBagRef = useRef<THREE.Group>(null);
  const personalSchukoPlugRef = useRef<THREE.Group>(null);
  const personalBrickRef = useRef<THREE.Mesh>(null);
  const personalWallCordRef = useRef<THREE.InstancedMesh>(null);
  const personalDcCordRef = useRef<THREE.InstancedMesh>(null);
  const personalAcPulsesRef = useRef<THREE.InstancedMesh>(null);
  const personalDcPulsesRef = useRef<THREE.InstancedMesh>(null);

  // Phone user's USB cable (Mode 1) & Handheld Portable Power Bank + Smartphone (Mode 2) refs
  const phoneUsbPlugRef = useRef<THREE.Group>(null);
  const phoneUsbCordRef = useRef<THREE.InstancedMesh>(null);
  const phoneUsbPulsesRef = useRef<THREE.InstancedMesh>(null);
  const phoneHandheldOutletRef = useRef<THREE.Group>(null);
  const phoneHandheldPowerBankRef = useRef<THREE.Group>(null);
  const pbLedMatRef = useRef<THREE.MeshStandardMaterial>(null);

  // 1. Bike Rider 60fps driver (enters from hidden West Alley -> locks -> walks around -> plugs in -> STOPS charging!)
  const animateBikeRider = useCallback(
    (group: THREE.Group, switchClip: (clip: RocketboxClipName) => void) => {
      const elapsed = Math.max(0, performance.now() / 1000 - bikeAnim.startedAt);
      const frame = sampleBikeSequence(elapsed, bikeAnim.mode, bike.isParked, powerOutage);
      group.visible = frame.riderVisible;
      group.position.set(frame.riderPos[0], frame.riderPos[1], frame.riderPos[2]);
      group.rotation.y = frame.riderYaw;
      switchClip(frame.riderClip);
    },
    [bikeAnim.mode, bikeAnim.startedAt, bike.isParked, powerOutage]
  );

  // 2. E-Scooter Rider 60fps driver (enters from hidden East Alley -> locks -> walks around -> plugs in -> STOPS charging!)
  const animateScooterRider = useCallback(
    (group: THREE.Group, switchClip: (clip: RocketboxClipName) => void) => {
      const elapsed = Math.max(0, performance.now() / 1000 - scooterAnim.startedAt);
      const frame = sampleScooterSequence(elapsed, scooterAnim.mode, scooter.isParked, powerOutage);
      group.visible = frame.riderVisible;
      group.position.set(frame.riderPos[0], frame.riderPos[1], frame.riderPos[2]);
      group.rotation.y = frame.riderYaw;
      switchClip(frame.riderClip);
    },
    [scooterAnim.mode, scooterAnim.startedAt, scooter.isParked, powerOutage]
  );

  // 3. Laptop User 60fps driver (enters from West Alley with HIS OWN charger -> plugs into 220V -> plugs into laptop -> sits!)
  const animateLaptopUser = useCallback(
    (group: THREE.Group, switchClip: (clip: RocketboxClipName) => void) => {
      const elapsed = Math.max(0, performance.now() / 1000 - laptopAnim.startedAt);
      const frame = sampleLaptopSequence(elapsed, laptopAnim.mode, powerOutage);
      group.visible = frame.userVisible;
      group.position.set(frame.userPos[0], frame.userPos[1], frame.userPos[2]);
      group.rotation.y = frame.userYaw;
      switchClip(frame.userClip);
      if (laptopCarryBagRef.current) {
        laptopCarryBagRef.current.visible = frame.carryingGear;
      }
    },
    [laptopAnim.mode, laptopAnim.startedAt, powerOutage]
  );

  // 4. Phone User 60fps driver (Mode 'outlet': kiosk USB port | Mode 'powerbank': borrow -> charge -> return -> leave!)
  const animatePhoneUser = useCallback(
    (group: THREE.Group, switchClip: (clip: RocketboxClipName) => void) => {
      const elapsed = Math.max(0, performance.now() / 1000 - phoneAnim.startedAt);
      const frame = samplePhoneSequence(elapsed, phoneAnim.mode, powerOutage);
      group.visible = frame.userVisible;
      group.position.set(frame.userPos[0], frame.userPos[1], frame.userPos[2]);
      group.rotation.y = frame.userYaw;
      switchClip(frame.userClip);

      if (phoneHandheldOutletRef.current) {
        phoneHandheldOutletRef.current.visible =
          phoneAnim.mode === 'outlet' && frame.usbPlugProgress > 0.15;
      }
      if (phoneHandheldPowerBankRef.current) {
        phoneHandheldPowerBankRef.current.visible =
          phoneAnim.mode === 'powerbank' && frame.holdingPowerBank;
      }
    },
    [phoneAnim.mode, phoneAnim.startedAt, powerOutage]
  );

  // Synchronized 60fps props & dynamic personal chargers update!
  useFrame((state) => {
    const nowSec = performance.now() / 1000;
    const pulseT = state.clock.elapsedTime;
    const kioskFrontZ = 0.295 + explodeAmount * 0.85;

    // --- A. Laptop User's Personal Charger (2-stage: 1. Plug OWN charger into 220V socket -> 2. Plug DC cord into laptop) ---
    if (showLaptopUser) {
      const lapElapsed = Math.max(0, nowSec - laptopAnim.startedAt);
      const lf = sampleLaptopSequence(lapElapsed, laptopAnim.mode, powerOutage);

      if (laptopDeskMeshRef.current) {
        laptopDeskMeshRef.current.visible = lf.laptopOnDesk;
      }
      if (laptopScreenMatRef.current) {
        laptopScreenMatRef.current.emissive.set(lf.isCharging ? '#38bdf8' : '#1e293b');
        laptopScreenMatRef.current.emissiveIntensity = lf.isCharging ? 1.25 : 0.25;
      }

      const wallVisible = lf.wallPlugProgress > 0.04;
      const dcVisible = lf.laptopPlugProgress > 0.04;

      // Personal Schuko 220V plug animates from user's hand into kiosk 220V socket [-0.20, 0.80, kioskFrontZ]
      const plugZ = THREE.MathUtils.lerp(kioskFrontZ + 0.28, kioskFrontZ + 0.02, lf.wallPlugProgress);
      const plugY = THREE.MathUtils.lerp(0.92, 0.80, lf.wallPlugProgress);
      if (personalSchukoPlugRef.current) {
        personalSchukoPlugRef.current.visible = wallVisible;
        personalSchukoPlugRef.current.position.set(-0.20, plugY, plugZ);
      }

      // Personal AC Adapter Brick lowers onto deck beside desk [-0.30, 0.335, 0.68]
      const brickY = THREE.MathUtils.lerp(0.84, 0.335, Math.min(1, lf.wallPlugProgress * 1.15));
      const brickZ = THREE.MathUtils.lerp(0.62, 0.68, lf.wallPlugProgress);
      if (personalBrickRef.current) {
        personalBrickRef.current.visible = wallVisible;
        personalBrickRef.current.position.set(-0.30, brickY, brickZ);
      }

      // Stage 1 Cord: Kiosk 220V socket -> User's floor AC power brick
      P0.set(-0.20, plugY, plugZ);
      P1.set(-0.23, plugY - 0.18, plugZ + 0.16);
      P2.set(-0.28, brickY + 0.12, brickZ - 0.12);
      P3.set(-0.30, brickY, brickZ);
      updateInstancedCord(personalWallCordRef.current, P0, P1, P2, P3, wallVisible);
      updateInstancedPulses(personalAcPulsesRef.current, P0, P1, P2, P3, lf.isCharging, pulseT);

      // Stage 2 Cord: User's floor AC power brick -> User's silver laptop on oak desk ([-0.29, 1.02, 0.78])
      P0.set(-0.30, brickY, brickZ);
      P1.set(-0.33, 0.48, 0.72);
      const tipX = THREE.MathUtils.lerp(-0.36, -0.28, lf.laptopPlugProgress);
      const tipY = THREE.MathUtils.lerp(0.88, 1.01, lf.laptopPlugProgress);
      const tipZ = THREE.MathUtils.lerp(0.86, 0.77, lf.laptopPlugProgress);
      P2.set(-0.34, 0.78, 0.76);
      P3.set(tipX, tipY, tipZ);
      updateInstancedCord(personalDcCordRef.current, P0, P1, P2, P3, dcVisible);
      updateInstancedPulses(personalDcPulsesRef.current, P0, P1, P2, P3, lf.isCharging, pulseT);
    }

    // --- B. Phone User's Personal USB Cable (Mode 1) & Power Bank LED (Mode 2) ---
    if (showPhoneUser) {
      const phElapsed = Math.max(0, nowSec - phoneAnim.startedAt);
      const pf = samplePhoneSequence(phElapsed, phoneAnim.mode, powerOutage);

      const usbVis = phoneAnim.mode === 'outlet' && pf.usbPlugProgress > 0.04;
      const uPlugZ = THREE.MathUtils.lerp(kioskFrontZ + 0.26, kioskFrontZ + 0.02, pf.usbPlugProgress);
      const uPlugY = THREE.MathUtils.lerp(0.92, 0.80, pf.usbPlugProgress);

      if (phoneUsbPlugRef.current) {
        phoneUsbPlugRef.current.visible = usbVis;
        phoneUsbPlugRef.current.position.set(0.20, uPlugY, uPlugZ);
      }

      // Personal USB cable connects kiosk USB module [+0.20, 0.80, kioskFrontZ] -> Phone user's handheld smartphone!
      const phoneHandX = pf.userPos[0] - 0.10;
      const phoneHandY = pf.userPos[1] + 1.04;
      const phoneHandZ = pf.userPos[2] - 0.22;
      P0.set(0.20, uPlugY, uPlugZ);
      P1.set(0.24, 0.68, uPlugZ + 0.20);
      P2.set(phoneHandX - 0.04, 0.86, phoneHandZ - 0.14);
      P3.set(phoneHandX, phoneHandY, phoneHandZ);
      updateInstancedCord(phoneUsbCordRef.current, P0, P1, P2, P3, usbVis);
      updateInstancedPulses(phoneUsbPulsesRef.current, P0, P1, P2, P3, pf.usbCharging, pulseT);

      if (pbLedMatRef.current) {
        pbLedMatRef.current.emissiveIntensity = pf.powerBankCharging
          ? 2.2 + Math.sin(pulseT * 5.0) * 0.8
          : 0.6;
      }
    }
  });

  if (activeScenario === 'none') return null;

  return (
    <group>
      {/* 1. E-Bike Rider (Rocketbox GLB ONLY — no old placeholder!) */}
      {showBikeUser && (
        <RocketboxCommuter
          avatarId="Male_Adult_04"
          clipName="walk"
          position={[-13.8, -0.11, 2.96]}
          rotationY={Math.PI * 0.5}
          timeOffset={0}
          prop="none"
          chargingActive={bike.stage === 'charging' && !powerOutage}
          onFrameUpdate={animateBikeRider}
          fallback={null}
        />
      )}

      {/* 2. E-Scooter Rider (Rocketbox GLB ONLY — no old placeholder!) */}
      {showScooterUser && (
        <RocketboxCommuter
          avatarId="Female_Adult_14"
          clipName="walk"
          position={[13.8, -0.11, 2.86]}
          rotationY={-Math.PI * 0.5}
          timeOffset={0.5}
          prop="none"
          chargingActive={scooter.stage === 'charging' && !powerOutage}
          onFrameUpdate={animateScooterRider}
          fallback={null}
        />
      )}

      {/* 3. Phone User — Mode 1 (Kiosk USB Outlet) & Mode 2 (Borrow Power Bank -> Charge -> Return -> Leave) */}
      {showPhoneUser && (
        <group>
          <group>
            <RocketboxCommuter
              avatarId="Female_Adult_06"
              clipName="walk"
              position={[13.0, -0.11, 3.34]}
              rotationY={-Math.PI * 0.5}
              timeOffset={0.2}
              prop="none"
              chargingActive={!powerOutage}
              onFrameUpdate={(group, switchClip) => {
                animatePhoneUser(group, switchClip);
                // Sync handheld props directly onto Phone User's world transform cleanly
                if (phoneHandheldOutletRef.current) {
                  phoneHandheldOutletRef.current.position.copy(group.position);
                  phoneHandheldOutletRef.current.rotation.copy(group.rotation);
                }
                if (phoneHandheldPowerBankRef.current) {
                  phoneHandheldPowerBankRef.current.position.copy(group.position);
                  phoneHandheldPowerBankRef.current.rotation.copy(group.rotation);
                }
              }}
              fallback={null}
            />

            {/* Handheld Smartphone (Mode 1: Kiosk USB Outlet charging) */}
            <group ref={phoneHandheldOutletRef} visible={false}>
              <group position={[0.08, 1.06, 0.25]} rotation={[-0.48, -0.12, 0.08]}>
                <mesh castShadow>
                  <boxGeometry args={[0.072, 0.145, 0.009]} />
                  <meshStandardMaterial color="#111827" metalness={0.75} roughness={0.25} />
                </mesh>
                <mesh position={[0, 0, 0.0055]}>
                  <planeGeometry args={[0.064, 0.132]} />
                  <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.5} toneMapped={false} />
                </mesh>
              </group>
            </group>

            {/* Handheld Borrowed ECOCHARGE Power Bank + Connected Smartphone (Mode 2: Power Bank Borrow/Charge/Return!) */}
            <group ref={phoneHandheldPowerBankRef} visible={false}>
              {/* Borrowed Portable Power Bank #1 in Left Hand */}
              <group position={[-0.12, 1.04, 0.24]} rotation={[-0.3, 0.2, 0.12]}>
                <RoundedBox args={[0.095, 0.18, 0.042]} radius={0.01} smoothness={2} castShadow>
                  <meshStandardMaterial color="#252d38" metalness={0.85} roughness={0.28} />
                </RoundedBox>
                <mesh position={[0, 0.092, 0]}>
                  <boxGeometry args={[0.086, 0.012, 0.036]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
                </mesh>
                <mesh position={[0.025, 0, 0.023]}>
                  <boxGeometry args={[0.014, 0.09, 0.005]} />
                  <meshStandardMaterial ref={pbLedMatRef} color="#22c55e" emissive="#22c55e" emissiveIntensity={2.2} toneMapped={false} />
                </mesh>
              </group>
              {/* Short USB-C Cord bridging Handheld Power Bank -> Smartphone */}
              <mesh position={[-0.01, 1.02, 0.25]} rotation={[0, 0, Math.PI * 0.45]}>
                <cylinderGeometry args={[0.005, 0.005, 0.22, 8]} />
                <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.8} toneMapped={false} />
              </mesh>
              {/* Smartphone Charging in Right Hand */}
              <group position={[0.10, 1.07, 0.26]} rotation={[-0.45, -0.18, -0.08]}>
                <mesh castShadow>
                  <boxGeometry args={[0.072, 0.145, 0.009]} />
                  <meshStandardMaterial color="#111827" metalness={0.75} roughness={0.25} />
                </mesh>
                <mesh position={[0, 0, 0.0055]}>
                  <planeGeometry args={[0.064, 0.132]} />
                  <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.6} toneMapped={false} />
                </mesh>
              </group>
            </group>
          </group>

          {/* Phone User's Personal USB Plug & Cable (ONLY appears once she plugs into kiosk USB port!) */}
          <group ref={phoneUsbPlugRef} visible={false}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <boxGeometry args={[0.028, 0.048, 0.018]} />
              <meshStandardMaterial color="#f1f5f9" roughness={0.35} />
            </mesh>
          </group>
          <instancedMesh ref={phoneUsbCordRef} args={[undefined, undefined, CORD_SEGS]} visible={false}>
            <cylinderGeometry args={[0.006, 0.006, 1, 8]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.45} />
          </instancedMesh>
          <instancedMesh ref={phoneUsbPulsesRef} args={[undefined, undefined, PULSE_CNT]} visible={false}>
            <sphereGeometry args={[0.011, 8, 8]} />
            <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={2.6} toneMapped={false} />
          </instancedMesh>
        </group>
      )}

      {/* 4. Laptop User — Brings HIS OWN Laptop & Personal 220V AC Charger (positioned clear of Bike User!) */}
      {showLaptopUser && (
        <group>
          <OakChargingStationSet
            position={[-0.44, 0.31, 1.14]}
            rotationY={2.66}
            laptopGroupRef={laptopDeskMeshRef}
            laptopScreenMatRef={laptopScreenMatRef}
          />

          <RocketboxCommuter
            avatarId="Male_Adult_08"
            clipName="walk"
            position={[-13.2, -0.11, 3.38]}
            rotationY={Math.PI * 0.5}
            timeOffset={0.1}
            prop="none"
            chargingActive={!powerOutage}
            onFrameUpdate={(group, switchClip) => {
              animateLaptopUser(group, switchClip);
              if (laptopCarryBagRef.current) {
                laptopCarryBagRef.current.position.copy(group.position);
                laptopCarryBagRef.current.rotation.copy(group.rotation);
              }
            }}
            fallback={null}
          />

          {/* Folded Silver Laptop + Personal Charger carried in hand while walking in */}
          <group ref={laptopCarryBagRef} visible={false}>
            <mesh position={[0.24, 0.86, 0.06]} rotation={[0.12, 0.1, 0.15]} castShadow>
              <boxGeometry args={[0.032, 0.24, 0.33]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.84} roughness={0.24} />
            </mesh>
            <mesh position={[-0.22, 0.84, 0.08]} castShadow>
              <boxGeometry args={[0.055, 0.042, 0.11]} />
              <meshStandardMaterial color="#181e27" roughness={0.45} metalness={0.4} />
            </mesh>
          </group>

          {/* User's OWN Personal 220V Schuko Plug + Floor Power Brick + Two-Stage Charger Cord */}
          <group ref={personalSchukoPlugRef} visible={false}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.022, 0.024, 0.055, 12]} />
              <meshStandardMaterial color="#151a22" roughness={0.42} metalness={0.35} />
            </mesh>
          </group>
          <RoundedBox
            ref={personalBrickRef}
            args={[0.11, 0.036, 0.056]}
            radius={0.008}
            smoothness={2}
            position={[-0.30, 0.335, 0.68]}
            visible={false}
            castShadow
          >
            <meshStandardMaterial color="#161c24" metalness={0.5} roughness={0.38} />
          </RoundedBox>
          <instancedMesh ref={personalWallCordRef} args={[undefined, undefined, CORD_SEGS]} visible={false}>
            <cylinderGeometry args={[0.007, 0.007, 1, 8]} />
            <meshStandardMaterial color="#141920" roughness={0.52} />
          </instancedMesh>
          <instancedMesh ref={personalDcCordRef} args={[undefined, undefined, CORD_SEGS]} visible={false}>
            <cylinderGeometry args={[0.006, 0.006, 1, 8]} />
            <meshStandardMaterial color="#141920" roughness={0.52} />
          </instancedMesh>
          <instancedMesh ref={personalAcPulsesRef} args={[undefined, undefined, PULSE_CNT]} visible={false}>
            <sphereGeometry args={[0.012, 8, 8]} />
            <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={2.5} toneMapped={false} />
          </instancedMesh>
          <instancedMesh ref={personalDcPulsesRef} args={[undefined, undefined, PULSE_CNT]} visible={false}>
            <sphereGeometry args={[0.011, 8, 8]} />
            <meshStandardMaterial color="#34d399" emissive="#22c55e" emissiveIntensity={2.5} toneMapped={false} />
          </instancedMesh>
        </group>
      )}
    </group>
  );
};
