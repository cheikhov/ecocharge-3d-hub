import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useStationStore } from '../../store/useStationStore';
import { LIVE_HAND_POSITIONS } from '../../utils/collisionHitboxes';
import { soundFx } from '../../utils/sound';
import { SCOOTER_QUEUE_WAIT_SEC, sampleScooterSequence } from '../../utils/stationChoreographies';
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

export const ScooterBay: React.FC = React.memo(() => {
  const { lang, scooter, scooterAnim, activeScenario, powerOutage, tamperAlarm, soundEnabled } = useStationStore();
  const scooterIsParked = scooter.isParked;
  const scooterClampClosed = scooter.clampClosed;
  const scooterStage = scooter.stage;
  const signTex = useMemo(() => createBaySignTexture('scooter', lang), [lang]);
  const anodizedPbr = useAnodizedBrushedMetalPbr(1, 1);

  const leftJawRef = useRef<THREE.Mesh>(null);
  const rightJawRef = useRef<THREE.Mesh>(null);
  const scooterGroupRef = useRef<THREE.Group>(null);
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
  const prevStageRef = useRef<string>(scooterStage);
  const prevPlugURef = useRef<number>(scooterStage === 'charging' ? 1 : 0);
  const animateSequence = (activeScenario === 'all' || activeScenario === 'scooter') && scooterIsParked;

  useEffect(() => {
    return () => {
      soundFx.vehicleRoll('scooter', 0, false);
    };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const nowSec = performance.now() / 1000;
    const elapsed = Math.max(0, nowSec - scooterAnim.startedAt);
    const scooterWaitSec = activeScenario === 'all' ? SCOOTER_QUEUE_WAIT_SEC : 0;
    const choreo = sampleScooterSequence(elapsed, scooterAnim.mode, animateSequence, powerOutage, scooterWaitSec);

    // 1. Automated Stem/Wheel Clamp Jaws
    const shouldClamp = animateSequence ? choreo.clampClosed : scooterClampClosed;
    const targetJawX = shouldClamp ? 0.068 : 0.195;
    if (leftJawRef.current) {
      leftJawRef.current.position.x = THREE.MathUtils.damp(leftJawRef.current.position.x, -targetJawX, 10, dt);
    }
    if (rightJawRef.current) {
      rightJawRef.current.position.x = THREE.MathUtils.damp(rightJawRef.current.position.x, targetJawX, 10, dt);
    }

    // 2. E-Scooter World-to-Bay Position, YXZ Banking/Pitch/Yaw, Articulated Stem Steering & 10.5" Mag Wheel Spin!
    if (scooterGroupRef.current) {
      scooterGroupRef.current.rotation.order = 'YXZ';
      if (animateSequence) {
        // ScooterBay sits at station [+2.38, 0.30, 0.08]
        scooterGroupRef.current.position.set(
          choreo.scooterPos[0] - 2.38,
          choreo.scooterPos[1] - 0.30,
          choreo.scooterPos[2] - 0.08
        );
        scooterGroupRef.current.rotation.x = THREE.MathUtils.damp(
          scooterGroupRef.current.rotation.x,
          choreo.scooterPitch,
          10.5,
          dt
        );
        scooterGroupRef.current.rotation.y = choreo.scooterYaw;
        scooterGroupRef.current.rotation.z = THREE.MathUtils.damp(
          scooterGroupRef.current.rotation.z,
          choreo.scooterRoll,
          11.0,
          dt
        );
        scooterGroupRef.current.visible = choreo.scooterVisible;

        smoothSteerRef.current = THREE.MathUtils.damp(smoothSteerRef.current, choreo.scooterSteer, 14.0, dt);
        if (steeringPivotRef.current) {
          steeringPivotRef.current.rotation.y = smoothSteerRef.current;
        }

        const spinAngle = -choreo.wheelTravel / 0.135;
        if (frontWheelRef.current) frontWheelRef.current.rotation.x = -0.20288 + spinAngle;
        if (rearWheelRef.current) rearWheelRef.current.rotation.x = spinAngle;
      } else {
        const targetZ = scooterIsParked ? 0.0 : 1.7;
        const nextZ = THREE.MathUtils.damp(scooterGroupRef.current.position.z, targetZ, 6.2, dt);
        scooterGroupRef.current.position.set(0, 0.03, nextZ);
        scooterGroupRef.current.rotation.set(0, 0, 0);
        scooterGroupRef.current.visible = nextZ < 1.56;
        smoothSteerRef.current = THREE.MathUtils.damp(smoothSteerRef.current, 0, 10, dt);
        if (steeringPivotRef.current) steeringPivotRef.current.rotation.y = smoothSteerRef.current;
      }

      if (chassisRef.current) {
        if (shouldClamp && Math.abs(scooterGroupRef.current.position.z) < 0.05) {
          settleTimer.current = Math.min(1, settleTimer.current + dt * 2.5);
          const dip = Math.exp(-settleTimer.current * 7) * Math.sin(settleTimer.current * 24) * 0.014;
          chassisRef.current.position.y = -Math.abs(dip);
        } else {
          settleTimer.current = 0;
          chassisRef.current.position.y = THREE.MathUtils.damp(chassisRef.current.position.y, 0, 10, dt);
        }
      }

      // Subtle continuous brushless hub-motor & wheel rolling foley during arrival & departure
      let rollSpeed = 0;
      if (hasPrevPosRef.current && scooterGroupRef.current.visible && dt > 1e-4) {
        const dist = prevPosRef.current.distanceTo(scooterGroupRef.current.position);
        if (dist < 0.8) {
          rollSpeed = dist / dt;
        }
      }
      prevPosRef.current.copy(scooterGroupRef.current.position);
      hasPrevPosRef.current = true;
      soundFx.vehicleRoll('scooter', rollSpeed, soundEnabled && scooterGroupRef.current.visible && !powerOutage);
    }

    // 3. Articulated Inner-Left Wall E-Scooter Charging Cable & Plug — PHYSICALLY LOCKED INSIDE SCOOTER USER'S RIGHT HAND!
    const plugU = animateSequence ? choreo.plugProgress : scooterStage === 'charging' ? 1 : 0;
    const isChargingNow = animateSequence ? choreo.isCharging : scooterStage === 'charging' && !powerOutage;

    TMP_P0.set(-0.235, 0.68, -0.10);
    const arcLift = Math.sin(plugU * Math.PI) * 0.08;
    const arcOutZ = Math.sin(plugU * Math.PI) * 0.06;
    // Plugs directly into left-side neck charging socket (bay-local [-0.044, 0.49, -0.34] -> station [2.336, 0.79, -0.26])
    TMP_P3.set(
      THREE.MathUtils.lerp(-0.235, -0.044, plugU),
      THREE.MathUtils.lerp(0.60, 0.49, plugU) + arcLift,
      THREE.MathUtils.lerp(0.02, -0.34, plugU) + arcOutZ
    );
    // Physically lock plug inside Scooter Rider's real 3D right hand bone (ZERO telekinesis!)
    if (animateSequence && plugU > 0.01 && plugU < 0.99 && LIVE_HAND_POSITIONS.scooterRightValid) {
      const handLock =
        THREE.MathUtils.smoothstep(plugU, 0.01, 0.14) * (1 - THREE.MathUtils.smoothstep(plugU, 0.88, 0.99));
      TMP_NEXT.set(
        LIVE_HAND_POSITIONS.scooterRight.x - 2.38,
        LIVE_HAND_POSITIONS.scooterRight.y - 0.30,
        LIVE_HAND_POSITIONS.scooterRight.z - 0.08
      );
      TMP_P3.lerp(TMP_NEXT, handLock);
    }
    TMP_P1.set(-0.24, 0.42, -0.06);
    TMP_P2.set(
      THREE.MathUtils.lerp(-0.22, -0.14, plugU),
      THREE.MathUtils.lerp(0.38, 0.34, plugU) + arcLift * 0.45,
      THREE.MathUtils.lerp(0.02, -0.10, plugU) + arcOutZ * 0.5
    );

    if (plugRef.current) {
      plugRef.current.position.copy(TMP_P3);
      plugRef.current.rotation.set(0, 0, THREE.MathUtils.lerp(0, -Math.PI * 0.5, plugU));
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

    // 5. Dynamic Bay LEDs & Shield
    const liveStage = animateSequence ? choreo.bayStage : scooterStage;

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
        : 0.12;
    }
    if (shieldRef.current) {
      shieldRef.current.visible = shouldClamp;
      shieldRef.current.scale.setScalar(isChargingNow ? 1 + Math.sin(pulseTime * 3.8) * 0.05 : 1);
    }
  });

  const staticStatusColor = tamperAlarm ? '#ef4444' : powerOutage ? '#f59e0b' : '#22c55e';
  const glowIntensity = powerOutage && !tamperAlarm ? 0.38 : 1.85;

  return (
    <group position={[2.38, 0.3, 0.08]}>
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

      {/* Solid Architectural Tapered Wedge Roll-In Scooter Ramp + Integrated Right Rider Pedestrian Lane */}
      <ArchitecturalRamp
        startZ={1.62}
        runLength={1.16}
        dropHeight={0.41}
        width={0.64}
        pedestrianSide="right"
        pedestrianWidth={0.64}
        statusColor={staticStatusColor}
        glowIntensity={glowIntensity}
      />

      {/* Narrow Anodized Brushed Floor Wheel Track */}
      <RoundedBox args={[0.42, 0.04, 1.60]} radius={0.012} smoothness={3} position={[0, 0.02, -0.02]} receiveShadow>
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
        <boxGeometry args={[0.2, 0.02, 1.54]} />
        <meshStandardMaterial color="#171c23" metalness={0.85} roughness={0.28} />
      </mesh>

      <mesh position={[-0.17, 0.048, -0.02]}>
        <boxGeometry args={[0.026, 0.02, 1.52]} />
        <meshStandardMaterial ref={railLedMatRef} color={staticStatusColor} emissive={staticStatusColor} emissiveIntensity={glowIntensity} toneMapped={false} />
      </mesh>
      <mesh position={[0.17, 0.048, -0.02]}>
        <boxGeometry args={[0.026, 0.02, 1.52]} />
        <meshStandardMaterial color={staticStatusColor} emissive={staticStatusColor} emissiveIntensity={glowIntensity} toneMapped={false} />
      </mesh>

      {/* Twin Vertical Black Anodized Security Fins */}
      {[-0.28, 0.28].map((fx, idx) => (
        <group key={idx} position={[fx, 0.45, -0.18]}>
          <RoundedBox args={[0.09, 0.88, 0.78]} radius={0.02} smoothness={3} castShadow receiveShadow>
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
          <mesh position={[0, 0, 0.395]}>
            <boxGeometry args={[0.042, 0.8, 0.018]} />
            <meshStandardMaterial color={staticStatusColor} emissive={staticStatusColor} emissiveIntensity={glowIntensity} toneMapped={false} />
          </mesh>
          <RoundedBox args={[0.096, 0.028, 0.79]} radius={0.008} smoothness={2} position={[0, 0.45, 0]}>
            <meshStandardMaterial color="#10b981" emissive="#22c55e" emissiveIntensity={powerOutage ? 0.08 : 1.4} toneMapped={false} />
          </RoundedBox>
        </group>
      ))}

      {/* Inner Left-Wall E-Scooter Smart Charging Cable Holster */}
      <group position={[-0.235, 0.68, -0.10]}>
        <RoundedBox args={[0.030, 0.14, 0.11]} radius={0.008} smoothness={2} castShadow>
          <meshStandardMaterial color="#19202a" metalness={0.85} roughness={0.25} />
        </RoundedBox>
        <mesh position={[0.018, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.026, 0.026, 0.014, 16]} />
          <meshStandardMaterial ref={holsterRingMatRef} color="#22c55e" emissive="#22c55e" emissiveIntensity={1.6} toneMapped={false} />
        </mesh>
      </group>

      {/* Articulated 3D E-Scooter Charging Cable */}
      <instancedMesh ref={cableInstRef} args={[undefined, undefined, CABLE_SEGMENTS]} castShadow>
        <cylinderGeometry args={[0.008, 0.008, 1, 8]} />
        <meshStandardMaterial color="#141920" roughness={0.55} metalness={0.25} />
      </instancedMesh>

      {/* Animated Emerald Energy Pulse Beads */}
      <instancedMesh ref={pulseInstRef} args={[undefined, undefined, PULSE_BEADS]}>
        <sphereGeometry args={[0.014, 10, 10]} />
        <meshStandardMaterial color="#34d399" emissive="#22c55e" emissiveIntensity={2.8} toneMapped={false} />
      </instancedMesh>

      {/* Ergonomic E-Scooter Charging Connector Plug */}
      <group ref={plugRef} position={[-0.235, 0.60, 0.02]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.015, 0.019, 0.070, 12]} />
          <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.040, 0]}>
          <cylinderGeometry args={[0.009, 0.009, 0.024, 12]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.016, 0]}>
          <torusGeometry args={[0.0165, 0.0032, 8, 16]} />
          <meshStandardMaterial color="#22c55e" emissive="#10b981" emissiveIntensity={2.2} toneMapped={false} />
        </mesh>
      </group>

      {/* Automated Electromechanical Stem Clamp (positioned at front stem stop z = -0.34) */}
      <RoundedBox ref={leftJawRef} args={[0.12, 0.12, 0.16]} radius={0.015} smoothness={3} position={[-0.068, 0.56, -0.34]} castShadow>
        <meshStandardMaterial color="#26303d" metalness={0.88} roughness={0.24} />
      </RoundedBox>
      <RoundedBox ref={rightJawRef} args={[0.12, 0.12, 0.16]} radius={0.015} smoothness={3} position={[0.068, 0.56, -0.34]} castShadow>
        <meshStandardMaterial color="#26303d" metalness={0.88} roughness={0.24} />
      </RoundedBox>

      {/* Proximity Presence Sensor */}
      <mesh position={[0, 0.056, -0.50]}>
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
        <HologramShield color={staticStatusColor} intensity={glowIntensity} scale={0.94} />
      </group>

      {/* CAD Blender Articulated Electric Kick-Scooter GLB ONLY (fallback={null}) */}
      <group ref={scooterGroupRef}>
        <ColabVehicleGlb
          url="/models/escooter.glb"
          chassisRef={chassisRef}
          steeringPivotRef={steeringPivotRef}
          frontWheelRef={frontWheelRef}
          rearWheelRef={rearWheelRef}
          batteryLedMatRef={batteryLedMatRef}
          preservePbr
          charging={scooterStage === 'charging' && !powerOutage}
          fallback={null}
        />
      </group>
    </group>
  );
});
