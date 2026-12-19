import * as THREE from 'three';
import type { RocketboxClipName } from '../components/scene/RocketboxCommuter';

export type VehicleAnimMode = 'arrive' | 'leave';
export type PhoneAnimMode = 'outlet' | 'powerbank';

const TMP_A = new THREE.Vector3();
const TMP_T = new THREE.Vector3();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * THREE.MathUtils.clamp(t, 0, 1);
}

/**
 * Exact floor elevation (Station local space) for plaza (z > 2.02),
 * front vehicle roll-in ramp (z = 1.40..2.02), and station plinth deck (z <= 1.40).
 */
export function getApproachFloorY(stationZ: number): number {
  if (stationZ <= 1.40) return 0.31;
  if (stationZ >= 2.02) return -0.11;
  const u = (2.02 - stationZ) / (2.02 - 1.40);
  return THREE.MathUtils.lerp(-0.11, 0.31, u);
}

// ============================================================================
// 1. E-BIKE & BIKE USER CHOREOGRAPHY (Enters from hidden West Side Alley!)
//    Stops cleanly once plugged in & charging. Separate 'leave' animation!
// ============================================================================
const BIKE_ALLEY_ENTRY_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-13.8, -0.11, 2.96),
  new THREE.Vector3(-8.4, -0.11, 2.96),
  new THREE.Vector3(-3.2, -0.11, 2.94),
  new THREE.Vector3(-1.58, -0.11, 2.74),
  new THREE.Vector3(-1.44, -0.11, 2.26),
]);

// Strictly clear of docked bike (x=-1.44, rear tire z=+1.02) AND seated laptop user at (-0.44, 0.31, 1.14)!
const BIKE_WALK_AROUND_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-1.98, 0.31, 0.36),
  new THREE.Vector3(-2.02, 0.31, 1.18),
  new THREE.Vector3(-1.46, 0.31, 1.33),
  new THREE.Vector3(-0.92, 0.31, 0.94),
  new THREE.Vector3(-0.85, 0.31, 0.28),
]);

export interface BikeSequenceFrame {
  bikePos: [number, number, number];
  bikeYaw: number;
  bikePitch: number;
  bikeVisible: boolean;
  clampClosed: boolean;
  bayStage: 'empty' | 'detected' | 'locked' | 'charging';
  plugProgress: number;
  isCharging: boolean;
  riderPos: [number, number, number];
  riderYaw: number;
  riderClip: RocketboxClipName;
  riderVisible: boolean;
  /** Monotonic linear distance traveled along ground for crisp spoked wheel rotation */
  wheelTravel: number;
}

export function sampleBikeSequence(
  elapsed: number,
  mode: VehicleAnimMode,
  animate: boolean,
  powerOutage: boolean
): BikeSequenceFrame {
  if (!animate) {
    return {
      bikePos: [-1.44, 0.33, 0.14],
      bikeYaw: 0,
      bikePitch: 0,
      bikeVisible: true,
      clampClosed: true,
      bayStage: 'charging',
      plugProgress: 1,
      isCharging: !powerOutage,
      riderPos: [-0.85, 0.31, 0.44],
      riderYaw: -1.92,
      riderClip: 'phone_text',
      riderVisible: false,
      wheelTravel: 0,
    };
  }

  const t = Math.max(0, elapsed);

  if (mode === 'arrive') {
    // PHASE 1 (0.0 -> 4.6s): Emerge from hidden West Alley pushing/holding bike along cycle lane & turning to ramp
    if (t < 4.6) {
      const u = smoothstep(0.0, 4.6, t);
      BIKE_ALLEY_ENTRY_CURVE.getPointAt(u, TMP_A);
      BIKE_ALLEY_ENTRY_CURVE.getTangentAt(u, TMP_T);
      // Bike faces -Z in local model space, so align -Z along tangent TMP_T: yaw = atan2(-tx, -tz)
      const bikeYaw = Math.atan2(-TMP_T.x, -TMP_T.z);
      // Rider walks right beside the left handlebar (holding/guiding the bike!)
      const leftX = TMP_T.z;
      const leftZ = -TMP_T.x;
      const lenL = Math.hypot(leftX, leftZ) || 1;
      const riderX = TMP_A.x + (leftX / lenL) * 0.48 - TMP_T.x * 0.14;
      const riderZ = TMP_A.z + (leftZ / lenL) * 0.48 - TMP_T.z * 0.14;
      const riderYaw = Math.atan2(TMP_T.x, TMP_T.z);

      return {
        bikePos: [TMP_A.x, -0.09, TMP_A.z],
        bikeYaw,
        bikePitch: 0,
        bikeVisible: true,
        clampClosed: false,
        bayStage: 'empty',
        plugProgress: 0,
        isCharging: false,
        riderPos: [riderX, -0.11, riderZ],
        riderYaw,
        riderClip: 'walk',
        riderVisible: true,
        wheelTravel: u * 13.1,
      };
    }

    // PHASE 2 (4.6 -> 7.6s): Push bike straight up roll-in ramp into the secure lock channel!
    if (t < 7.6) {
      const u = smoothstep(4.6, 7.6, t);
      const bikeZ = THREE.MathUtils.lerp(2.26, 0.14, u);
      const fY = getApproachFloorY(bikeZ - 0.54);
      const rY = getApproachFloorY(bikeZ + 0.54);
      const bikeY = (fY + rY) * 0.5 + 0.02;
      const pitch = Math.atan2(fY - rY, 1.08);

      const riderZ = THREE.MathUtils.lerp(2.38, 0.36, u);
      const riderY = getApproachFloorY(riderZ);

      return {
        bikePos: [-1.44, bikeY, bikeZ],
        bikeYaw: 0,
        bikePitch: pitch,
        bikeVisible: true,
        clampClosed: false,
        bayStage: bikeZ < 0.65 ? 'detected' : 'empty',
        plugProgress: 0,
        isCharging: false,
        riderPos: [-1.96, riderY, riderZ],
        riderYaw: Math.PI,
        riderClip: u > 0.94 ? 'idle_breathe' : 'walk',
        riderVisible: true,
        wheelTravel: 13.1 + u * 2.12,
      };
    }

    // PHASE 3 (7.6 -> 9.2s): Place bike into secure lock; clamping jaws close shut!
    if (t < 9.2) {
      const u = smoothstep(7.6, 8.4, t);
      const locked = t >= 8.2;
      return {
        bikePos: [-1.44, 0.33, 0.14],
        bikeYaw: 0,
        bikePitch: 0,
        bikeVisible: true,
        clampClosed: locked,
        bayStage: locked ? 'locked' : 'detected',
        plugProgress: 0,
        isCharging: false,
        riderPos: [-1.96, 0.31, 0.36],
        riderYaw: lerpAngle(Math.PI, 1.32, u),
        riderClip: 'idle_breathe',
        riderVisible: true,
        wheelTravel: 15.22,
      };
    }

    // PHASE 4 (9.2 -> 12.8s): Walk around the rear of the docked bike cleanly (ZERO phasing with laptop user!)
    if (t < 12.8) {
      const u = smoothstep(9.2, 12.8, t);
      BIKE_WALK_AROUND_CURVE.getPointAt(u, TMP_A);
      BIKE_WALK_AROUND_CURVE.getTangentAt(u, TMP_T);
      const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
      let yaw = tanYaw;
      if (u < 0.14) yaw = lerpAngle(1.32, tanYaw, u / 0.14);
      else if (u > 0.86) yaw = lerpAngle(tanYaw, -1.72, (u - 0.86) / 0.14);

      return {
        bikePos: [-1.44, 0.33, 0.14],
        bikeYaw: 0,
        bikePitch: 0,
        bikeVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
        riderYaw: yaw,
        riderClip: u > 0.94 ? 'idle_breathe' : 'walk',
        riderVisible: true,
        wheelTravel: 15.22,
      };
    }

    // PHASE 5 (12.8 -> 15.0s): Reach forward & plug the charging cable into the e-bike downtube socket!
    if (t < 15.0) {
      const plugU = smoothstep(13.1, 14.6, t);
      const plugged = plugU >= 0.98;
      return {
        bikePos: [-1.44, 0.33, 0.14],
        bikeYaw: 0,
        bikePitch: 0,
        bikeVisible: true,
        clampClosed: true,
        bayStage: plugged ? 'charging' : 'locked',
        plugProgress: plugU,
        isCharging: plugged && !powerOutage,
        riderPos: [-0.85, 0.31, 0.28],
        riderYaw: -1.72,
        riderClip: 'work_table',
        riderVisible: true,
        wheelTravel: 15.22,
      };
    }

    // PHASE 6 (t >= 15.0s): STOPS HERE! Bike is plugged in & charging; user monitors peacefully forever (NO auto-restart!)
    const stepBack = smoothstep(15.0, 15.9, t);
    return {
      bikePos: [-1.44, 0.33, 0.14],
      bikeYaw: 0,
      bikePitch: 0,
      bikeVisible: true,
      clampClosed: true,
      bayStage: 'charging',
      plugProgress: 1,
      isCharging: !powerOutage,
      riderPos: [-0.85, 0.31, THREE.MathUtils.lerp(0.28, 0.44, stepBack)],
      riderYaw: lerpAngle(-1.72, -1.92, stepBack),
      riderClip: 'phone_text',
      riderVisible: true,
      wheelTravel: 15.22,
    };
  }

  // ==================== BIKE LEAVE ANIMATION (Take Out & Leave to hidden West Alley!) ====================
  // 0.0 -> 2.0s: Step to port & unplug charging cable
  if (t < 2.0) {
    const unplugU = 1.0 - smoothstep(0.4, 1.7, t);
    return {
      bikePos: [-1.44, 0.33, 0.14],
      bikeYaw: 0,
      bikePitch: 0,
      bikeVisible: true,
      clampClosed: true,
      bayStage: unplugU > 0.5 ? 'charging' : 'locked',
      plugProgress: unplugU,
      isCharging: false,
      riderPos: [-0.85, 0.31, THREE.MathUtils.lerp(0.44, 0.28, smoothstep(0.0, 0.5, t))],
      riderYaw: -1.72,
      riderClip: 'work_table',
      riderVisible: true,
      wheelTravel: 15.22,
    };
  }
  // 2.0 -> 5.4s: Walk back around rear of bike to left handlebar side; lock jaws open!
  if (t < 5.4) {
    const u = smoothstep(2.0, 5.4, t);
    const revU = 1.0 - u;
    BIKE_WALK_AROUND_CURVE.getPointAt(revU, TMP_A);
    BIKE_WALK_AROUND_CURVE.getTangentAt(revU, TMP_T);
    TMP_T.negate();
    const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
    const yaw = u > 0.85 ? lerpAngle(tanYaw, 0.0, (u - 0.85) / 0.15) : tanYaw;
    const unlocked = t > 4.9;
    return {
      bikePos: [-1.44, 0.33, 0.14],
      bikeYaw: 0,
      bikePitch: 0,
      bikeVisible: true,
      clampClosed: !unlocked,
      bayStage: unlocked ? 'empty' : 'locked',
      plugProgress: 0,
      isCharging: false,
      riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
      riderYaw: yaw,
      riderClip: 'walk',
      riderVisible: true,
      wheelTravel: 15.22,
    };
  }
  // 5.4 -> 8.2s: Roll bike smoothly backward out of bay & down the ramp onto the cycle lane!
  if (t < 8.2) {
    const u = smoothstep(5.4, 8.2, t);
    const bikeZ = THREE.MathUtils.lerp(0.14, 2.26, u);
    const fY = getApproachFloorY(bikeZ - 0.54);
    const rY = getApproachFloorY(bikeZ + 0.54);
    const bikeY = (fY + rY) * 0.5 + 0.02;
    const pitch = Math.atan2(fY - rY, 1.08);
    const riderZ = THREE.MathUtils.lerp(0.36, 2.38, u);
    return {
      bikePos: [-1.44, bikeY, bikeZ],
      bikeYaw: 0,
      bikePitch: pitch,
      bikeVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [-1.96, getApproachFloorY(riderZ), riderZ],
      riderYaw: 0.0, // Walking smoothly forward toward +Z guiding the bike out
      riderClip: 'walk',
      riderVisible: true,
      wheelTravel: 15.22 - u * 2.12,
    };
  }
  // 8.2 -> 13.0s: Turn onto cycle lane & leave into the hidden West Side Alley!
  if (t < 13.0) {
    const u = smoothstep(8.2, 13.0, t);
    const revU = 1.0 - u;
    BIKE_ALLEY_ENTRY_CURVE.getPointAt(revU, TMP_A);
    BIKE_ALLEY_ENTRY_CURVE.getTangentAt(revU, TMP_T);
    TMP_T.negate();
    const bikeYaw = Math.atan2(-TMP_T.x, -TMP_T.z);
    const riderYaw = Math.atan2(TMP_T.x, TMP_T.z);
    const leftX = TMP_T.z;
    const leftZ = -TMP_T.x;
    const lenL = Math.hypot(leftX, leftZ) || 1;
    const riderX = TMP_A.x + (leftX / lenL) * 0.48 - TMP_T.x * 0.14;
    const riderZ = TMP_A.z + (leftZ / lenL) * 0.48 - TMP_T.z * 0.14;
    return {
      bikePos: [TMP_A.x, -0.09, TMP_A.z],
      bikeYaw,
      bikePitch: 0,
      bikeVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [riderX, -0.11, riderZ],
      riderYaw,
      riderClip: 'walk',
      riderVisible: true,
      wheelTravel: 13.1 + u * 13.1,
    };
  }

  // Departed cleanly out of sight in the West Side Alley!
  return {
    bikePos: [-13.8, -0.09, 2.96],
    bikeYaw: Math.PI * 0.5,
    bikePitch: 0,
    bikeVisible: false,
    clampClosed: false,
    bayStage: 'empty',
    plugProgress: 0,
    isCharging: false,
    riderPos: [-13.8, -0.11, 3.44],
    riderYaw: -Math.PI * 0.5,
    riderClip: 'idle_breathe',
    riderVisible: false,
    wheelTravel: 0,
  };
}

// ============================================================================
// 2. E-SCOOTER & SCOOTER USER CHOREOGRAPHY (Enters from hidden East Side Alley!)
//    Stops cleanly once plugged in & charging. Separate 'leave' animation!
// ============================================================================
const SCOOTER_ALLEY_ENTRY_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(13.8, -0.11, 2.86),
  new THREE.Vector3(8.2, -0.11, 2.86),
  new THREE.Vector3(3.1, -0.11, 2.84),
  new THREE.Vector3(1.52, -0.11, 2.68),
  new THREE.Vector3(1.36, -0.11, 2.24),
]);

// Strictly clear of docked scooter (x=+1.36) AND phone user at (+0.48, 0.31, 0.90)!
const SCOOTER_WALK_AROUND_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(1.86, 0.31, 0.38),
  new THREE.Vector3(1.88, 0.31, 1.12),
  new THREE.Vector3(1.36, 0.31, 1.26),
  new THREE.Vector3(0.92, 0.31, 0.92),
  new THREE.Vector3(0.90, 0.31, 0.24),
]);

export interface ScooterSequenceFrame {
  scooterPos: [number, number, number];
  scooterYaw: number;
  scooterPitch: number;
  scooterVisible: boolean;
  clampClosed: boolean;
  bayStage: 'empty' | 'detected' | 'locked' | 'charging';
  plugProgress: number;
  isCharging: boolean;
  riderPos: [number, number, number];
  riderYaw: number;
  riderClip: RocketboxClipName;
  riderVisible: boolean;
}

export function sampleScooterSequence(
  elapsed: number,
  mode: VehicleAnimMode,
  animate: boolean,
  powerOutage: boolean
): ScooterSequenceFrame {
  if (!animate) {
    return {
      scooterPos: [1.36, 0.33, 0.14],
      scooterYaw: 0,
      scooterPitch: 0,
      scooterVisible: true,
      clampClosed: true,
      bayStage: 'charging',
      plugProgress: 1,
      isCharging: !powerOutage,
      riderPos: [0.90, 0.31, 0.42],
      riderYaw: 1.85,
      riderClip: 'idle_breathe',
      riderVisible: false,
    };
  }

  const t = Math.max(0, elapsed);

  if (mode === 'arrive') {
    if (t < 4.6) {
      const u = smoothstep(0.0, 4.6, t);
      SCOOTER_ALLEY_ENTRY_CURVE.getPointAt(u, TMP_A);
      SCOOTER_ALLEY_ENTRY_CURVE.getTangentAt(u, TMP_T);
      // escooter.glb faces +Z in local space; align +Z along TMP_T -> yaw = atan2(tx, tz)
      const scooterYaw = Math.atan2(TMP_T.x, TMP_T.z);
      const rightX = -TMP_T.z;
      const rightZ = TMP_T.x;
      const lenR = Math.hypot(rightX, rightZ) || 1;
      const riderX = TMP_A.x + (rightX / lenR) * 0.44 - TMP_T.x * 0.12;
      const riderZ = TMP_A.z + (rightZ / lenR) * 0.44 - TMP_T.z * 0.12;
      return {
        scooterPos: [TMP_A.x, -0.09, TMP_A.z],
        scooterYaw,
        scooterPitch: 0,
        scooterVisible: true,
        clampClosed: false,
        bayStage: 'empty',
        plugProgress: 0,
        isCharging: false,
        riderPos: [riderX, -0.11, riderZ],
        riderYaw: Math.atan2(TMP_T.x, TMP_T.z),
        riderClip: 'walk',
        riderVisible: true,
      };
    }

    if (t < 7.4) {
      const u = smoothstep(4.6, 7.4, t);
      const scZ = THREE.MathUtils.lerp(2.24, 0.14, u);
      const fY = getApproachFloorY(scZ - 0.38);
      const rY = getApproachFloorY(scZ + 0.38);
      const scY = (fY + rY) * 0.5 + 0.02;
      const pitch = Math.atan2(fY - rY, 0.76);
      const riderZ = THREE.MathUtils.lerp(2.34, 0.38, u);
      return {
        scooterPos: [1.36, scY, scZ],
        scooterYaw: Math.PI, // Facing -Z into the bay stem lock
        scooterPitch: -pitch,
        scooterVisible: true,
        clampClosed: false,
        bayStage: scZ < 0.65 ? 'detected' : 'empty',
        plugProgress: 0,
        isCharging: false,
        riderPos: [1.86, getApproachFloorY(riderZ), riderZ],
        riderYaw: Math.PI,
        riderClip: u > 0.94 ? 'idle_breathe' : 'walk',
        riderVisible: true,
      };
    }

    if (t < 9.0) {
      const u = smoothstep(7.4, 8.2, t);
      const locked = t >= 8.0;
      return {
        scooterPos: [1.36, 0.33, 0.14],
        scooterYaw: Math.PI,
        scooterPitch: 0,
        scooterVisible: true,
        clampClosed: locked,
        bayStage: locked ? 'locked' : 'detected',
        plugProgress: 0,
        isCharging: false,
        riderPos: [1.86, 0.31, 0.38],
        riderYaw: lerpAngle(Math.PI, -1.35, u),
        riderClip: 'idle_breathe',
        riderVisible: true,
      };
    }

    if (t < 12.2) {
      const u = smoothstep(9.0, 12.2, t);
      SCOOTER_WALK_AROUND_CURVE.getPointAt(u, TMP_A);
      SCOOTER_WALK_AROUND_CURVE.getTangentAt(u, TMP_T);
      const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
      let yaw = tanYaw;
      if (u < 0.14) yaw = lerpAngle(-1.35, tanYaw, u / 0.14);
      else if (u > 0.86) yaw = lerpAngle(tanYaw, 1.65, (u - 0.86) / 0.14);
      return {
        scooterPos: [1.36, 0.33, 0.14],
        scooterYaw: Math.PI,
        scooterPitch: 0,
        scooterVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
        riderYaw: yaw,
        riderClip: u > 0.94 ? 'idle_breathe' : 'walk',
        riderVisible: true,
      };
    }

    if (t < 14.4) {
      const plugU = smoothstep(12.5, 14.0, t);
      const plugged = plugU >= 0.98;
      return {
        scooterPos: [1.36, 0.33, 0.14],
        scooterYaw: Math.PI,
        scooterPitch: 0,
        scooterVisible: true,
        clampClosed: true,
        bayStage: plugged ? 'charging' : 'locked',
        plugProgress: plugU,
        isCharging: plugged && !powerOutage,
        riderPos: [0.90, 0.31, 0.24],
        riderYaw: 1.65,
        riderClip: 'work_table',
        riderVisible: true,
      };
    }

    // STOPS HERE CHARGING!
    const stepBack = smoothstep(14.4, 15.3, t);
    return {
      scooterPos: [1.36, 0.33, 0.14],
      scooterYaw: Math.PI,
      scooterPitch: 0,
      scooterVisible: true,
      clampClosed: true,
      bayStage: 'charging',
      plugProgress: 1,
      isCharging: !powerOutage,
      riderPos: [0.90, 0.31, THREE.MathUtils.lerp(0.24, 0.42, stepBack)],
      riderYaw: lerpAngle(1.65, 1.92, stepBack),
      riderClip: 'idle_breathe',
      riderVisible: true,
    };
  }

  // ==================== SCOOTER LEAVE ANIMATION ====================
  if (t < 2.0) {
    const unplugU = 1.0 - smoothstep(0.4, 1.7, t);
    return {
      scooterPos: [1.36, 0.33, 0.14],
      scooterYaw: Math.PI,
      scooterPitch: 0,
      scooterVisible: true,
      clampClosed: true,
      bayStage: unplugU > 0.5 ? 'charging' : 'locked',
      plugProgress: unplugU,
      isCharging: false,
      riderPos: [0.90, 0.31, THREE.MathUtils.lerp(0.42, 0.24, smoothstep(0.0, 0.5, t))],
      riderYaw: 1.65,
      riderClip: 'work_table',
      riderVisible: true,
    };
  }
  if (t < 5.2) {
    const u = smoothstep(2.0, 5.2, t);
    const revU = 1.0 - u;
    SCOOTER_WALK_AROUND_CURVE.getPointAt(revU, TMP_A);
    SCOOTER_WALK_AROUND_CURVE.getTangentAt(revU, TMP_T);
    TMP_T.negate();
    const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
    const unlocked = t > 4.7;
    return {
      scooterPos: [1.36, 0.33, 0.14],
      scooterYaw: Math.PI,
      scooterPitch: 0,
      scooterVisible: true,
      clampClosed: !unlocked,
      bayStage: unlocked ? 'empty' : 'locked',
      plugProgress: 0,
      isCharging: false,
      riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
      riderYaw: u > 0.85 ? lerpAngle(tanYaw, 0.0, (u - 0.85) / 0.15) : tanYaw,
      riderClip: 'walk',
      riderVisible: true,
    };
  }
  if (t < 8.0) {
    const u = smoothstep(5.2, 8.0, t);
    const scZ = THREE.MathUtils.lerp(0.14, 2.24, u);
    const fY = getApproachFloorY(scZ - 0.38);
    const rY = getApproachFloorY(scZ + 0.38);
    const scY = (fY + rY) * 0.5 + 0.02;
    const pitch = Math.atan2(fY - rY, 0.76);
    const riderZ = THREE.MathUtils.lerp(0.38, 2.34, u);
    return {
      scooterPos: [1.36, scY, scZ],
      scooterYaw: Math.PI,
      scooterPitch: -pitch,
      scooterVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [1.86, getApproachFloorY(riderZ), riderZ],
      riderYaw: 0.0,
      riderClip: 'walk',
      riderVisible: true,
    };
  }
  if (t < 12.6) {
    const u = smoothstep(8.0, 12.6, t);
    const revU = 1.0 - u;
    SCOOTER_ALLEY_ENTRY_CURVE.getPointAt(revU, TMP_A);
    SCOOTER_ALLEY_ENTRY_CURVE.getTangentAt(revU, TMP_T);
    TMP_T.negate();
    const scooterYaw = Math.atan2(TMP_T.x, TMP_T.z);
    const rightX = -TMP_T.z;
    const rightZ = TMP_T.x;
    const lenR = Math.hypot(rightX, rightZ) || 1;
    const riderX = TMP_A.x + (rightX / lenR) * 0.44 - TMP_T.x * 0.12;
    const riderZ = TMP_A.z + (rightZ / lenR) * 0.44 - TMP_T.z * 0.12;
    return {
      scooterPos: [TMP_A.x, -0.09, TMP_A.z],
      scooterYaw,
      scooterPitch: 0,
      scooterVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [riderX, -0.11, riderZ],
      riderYaw: Math.atan2(TMP_T.x, TMP_T.z),
      riderClip: 'walk',
      riderVisible: true,
    };
  }

  return {
    scooterPos: [13.8, -0.09, 2.86],
    scooterYaw: Math.PI * 0.5,
    scooterPitch: 0,
    scooterVisible: false,
    clampClosed: false,
    bayStage: 'empty',
    plugProgress: 0,
    isCharging: false,
    riderPos: [13.8, -0.11, 3.3],
    riderYaw: Math.PI * 0.5,
    riderClip: 'idle_breathe',
    riderVisible: false,
  };
}

// ============================================================================
// 3. LAPTOP USER CHOREOGRAPHY (Enters from hidden West Alley with HIS OWN charger!)
//    Places laptop -> Plugs OWN charger into 220V socket -> Plugs DC end into laptop -> Sits & charges!
// ============================================================================
const LAPTOP_ENTRY_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-13.2, -0.11, 3.38),
  new THREE.Vector3(-7.4, -0.11, 3.36),
  new THREE.Vector3(-2.6, -0.11, 3.20),
  new THREE.Vector3(-0.46, -0.11, 2.40),
  new THREE.Vector3(-0.44, 0.31, 1.38),
  new THREE.Vector3(-0.44, 0.31, 0.96),
]);

export interface LaptopSequenceFrame {
  userPos: [number, number, number];
  userYaw: number;
  userClip: RocketboxClipName;
  userVisible: boolean;
  /** User holding folded laptop + charger while walking in */
  carryingGear: boolean;
  /** Silver laptop placed open on the oak side desk */
  laptopOnDesk: boolean;
  /** 0..1 progress of user plugging HIS OWN Schuko plug + brick into the 220V kiosk outlet */
  wallPlugProgress: number;
  /** 0..1 progress of user plugging HIS OWN charger DC cord into his laptop */
  laptopPlugProgress: number;
  /** True ONLY once both wall socket AND laptop side port are connected! */
  isCharging: boolean;
}

export function sampleLaptopSequence(
  elapsed: number,
  mode: VehicleAnimMode,
  powerOutage: boolean
): LaptopSequenceFrame {
  const t = Math.max(0, elapsed);

  if (mode === 'arrive') {
    // 0.0 -> 5.4s: Walks in from hidden West Alley carrying laptop + personal charger!
    if (t < 5.4) {
      const u = smoothstep(0.0, 5.4, t);
      LAPTOP_ENTRY_CURVE.getPointAt(u, TMP_A);
      LAPTOP_ENTRY_CURVE.getTangentAt(u, TMP_T);
      const yFloor = getApproachFloorY(TMP_A.z);
      return {
        userPos: [TMP_A.x, yFloor, TMP_A.z],
        userYaw: Math.atan2(TMP_T.x, TMP_T.z),
        userClip: u > 0.95 ? 'idle_breathe' : 'walk',
        userVisible: true,
        carryingGear: true,
        laptopOnDesk: false,
        wallPlugProgress: 0,
        laptopPlugProgress: 0,
        isCharging: false,
      };
    }

    // 5.4 -> 6.8s: Places laptop open onto the oak side desk!
    if (t < 6.8) {
      const placed = t >= 6.2;
      return {
        userPos: [-0.44, 0.31, 0.96],
        userYaw: 2.75,
        userClip: 'work_table',
        userVisible: true,
        carryingGear: !placed,
        laptopOnDesk: placed,
        wallPlugProgress: 0,
        laptopPlugProgress: 0,
        isCharging: false,
      };
    }

    // 6.8 -> 9.4s: Steps to kiosk 220V Schuko socket & plugs HIS OWN black charger plug + brick in!
    if (t < 9.4) {
      const stepU = smoothstep(6.8, 7.6, t);
      const plugU = smoothstep(7.7, 9.1, t);
      return {
        userPos: [
          THREE.MathUtils.lerp(-0.44, -0.24, stepU),
          0.31,
          THREE.MathUtils.lerp(0.96, 0.68, stepU),
        ],
        userYaw: lerpAngle(2.75, Math.PI, stepU),
        userClip: stepU < 0.85 ? 'walk' : 'work_table',
        userVisible: true,
        carryingGear: false,
        laptopOnDesk: true,
        wallPlugProgress: plugU,
        laptopPlugProgress: 0,
        isCharging: false,
      };
    }

    // 9.4 -> 11.8s: Steps back to oak desk & plugs the DC cord from his charger brick into his laptop!
    if (t < 11.8) {
      const stepU = smoothstep(9.4, 10.2, t);
      const dcPlugU = smoothstep(10.3, 11.5, t);
      const done = dcPlugU >= 0.98;
      return {
        userPos: [
          THREE.MathUtils.lerp(-0.24, -0.44, stepU),
          0.31,
          THREE.MathUtils.lerp(0.68, 0.94, stepU),
        ],
        userYaw: lerpAngle(Math.PI, 2.72, stepU),
        userClip: stepU < 0.85 ? 'walk' : 'work_table',
        userVisible: true,
        carryingGear: false,
        laptopOnDesk: true,
        wallPlugProgress: 1,
        laptopPlugProgress: dcPlugU,
        isCharging: done && !powerOutage,
      };
    }

    // 11.8 -> 12.8s: Steps smoothly onto oak stool & sits down
    if (t < 12.8) {
      const sitU = smoothstep(11.8, 12.8, t);
      return {
        userPos: [-0.44, 0.31, THREE.MathUtils.lerp(0.94, 1.14, sitU)],
        userYaw: lerpAngle(2.72, 2.66, sitU),
        userClip: sitU > 0.65 ? 'sit_chair_idle' : 'walk',
        userVisible: true,
        carryingGear: false,
        laptopOnDesk: true,
        wallPlugProgress: 1,
        laptopPlugProgress: 1,
        isCharging: !powerOutage,
      };
    }

    // STOPS HERE! Seated peacefully working while HIS OWN charger charges his laptop!
    return {
      userPos: [-0.44, 0.31, 1.14],
      userYaw: 2.66,
      userClip: 'sit_chair_idle',
      userVisible: true,
      carryingGear: false,
      laptopOnDesk: true,
      wallPlugProgress: 1,
      laptopPlugProgress: 1,
      isCharging: !powerOutage,
    };
  }

  // ==================== LAPTOP LEAVE ANIMATION ====================
  if (t < 2.2) {
    const dcOut = 1.0 - smoothstep(0.6, 1.8, t);
    return {
      userPos: [-0.44, 0.31, THREE.MathUtils.lerp(1.14, 0.94, smoothstep(0.0, 0.7, t))],
      userYaw: 2.72,
      userClip: 'work_table',
      userVisible: true,
      carryingGear: false,
      laptopOnDesk: true,
      wallPlugProgress: 1,
      laptopPlugProgress: dcOut,
      isCharging: false,
    };
  }
  if (t < 4.4) {
    const stepU = smoothstep(2.2, 3.0, t);
    const wallOut = 1.0 - smoothstep(3.1, 4.2, t);
    return {
      userPos: [
        THREE.MathUtils.lerp(-0.44, -0.24, stepU),
        0.31,
        THREE.MathUtils.lerp(0.94, 0.68, stepU),
      ],
      userYaw: lerpAngle(2.72, Math.PI, stepU),
      userClip: stepU < 0.8 ? 'walk' : 'work_table',
      userVisible: true,
      carryingGear: false,
      laptopOnDesk: true,
      wallPlugProgress: wallOut,
      laptopPlugProgress: 0,
      isCharging: false,
    };
  }
  if (t < 5.6) {
    const stepU = smoothstep(4.4, 5.2, t);
    const picked = t > 5.3;
    return {
      userPos: [
        THREE.MathUtils.lerp(-0.24, -0.44, stepU),
        0.31,
        THREE.MathUtils.lerp(0.68, 0.96, stepU),
      ],
      userYaw: 2.75,
      userClip: 'work_table',
      userVisible: true,
      carryingGear: picked,
      laptopOnDesk: !picked,
      wallPlugProgress: 0,
      laptopPlugProgress: 0,
      isCharging: false,
    };
  }
  if (t < 10.8) {
    const u = smoothstep(5.6, 10.8, t);
    const revU = 1.0 - u;
    LAPTOP_ENTRY_CURVE.getPointAt(revU, TMP_A);
    LAPTOP_ENTRY_CURVE.getTangentAt(revU, TMP_T);
    TMP_T.negate();
    return {
      userPos: [TMP_A.x, getApproachFloorY(TMP_A.z), TMP_A.z],
      userYaw: Math.atan2(TMP_T.x, TMP_T.z),
      userClip: 'walk',
      userVisible: true,
      carryingGear: true,
      laptopOnDesk: false,
      wallPlugProgress: 0,
      laptopPlugProgress: 0,
      isCharging: false,
    };
  }
  return {
    userPos: [-13.2, -0.11, 3.38],
    userYaw: -Math.PI * 0.5,
    userClip: 'idle_breathe',
    userVisible: false,
    carryingGear: false,
    laptopOnDesk: false,
    wallPlugProgress: 0,
    laptopPlugProgress: 0,
    isCharging: false,
  };
}

// ============================================================================
// 4. PHONE USER CHOREOGRAPHY — TWO ANIMATIONS! (Enters from hidden East Side Alley!)
//    Mode A ('outlet'): Walk in -> Plug USB cable into Kiosk USB port next to 220V outlet -> Stop charging!
//    Mode B ('powerbank'): Walk in -> Open Locker -> Take out Power Bank -> Charge Phone -> Return Power Bank -> Leave!
// ============================================================================
const PHONE_OUTLET_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(13.0, -0.11, 3.34),
  new THREE.Vector3(7.6, -0.11, 3.32),
  new THREE.Vector3(2.4, -0.11, 3.16),
  new THREE.Vector3(0.46, -0.11, 2.34),
  new THREE.Vector3(0.38, 0.31, 1.32),
  new THREE.Vector3(0.34, 0.31, 0.68),
]);

const PHONE_LOCKER_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(13.0, -0.11, 3.30),
  new THREE.Vector3(7.8, -0.11, 3.28),
  new THREE.Vector3(3.6, -0.11, 2.86),
  new THREE.Vector3(2.68, -0.11, 2.18),
  new THREE.Vector3(2.60, 0.31, 1.24),
  new THREE.Vector3(2.58, 0.31, 0.78),
]);

export interface PhoneSequenceFrame {
  userPos: [number, number, number];
  userYaw: number;
  userClip: RocketboxClipName;
  userVisible: boolean;
  /** Mode 'outlet': 0..1 USB cable plugged into kiosk USB module next to 220V socket */
  usbPlugProgress: number;
  usbCharging: boolean;
  /** Mode 'powerbank': synchronizes with PowerBankLocker glass door & Slot #1 */
  lockerDoorOpen: boolean;
  slot0Borrowed: boolean;
  holdingPowerBank: boolean;
  powerBankCharging: boolean;
}

export function samplePhoneSequence(
  elapsed: number,
  mode: PhoneAnimMode,
  powerOutage: boolean
): PhoneSequenceFrame {
  const t = Math.max(0, elapsed);

  // ---------- MODE 1: Walk in from East Alley & Plug into Kiosk USB Outlet ----------
  if (mode === 'outlet') {
    if (t < 5.2) {
      const u = smoothstep(0.0, 5.2, t);
      PHONE_OUTLET_CURVE.getPointAt(u, TMP_A);
      PHONE_OUTLET_CURVE.getTangentAt(u, TMP_T);
      return {
        userPos: [TMP_A.x, getApproachFloorY(TMP_A.z), TMP_A.z],
        userYaw: Math.atan2(TMP_T.x, TMP_T.z),
        userClip: u > 0.95 ? 'idle_breathe' : 'walk',
        userVisible: true,
        usbPlugProgress: 0,
        usbCharging: false,
        lockerDoorOpen: false,
        slot0Borrowed: false,
        holdingPowerBank: false,
        powerBankCharging: false,
      };
    }

    // 5.2 -> 7.8s: Reaches to kiosk USB outlet right next to 220V socket & plugs USB cable in!
    if (t < 7.8) {
      const plugU = smoothstep(5.5, 7.4, t);
      const plugged = plugU >= 0.98;
      return {
        userPos: [0.34, 0.31, 0.68],
        userYaw: -2.92,
        userClip: 'work_table',
        userVisible: true,
        usbPlugProgress: plugU,
        usbCharging: plugged && !powerOutage,
        lockerDoorOpen: false,
        slot0Borrowed: false,
        holdingPowerBank: false,
        powerBankCharging: false,
      };
    }

    // STOPS HERE CHARGING! Steps slightly back & checks phone while USB cable charges it
    const stepBack = smoothstep(7.8, 8.7, t);
    return {
      userPos: [
        THREE.MathUtils.lerp(0.34, 0.48, stepBack),
        0.31,
        THREE.MathUtils.lerp(0.68, 0.90, stepBack),
      ],
      userYaw: lerpAngle(-2.92, -2.55, stepBack),
      userClip: 'phone_text',
      userVisible: true,
      usbPlugProgress: 1,
      usbCharging: !powerOutage,
      lockerDoorOpen: false,
      slot0Borrowed: false,
      holdingPowerBank: false,
      powerBankCharging: false,
    };
  }

  // ---------- MODE 2: Walk In -> Open Locker -> Take Power Bank -> Charge -> Return -> Leave! ----------
  // 0.0 -> 4.8s: Walk in from hidden East Side Alley directly to Power Bank Locker
  if (t < 4.8) {
    const u = smoothstep(0.0, 4.8, t);
    PHONE_LOCKER_CURVE.getPointAt(u, TMP_A);
    PHONE_LOCKER_CURVE.getTangentAt(u, TMP_T);
    return {
      userPos: [TMP_A.x, getApproachFloorY(TMP_A.z), TMP_A.z],
      userYaw: Math.atan2(TMP_T.x, TMP_T.z),
      userClip: u > 0.95 ? 'idle_breathe' : 'walk',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      slot0Borrowed: false,
      holdingPowerBank: false,
      powerBankCharging: false,
    };
  }

  // 4.8 -> 7.6s: Open tempered glass locker door, reach in, and take out Power Bank #1!
  if (t < 7.6) {
    const doorOpen = t >= 5.1 && t <= 7.3;
    const taken = t >= 6.35;
    return {
      userPos: [2.58, 0.31, 0.78],
      userYaw: Math.PI, // Facing -Z straight into the Power Bank Locker
      userClip: 'work_table',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: doorOpen,
      slot0Borrowed: taken,
      holdingPowerBank: taken,
      powerBankCharging: false,
    };
  }

  // 7.6 -> 8.8s: Step smoothly to sunlit plaza side & start charging phone with Power Bank!
  if (t < 8.8) {
    const u = smoothstep(7.6, 8.8, t);
    return {
      userPos: [
        THREE.MathUtils.lerp(2.58, 2.26, u),
        0.31,
        THREE.MathUtils.lerp(0.78, 1.18, u),
      ],
      userYaw: lerpAngle(Math.PI, -0.35, u),
      userClip: u > 0.8 ? 'phone_text' : 'walk',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      slot0Borrowed: true,
      holdingPowerBank: true,
      powerBankCharging: u > 0.7,
    };
  }

  // 8.8 -> 14.2s: Actively charging smartphone using the portable Power Bank!
  if (t < 14.2) {
    return {
      userPos: [2.26, 0.31, 1.18],
      userYaw: -0.35,
      userClip: 'phone_text',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      slot0Borrowed: true,
      holdingPowerBank: true,
      powerBankCharging: !powerOutage,
    };
  }

  // 14.2 -> 15.6s: Done charging — walk back to the Power Bank Locker to return it!
  if (t < 15.6) {
    const u = smoothstep(14.2, 15.6, t);
    return {
      userPos: [
        THREE.MathUtils.lerp(2.26, 2.58, u),
        0.31,
        THREE.MathUtils.lerp(1.18, 0.78, u),
      ],
      userYaw: lerpAngle(-0.35, Math.PI, u),
      userClip: 'walk',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      slot0Borrowed: true,
      holdingPowerBank: true,
      powerBankCharging: false,
    };
  }

  // 15.6 -> 18.4s: Locker door opens again -> inserts Power Bank #1 back into Slot #1 -> door closes!
  if (t < 18.4) {
    const doorOpen = t >= 15.8 && t <= 18.0;
    const returned = t >= 17.1;
    return {
      userPos: [2.58, 0.31, 0.78],
      userYaw: Math.PI,
      userClip: 'work_table',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: doorOpen,
      slot0Borrowed: !returned,
      holdingPowerBank: !returned,
      powerBankCharging: false,
    };
  }

  // 18.4 -> 23.0s: Walks smoothly away back into the hidden East Side Alley!
  if (t < 23.0) {
    const u = smoothstep(18.4, 23.0, t);
    const revU = 1.0 - u;
    PHONE_LOCKER_CURVE.getPointAt(revU, TMP_A);
    PHONE_LOCKER_CURVE.getTangentAt(revU, TMP_T);
    TMP_T.negate();
    return {
      userPos: [TMP_A.x, getApproachFloorY(TMP_A.z), TMP_A.z],
      userYaw: Math.atan2(TMP_T.x, TMP_T.z),
      userClip: 'walk',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      slot0Borrowed: false,
      holdingPowerBank: false,
      powerBankCharging: false,
    };
  }

  // Departed cleanly out of sight in the East Side Alley!
  return {
    userPos: [13.0, -0.11, 3.30],
    userYaw: Math.PI * 0.5,
    userClip: 'idle_breathe',
    userVisible: false,
    usbPlugProgress: 0,
    usbCharging: false,
    lockerDoorOpen: false,
    slot0Borrowed: false,
    holdingPowerBank: false,
    powerBankCharging: false,
  };
}
