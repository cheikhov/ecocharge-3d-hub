import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import { LIVE_HAND_POSITIONS } from '../../utils/collisionHitboxes';
import { soundFx } from '../../utils/sound';
import { BIKE_QUEUE_WAIT_SEC, sampleBikeSequence } from '../../utils/stationChoreographies';
import { NORMAL_SUBTLE, useAnodizedBrushedMetalPbr } from '../../utils/pbrMaps';
import { createBaySignTexture } from '../../utils/textures';
import { ColabVehicleGlb } from './ColabVehicleGlb';
import { HologramShield } from './CustomShaders';
import { ArchitecturalRamp } from './ArchitecturalRamp';

const CABLE_SEGMENTS = 18;
const PULSE_BEADS = 5;

const TMP_P0 = new THREE.Vector3();
const TMP_P1 = new THREE.Vector3();
const TMP_P2 = new THREE.Vector3();
const TMP_P3 = new THREE.Vector3();
const TMP_POS = new THREE.Vector3();
const TMP_NEXT = new THREE.Vector3();
const TMP_DIR = new THREE.Vector3();
const UP_VEC = new THREE.Vector3(0, 1, 0);
const TMP_QUAT = new THREE.Quaternion();
const TMP_SCALE = new THREE.Vector3(1, 1, 1);
const TMP_MAT = new THREE.Matrix4();

function evalCubicBezier(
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

const C_EMPTY = new THREE.Color('#38bdf8');
const C_DETECTED = new THREE.Color('#f59e0b');
const C_LOCKED = new THREE.Color('#10b981');
const C_CHARGING = new THREE.Color('#22c55e');
const C_ALARM = new THREE.Color('#ef4444');
const C_OUTAGE = new THREE.Color('#f59e0b');

export const BikeBay: React.FC = React.memo(() => {
  const { lang, bike, bikeAnim, activeScenario, powerOutage, tamperAlarm, soundEnabled } = useStationStore();
  const bikeIsParked = bike.isParked;
  const bikeClampClosed = bike.clampClosed;
  const bikeStage = bike.stage;
  const signTex = useMemo(() => createBaySignTexture('bike', lang), [lang]);
  const anodizedPbr = useAnodizedBrushedMetalPbr(1, 1);

  const leftJawRef = useRef<THREE.Mesh>(null);
  const rightJawRef = useRef<THREE.Mesh>(null);
  const bikeGroupRef = useRef<THREE.Group>(null);
  const steeringPivotRef = useRef<THREE.Object3D | null>(null);
  const frontWheelRef = useRef<THREE.Object3D | null>(null);
  const rearWheelRef = useRef<THREE.Object3D | null>(null);
  const batteryLedMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const chassisRef = useRef<THREE.Group>(null);
  const shieldRef = useRef<THREE.Group>(null);
  const smoothSteerRef = useRef(0);

  const plugRef = useRef<THREE.Group>(null);
  const cableInstRef = useRef<THREE.InstancedMesh>(null);
  const pulseInstRef = useRef<THREE.InstancedMesh>(null);
  const railLedMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const holsterRingMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const settleTimer = useRef(1);
  const prevPosRef = useRef(new THREE.Vector3());
  const hasPrevPosRef = useRef(false);
  const prevStageRef = useRef<string>(bikeStage);
  const prevPlugURef = useRef<number>(bikeStage === 'charging' ? 1 : 0);
  const animateSequence = (activeScenario === 'all' || activeScenario === 'bike') && bikeIsParked;

  useEffect(() => {
    return () => {
      soundFx.vehicleRoll('bike', 0, false);
    };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const nowSec = performance.now() / 1000;
    const elapsed = Math.max(0, nowSec - bikeAnim.startedAt);
    const bikeWaitSec = activeScenario === 'all' ? BIKE_QUEUE_WAIT_SEC : 0;
    const choreo = sampleBikeSequence(elapsed, bikeAnim.mode, animateSequence, powerOutage, bikeWaitSec);

    // 1. Electromechanical Front-Wheel Clamping Jaws
    const shouldClamp = animateSequence ? choreo.clampClosed : bikeClampClosed;
    const targetJawX = shouldClamp ? 0.082 : 0.235;
    if (leftJawRef.current) {
      leftJawRef.current.position.x = THREE.MathUtils.damp(leftJawRef.current.position.x, -targetJawX, 10, dt);
    }
    if (rightJawRef.current) {
      rightJawRef.current.position.x = THREE.MathUtils.damp(rightJawRef.current.position.x, targetJawX, 10, dt);
    }

    // 2. E-Bike World-to-Bay Local Position, YXZ Banking/Pitch/Yaw, Articulated Head-Tube Steering & Wheel Spin!
    if (bikeGroupRef.current) {
      bikeGroupRef.current.rotation.order = 'YXZ';
      if (animateSequence) {
        // BikeBay sits at station [-2.42, 0.30, 0.08]
        bikeGroupRef.current.position.set(
          choreo.bikePos[0] + 2.42,
          choreo.bikePos[1] - 0.30,
          choreo.bikePos[2] - 0.08
        );
        bikeGroupRef.current.rotation.x = THREE.MathUtils.damp(
          bikeGroupRef.current.rotation.x,
          choreo.bikePitch,
          10.5,
          dt
        );
        bikeGroupRef.current.rotation.y = choreo.bikeYaw;
        bikeGroupRef.current.rotation.z = THREE.MathUtils.damp(
          bikeGroupRef.current.rotation.z,
          choreo.bikeRoll,
          11.0,
          dt
        );
        bikeGroupRef.current.visible = choreo.bikeVisible;

        smoothSteerRef.current = THREE.MathUtils.damp(smoothSteerRef.current, choreo.bikeSteer, 14.0, dt);
        if (steeringPivotRef.current) {
          steeringPivotRef.current.rotation.y = smoothSteerRef.current;
        }

        const spinAngle = -choreo.wheelTravel / 0.34;
        if (frontWheelRef.current) frontWheelRef.current.rotation.x = -0.33929 + spinAngle;
        if (rearWheelRef.current) rearWheelRef.current.rotation.x = spinAngle;
      } else {
        const targetZ = bikeIsParked ? 0.0 : 1.75;
        const nextZ = THREE.MathUtils.damp(bikeGroupRef.current.position.z, targetZ, 6.2, dt);
        bikeGroupRef.current.position.set(0, 0.03, nextZ);
        bikeGroupRef.current.rotation.set(0, 0, 0);
        bikeGroupRef.current.visible = nextZ < 1.62;
        smoothSteerRef.current = THREE.MathUtils.damp(smoothSteerRef.current, 0, 10, dt);
        if (steeringPivotRef.current) steeringPivotRef.current.rotation.y = smoothSteerRef.current;
      }

      if (chassisRef.current) {
        if (shouldClamp && Math.abs(bikeGroupRef.current.position.z) < 0.05) {
          settleTimer.current = Math.min(1, settleTimer.current + dt * 2.5);
          const dip = Math.exp(-settleTimer.current * 7) * Math.sin(settleTimer.current * 24) * 0.015;
          chassisRef.current.position.y = -Math.abs(dip);
        } else {
          settleTimer.current = 0;
          chassisRef.current.position.y = THREE.MathUtils.damp(chassisRef.current.position.y, 0, 10, dt);
        }
      }

      // Subtle continuous wheel/electric rolling foley during arrival & departure (silent when parked or hidden)
      let rollSpeed = 0;
      if (hasPrevPosRef.current && bikeGroupRef.current.visible && dt > 1e-4) {
        const dist = prevPosRef.current.distanceTo(bikeGroupRef.current.position);
        if (dist < 0.8) {
          rollSpeed = dist / dt;
        }
      }
      prevPosRef.current.copy(bikeGroupRef.current.position);
      hasPrevPosRef.current = true;
      soundFx.vehicleRoll('bike', rollSpeed, soundEnabled && bikeGroupRef.current.visible && !powerOutage);
    }

    // 3. Articulated Charging Cable & Plug Connector — PHYSICALLY LOCKED INSIDE BIKE USER'S RIGHT HAND WHILE PLUGGING IN!
    const plugU = animateSequence ? choreo.plugProgress : bikeStage === 'charging' ? 1 : 0;
    const isChargingNow = animateSequence ? choreo.isCharging : bikeStage === 'charging' && !powerOutage;

    TMP_P0.set(0.305, 0.72, -0.14);
    const arcLift = Math.sin(plugU * Math.PI) * 0.08;
    const arcOutZ = Math.sin(plugU * Math.PI) * 0.08;
    TMP_P3.set(
      THREE.MathUtils.lerp(0.305, 0.055, plugU),
      THREE.MathUtils.lerp(0.64, 0.66, plugU) + arcLift,
      THREE.MathUtils.lerp(-0.02, -0.15, plugU) + arcOutZ
    );
    // Physically lock plug inside Bike Rider's real 3D right hand bone (ZERO telekinesis!)
    if (animateSequence && plugU > 0.01 && plugU < 0.99 && LIVE_HAND_POSITIONS.bikeRightValid) {
      const handLock =
        THREE.MathUtils.smoothstep(plugU, 0.01, 0.14) * (1 - THREE.MathUtils.smoothstep(plugU, 0.88, 0.99));
      TMP_NEXT.set(
        LIVE_HAND_POSITIONS.bikeRight.x + 2.42,
        LIVE_HAND_POSITIONS.bikeRight.y - 0.30,
        LIVE_HAND_POSITIONS.bikeRight.z - 0.08
      );
      TMP_P3.lerp(TMP_NEXT, handLock);
    }
    TMP_P1.set(0.31, 0.44, -0.10);
    TMP_P2.set(
      THREE.MathUtils.lerp(0.30, 0.18, plugU),
      THREE.MathUtils.lerp(0.42, 0.46, plugU) + arcLift * 0.45,
      THREE.MathUtils.lerp(-0.02, -0.11, plugU) + arcOutZ * 0.5
    );

    if (plugRef.current) {
      plugRef.current.position.copy(TMP_P3);
      plugRef.current.rotation.set(0, 0, THREE.MathUtils.lerp(0, Math.PI * 0.5, plugU));
    }

    if (cableInstRef.current) {
      for (let i = 0; i < CABLE_SEGMENTS; i++) {
        const t0 = i / CABLE_SEGMENTS;
        const t1 = (i + 1) / CABLE_SEGMENTS;
        evalCubicBezier(TMP_P0, TMP_P1, TMP_P2, TMP_P3, t0, TMP_POS);
        evalCubicBezier(TMP_P0, TMP_P1, TMP_P2, TMP_P3, t1, TMP_NEXT);
        TMP_DIR.subVectors(TMP_NEXT, TMP_POS);
        const len = Math.max(TMP_DIR.length(), 0.001);
        TMP_POS.lerp(TMP_NEXT, 0.5);
        TMP_QUAT.setFromUnitVectors(UP_VEC, TMP_DIR.normalize());
        TMP_SCALE.set(1, len * 1.06, 1);
        TMP_MAT.compose(TMP_POS, TMP_QUAT, TMP_SCALE);
        cableInstRef.current.setMatrixAt(i, TMP_MAT);
      }
      cableInstRef.current.instanceMatrix.needsUpdate = true;
    }

    // 4. Glowing Emerald Energy Flow Pulses
    const pulseTime = state.clock.elapsedTime;
    if (pulseInstRef.current) {
      pulseInstRef.current.visible = isChargingNow;
      if (isChargingNow) {
        for (let i = 0; i < PULSE_BEADS; i++) {
          const u = (pulseTime * 0.85 + i / PULSE_BEADS) % 1.0;
          evalCubicBezier(TMP_P0, TMP_P1, TMP_P2, TMP_P3, u, TMP_POS);
          TMP_QUAT.identity();
          TMP_SCALE.setScalar(0.75 + Math.sin(u * Math.PI) * 0.45);
          TMP_MAT.compose(TMP_POS, TMP_QUAT, TMP_SCALE);
          pulseInstRef.current.setMatrixAt(i, TMP_MAT);
        }
        pulseInstRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    // 5. Dynamic Bay LEDs, Holster Ring & E-Bike Battery LED Bar
    const liveStage = animateSequence ? choreo.bayStage : bikeStage;

    // Edge-triggered foley on stage & plug-in/unplug transitions (never repeats per frame)
    if (liveStage !== prevStageRef.current) {
      if (liveStage === 'detected') {
        soundFx.detect(soundEnabled);
      } else if (liveStage === 'locked') {
        soundFx.lock(soundEnabled);
      }
      prevStageRef.current = liveStage;
    }
    if (prevPlugURef.current < 0.97 && plugU >= 0.97) {
      soundFx.plugIn(soundEnabled);
    } else if (prevPlugURef.current >= 0.15 && plugU < 0.15) {
      soundFx.unplug(soundEnabled);
    }
    prevPlugURef.current = plugU;
    const activeColor = tamperAlarm
      ? C_ALARM
      : powerOutage && shouldClamp
        ? C_OUTAGE
        : liveStage === 'detected'
          ? C_DETECTED
          : liveStage === 'empty'
            ? C_EMPTY
            : liveStage === 'locked'
              ? C_LOCKED
              : C_CHARGING;

    if (railLedMatRef.current) {
      railLedMatRef.current.color.copy(activeColor);
      railLedMatRef.current.emissive.copy(activeColor);
      railLedMatRef.current.emissiveIntensity =
        powerOutage && !tamperAlarm
          ? 0.35
          : isChargingNow
            ? 1.75 + Math.sin(pulseTime * 4.5) * 0.45
            : 1.55;
    }
    if (holsterRingMatRef.current) {
      holsterRingMatRef.current.emissive.copy(isChargingNow ? C_CHARGING : C_EMPTY);
      holsterRingMatRef.current.emissiveIntensity = powerOutage ? 0.1 : isChargingNow ? 2.4 : 1.1;
    }
    if (batteryLedMatRef.current) {
      batteryLedMatRef.current.emissiveIntensity = isChargingNow
        ? 2.2 + Math.sin(pulseTime * 5.0) * 0.9
        : 0.08;
    }
    if (shieldRef.current) {
      shieldRef.current.visible = shouldClamp;
      shieldRef.current.scale.setScalar(isChargingNow ? 1 + Math.sin(pulseTime * 3.8) * 0.05 : 1);
    }
  });

  const staticStatusColor = tamperAlarm ? '#ef4444' : powerOutage ? '#f59e0b' : '#22c55e';
  const glowIntensity = powerOutage && !tamperAlarm ? 0.38 : 1.85;

  return (
    <group position={[-2.42, 0.3, 0.08]}>
      {/* Overhead Suspended Anodized Sign */}
      <group position={[0, 2.02, -0.35]}>
        <RoundedBox args={[0.06, 0.9, 0.05]} radius={0.01} smoothness={2} position={[0, 0.45, -0.14]}>
          <meshStandardMaterial
            color="#202630"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
          />
        </RoundedBox>
        <RoundedBox args={[0.92, 0.34, 0.055]} radius={0.018} smoothness={3} castShadow>
          <meshStandardMaterial
            color="#1b212a"
            map={anodizedPbr.map}
            normalMap={anodizedPbr.normalMap}
            normalScale={NORMAL_SUBTLE}
            roughnessMap={anodizedPbr.roughnessMap}
            metalness={0.85}
            roughness={0.28}
          />
        </RoundedBox>
        <mesh position={[0, 0, 0.03]}>
          <planeGeometry args={[0.88, 0.3]} />
          <meshStandardMaterial
            map={signTex}
            emissiveMap={signTex}
            emissive="#ffffff"
            emissiveIntensity={powerOutage ? 0.08 : 0.55}
          />
        </mesh>
      </group>

      {/* Solid Architectural Tapered Wedge Roll-In Ramp + Integrated Left Rider Pedestrian Lane */}
      <ArchitecturalRamp
        startZ={1.62}
        runLength={1.16}
        dropHeight={0.41}
        width={0.68}
        pedestrianSide="left"
        pedestrianWidth={0.66}
        statusColor={staticStatusColor}
        glowIntensity={glowIntensity}
      />

      {/* Floor Anodized Brushed Wheel Channel */}
      <RoundedBox args={[0.42, 0.04, 1.62]} radius={0.012} smoothness={3} position={[0, 0.02, -0.02]} receiveShadow>
        <meshStandardMaterial
          color="#303845"
          map={anodizedPbr.map}
          normalMap={anodizedPbr.normalMap}
          normalScale={NORMAL_SUBTLE}
          roughnessMap={anodizedPbr.roughnessMap}
          metalness={0.85}
          roughness={0.28}
          envMapIntensity={1.2}
        />
      </RoundedBox>
      <mesh position={[0, 0.045, -0.02]}>
        <boxGeometry args={[0.16, 0.02, 1.56]} />
        <meshStandardMaterial color="#171c23" metalness={0.85} roughness={0.28} />
      </mesh>

      {/* Glowing Side Rail LED Strips */}
      <mesh position={[-0.17, 0.048, -0.02]}>
        <boxGeometry args={[0.026, 0.02, 1.54]} />
        <meshStandardMaterial ref={railLedMatRef} color={staticStatusColor} emissive={staticStatusColor} emissiveIntensity={glowIntensity} toneMapped={false} />
      </mesh>
      <mesh position={[0.17, 0.048, -0.02]}>
        <boxGeometry args={[0.026, 0.02, 1.54]} />
        <meshStandardMaterial color={staticStatusColor} emissive={staticStatusColor} emissiveIntensity={glowIntensity} toneMapped={false} />
      </mesh>

      {/* Beveled Black Anodized Brushed Security Side Walls */}
      {[-0.36, 0.36].map((wx, idx) => (
        <group key={idx} position={[wx, 0.45, -0.22]}>
          <RoundedBox args={[0.1, 0.88, 0.86]} radius={0.022} smoothness={3} castShadow receiveShadow>
            <meshStandardMaterial
              color="#222832"
              map={anodizedPbr.map}
              normalMap={anodizedPbr.normalMap}
              normalScale={NORMAL_SUBTLE}
              roughnessMap={anodizedPbr.roughnessMap}
              metalness={0.85}
              roughness={0.28}
              envMapIntensity={1.25}
            />
          </RoundedBox>
          <mesh position={[0, 0, 0.435]}>
            <boxGeometry args={[0.042, 0.8, 0.018]} />
            <meshStandardMaterial color={staticStatusColor} emissive={staticStatusColor} emissiveIntensity={glowIntensity} toneMapped={false} />
          </mesh>
          <RoundedBox args={[0.106, 0.028, 0.87]} radius={0.008} smoothness={2} position={[0, 0.45, 0]}>
            <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.08 : 1.4} toneMapped={false} />
          </RoundedBox>
        </group>
      ))}

      {/* Inner Right-Wall E-Bike Smart Charging Cable Outlet & Holster */}
      <group position={[0.305, 0.72, -0.14]}>
        <RoundedBox args={[0.032, 0.14, 0.12]} radius={0.008} smoothness={2} castShadow>
          <meshStandardMaterial color="#19202a" metalness={0.85} roughness={0.25} />
        </RoundedBox>
        <mesh position={[-0.018, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.028, 0.028, 0.014, 16]} />
          <meshStandardMaterial ref={holsterRingMatRef} color="#22c55e" emissive="#22c55e" emissiveIntensity={1.6} toneMapped={false} />
        </mesh>
      </group>

      {/* Articulated 3D E-Bike Charging Cable */}
      <instancedMesh ref={cableInstRef} args={[undefined, undefined, CABLE_SEGMENTS]} castShadow>
        <cylinderGeometry args={[0.0085, 0.0085, 1, 8]} />
        <meshStandardMaterial color="#141920" roughness={0.55} metalness={0.25} />
      </instancedMesh>

      {/* Animated Emerald Energy Pulse Beads */}
      <instancedMesh ref={pulseInstRef} args={[undefined, undefined, PULSE_BEADS]}>
        <sphereGeometry args={[0.015, 10, 10]} />
        <meshStandardMaterial color="#34d399" emissive="#22c55e" emissiveIntensity={2.8} toneMapped={false} />
      </instancedMesh>

      {/* Ergonomic E-Bike Smart Charging Connector Plug */}
      <group ref={plugRef} position={[0.305, 0.64, -0.02]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.016, 0.020, 0.075, 12]} />
          <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.044, 0]}>
          <cylinderGeometry args={[0.010, 0.010, 0.026, 12]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.018, 0]}>
          <torusGeometry args={[0.0175, 0.0035, 8, 16]} />
          <meshStandardMaterial color="#22c55e" emissive="#10b981" emissiveIntensity={2.2} toneMapped={false} />
        </mesh>
      </group>

      {/* Animated Electromechanical Front-Wheel Locking Clamps */}
      <RoundedBox ref={leftJawRef} args={[0.14, 0.16, 0.24]} radius={0.016} smoothness={3} position={[-0.082, 0.42, -0.46]} castShadow>
        <meshStandardMaterial color="#26303d" metalness={0.88} roughness={0.24} />
      </RoundedBox>
      <RoundedBox ref={rightJawRef} args={[0.14, 0.16, 0.24]} radius={0.016} smoothness={3} position={[0.082, 0.42, -0.46]} castShadow>
        <meshStandardMaterial color="#26303d" metalness={0.88} roughness={0.24} />
      </RoundedBox>

      {/* Proximity Presence Sensor Pad */}
      <mesh position={[0, 0.056, -0.58]}>
        <boxGeometry args={[0.14, 0.015, 0.1]} />
        <meshStandardMaterial
          color={staticStatusColor}
          emissive={staticStatusColor}
          emissiveIntensity={1.7}
          toneMapped={false}
        />
      </mesh>

      {/* GLSL Holographic Scanline Shield + Padlock Badge */}
      <group ref={shieldRef} position={[0, 0.46, 0.22]}>
        <HologramShield color={staticStatusColor} intensity={glowIntensity} />
      </group>

      {/* CAD Blender Urban E-Bike ONLY (fallback={null} — never flashes old placeholder bike!) */}
      <group ref={bikeGroupRef}>
        <ColabVehicleGlb
          url="/models/ebike.glb"
          chassisRef={chassisRef}
          steeringPivotRef={steeringPivotRef}
          frontWheelRef={frontWheelRef}
          rearWheelRef={rearWheelRef}
          batteryLedMatRef={batteryLedMatRef}
          preservePbr
          charging={bikeStage === 'charging' && !powerOutage}
          fallback={null}
        />
      </group>
    </group>
  );
});
