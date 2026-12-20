import React, { useCallback, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import {
  LIVE_AGENT_POSITIONS,
  LIVE_HAND_POSITIONS,
  LIVE_PAYMENT_STATE,
  resolveCommuterHitbox,
} from '../../utils/collisionHitboxes';
import {
  getStationSurfaceY,
  sampleBikeSequence,
  sampleLaptopSequence,
  samplePhoneSequence,
  sampleScooterSequence,
} from '../../utils/stationChoreographies';
import { NORMAL_SUBTLE, useAnodizedBrushedMetalPbr } from '../../utils/pbrMaps';
import { CommuterFrameAPI, RocketboxCommuter } from './RocketboxCommuter';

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
const HAND_L_W = new THREE.Vector3();
const HAND_R_W = new THREE.Vector3();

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

      {/* Matching Oak & Black Steel Side Laptop Desk Stand */}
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

        {/* User's Silver Aluminum Laptop (appears once placed on desk!) */}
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

const BIKE_SPAWN: [number, number, number] = [-10.8, -0.11, 3.84];
const SCOOTER_SPAWN: [number, number, number] = [10.8, -0.11, 3.82];
const PHONE_SPAWN: [number, number, number] = [10.6, -0.11, 3.58];
const POWERBANK_SPAWN: [number, number, number] = [10.6, -0.11, 3.54];
const LAPTOP_SPAWN: [number, number, number] = [-10.6, -0.11, 3.60];
const OAK_DESK_POS: [number, number, number] = [-1.12, 0.31, 0.78];

export const UseScenarios: React.FC = React.memo(() => {
  const {
    activeScenario,
    powerOutage,
    bike,
    scooter,
    bikeAnim,
    scooterAnim,
    laptopAnim,
    phoneAnim,
    powerBankAnim,
    explodeAmount,
  } = useStationStore();
  const bikeIsParked = bike.isParked;
  const scooterIsParked = scooter.isParked;

  const rootRef = useRef<THREE.Group>(null);
  const showBikeUser = activeScenario === 'all' || activeScenario === 'bike';
  const showScooterUser = activeScenario === 'all' || activeScenario === 'scooter';
  const showPhoneUser = activeScenario === 'all' || activeScenario === 'phone';
  const showLaptopUser = activeScenario === 'all' || activeScenario === 'laptop';

  // Laptop user's OWN personal charger refs
  const laptopDeskMeshRef = useRef<THREE.Group>(null);
  const laptopScreenMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const personalSchukoPlugRef = useRef<THREE.Group>(null);
  const personalDcPlugRef = useRef<THREE.Group>(null);
  const personalBrickRef = useRef<THREE.Mesh>(null);
  const personalWallCordRef = useRef<THREE.InstancedMesh>(null);
  const personalDcCordRef = useRef<THREE.InstancedMesh>(null);
  const personalAcPulsesRef = useRef<THREE.InstancedMesh>(null);
  const personalDcPulsesRef = useRef<THREE.InstancedMesh>(null);

  // Phone user's USB cable (Mode 1) & live hand-to-hand Power Bank cord (Mode 2) refs
  const phoneUsbPlugRef = useRef<THREE.Group>(null);
  const phoneUsbCordRef = useRef<THREE.InstancedMesh>(null);
  const phoneUsbPulsesRef = useRef<THREE.InstancedMesh>(null);
  const phonePbCordRef = useRef<THREE.InstancedMesh>(null);
  const phonePbPulsesRef = useRef<THREE.InstancedMesh>(null);
  const bikeApiRef = useRef<CommuterFrameAPI | null>(null);
  const scooterApiRef = useRef<CommuterFrameAPI | null>(null);
  const laptopApiRef = useRef<CommuterFrameAPI | null>(null);
  const phoneApiRef = useRef<CommuterFrameAPI | null>(null);
  const pbApiRef = useRef<CommuterFrameAPI | null>(null);

  // 1. Bike Rider 60fps driver — Hitbox-resolved + Handlebar IK + NFC Payment + Hands-On Plug-In!
  const animateBikeRider = useCallback(
    (group: THREE.Group, api: CommuterFrameAPI) => {
      bikeApiRef.current = api;
      const elapsed = Math.max(0, performance.now() / 1000 - bikeAnim.startedAt);
      const frame = sampleBikeSequence(elapsed, bikeAnim.mode, bikeIsParked, powerOutage);
      group.visible = frame.riderVisible;

      const [rx, rz] = resolveCommuterHitbox(frame.riderPos[0], frame.riderPos[2], {
        agentId: 'bike',
        radius: 0.24,
        ignoreIds: frame.ignoreBikeHitbox ? ['docked_bike'] : [],
        bikeDocked: frame.clampClosed,
        scooterDocked: scooterIsParked,
      });

      LIVE_AGENT_POSITIONS.bike.x = rx;
      LIVE_AGENT_POSITIONS.bike.z = rz;
      LIVE_AGENT_POSITIONS.bike.active = frame.riderVisible;

      // Ground strictly to the EXACT 3D surface under resolved (rx, rz) — NEVER steps on air!
      const groundedY = getStationSurfaceY(rx, rz);
      group.position.set(rx, groundedY, rz);
      group.rotation.y = frame.riderYaw;
      api.switchClip(frame.riderClip);
      api.setArmIK(frame.armIK);
      api.setHandProps({
        rightProp: frame.rightProp,
        leftProp: frame.leftProp,
        phoneGlowColor: frame.isCharging ? '#22c55e' : '#38bdf8',
      });
    },
    [bikeAnim.mode, bikeAnim.startedAt, bikeIsParked, scooterIsParked, powerOutage]
  );

  // 2. E-Scooter Rider 60fps driver — Hitbox-resolved + Handlebar IK + Card Payment + Hands-On Plug-In!
  const animateScooterRider = useCallback(
    (group: THREE.Group, api: CommuterFrameAPI) => {
      scooterApiRef.current = api;
      const elapsed = Math.max(0, performance.now() / 1000 - scooterAnim.startedAt);
      const frame = sampleScooterSequence(elapsed, scooterAnim.mode, scooterIsParked, powerOutage);
      group.visible = frame.riderVisible;

      const [rx, rz] = resolveCommuterHitbox(frame.riderPos[0], frame.riderPos[2], {
        agentId: 'scooter',
        radius: 0.24,
        ignoreIds: frame.ignoreScooterHitbox ? ['docked_scooter'] : [],
        bikeDocked: bikeIsParked,
        scooterDocked: frame.clampClosed,
      });

      LIVE_AGENT_POSITIONS.scooter.x = rx;
      LIVE_AGENT_POSITIONS.scooter.z = rz;
      LIVE_AGENT_POSITIONS.scooter.active = frame.riderVisible;

      const groundedY = getStationSurfaceY(rx, rz);
      group.position.set(rx, groundedY, rz);
      group.rotation.y = frame.riderYaw;
      api.switchClip(frame.riderClip);
      api.setArmIK(frame.armIK);
      api.setHandProps({
        rightProp: frame.rightProp,
        leftProp: frame.leftProp,
        phoneGlowColor: frame.isCharging ? '#22c55e' : '#38bdf8',
      });
    },
    [scooterAnim.mode, scooterAnim.startedAt, scooterIsParked, bikeIsParked, powerOutage]
  );

  // 3. Laptop User 60fps driver — Hitbox-resolved + Carries OWN Laptop & Charger + Cash Payment + Hands-On 2-Stage Plug-In!
  const animateLaptopUser = useCallback(
    (group: THREE.Group, api: CommuterFrameAPI) => {
      laptopApiRef.current = api;
      const elapsed = Math.max(0, performance.now() / 1000 - laptopAnim.startedAt);
      const frame = sampleLaptopSequence(elapsed, laptopAnim.mode, powerOutage);
      group.visible = frame.userVisible;

      const [rx, rz] = frame.ignoreStoolHitbox
        ? [frame.userPos[0], frame.userPos[2]]
        : resolveCommuterHitbox(frame.userPos[0], frame.userPos[2], {
            agentId: 'laptop',
            radius: 0.24,
            bikeDocked: bikeIsParked,
            scooterDocked: scooterIsParked,
          });

      LIVE_AGENT_POSITIONS.laptop.x = rx;
      LIVE_AGENT_POSITIONS.laptop.z = rz;
      LIVE_AGENT_POSITIONS.laptop.active = frame.userVisible;

      const groundedY = getStationSurfaceY(rx, rz);
      group.position.set(rx, groundedY, rz);
      group.rotation.y = frame.userYaw;
      api.switchClip(frame.userClip);
      api.setArmIK(frame.armIK);
      api.setHandProps({ rightProp: frame.rightProp, leftProp: frame.leftProp });
    },
    [laptopAnim.mode, laptopAnim.startedAt, bikeIsParked, scooterIsParked, powerOutage]
  );

  // 4. Dedicated Phone USB User — ALWAYS stays on Kiosk USB side (never teleports to Power Bank!)
  const animatePhoneUser = useCallback(
    (group: THREE.Group, api: CommuterFrameAPI) => {
      phoneApiRef.current = api;
      const elapsed = Math.max(0, performance.now() / 1000 - phoneAnim.startedAt);
      const frame = samplePhoneSequence(elapsed, 'outlet', powerOutage);
      group.visible = frame.userVisible;

      const [rx, rz] = resolveCommuterHitbox(frame.userPos[0], frame.userPos[2], {
        agentId: 'phone',
        radius: 0.24,
        bikeDocked: bikeIsParked,
        scooterDocked: scooterIsParked,
      });

      LIVE_AGENT_POSITIONS.phone.x = rx;
      LIVE_AGENT_POSITIONS.phone.z = rz;
      LIVE_AGENT_POSITIONS.phone.active = frame.userVisible;

      const groundedY = getStationSurfaceY(rx, rz);
      group.position.set(rx, groundedY, rz);
      group.rotation.y = frame.userYaw;
      api.switchClip(frame.userClip);
      api.setArmIK(frame.armIK);
      api.setHandProps({
        rightProp: frame.rightProp,
        leftProp: frame.leftProp,
        phoneGlowColor: frame.usbCharging ? '#22c55e' : '#38bdf8',
      });
    },
    [phoneAnim.startedAt, bikeIsParked, scooterIsParked, powerOutage]
  );

  // 5. Dedicated Power Bank Locker User — Independent avatar triggered from dedicated Power Bank menu/explainer!
  const animatePowerBankUser = useCallback(
    (group: THREE.Group, api: CommuterFrameAPI) => {
      pbApiRef.current = api;
      if (!powerBankAnim.active) {
        group.visible = false;
        LIVE_AGENT_POSITIONS.powerbank.active = false;
        return;
      }
      const elapsed = Math.max(0, performance.now() / 1000 - powerBankAnim.startedAt);
      const frame = samplePhoneSequence(elapsed, 'powerbank', powerOutage);
      group.visible = frame.userVisible;

      const [rx, rz] = resolveCommuterHitbox(frame.userPos[0], frame.userPos[2], {
        agentId: 'powerbank',
        radius: 0.24,
        bikeDocked: bikeIsParked,
        scooterDocked: scooterIsParked,
      });

      LIVE_AGENT_POSITIONS.powerbank.x = rx;
      LIVE_AGENT_POSITIONS.powerbank.z = rz;
      LIVE_AGENT_POSITIONS.powerbank.active = frame.userVisible;

      const groundedY = getStationSurfaceY(rx, rz);
      group.position.set(rx, groundedY, rz);
      group.rotation.y = frame.userYaw;
      api.switchClip(frame.userClip);
      api.setArmIK(frame.armIK);
      api.setHandProps({
        rightProp: frame.rightProp,
        leftProp: frame.leftProp,
        phoneGlowColor: frame.powerBankCharging ? '#22c55e' : '#38bdf8',
      });
    },
    [powerBankAnim.active, powerBankAnim.startedAt, bikeIsParked, scooterIsParked, powerOutage]
  );

  // Synchronized 60fps props, dynamic personal cords & live Payment Terminal aggregation!
  useFrame((state) => {
    const nowSec = performance.now() / 1000;
    const pulseT = state.clock.elapsedTime;
    const kioskFrontZ = 0.125 + explodeAmount * 0.85;

    // Aggregate Payment Terminal & Locker Reader active/approved status across all 4 users
    const bf = showBikeUser
      ? sampleBikeSequence(Math.max(0, nowSec - bikeAnim.startedAt), bikeAnim.mode, bikeIsParked, powerOutage)
      : null;
    const sf = showScooterUser
      ? sampleScooterSequence(Math.max(0, nowSec - scooterAnim.startedAt), scooterAnim.mode, scooterIsParked, powerOutage)
      : null;
    const lf = showLaptopUser
      ? sampleLaptopSequence(Math.max(0, nowSec - laptopAnim.startedAt), laptopAnim.mode, powerOutage)
      : null;
    const pf = showPhoneUser
      ? samplePhoneSequence(Math.max(0, nowSec - phoneAnim.startedAt), 'outlet', powerOutage)
      : null;
    const pbf =
      showPhoneUser && powerBankAnim.active
        ? samplePhoneSequence(Math.max(0, nowSec - powerBankAnim.startedAt), 'powerbank', powerOutage)
        : null;

    LIVE_PAYMENT_STATE.kioskActive = Boolean(
      bf?.payingAtKiosk || sf?.payingAtKiosk || lf?.payingAtKiosk || pf?.payingAtKiosk
    );
    LIVE_PAYMENT_STATE.kioskApproved = Boolean(
      bf?.paymentApproved || sf?.paymentApproved || lf?.paymentApproved || pf?.paymentApproved
    );
    LIVE_PAYMENT_STATE.kioskCardInsert = Math.max(
      sf?.cardInsertDepth ?? 0,
      lf?.cardInsertDepth ?? 0
    );
    LIVE_PAYMENT_STATE.kioskCashInsert = lf?.cashInsertDepth ?? 0;
    if (lf?.payingAtKiosk) LIVE_PAYMENT_STATE.kioskMethod = 'cash';
    else if (sf?.payingAtKiosk) LIVE_PAYMENT_STATE.kioskMethod = 'card';
    else if (bf?.payingAtKiosk || pf?.payingAtKiosk) LIVE_PAYMENT_STATE.kioskMethod = 'nfc';
    LIVE_PAYMENT_STATE.kioskSelectedService = bf?.payingAtKiosk
      ? 'bike'
      : sf?.payingAtKiosk
        ? 'scooter'
        : lf?.payingAtKiosk
          ? 'laptop'
          : pf?.payingAtKiosk
            ? 'phone'
            : 'none';
    LIVE_PAYMENT_STATE.lockerActive = Boolean(pbf?.payingAtLocker);
    LIVE_PAYMENT_STATE.lockerApproved = Boolean(pbf?.lockerPaymentApproved);

    if (!showBikeUser) {
      LIVE_AGENT_POSITIONS.bike.active = false;
      LIVE_HAND_POSITIONS.bikeRightValid = false;
    }
    if (!showScooterUser) {
      LIVE_AGENT_POSITIONS.scooter.active = false;
      LIVE_HAND_POSITIONS.scooterRightValid = false;
    }
    if (!showLaptopUser) {
      LIVE_AGENT_POSITIONS.laptop.active = false;
      LIVE_HAND_POSITIONS.laptopRightValid = false;
    }
    if (!showPhoneUser) {
      LIVE_AGENT_POSITIONS.phone.active = false;
      LIVE_AGENT_POSITIONS.powerbank.active = false;
      LIVE_HAND_POSITIONS.phoneLeftValid = false;
    }

    // Publish live 3D hand bone positions (in Station Local Space) so EVERY plug stays physically held inside the user's hand!
    if (rootRef.current) {
      if (showBikeUser && bikeApiRef.current?.getRightHandWorld(HAND_R_W)) {
        rootRef.current.worldToLocal(HAND_R_W);
        LIVE_HAND_POSITIONS.bikeRight.copy(HAND_R_W);
        LIVE_HAND_POSITIONS.bikeRightValid = true;
      } else {
        LIVE_HAND_POSITIONS.bikeRightValid = false;
      }
      if (showScooterUser && scooterApiRef.current?.getRightHandWorld(HAND_R_W)) {
        rootRef.current.worldToLocal(HAND_R_W);
        LIVE_HAND_POSITIONS.scooterRight.copy(HAND_R_W);
        LIVE_HAND_POSITIONS.scooterRightValid = true;
      } else {
        LIVE_HAND_POSITIONS.scooterRightValid = false;
      }
      if (showLaptopUser && laptopApiRef.current?.getRightHandWorld(HAND_R_W)) {
        rootRef.current.worldToLocal(HAND_R_W);
        LIVE_HAND_POSITIONS.laptopRight.copy(HAND_R_W);
        LIVE_HAND_POSITIONS.laptopRightValid = true;
      } else {
        LIVE_HAND_POSITIONS.laptopRightValid = false;
      }
      if (showPhoneUser && phoneApiRef.current?.getLeftHandWorld(HAND_L_W)) {
        rootRef.current.worldToLocal(HAND_L_W);
        LIVE_HAND_POSITIONS.phoneLeft.copy(HAND_L_W);
        LIVE_HAND_POSITIONS.phoneLeftValid = true;
      } else {
        LIVE_HAND_POSITIONS.phoneLeftValid = false;
      }
    }

    // --- A. Laptop User's Personal Charger — SCHUKO PLUG & DC JACK PHYSICALLY HELD IN HIS RIGHT HAND! ---
    if (lf) {
      if (laptopDeskMeshRef.current) {
        laptopDeskMeshRef.current.visible = lf.laptopOnDesk;
      }
      if (laptopScreenMatRef.current) {
        laptopScreenMatRef.current.emissive.set(lf.isCharging ? '#38bdf8' : '#1e293b');
        laptopScreenMatRef.current.emissiveIntensity = lf.isCharging ? 1.25 : 0.25;
      }

      const wallVisible = lf.wallPlugProgress > 0.04;
      const dcVisible = lf.laptopPlugProgress > 0.04;

      let plugX = -0.20;
      let plugY = THREE.MathUtils.lerp(0.90, 0.80, lf.wallPlugProgress);
      let plugZ = THREE.MathUtils.lerp(kioskFrontZ + 0.22, kioskFrontZ + 0.02, lf.wallPlugProgress);
      if (lf.wallPlugProgress > 0.01 && lf.wallPlugProgress < 0.99 && LIVE_HAND_POSITIONS.laptopRightValid) {
        const lock =
          THREE.MathUtils.smoothstep(lf.wallPlugProgress, 0.01, 0.14) *
          (1 - THREE.MathUtils.smoothstep(lf.wallPlugProgress, 0.88, 0.99));
        plugX = THREE.MathUtils.lerp(plugX, LIVE_HAND_POSITIONS.laptopRight.x, lock);
        plugY = THREE.MathUtils.lerp(plugY, LIVE_HAND_POSITIONS.laptopRight.y, lock);
        plugZ = THREE.MathUtils.lerp(plugZ, LIVE_HAND_POSITIONS.laptopRight.z, lock);
      }
      if (personalSchukoPlugRef.current) {
        personalSchukoPlugRef.current.visible = wallVisible;
        personalSchukoPlugRef.current.position.set(plugX, plugY, plugZ);
      }

      const brickY = THREE.MathUtils.lerp(0.84, 0.335, Math.min(1, lf.wallPlugProgress * 1.15));
      const brickZ = THREE.MathUtils.lerp(0.38, 0.34, lf.wallPlugProgress);
      if (personalBrickRef.current) {
        personalBrickRef.current.visible = wallVisible;
        personalBrickRef.current.position.set(-0.56, brickY, brickZ);
      }

      P0.set(plugX, plugY, plugZ);
      P1.set(-0.32, plugY - 0.18, plugZ + 0.12);
      P2.set(-0.48, brickY + 0.12, brickZ - 0.08);
      P3.set(-0.56, brickY, brickZ);
      updateInstancedCord(personalWallCordRef.current, P0, P1, P2, P3, wallVisible);
      updateInstancedPulses(personalAcPulsesRef.current, P0, P1, P2, P3, lf.isCharging, pulseT);

      P0.set(-0.56, brickY, brickZ);
      P1.set(-0.70, 0.48, 0.36);
      let tipX = THREE.MathUtils.lerp(-0.70, -0.92, lf.laptopPlugProgress);
      let tipY = THREE.MathUtils.lerp(0.96, 1.01, lf.laptopPlugProgress);
      let tipZ = THREE.MathUtils.lerp(0.42, 0.39, lf.laptopPlugProgress);
      if (lf.laptopPlugProgress > 0.01 && lf.laptopPlugProgress < 0.99 && LIVE_HAND_POSITIONS.laptopRightValid) {
        const lock =
          THREE.MathUtils.smoothstep(lf.laptopPlugProgress, 0.01, 0.14) *
          (1 - THREE.MathUtils.smoothstep(lf.laptopPlugProgress, 0.88, 0.99));
        tipX = THREE.MathUtils.lerp(tipX, LIVE_HAND_POSITIONS.laptopRight.x, lock);
        tipY = THREE.MathUtils.lerp(tipY, LIVE_HAND_POSITIONS.laptopRight.y, lock);
        tipZ = THREE.MathUtils.lerp(tipZ, LIVE_HAND_POSITIONS.laptopRight.z, lock);
      }
      if (personalDcPlugRef.current) {
        personalDcPlugRef.current.visible = dcVisible;
        personalDcPlugRef.current.position.set(tipX, tipY, tipZ);
      }
      P2.set(-0.82, 0.80, 0.38);
      P3.set(tipX, tipY, tipZ);
      updateInstancedCord(personalDcCordRef.current, P0, P1, P2, P3, dcVisible);
      updateInstancedPulses(personalDcPulsesRef.current, P0, P1, P2, P3, lf.isCharging, pulseT);
    }

    // --- B. Phone USB User's Cable — USB PLUG PHYSICALLY HELD IN HER LEFT HAND WHILE INSERTING INTO KIOSK! ---
    if (pf && rootRef.current) {
      const usbVis = pf.usbPlugProgress > 0.04;
      let uPlugX = 0.20;
      let uPlugY = THREE.MathUtils.lerp(0.90, 0.80, pf.usbPlugProgress);
      let uPlugZ = THREE.MathUtils.lerp(kioskFrontZ + 0.20, kioskFrontZ + 0.02, pf.usbPlugProgress);
      if (pf.usbPlugProgress > 0.01 && pf.usbPlugProgress < 0.99 && LIVE_HAND_POSITIONS.phoneLeftValid) {
        const lock =
          THREE.MathUtils.smoothstep(pf.usbPlugProgress, 0.01, 0.14) *
          (1 - THREE.MathUtils.smoothstep(pf.usbPlugProgress, 0.88, 0.99));
        uPlugX = THREE.MathUtils.lerp(uPlugX, LIVE_HAND_POSITIONS.phoneLeft.x, lock);
        uPlugY = THREE.MathUtils.lerp(uPlugY, LIVE_HAND_POSITIONS.phoneLeft.y, lock);
        uPlugZ = THREE.MathUtils.lerp(uPlugZ, LIVE_HAND_POSITIONS.phoneLeft.z, lock);
      }

      if (phoneUsbPlugRef.current) {
        phoneUsbPlugRef.current.visible = usbVis;
        phoneUsbPlugRef.current.position.set(uPlugX, uPlugY, uPlugZ);
      }

      let hasRHand = false;
      if (phoneApiRef.current && phoneApiRef.current.getRightHandWorld(HAND_R_W)) {
        rootRef.current.worldToLocal(HAND_R_W);
        hasRHand = true;
      }
      if (!hasRHand) {
        HAND_R_W.set(pf.userPos[0] - 0.1, pf.userPos[1] + 1.08, pf.userPos[2] - 0.22);
      }

      P0.set(uPlugX, uPlugY, uPlugZ);
      P1.set(0.24, 0.66, uPlugZ + 0.20);
      P2.set(HAND_R_W.x - 0.04, HAND_R_W.y - 0.18, HAND_R_W.z - 0.14);
      P3.copy(HAND_R_W);
      updateInstancedCord(phoneUsbCordRef.current, P0, P1, P2, P3, usbVis);
      updateInstancedPulses(phoneUsbPulsesRef.current, P0, P1, P2, P3, pf.usbCharging, pulseT);
    }

    // --- C. Dedicated Power Bank User's Live Hand-to-Hand USB-C Cord ---
    if (pbf && rootRef.current && pbf.powerBankCharging && pbApiRef.current) {
      const okL = pbApiRef.current.getLeftHandWorld(HAND_L_W);
      const okR = pbApiRef.current.getRightHandWorld(HAND_R_W);
      if (okL && okR) {
        rootRef.current.worldToLocal(HAND_L_W);
        rootRef.current.worldToLocal(HAND_R_W);
        P0.copy(HAND_L_W);
        P1.copy(HAND_L_W).lerp(HAND_R_W, 0.33).add(new THREE.Vector3(0, -0.09, 0.04));
        P2.copy(HAND_L_W).lerp(HAND_R_W, 0.67).add(new THREE.Vector3(0, -0.09, 0.04));
        P3.copy(HAND_R_W);
        updateInstancedCord(phonePbCordRef.current, P0, P1, P2, P3, true);
        updateInstancedPulses(phonePbPulsesRef.current, P0, P1, P2, P3, true, pulseT);
      }
    } else {
      if (phonePbCordRef.current) phonePbCordRef.current.visible = false;
      if (phonePbPulsesRef.current) phonePbPulsesRef.current.visible = false;
    }
  });

  if (activeScenario === 'none') return null;

  return (
    <group ref={rootRef}>
      {/* 1. E-Bike Rider */}
      {showBikeUser && (
        <RocketboxCommuter
          avatarId="Male_Adult_04"
          clipName="walk"
          position={BIKE_SPAWN}
          rotationY={Math.PI * 0.5}
          timeOffset={0}
          onFrameUpdate={animateBikeRider}
          fallback={null}
        />
      )}

      {/* 2. E-Scooter Rider */}
      {showScooterUser && (
        <RocketboxCommuter
          avatarId="Female_Adult_14"
          clipName="walk"
          position={SCOOTER_SPAWN}
          rotationY={-Math.PI * 0.5}
          timeOffset={0.5}
          onFrameUpdate={animateScooterRider}
          fallback={null}
        />
      )}

      {/* 3. Phone User (USB Outlet OR Power Bank Borrow/Charge/Return) */}
      {showPhoneUser && (
        <group>
          <RocketboxCommuter
            avatarId="Female_Adult_06"
            clipName="walk"
            position={PHONE_SPAWN}
            rotationY={-Math.PI * 0.5}
            timeOffset={0.2}
            onFrameUpdate={animatePhoneUser}
            fallback={null}
          />

          {/* Mode 1: Personal USB Plug & Cable connected to Kiosk USB port -> R Hand Phone */}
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

          {/* 3B. Dedicated Independent Power Bank Commuter (NEVER jumps from USB Phone User!) */}
          <RocketboxCommuter
            avatarId="Male_Adult_04"
            clipName="walk"
            position={POWERBANK_SPAWN}
            rotationY={-Math.PI * 0.5}
            timeOffset={0.65}
            onFrameUpdate={animatePowerBankUser}
            fallback={null}
          />

          {/* Live Hand-to-Hand USB-C Cable bridging Borrowed Power Bank (L Hand) -> Smartphone (R Hand) */}
          <instancedMesh ref={phonePbCordRef} args={[undefined, undefined, CORD_SEGS]} visible={false}>
            <cylinderGeometry args={[0.0055, 0.0055, 1, 8]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.45} />
          </instancedMesh>
          <instancedMesh ref={phonePbPulsesRef} args={[undefined, undefined, PULSE_CNT]} visible={false}>
            <sphereGeometry args={[0.010, 8, 8]} />
            <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={2.6} toneMapped={false} />
          </instancedMesh>
        </group>
      )}

      {/* 4. Laptop User — Carries & Plugs In HIS OWN Personal 220V AC Charger */}
      {showLaptopUser && (
        <group>
          <OakChargingStationSet
            position={OAK_DESK_POS}
            rotationY={2.75}
            laptopGroupRef={laptopDeskMeshRef}
            laptopScreenMatRef={laptopScreenMatRef}
          />

          <RocketboxCommuter
            avatarId="Male_Adult_08"
            clipName="walk"
            position={LAPTOP_SPAWN}
            rotationY={Math.PI * 0.5}
            timeOffset={0.1}
            onFrameUpdate={animateLaptopUser}
            fallback={null}
          />

          <group ref={personalSchukoPlugRef} visible={false}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.022, 0.024, 0.055, 12]} />
              <meshStandardMaterial color="#151a22" roughness={0.42} metalness={0.35} />
            </mesh>
          </group>
          <group ref={personalDcPlugRef} visible={false}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.010, 0.012, 0.044, 10]} />
              <meshStandardMaterial color="#151a22" roughness={0.38} metalness={0.45} />
            </mesh>
          </group>
          <RoundedBox
            ref={personalBrickRef}
            args={[0.11, 0.036, 0.056]}
            radius={0.008}
            smoothness={2}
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
});
