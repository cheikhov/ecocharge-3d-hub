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
  BIKE_QUEUE_WAIT_SEC,
  LAPTOP_QUEUE_WAIT_SEC,
  SCOOTER_QUEUE_WAIT_SEC,
  getStationSurfaceY,
  sampleBikeSequence,
  sampleLaptopSequence,
  samplePhoneSequence,
  sampleScooterSequence,
} from '../../utils/stationChoreographies';
import { soundFx, type FootstepSurface } from '../../utils/sound';
import { NORMAL_SUBTLE, useAnodizedBrushedMetalPbr } from '../../utils/pbrMaps';
import { createLaptopScreenTexture } from '../../utils/textures';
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
const PHONE_PORT_W = new THREE.Vector3();
const PHONE_DIR_W = new THREE.Vector3();
const CORD_EPS = 1e-4;

// Exact CentralKiosk hardware port faces (in Station Local Space)
const SCHUKO_PORT_POS = { x: -0.22, y: 0.72, z: 0.14 } as const;
const USB_C_PORT_POS = { x: 0.22, y: 0.90, z: 0.14 } as const;
// Exact smartphone bottom USB-C port inside Bip01 R Hand local axes (matches RocketboxCommuter.tsx phone prop)
const PHONE_BOTTOM_PORT_LOCAL = new THREE.Vector3(0.068, 0.022, -0.056);
const PHONE_BOTTOM_TANGENT_LOCAL = new THREE.Vector3(0.068, 0.022, -0.175);
const STEP_STRIDE_METERS = 0.68;

function classifyFootstepSurface(sx: number, sz: number): FootstepSurface {
  if (sz <= 1.70 && sz >= -1.72 && Math.abs(sx) <= 4.66) return 'deck';
  if (sz > 1.70 && sz < 2.90) {
    if ((sx >= -3.44 && sx <= -2.02) || (sx >= 2.00 && sx <= 3.38)) return 'ramp';
    return 'deck';
  }
  return 'plaza';
}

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
  const ud = mesh.userData;
  let last: Float64Array | undefined = ud.__lastCord;
  if (!last) {
    last = new Float64Array(12);
    last[0] = NaN;
    ud.__lastCord = last;
  } else if (
    Math.abs(last[0] - p0.x) < CORD_EPS &&
    Math.abs(last[1] - p0.y) < CORD_EPS &&
    Math.abs(last[2] - p0.z) < CORD_EPS &&
    Math.abs(last[3] - p1.x) < CORD_EPS &&
    Math.abs(last[4] - p1.y) < CORD_EPS &&
    Math.abs(last[5] - p1.z) < CORD_EPS &&
    Math.abs(last[6] - p2.x) < CORD_EPS &&
    Math.abs(last[7] - p2.y) < CORD_EPS &&
    Math.abs(last[8] - p2.z) < CORD_EPS &&
    Math.abs(last[9] - p3.x) < CORD_EPS &&
    Math.abs(last[10] - p3.y) < CORD_EPS &&
    Math.abs(last[11] - p3.z) < CORD_EPS
  ) {
    return;
  }
  last[0] = p0.x; last[1] = p0.y; last[2] = p0.z;
  last[3] = p1.x; last[4] = p1.y; last[5] = p1.z;
  last[6] = p2.x; last[7] = p2.y; last[8] = p2.z;
  last[9] = p3.x; last[10] = p3.y; last[11] = p3.z;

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
}> = React.memo(({ position, rotationY, laptopGroupRef, laptopScreenMatRef }) => {
  const anodizedPbr = useAnodizedBrushedMetalPbr(1, 1);
  const laptopTexOn = React.useMemo(() => createLaptopScreenTexture(true), []);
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
                map={laptopTexOn}
                emissiveMap={laptopTexOn}
                color="#ffffff"
                emissive="#ffffff"
                emissiveIntensity={0.85}
                roughness={0.22}
                toneMapped={false}
              />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
});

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
    soundEnabled,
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
  const phoneUsbPhoneTipRef = useRef<THREE.Group>(null);
  const phoneUsbCordRef = useRef<THREE.InstancedMesh>(null);
  const phoneUsbPulsesRef = useRef<THREE.InstancedMesh>(null);
  const phonePbCordRef = useRef<THREE.InstancedMesh>(null);
  const phonePbPulsesRef = useRef<THREE.InstancedMesh>(null);
  const bikeApiRef = useRef<CommuterFrameAPI | null>(null);
  const scooterApiRef = useRef<CommuterFrameAPI | null>(null);
  const laptopApiRef = useRef<CommuterFrameAPI | null>(null);
  const phoneApiRef = useRef<CommuterFrameAPI | null>(null);
  const pbApiRef = useRef<CommuterFrameAPI | null>(null);
  const phoneRHandBoneRef = useRef<THREE.Object3D | null>(null);
  const phoneGroupRef = useRef<THREE.Group | null>(null);

  // Per-frame sampled choreography cache so sample*Sequence runs once per active avatar per frame
  const bikeFrameRef = useRef<ReturnType<typeof sampleBikeSequence> | null>(null);
  const scooterFrameRef = useRef<ReturnType<typeof sampleScooterSequence> | null>(null);
  const laptopFrameRef = useRef<ReturnType<typeof sampleLaptopSequence> | null>(null);
  const phoneFrameRef = useRef<ReturnType<typeof samplePhoneSequence> | null>(null);
  const pbFrameRef = useRef<ReturnType<typeof samplePhoneSequence> | null>(null);
  const lastLaptopChargingRef = useRef<boolean | null>(null);

  // Zero-GC footstep, plug-in & payment SFX edge-tracking refs
  const agentPrevXZRef = useRef(new Float32Array(10)); // 5 agents * [x, z]
  const agentHasPrevRef = useRef(new Uint8Array(5));
  const agentStepDistRef = useRef(new Float32Array(5));
  const prevKioskStageRef = useRef<'idle' | 'active' | 'processing' | 'approved'>('idle');
  const prevLockerActiveRef = useRef(false);
  const prevLockerApprovedRef = useRef(false);
  const prevWallPluggedRef = useRef(false);
  const prevDcPluggedRef = useRef(false);
  const prevUsbPluggedRef = useRef(false);

  const isQueueAll = activeScenario === 'all';
  const bikeWaitSec = isQueueAll ? BIKE_QUEUE_WAIT_SEC : 0;
  const scooterWaitSec = isQueueAll ? SCOOTER_QUEUE_WAIT_SEC : 0;
  const laptopWaitSec = isQueueAll ? LAPTOP_QUEUE_WAIT_SEC : 0;

  // 1. Bike Rider 60fps driver — Hitbox-resolved + Two-Hand Riding + NFC Payment + Hands-On Plug-In!
  const animateBikeRider = useCallback(
    (group: THREE.Group, api: CommuterFrameAPI) => {
      bikeApiRef.current = api;
      const elapsed = Math.max(0, performance.now() / 1000 - bikeAnim.startedAt);
      const frame = sampleBikeSequence(elapsed, bikeAnim.mode, bikeIsParked, powerOutage, bikeWaitSec);
      bikeFrameRef.current = frame;
      group.visible = frame.riderVisible;

      const [rx, rz] = frame.useExactRiderY
        ? [frame.riderPos[0], frame.riderPos[2]]
        : resolveCommuterHitbox(frame.riderPos[0], frame.riderPos[2], {
            agentId: 'bike',
            radius: 0.24,
            ignoreIds: frame.ignoreBikeHitbox ? ['docked_bike'] : [],
            bikeDocked: frame.clampClosed,
            scooterDocked: scooterIsParked,
          });

      LIVE_AGENT_POSITIONS.bike.x = rx;
      LIVE_AGENT_POSITIONS.bike.z = rz;
      LIVE_AGENT_POSITIONS.bike.active = frame.riderVisible;

      // Exact saddle/deck elevation while riding; strict ground surface elevation when walking!
      const groundedY = frame.useExactRiderY ? frame.riderPos[1] : getStationSurfaceY(rx, rz);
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
    [bikeAnim.mode, bikeAnim.startedAt, bikeIsParked, scooterIsParked, powerOutage, bikeWaitSec]
  );

  // 2. E-Scooter Rider 60fps driver — Hitbox-resolved + Two-Hand Riding + Card Payment + Hands-On Plug-In!
  const animateScooterRider = useCallback(
    (group: THREE.Group, api: CommuterFrameAPI) => {
      scooterApiRef.current = api;
      const elapsed = Math.max(0, performance.now() / 1000 - scooterAnim.startedAt);
      const frame = sampleScooterSequence(elapsed, scooterAnim.mode, scooterIsParked, powerOutage, scooterWaitSec);
      scooterFrameRef.current = frame;
      group.visible = frame.riderVisible;

      const [rx, rz] = frame.useExactRiderY
        ? [frame.riderPos[0], frame.riderPos[2]]
        : resolveCommuterHitbox(frame.riderPos[0], frame.riderPos[2], {
            agentId: 'scooter',
            radius: 0.24,
            ignoreIds: frame.ignoreScooterHitbox ? ['docked_scooter'] : [],
            bikeDocked: bikeIsParked,
            scooterDocked: frame.clampClosed,
          });

      LIVE_AGENT_POSITIONS.scooter.x = rx;
      LIVE_AGENT_POSITIONS.scooter.z = rz;
      LIVE_AGENT_POSITIONS.scooter.active = frame.riderVisible;

      const groundedY = frame.useExactRiderY ? frame.riderPos[1] : getStationSurfaceY(rx, rz);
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
    [scooterAnim.mode, scooterAnim.startedAt, scooterIsParked, bikeIsParked, powerOutage, scooterWaitSec]
  );

  // 3. Laptop User 60fps driver — Hitbox-resolved + Carries OWN Laptop & Charger + Cash Payment + Hands-On 2-Stage Plug-In!
  const animateLaptopUser = useCallback(
    (group: THREE.Group, api: CommuterFrameAPI) => {
      laptopApiRef.current = api;
      const elapsed = Math.max(0, performance.now() / 1000 - laptopAnim.startedAt);
      const frame = sampleLaptopSequence(elapsed, laptopAnim.mode, powerOutage, laptopWaitSec);
      laptopFrameRef.current = frame;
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
    [laptopAnim.mode, laptopAnim.startedAt, bikeIsParked, scooterIsParked, powerOutage, laptopWaitSec]
  );

  // 4. Dedicated Phone USB User — ALWAYS stays on Kiosk USB side (never teleports to Power Bank!)
  const animatePhoneUser = useCallback(
    (group: THREE.Group, api: CommuterFrameAPI) => {
      phoneApiRef.current = api;
      phoneGroupRef.current = group;
      const elapsed = Math.max(0, performance.now() / 1000 - phoneAnim.startedAt);
      const frame = samplePhoneSequence(elapsed, 'outlet', powerOutage);
      phoneFrameRef.current = frame;
      group.visible = frame.userVisible;

      const [rx, rz] = resolveCommuterHitbox(frame.userPos[0], frame.userPos[2], {
        agentId: 'phone',
        radius: 0.24,
        ignoreIds: frame.ignorePhoneBenchHitbox ? ['phone_bench'] : [],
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
        pbFrameRef.current = null;
        LIVE_AGENT_POSITIONS.powerbank.active = false;
        return;
      }
      const elapsed = Math.max(0, performance.now() / 1000 - powerBankAnim.startedAt);
      const frame = samplePhoneSequence(elapsed, 'powerbank', powerOutage);
      pbFrameRef.current = frame;
      group.visible = frame.userVisible;

      const [rx, rz] = resolveCommuterHitbox(frame.userPos[0], frame.userPos[2], {
        agentId: 'powerbank',
        radius: 0.24,
        ignoreIds: frame.ignorePhoneBenchHitbox ? ['phone_bench'] : [],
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
  useFrame((state, delta) => {
    const dt = Math.min(Math.max(delta, 0.001), 0.1);
    const nowSec = performance.now() / 1000;
    const pulseT = state.clock.elapsedTime;
    const kioskFrontZ = SCHUKO_PORT_POS.z + explodeAmount * 0.85;
    const sfxEnabled = soundEnabled && !powerOutage;

    // Aggregate Payment Terminal & Locker Reader active/approved status across all 4 users
    // Reuse frames sampled by each avatar's animate* callback to halve sample*Sequence calls per frame.
    const bf = showBikeUser
      ? (bikeFrameRef.current ??
        sampleBikeSequence(Math.max(0, nowSec - bikeAnim.startedAt), bikeAnim.mode, bikeIsParked, powerOutage, bikeWaitSec))
      : null;
    const sf = showScooterUser
      ? (scooterFrameRef.current ??
        sampleScooterSequence(Math.max(0, nowSec - scooterAnim.startedAt), scooterAnim.mode, scooterIsParked, powerOutage, scooterWaitSec))
      : null;
    const lf = showLaptopUser
      ? (laptopFrameRef.current ??
        sampleLaptopSequence(Math.max(0, nowSec - laptopAnim.startedAt), laptopAnim.mode, powerOutage, laptopWaitSec))
      : null;
    const pf = showPhoneUser
      ? (phoneFrameRef.current ??
        samplePhoneSequence(Math.max(0, nowSec - phoneAnim.startedAt), 'outlet', powerOutage))
      : null;
    const pbf =
      showPhoneUser && powerBankAnim.active
        ? (pbFrameRef.current ??
          samplePhoneSequence(Math.max(0, nowSec - powerBankAnim.startedAt), 'powerbank', powerOutage))
        : null;
    if (!showBikeUser) bikeFrameRef.current = null;
    if (!showScooterUser) scooterFrameRef.current = null;
    if (!showLaptopUser) laptopFrameRef.current = null;
    if (!showPhoneUser) {
      phoneFrameRef.current = null;
      pbFrameRef.current = null;
      phoneRHandBoneRef.current = null;
      phoneGroupRef.current = null;
    } else if (!powerBankAnim.active) {
      pbFrameRef.current = null;
    }

    const kioskActive = Boolean(
      bf?.payingAtKiosk || sf?.payingAtKiosk || lf?.payingAtKiosk || pf?.payingAtKiosk
    );
    const kioskApproved = Boolean(
      bf?.paymentApproved || sf?.paymentApproved || lf?.paymentApproved || pf?.paymentApproved
    );
    LIVE_PAYMENT_STATE.kioskActive = kioskActive;
    LIVE_PAYMENT_STATE.kioskApproved = kioskApproved;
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

    const nextStage: 'idle' | 'active' | 'processing' | 'approved' = kioskApproved
      ? 'approved'
      : kioskActive
        ? LIVE_PAYMENT_STATE.kioskCardInsert > 0.25 || LIVE_PAYMENT_STATE.kioskCashInsert > 0.25
          ? 'processing'
          : 'active'
        : 'idle';
    LIVE_PAYMENT_STATE.kioskPaymentStage = nextStage;
    LIVE_PAYMENT_STATE.kioskPaymentLabel =
      nextStage === 'approved'
        ? 'PAIEMENT ACCEPTÉ ✓ · RECHARGE EN COURS'
        : nextStage === 'idle'
          ? ''
          : 'LECTURE EN COURS...';

    LIVE_PAYMENT_STATE.schukoFlapTarget = lf && lf.wallPlugProgress > 0.02 ? 1 : 0;
    LIVE_PAYMENT_STATE.usbPortActive = Boolean(pf && pf.usbCharging);

    const lockerActive = Boolean(pbf?.payingAtLocker);
    const lockerApproved = Boolean(pbf?.lockerPaymentApproved);
    LIVE_PAYMENT_STATE.lockerActive = lockerActive;
    LIVE_PAYMENT_STATE.lockerApproved = lockerApproved;

    // Edge-triggered Kiosk & Locker payment SFX
    if (nextStage !== prevKioskStageRef.current) {
      if (nextStage === 'approved') {
        soundFx.paymentApproved(sfxEnabled);
      } else if (nextStage === 'active' || (nextStage === 'processing' && prevKioskStageRef.current === 'idle')) {
        soundFx.paymentTap(LIVE_PAYMENT_STATE.kioskMethod, sfxEnabled);
      }
      prevKioskStageRef.current = nextStage;
    }
    if (lockerActive && !prevLockerActiveRef.current) {
      soundFx.paymentTap('card', sfxEnabled);
    }
    prevLockerActiveRef.current = lockerActive;
    if (lockerApproved && !prevLockerApprovedRef.current) {
      soundFx.paymentApproved(sfxEnabled);
    }
    prevLockerApprovedRef.current = lockerApproved;

    // Zero-GC footstep SFX across all 5 commuters when walking/strolling stride crosses threshold
    const prevXZ = agentPrevXZRef.current;
    const hasPrev = agentHasPrevRef.current;
    const stepAcc = agentStepDistRef.current;
    const updateAgentStep = (idx: number, active: boolean, x: number, z: number, clip: string) => {
      const base = idx * 2;
      if (!active) {
        hasPrev[idx] = 0;
        stepAcc[idx] = 0;
        return;
      }
      if (!hasPrev[idx]) {
        prevXZ[base] = x;
        prevXZ[base + 1] = z;
        hasPrev[idx] = 1;
        return;
      }
      const dist = Math.hypot(x - prevXZ[base], z - prevXZ[base + 1]);
      prevXZ[base] = x;
      prevXZ[base + 1] = z;
      if (dist > 0.8) {
        stepAcc[idx] = 0;
        return;
      }
      const speed = dist / dt;
      if (clip !== 'sit_chair_idle' && speed >= 0.34 && speed <= 2.4) {
        stepAcc[idx] += dist;
        if (stepAcc[idx] >= STEP_STRIDE_METERS) {
          stepAcc[idx] -= STEP_STRIDE_METERS;
          soundFx.step(classifyFootstepSurface(x, z), sfxEnabled);
        }
      }
    };
    updateAgentStep(0, Boolean(bf?.riderVisible), LIVE_AGENT_POSITIONS.bike.x, LIVE_AGENT_POSITIONS.bike.z, bf?.riderClip ?? 'idle_breathe');
    updateAgentStep(1, Boolean(sf?.riderVisible), LIVE_AGENT_POSITIONS.scooter.x, LIVE_AGENT_POSITIONS.scooter.z, sf?.riderClip ?? 'idle_breathe');
    updateAgentStep(2, Boolean(lf?.userVisible), LIVE_AGENT_POSITIONS.laptop.x, LIVE_AGENT_POSITIONS.laptop.z, lf?.userClip ?? 'idle_breathe');
    updateAgentStep(3, Boolean(pf?.userVisible), LIVE_AGENT_POSITIONS.phone.x, LIVE_AGENT_POSITIONS.phone.z, pf?.userClip ?? 'idle_breathe');
    updateAgentStep(4, Boolean(pbf?.userVisible), LIVE_AGENT_POSITIONS.powerbank.x, LIVE_AGENT_POSITIONS.powerbank.z, pbf?.userClip ?? 'idle_breathe');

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

    // --- A. Laptop User's Personal Charger — SCHUKO PLUG SEATS SQUARELY INTO station [-0.22, 0.72, 0.14]! ---
    if (lf) {
      if (laptopDeskMeshRef.current) {
        laptopDeskMeshRef.current.visible = lf.laptopOnDesk;
      }
      if (laptopScreenMatRef.current && lastLaptopChargingRef.current !== lf.isCharging) {
        lastLaptopChargingRef.current = lf.isCharging;
        const tex = createLaptopScreenTexture(lf.isCharging);
        laptopScreenMatRef.current.map = tex;
        laptopScreenMatRef.current.emissiveMap = tex;
        laptopScreenMatRef.current.emissive.set('#ffffff');
        laptopScreenMatRef.current.emissiveIntensity = lf.isCharging ? 1.05 : 0.42;
        laptopScreenMatRef.current.needsUpdate = true;
      }

      // Edge-triggered plug/unplug SFX for wall Schuko & laptop DC jack
      if (lf.wallPlugProgress >= 0.97 && !prevWallPluggedRef.current) {
        prevWallPluggedRef.current = true;
        soundFx.plugIn(sfxEnabled);
      } else if (lf.wallPlugProgress < 0.15 && prevWallPluggedRef.current) {
        prevWallPluggedRef.current = false;
        soundFx.unplug(sfxEnabled);
      }
      if (lf.laptopPlugProgress >= 0.97 && !prevDcPluggedRef.current) {
        prevDcPluggedRef.current = true;
        soundFx.plugIn(sfxEnabled);
      } else if (lf.laptopPlugProgress < 0.15 && prevDcPluggedRef.current) {
        prevDcPluggedRef.current = false;
        soundFx.unplug(sfxEnabled);
      }

      const wallVisible = lf.wallPlugProgress > 0.04;
      const dcVisible = lf.laptopPlugProgress > 0.04;

      // Exact recessed Type-F Schuko plug target: pins enter straight along -Z into [-0.22, 0.72, 0.14]
      let plugX: number = SCHUKO_PORT_POS.x;
      let plugY = THREE.MathUtils.lerp(0.84, SCHUKO_PORT_POS.y, lf.wallPlugProgress);
      let plugZ = THREE.MathUtils.lerp(kioskFrontZ + 0.22, kioskFrontZ, lf.wallPlugProgress);
      if (lf.wallPlugProgress > 0.01 && lf.wallPlugProgress < 0.99 && LIVE_HAND_POSITIONS.laptopRightValid) {
        const lock =
          THREE.MathUtils.smoothstep(lf.wallPlugProgress, 0.01, 0.14) *
          (1 - THREE.MathUtils.smoothstep(lf.wallPlugProgress, 0.86, 0.99));
        plugX = THREE.MathUtils.lerp(plugX, LIVE_HAND_POSITIONS.laptopRight.x, lock);
        plugY = THREE.MathUtils.lerp(plugY, LIVE_HAND_POSITIONS.laptopRight.y, lock);
        plugZ = THREE.MathUtils.lerp(plugZ, LIVE_HAND_POSITIONS.laptopRight.z, lock);
      }
      if (personalSchukoPlugRef.current) {
        personalSchukoPlugRef.current.visible = wallVisible;
        personalSchukoPlugRef.current.position.set(plugX, plugY, plugZ);
      }

      // Rest laptop AC power brick neatly on the right corner of the oak desk (y = 1.021) — NEVER drops onto the ground!
      const brickX = THREE.MathUtils.lerp(-0.62, -0.78, Math.min(1, lf.wallPlugProgress * 1.15));
      const brickY = THREE.MathUtils.lerp(0.92, 1.021, Math.min(1, lf.wallPlugProgress * 1.15));
      const brickZ = THREE.MathUtils.lerp(0.38, 0.33, lf.wallPlugProgress);
      if (personalBrickRef.current) {
        personalBrickRef.current.visible = wallVisible;
        personalBrickRef.current.position.set(brickX, brickY, brickZ);
        personalBrickRef.current.rotation.set(0, 2.75, 0);
      }

      // Clean suspended AC cord from molded Schuko plug (+Z = +0.056) straight up to desk brick (stays >= 35cm off floor!)
      P0.set(plugX, plugY, plugZ + 0.056);
      P1.set(plugX - 0.14, Math.max(0.68, plugY - 0.04), plugZ + 0.14);
      P2.set(brickX + 0.16, Math.max(0.86, brickY - 0.12), brickZ - 0.04);
      P3.set(brickX, brickY, brickZ);
      updateInstancedCord(personalWallCordRef.current, P0, P1, P2, P3, wallVisible);
      updateInstancedPulses(personalAcPulsesRef.current, P0, P1, P2, P3, lf.isCharging, pulseT);

      // Clean desktop DC cord running neatly across the oak table surface into the laptop DC port (never hangs to ground!)
      P0.set(brickX, brickY, brickZ);
      P1.set(brickX - 0.06, 1.026, brickZ + 0.03);
      let tipX = THREE.MathUtils.lerp(-0.76, -0.92, lf.laptopPlugProgress);
      let tipY = THREE.MathUtils.lerp(1.03, 1.015, lf.laptopPlugProgress);
      let tipZ = THREE.MathUtils.lerp(0.39, 0.39, lf.laptopPlugProgress);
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
      P2.set(-0.86, 1.026, 0.38);
      P3.set(tipX, tipY, tipZ);
      updateInstancedCord(personalDcCordRef.current, P0, P1, P2, P3, dcVisible);
      updateInstancedPulses(personalDcPulsesRef.current, P0, P1, P2, P3, lf.isCharging, pulseT);
    }

    // --- B. Phone USB-C Cable — P0 LOCKED INTO station [+0.22, 0.90, 0.14], P3 LOCKED INTO BOTTOM OF HELD PHONE! ---
    if (pf && rootRef.current) {
      if (pf.usbPlugProgress >= 0.97 && !prevUsbPluggedRef.current) {
        prevUsbPluggedRef.current = true;
        soundFx.plugIn(sfxEnabled);
      } else if (pf.usbPlugProgress < 0.15 && prevUsbPluggedRef.current) {
        prevUsbPluggedRef.current = false;
        soundFx.unplug(sfxEnabled);
      }

      const usbVis = pf.usbPlugProgress > 0.04;
      let uPlugX: number = USB_C_PORT_POS.x;
      let uPlugY = THREE.MathUtils.lerp(0.96, USB_C_PORT_POS.y, pf.usbPlugProgress);
      let uPlugZ = THREE.MathUtils.lerp(kioskFrontZ + 0.20, kioskFrontZ, pf.usbPlugProgress);
      if (pf.usbPlugProgress > 0.01 && pf.usbPlugProgress < 0.99 && LIVE_HAND_POSITIONS.phoneLeftValid) {
        const lock =
          THREE.MathUtils.smoothstep(pf.usbPlugProgress, 0.01, 0.14) *
          (1 - THREE.MathUtils.smoothstep(pf.usbPlugProgress, 0.86, 0.99));
        uPlugX = THREE.MathUtils.lerp(uPlugX, LIVE_HAND_POSITIONS.phoneLeft.x, lock);
        uPlugY = THREE.MathUtils.lerp(uPlugY, LIVE_HAND_POSITIONS.phoneLeft.y, lock);
        uPlugZ = THREE.MathUtils.lerp(uPlugZ, LIVE_HAND_POSITIONS.phoneLeft.z, lock);
      }

      if (phoneUsbPlugRef.current) {
        phoneUsbPlugRef.current.visible = usbVis;
        phoneUsbPlugRef.current.position.set(uPlugX, uPlugY, uPlugZ);
      }

      // Cache Bip01 R Hand bone once so P3 welds precisely into the smartphone's bottom USB-C port!
      if (!phoneRHandBoneRef.current && phoneGroupRef.current) {
        const found = phoneGroupRef.current.getObjectByName('Bip01 R Hand');
        if (found) phoneRHandBoneRef.current = found;
      }

      let hasPhonePort = false;
      if (phoneRHandBoneRef.current) {
        PHONE_PORT_W.copy(PHONE_BOTTOM_PORT_LOCAL);
        phoneRHandBoneRef.current.localToWorld(PHONE_PORT_W);
        rootRef.current.worldToLocal(PHONE_PORT_W);

        PHONE_DIR_W.copy(PHONE_BOTTOM_TANGENT_LOCAL);
        phoneRHandBoneRef.current.localToWorld(PHONE_DIR_W);
        rootRef.current.worldToLocal(PHONE_DIR_W);
        hasPhonePort = true;
      } else if (phoneApiRef.current && phoneApiRef.current.getRightHandWorld(HAND_R_W)) {
        rootRef.current.worldToLocal(HAND_R_W);
        PHONE_PORT_W.set(HAND_R_W.x, HAND_R_W.y - 0.072, HAND_R_W.z);
        PHONE_DIR_W.set(HAND_R_W.x, HAND_R_W.y - 0.19, HAND_R_W.z);
        hasPhonePort = true;
      }

      if (!hasPhonePort) {
        PHONE_PORT_W.set(pf.userPos[0] - 0.1, pf.userPos[1] + 1.02, pf.userPos[2] - 0.22);
        PHONE_DIR_W.set(pf.userPos[0] - 0.1, pf.userPos[1] + 0.90, pf.userPos[2] - 0.22);
      }

      // Molded white USB-C plug boot sitting right inside the smartphone's bottom USB-C edge
      if (phoneUsbPhoneTipRef.current) {
        phoneUsbPhoneTipRef.current.visible = usbVis;
        phoneUsbPhoneTipRef.current.position.copy(PHONE_PORT_W);
        V_DIR.subVectors(PHONE_DIR_W, PHONE_PORT_W);
        if (V_DIR.lengthSq() > 1e-6) {
          V_DIR.normalize();
          phoneUsbPhoneTipRef.current.quaternion.setFromUnitVectors(V_UP, V_DIR);
        }
      }

      // P0 starts squarely at the USB-C plug rear boot (+Z = +0.036); P3 ends at phone bottom port!
      P0.set(uPlugX, uPlugY, uPlugZ + 0.036);
      P1.set(uPlugX, uPlugY - 0.12, uPlugZ + 0.20);
      P2.copy(PHONE_DIR_W);
      P3.copy(PHONE_PORT_W);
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
        P1.copy(HAND_L_W).lerp(HAND_R_W, 0.33);
        P1.y -= 0.09;
        P1.z += 0.04;
        P2.copy(HAND_L_W).lerp(HAND_R_W, 0.67);
        P2.y -= 0.09;
        P2.z += 0.04;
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

          {/* Mode 1: Molded USB-C Plug (Kiosk Port Face) + Phone Bottom USB-C Tip + Cable */}
          <group ref={phoneUsbPlugRef} visible={false}>
            {/* Brushed metallic USB-C blade entering kiosk slot along -Z */}
            <mesh position={[0, 0, -0.002]} castShadow>
              <boxGeometry args={[0.024, 0.008, 0.012]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
            </mesh>
            {/* Molded white/slate USB-C grip housing */}
            <RoundedBox args={[0.028, 0.016, 0.032]} radius={0.004} smoothness={2} position={[0, 0, 0.016]} castShadow>
              <meshStandardMaterial color="#e2e8f0" roughness={0.32} metalness={0.12} />
            </RoundedBox>
            {/* Strain relief boot facing +Z where cord P0 attaches */}
            <mesh position={[0, 0, 0.034]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.0065, 0.0085, 0.012, 10]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.45} />
            </mesh>
          </group>
          {/* Matching Phone-End Molded USB-C Boot welded into bottom edge of smartphone */}
          <group ref={phoneUsbPhoneTipRef} visible={false}>
            <mesh position={[0, 0.010, 0]}>
              <boxGeometry args={[0.014, 0.020, 0.008]} />
              <meshStandardMaterial color="#f1f5f9" roughness={0.32} />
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

          {/* Molded European Type-F Schuko Plug (twin pins enter recessed socket at [-0.22, 0.72, 0.14]) */}
          <group ref={personalSchukoPlugRef} visible={false}>
            {/* Twin Round Brass/Nickel Pins facing -Z straight into ±0.0095m holes */}
            {[-0.0095, 0.0095].map((px, i) => (
              <mesh key={i} position={[px, 0, -0.008]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.0032, 0.0032, 0.022, 12]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.18} />
              </mesh>
            ))}
            {/* Cylindrical Schuko Grip Body seated flush in recessed well */}
            <mesh position={[0, 0, 0.022]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.020, 0.022, 0.044, 18]} />
              <meshStandardMaterial color="#151a22" roughness={0.44} metalness={0.28} />
            </mesh>
            {/* Molded Strain-Relief Collar & Boot facing +Z */}
            <mesh position={[0, 0, 0.050]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.008, 0.013, 0.018, 12]} />
              <meshStandardMaterial color="#11161d" roughness={0.55} />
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
