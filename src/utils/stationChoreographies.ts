import * as THREE from 'three';
import type {
  ArmIKCommand,
  LeftHandProp,
  RightHandProp,
  RocketboxClipName,
} from '../components/scene/RocketboxCommuter';

export type VehicleAnimMode = 'arrive' | 'leave';
export type PhoneAnimMode = 'outlet' | 'powerbank';

/** Shared sequential kiosk payment queue offsets (activeScenario === 'all') so bays & cables match riders 1:1! */
export const LAPTOP_QUEUE_WAIT_SEC = 4.2;
export const BIKE_QUEUE_WAIT_SEC = 14.2;
export const SCOOTER_QUEUE_WAIT_SEC = 22.8;

const TMP_A = new THREE.Vector3();
const TMP_T = new THREE.Vector3();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Natural human walking speed curve: gentle 12% accelerate + steady constant cruise speed + gentle 12% decelerate.
 * Eliminates the exaggerated fast-middle sprint of full-segment smoothstep so strides match the ground!
 */
function cruiseEase(edge0: number, edge1: number, x: number, ramp = 0.12): number {
  const u = THREE.MathUtils.clamp((x - edge0) / Math.max(edge1 - edge0, 1e-4), 0, 1);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const r = THREE.MathUtils.clamp(ramp, 0.02, 0.35);
  const vMax = 1 / (1 - r);
  if (u < r) {
    return 0.5 * (vMax / r) * u * u;
  }
  if (u > 1 - r) {
    const d = 1 - u;
    return 1 - 0.5 * (vMax / r) * d * d;
  }
  return 0.5 * vMax * r + vMax * (u - r);
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * THREE.MathUtils.clamp(t, 0, 1);
}

/**
 * Exact geometric surface height of ArchitecturalRamp's solid tapered wedge
 * spanning stationZ = 1.70..2.86 (flat shoulder 1.70..1.76 at y = 0.31, linear slope down to y = -0.10 at z = 2.86).
 * Matches the rendered 3D ramp mesh within 2 mm so wheels & rider feet NEVER float above or sink into the ramp!
 */
export function getApproachFloorY(stationZ: number): number {
  if (stationZ <= 1.75) return 0.31;
  if (stationZ >= 2.86) return -0.11;
  const u = (2.86 - stationZ) / (2.86 - 1.75);
  return THREE.MathUtils.lerp(-0.10, 0.31, u);
}

/**
 * Exact 3-step low-rise travertine staircase floor profile matching BasePlinth's steps
 * spanning z = 1.70..2.84 (Step 1: -0.005, Step 2: 0.100, Step 3: 0.205, Deck: 0.310).
 * Crisp 10cm smooth transitions right over each step nose so feet NEVER float in front of steps or clip concrete!
 */
export function getPedestrianStepFloorY(stationZ: number): number {
  if (stationZ >= 2.88) return -0.11;
  if (stationZ >= 2.78) return THREE.MathUtils.lerp(-0.005, -0.11, smoothstep(2.78, 2.88, stationZ));
  if (stationZ >= 2.50) return -0.005;
  if (stationZ >= 2.40) return THREE.MathUtils.lerp(0.100, -0.005, smoothstep(2.40, 2.50, stationZ));
  if (stationZ >= 2.12) return 0.100;
  if (stationZ >= 2.02) return THREE.MathUtils.lerp(0.205, 0.100, smoothstep(2.02, 2.12, stationZ));
  if (stationZ >= 1.74) return 0.205;
  if (stationZ >= 1.64) return THREE.MathUtils.lerp(0.310, 0.205, smoothstep(1.64, 1.74, stationZ));
  return 0.31;
}

/**
 * Unified exact 3D ground/platform surface elevation for ANY (stationX, stationZ) coordinate.
 * Evaluated AFTER resolveCommuterHitbox() so NO commuter can EVER step on air anywhere in the scene!
 */
export function getStationSurfaceY(stationX: number, stationZ: number): number {
  // Main station plinth deck (9.20m x 3.40m)
  if (stationZ <= 1.70 && stationZ >= -1.72 && Math.abs(stationX) <= 4.66) {
    return 0.31;
  }
  // Front access zone (z = 1.70..2.90): only elevated directly on solid ramps or travertine staircases!
  if (stationZ > 1.70 && stationZ < 2.90) {
    // Left Bike Dual-Lane Ramp + Integrated Rider Pedestrian Lane (x in [-3.44, -2.02])
    if (stationX >= -3.44 && stationX <= -2.02) {
      return getApproachFloorY(stationZ);
    }
    // Right Scooter Dual-Lane Ramp + Integrated Rider Pedestrian Lane (x in [+2.00, +3.38])
    if (stationX >= 2.00 && stationX <= 3.38) {
      return getApproachFloorY(stationZ);
    }
    // Center 3-Step Travertine Pedestrian Staircase (x in [-1.68, +1.68])
    if (stationX >= -1.68 && stationX <= 1.68) {
      return getPedestrianStepFloorY(stationZ);
    }
    // Right Power Bank 3-Step Travertine Staircase (x in [+3.38, +4.32])
    if (stationX >= 3.38 && stationX <= 4.32) {
      return getPedestrianStepFloorY(stationZ);
    }
  }
  // Flat Algerian courtyard plaza & cycle lane
  return -0.11;
}

function shortestAngleDiff(a: number, b: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

interface VehicleSteerRigConfig {
  pivot: [number, number, number];
  rakeRad: number;
  wheelbase: number;
  halfWheelbase: number;
  leftGrip: [number, number, number];
  rightGrip: [number, number, number];
}

// Exact CAD geometry matching scripts/build_ebike_blender.py & scripts/build_escooter_blender.py
const BIKE_STEER_RIG: VehicleSteerRigConfig = {
  pivot: [0.0, 0.805, -0.34],
  rakeRad: Math.atan2(0.06, 0.17), // +0.33929 rad (~19.44 deg head-tube rake)
  wheelbase: 1.08,
  halfWheelbase: 0.54,
  leftGrip: [-0.258, 1.002, -0.284],
  rightGrip: [0.245, 1.002, -0.288],
};

const SCOOTER_STEER_RIG: VehicleSteerRigConfig = {
  pivot: [0.0, 0.415, -0.3524],
  rakeRad: Math.atan2(0.18, 0.875), // +0.20288 rad (~11.62 deg steering-column rake)
  wheelbase: 0.82,
  halfWheelbase: 0.41,
  leftGrip: [-0.182, 1.011, -0.218],
  rightGrip: [0.182, 1.011, -0.218],
};

const TMP_S1 = new THREE.Vector3();
const TMP_S2 = new THREE.Vector3();
const TMP_T1 = new THREE.Vector3();
const TMP_T2 = new THREE.Vector3();

/**
 * Exact 3D forward kinematics of a handlebar grip attached to the tilted head-tube Steering_Pivot
 * on a pitched, banked ('YXZ' Euler order), yawed vehicle in Station Local Space.
 * Matches Three.js scene graph (VehicleGroup[YXZ] -> Steering_Tilt[+rakeX] -> Steering_Pivot[+steerY]) to 1e-15 m!
 */
function transformSteeredHandleGrip(
  vehPos: [number, number, number],
  vehYaw: number,
  vehPitch: number,
  vehRoll: number,
  steerAngle: number,
  rig: VehicleSteerRigConfig,
  localGrip: [number, number, number]
): [number, number, number] {
  const [px, py, pz] = rig.pivot;
  const vx = localGrip[0] - px;
  const vy = localGrip[1] - py;
  const vz = localGrip[2] - pz;

  // 1. Rodrigues rotation around tilted head-tube axis A = (0, cos(rake), sin(rake)) by steerAngle
  const ay = Math.cos(rig.rakeRad);
  const az = Math.sin(rig.rakeRad);
  const ct = Math.cos(steerAngle);
  const st = Math.sin(steerAngle);
  const dot = ay * vy + az * vz;
  const cx = ay * vz - az * vy;
  const cy = az * vx;
  const cz = -ay * vx;

  const sx = px + vx * ct + cx * st;
  const sy = py + vy * ct + cy * st + ay * dot * (1 - ct);
  const sz = pz + vz * ct + cz * st + az * dot * (1 - ct);

  // 2. Vehicle body 'YXZ' rotation: R_y(yaw) * R_x(pitch) * R_z(roll)
  const cr = Math.cos(vehRoll);
  const sr = Math.sin(vehRoll);
  const rx = sx * cr - sy * sr;
  const ry = sx * sr + sy * cr;
  const rz = sz;

  const cp = Math.cos(vehPitch);
  const sp = Math.sin(vehPitch);
  const qx = rx;
  const qy = ry * cp - rz * sp;
  const qz = ry * sp + rz * cp;

  const cyaw = Math.cos(vehYaw);
  const syaw = Math.sin(vehYaw);
  return [
    vehPos[0] + qx * cyaw + qz * syaw,
    vehPos[1] + qy,
    vehPos[2] - qx * syaw + qz * cyaw,
  ];
}

/** Computes Ackermann curvature steering angle (+left / -right) leading slightly into the curve */
function sampleSplineSteerAngle(
  curve: THREE.CatmullRomCurve3,
  u: number,
  wheelbase: number,
  gain: number,
  maxSteer: number
): number {
  const uA = THREE.MathUtils.clamp(u - 0.004, 0, 0.968);
  const uB = THREE.MathUtils.clamp(uA + 0.032, 0.006, 1.0);
  curve.getPointAt(uA, TMP_S1);
  curve.getPointAt(uB, TMP_S2);
  curve.getTangentAt(uA, TMP_T1);
  curve.getTangentAt(uB, TMP_T2);
  const yawA = Math.atan2(-TMP_T1.x, -TMP_T1.z);
  const yawB = Math.atan2(-TMP_T2.x, -TMP_T2.z);
  const dYaw = shortestAngleDiff(yawA, yawB);
  const ds = Math.hypot(TMP_S2.x - TMP_S1.x, TMP_S2.z - TMP_S1.z);
  const kappa = dYaw / Math.max(ds, 0.02);
  return THREE.MathUtils.clamp(Math.atan(wheelbase * kappa) * gain, -maxSteer, maxSteer);
}

// ============================================================================
// 1. E-BIKE & BIKE USER CHOREOGRAPHY (BikeBay at [-2.42, 0.30, 0.08])
//    Unified C2 continuous arrival spline with real sweeping 90-deg handlebar-steered turn
//    right in front of the plaza -> smooth dual-lane ramp climb -> lock -> NFC pay -> hands-on plug-in!
// ============================================================================
const BIKE_ARRIVE_SPLINE = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(-9.80, 0, 3.92),
    new THREE.Vector3(-6.80, 0, 3.92),
    new THREE.Vector3(-4.50, 0, 3.90),
    new THREE.Vector3(-3.30, 0, 3.68),
    new THREE.Vector3(-2.60, 0, 3.10),
    new THREE.Vector3(-2.42, 0, 2.46),
    new THREE.Vector3(-2.42, 0, 1.28),
    new THREE.Vector3(-2.42, 0, 0.08),
  ],
  false,
  'centripetal',
  0.5
);
const BIKE_ARRIVE_LEN = BIKE_ARRIVE_SPLINE.getLength();

function sampleBikeArrivePose(u: number) {
  BIKE_ARRIVE_SPLINE.getPointAt(u, TMP_S1);
  BIKE_ARRIVE_SPLINE.getTangentAt(u, TMP_T1);
  const rampStraighten = smoothstep(0.70, 0.84, u);
  const rawBikeYaw = Math.atan2(-TMP_T1.x, -TMP_T1.z);
  const bikeYaw = lerpAngle(rawBikeYaw, 0, rampStraighten);

  const sinY = Math.sin(bikeYaw);
  const cosY = Math.cos(bikeYaw);
  const fY = getStationSurfaceY(
    TMP_S1.x - BIKE_STEER_RIG.halfWheelbase * sinY,
    TMP_S1.z - BIKE_STEER_RIG.halfWheelbase * cosY
  );
  const rY = getStationSurfaceY(
    TMP_S1.x + BIKE_STEER_RIG.halfWheelbase * sinY,
    TMP_S1.z + BIKE_STEER_RIG.halfWheelbase * cosY
  );
  const bikeY = (fY + rY) * 0.5 + 0.02;
  const bikePitch = Math.atan2(fY - rY, BIKE_STEER_RIG.wheelbase);
  const bikePos: [number, number, number] = [TMP_S1.x, bikeY, TMP_S1.z];

  const dockStraighten = 1.0 - smoothstep(0.78, 0.90, u);
  const rawBikeSteer = sampleSplineSteerAngle(BIKE_ARRIVE_SPLINE, u, BIKE_STEER_RIG.wheelbase, 1.48, 0.60);
  const bikeSteer = Math.abs(rawBikeSteer) < 0.03 ? 0 : rawBikeSteer * dockStraighten;
  const bikeRoll = bikeSteer * 0.21;

  // Rider walks cleanly beside the bike (lat=0.36m, outside frame/wheels!) using the straightened bikeYaw,
  // pitch-compensated on the 20-deg ramp so grips stay strictly in front of the chest, and stepping smoothly
  // outside bike_wall_L (x = -3.08, z = 0.04) on bay entry while leaning in so BOTH hands stay on the bars!
  const baySideOut = smoothstep(0.80, 0.92, u);
  const bayEnter = smoothstep(0.84, 1.0, u);
  const steerBack = Math.max(0, bikeSteer) * 0.16 * (1.0 - bayEnter);
  const pitchBack = Math.max(0, Math.sin(bikePitch)) * 1.12;
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const leftX = -cosY;
  const leftZ = sinY;
  const latOffset = THREE.MathUtils.lerp(0.36, 0.66, baySideOut);
  const longOffset = THREE.MathUtils.lerp(-0.06 - steerBack - pitchBack, 0.04, bayEnter);
  const riderX = bikePos[0] + leftX * latOffset + fwdX * longOffset;
  const riderZ = bikePos[2] + leftZ * latOffset + fwdZ * longOffset;
  const riderY = getStationSurfaceY(riderX, riderZ);

  return { bikePos, bikeYaw, bikePitch, bikeRoll, bikeSteer, riderX, riderY, riderZ, bayEnter };
}

// Routes cleanly along wide open front promenade (z = 1.46, 48cm clear of Oak Desk at z <= 0.98!) -> Kiosk NFC Pad!
const BIKE_TO_PAY_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-3.16, 0.31, 0.24),
  new THREE.Vector3(-3.12, 0.31, 1.34),
  new THREE.Vector3(-2.42, 0.31, 1.48),
  new THREE.Vector3(-1.20, 0.31, 1.46),
  new THREE.Vector3(-0.16, 0.31, 1.36),
  new THREE.Vector3(0.16, 0.31, 0.56),
]);

// From Kiosk NFC Pad cleanly back along wide promenade behind Oak Desk to inner Bike Charging Port!
const BIKE_PAY_TO_PORT_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.16, 0.31, 0.56),
  new THREE.Vector3(-0.18, 0.31, 1.38),
  new THREE.Vector3(-1.54, 0.31, 1.36),
  new THREE.Vector3(-1.70, 0.31, 0.42),
]);

const BIKE_LEAVE_AROUND_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-1.74, 0.31, 0.34),
  new THREE.Vector3(-1.76, 0.31, 1.44),
  new THREE.Vector3(-2.44, 0.31, 1.48),
  new THREE.Vector3(-3.12, 0.31, 1.24),
  new THREE.Vector3(-3.08, 0.31, 0.04),
]);

export interface BikeSequenceFrame {
  bikePos: [number, number, number];
  bikeYaw: number;
  bikePitch: number;
  bikeRoll: number;
  bikeSteer: number;
  bikeVisible: boolean;
  clampClosed: boolean;
  bayStage: 'empty' | 'detected' | 'locked' | 'charging';
  plugProgress: number;
  isCharging: boolean;
  riderPos: [number, number, number];
  riderYaw: number;
  riderClip: RocketboxClipName;
  riderVisible: boolean;
  wheelTravel: number;
  armIK: ArmIKCommand;
  rightProp: RightHandProp;
  leftProp: LeftHandProp;
  payingAtKiosk: boolean;
  paymentApproved: boolean;
  ignoreBikeHitbox: boolean;
  useExactRiderY?: boolean;
}

export function sampleBikeSequence(
  elapsed: number,
  mode: VehicleAnimMode,
  animate: boolean,
  powerOutage: boolean,
  kioskWaitSec = 0
): BikeSequenceFrame {
  if (!animate) {
    return {
      bikePos: [-2.42, 0.33, 0.08],
      bikeYaw: 0,
      bikePitch: 0,
      bikeRoll: 0,
      bikeSteer: 0,
      bikeVisible: true,
      clampClosed: true,
      bayStage: 'charging',
      plugProgress: 1,
      isCharging: !powerOutage,
      riderPos: [-1.74, 0.31, 0.46],
      riderYaw: -1.85,
      riderClip: 'idle_breathe',
      riderVisible: false,
      wheelTravel: 0,
      armIK: {},
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: false,
    };
  }

  const t = Math.max(0, elapsed);

  if (mode === 'arrive') {
    // PHASES 1 & 2 UNIFIED (0.0 -> 9.8s): Rider WALKS beside the e-bike guiding it with BOTH hands locked on BOTH
    // real steered handlebar grips (stepping cleanly outside bike_wall_L on bay entry — ZERO wall phasing or arm crossing!)
    if (t < 9.8) {
      const u = cruiseEase(0.0, 9.8, t, 0.12);
      const { bikePos, bikeYaw, bikePitch, bikeRoll, bikeSteer, riderX, riderY, riderZ, bayEnter } = sampleBikeArrivePose(u);
      const riderYaw = Math.PI + bikeYaw - 0.72 * bayEnter;
      const leftGrip = transformSteeredHandleGrip(
        bikePos, bikeYaw, bikePitch, bikeRoll, bikeSteer, BIKE_STEER_RIG, BIKE_STEER_RIG.leftGrip
      );
      // Right hand stays on rightGrip through approach, turn & ramp, sliding smoothly onto the center-left bar on final
      // bay entry so BOTH hands comfortably grip the handlebar over the low wall (0.54m / 0.57m reach)!
      const rightBarLocal: [number, number, number] = [
        THREE.MathUtils.lerp(BIKE_STEER_RIG.rightGrip[0], -0.08, bayEnter),
        BIKE_STEER_RIG.rightGrip[1],
        BIKE_STEER_RIG.rightGrip[2],
      ];
      const rightGrip = transformSteeredHandleGrip(
        bikePos, bikeYaw, bikePitch, bikeRoll, bikeSteer, BIKE_STEER_RIG, rightBarLocal
      );

      return {
        bikePos,
        bikeYaw,
        bikePitch,
        bikeRoll,
        bikeSteer,
        bikeVisible: true,
        clampClosed: false,
        bayStage: bikePos[2] < 0.62 ? 'detected' : 'empty',
        plugProgress: 0,
        isCharging: false,
        riderPos: [riderX, riderY, riderZ],
        riderYaw,
        riderClip: u > 0.992 ? 'idle_breathe' : 'stroll',
        riderVisible: true,
        wheelTravel: u * BIKE_ARRIVE_LEN,
        armIK: {
          leftTargetStation: leftGrip,
          rightTargetStation: rightGrip,
          leftWeight: 0.96,
          rightWeight: 0.96,
          torsoLean: THREE.MathUtils.lerp(0.24, 0.42, bayEnter),
          spineYaw: THREE.MathUtils.lerp(-0.52, -0.20, bayEnter),
          headTurn: bikeSteer * 0.45,
        },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        ignoreBikeHitbox: false,
        useExactRiderY: false,
      };
    }

    // PHASE 3 (9.8 -> 11.2s): Front wheel locks shut! Rider releases handlebars cleanly outside bike_wall_L (-3.16, 0.24)!
    if (t < 11.2) {
      const stepOut = smoothstep(10.05, 11.10, t);
      const release = 1.0 - smoothstep(9.82, 10.18, t);
      const locked = t >= 10.35;
      const bikePos: [number, number, number] = [-2.42, 0.33, 0.08];
      const leftGrip = transformSteeredHandleGrip(bikePos, 0, 0, 0, 0, BIKE_STEER_RIG, BIKE_STEER_RIG.leftGrip);
      const rightBar = transformSteeredHandleGrip(bikePos, 0, 0, 0, 0, BIKE_STEER_RIG, [-0.08, 1.002, -0.288]);

      return {
        bikePos,
        bikeYaw: 0,
        bikePitch: 0,
        bikeRoll: 0,
        bikeSteer: 0,
        bikeVisible: true,
        clampClosed: locked,
        bayStage: locked ? 'locked' : 'detected',
        plugProgress: 0,
        isCharging: false,
        riderPos: [
          THREE.MathUtils.lerp(-3.08, -3.16, stepOut),
          0.31,
          THREE.MathUtils.lerp(0.04, 0.24, stepOut),
        ],
        riderYaw: lerpAngle(Math.PI - 0.72, 0.25, stepOut),
        riderClip: stepOut > 0.05 && stepOut < 0.94 ? 'stroll' : 'idle_breathe',
        riderVisible: true,
        wheelTravel: BIKE_ARRIVE_LEN,
        armIK:
          release > 0.02
            ? {
                leftTargetStation: leftGrip,
                rightTargetStation: rightBar,
                leftWeight: 0.96 * release,
                rightWeight: 0.96 * release,
                torsoLean: 0.42 * release,
                spineYaw: -0.20 * release,
              }
            : {},
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        ignoreBikeHitbox: false,
        useExactRiderY: false,
      };
    }

    // PHASE 4+ (shifted cleanly by kioskWaitSec when activeScenario==='all' so ONLY ONE user pays at a time!)
    if (kioskWaitSec > 0 && t < 11.2 + kioskWaitSec) {
      return {
        bikePos: [-2.42, 0.33, 0.08],
        bikeYaw: 0,
        bikePitch: 0,
        bikeRoll: 0,
        bikeSteer: 0,
        bikeVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [-3.16, 0.31, 0.24],
        riderYaw: 0.25,
        riderClip: 'idle_breathe',
        riderVisible: true,
        wheelTravel: BIKE_ARRIVE_LEN,
        armIK: {},
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        ignoreBikeHitbox: false,
      };
    }

    const qt = t - kioskWaitSec;
    // PHASE 4 (11.2 -> 15.8s): Walk spaciously around rear of bike & oak desk to Kiosk Payment!
    if (qt < 15.8) {
      const u = cruiseEase(11.2, 15.8, qt);
      BIKE_TO_PAY_CURVE.getPointAt(u, TMP_A);
      BIKE_TO_PAY_CURVE.getTangentAt(u, TMP_T);
      const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
      const yaw = u > 0.88 ? lerpAngle(tanYaw, Math.PI, (u - 0.88) / 0.12) : tanYaw;
      return {
        bikePos: [-2.42, 0.33, 0.08],
        bikeYaw: 0,
        bikePitch: 0,
        bikeRoll: 0,
        bikeSteer: 0,
        bikeVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
        riderYaw: yaw,
        riderClip: u > 0.992 ? 'idle_breathe' : 'walk',
        riderVisible: true,
        wheelTravel: BIKE_ARRIVE_LEN,
        armIK: {},
        rightProp: u > 0.7 ? 'phone' : 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        ignoreBikeHitbox: false,
      };
    }

    // PHASE 5 (15.8 -> 18.2s): PAY AT KIOSK TERMINAL BY TAPPING SMARTPHONE ON NFC PAD ([0.245, 1.18, 0.128])!
    if (qt < 18.2) {
      const tapU = smoothstep(16.0, 16.85, qt);
      const approved = qt >= 16.95;
      const pullBack = 1.0 - smoothstep(17.75, 18.15, qt);
      const reachW = Math.min(tapU, pullBack) * 0.96;
      return {
        bikePos: [-2.42, 0.33, 0.08],
        bikeYaw: 0,
        bikePitch: 0,
        bikeRoll: 0,
        bikeSteer: 0,
        bikeVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [0.16, 0.31, 0.56],
        riderYaw: Math.PI,
        riderClip: 'idle_breathe',
        riderVisible: true,
        wheelTravel: BIKE_ARRIVE_LEN,
        armIK: { rightTargetStation: [0.245, 1.18, 0.128], rightWeight: reachW, torsoLean: reachW * 0.10 },
        rightProp: 'phone',
        leftProp: 'none',
        payingAtKiosk: true,
        paymentApproved: approved,
        ignoreBikeHitbox: false,
      };
    }

    // PHASE 6 (18.2 -> 21.4s): Payment validated! Walk around oak desk right up to inner Bike Charging Port!
    if (qt < 21.4) {
      const u = cruiseEase(18.2, 21.4, qt);
      BIKE_PAY_TO_PORT_CURVE.getPointAt(u, TMP_A);
      BIKE_PAY_TO_PORT_CURVE.getTangentAt(u, TMP_T);
      const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
      const yaw = u > 0.85 ? lerpAngle(tanYaw, -1.78, (u - 0.85) / 0.15) : tanYaw;
      return {
        bikePos: [-2.42, 0.33, 0.08],
        bikeYaw: 0,
        bikePitch: 0,
        bikeRoll: 0,
        bikeSteer: 0,
        bikeVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
        riderYaw: yaw,
        riderClip: u > 0.992 ? 'idle_breathe' : 'walk',
        riderVisible: true,
        wheelTravel: BIKE_ARRIVE_LEN,
        armIK: {},
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        ignoreBikeHitbox: false,
      };
    }

    // PHASE 7 (21.4 -> 24.2s): BEND DOWN (knee crouch + waist lean), GRAB CABLE FROM HOLSTER & PHYSICALLY PUSH PLUG INTO E-BIKE BATTERY PORT!
    if (qt < 24.2) {
      const stepIn = smoothstep(21.4, 21.85, qt);
      const plugU = smoothstep(22.1, 23.7, qt);
      const plugged = plugU >= 0.98;
      const arcLift = Math.sin(plugU * Math.PI) * 0.08;
      const arcOutZ = Math.sin(plugU * Math.PI) * 0.08;
      const plugStation: [number, number, number] = [
        -2.42 + THREE.MathUtils.lerp(0.305, 0.055, plugU),
        0.30 + THREE.MathUtils.lerp(0.64, 0.66, plugU) + arcLift,
        0.08 + THREE.MathUtils.lerp(-0.02, -0.15, plugU) + arcOutZ,
      ];
      const crouchW = smoothstep(21.45, 21.95, qt) * (1.0 - smoothstep(23.75, 24.2, qt));
      const reachW = smoothstep(21.55, 22.05, qt) * (1.0 - smoothstep(23.75, 24.2, qt));
      return {
        bikePos: [-2.42, 0.33, 0.08],
        bikeYaw: 0,
        bikePitch: 0,
        bikeRoll: 0,
        bikeSteer: 0,
        bikeVisible: true,
        clampClosed: true,
        bayStage: plugged ? 'charging' : 'locked',
        plugProgress: plugU,
        isCharging: plugged && !powerOutage,
        riderPos: [
          THREE.MathUtils.lerp(-1.70, -1.72, stepIn),
          0.31,
          THREE.MathUtils.lerp(0.42, 0.38, stepIn),
        ],
        riderYaw: -2.05,
        riderClip: stepIn < 0.92 ? 'stroll' : 'idle_breathe',
        riderVisible: true,
        wheelTravel: BIKE_ARRIVE_LEN,
        armIK: {
          rightTargetStation: plugStation,
          rightWeight: reachW * 0.99,
          torsoLean: crouchW * 0.48,
          crouch: crouchW * 0.34,
        },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        ignoreBikeHitbox: false,
      };
    }

    // PHASE 8 (qt >= 24.2s): STOPS HERE! Calm 1-handed phone hold (clear of bike_wall_R & oak desk!)
    const stepBack = smoothstep(24.2, 25.2, qt);
    return {
      bikePos: [-2.42, 0.33, 0.08],
      bikeYaw: 0,
      bikePitch: 0,
      bikeRoll: 0,
      bikeSteer: 0,
      bikeVisible: true,
      clampClosed: true,
      bayStage: 'charging',
      plugProgress: 1,
      isCharging: !powerOutage,
      riderPos: [
        THREE.MathUtils.lerp(-1.72, -1.68, stepBack),
        0.31,
        THREE.MathUtils.lerp(0.38, 0.56, stepBack),
      ],
      riderYaw: lerpAngle(-2.05, -1.96, stepBack),
      riderClip: stepBack < 0.92 ? 'stroll' : 'idle_breathe',
      riderVisible: true,
      wheelTravel: BIKE_ARRIVE_LEN,
      armIK: { rightTargetLocal: [-0.14, 1.19, 0.35], rightWeight: 0.96 },
      rightProp: 'phone',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: false,
    };
  }

  // ==================== BIKE LEAVE ANIMATION (Unplug -> Reverse-Steer J-Turn -> Counter-Steer Stride Out!) ====================
  if (t < 2.0) {
    const unplugU = 1.0 - smoothstep(0.45, 1.75, t);
    const arcLift = Math.sin(unplugU * Math.PI) * 0.08;
    const plugStation: [number, number, number] = [
      -2.42 + THREE.MathUtils.lerp(0.305, 0.055, unplugU),
      0.30 + THREE.MathUtils.lerp(0.64, 0.66, unplugU) + arcLift,
      0.08 + THREE.MathUtils.lerp(-0.02, -0.15, unplugU),
    ];
    const crouchW = smoothstep(0.05, 0.45, t) * (1.0 - smoothstep(1.75, 2.0, t));
    return {
      bikePos: [-2.42, 0.33, 0.08],
      bikeYaw: 0,
      bikePitch: 0,
      bikeRoll: 0,
      bikeSteer: 0,
      bikeVisible: true,
      clampClosed: true,
      bayStage: unplugU > 0.5 ? 'charging' : 'locked',
      plugProgress: unplugU,
      isCharging: false,
      riderPos: [THREE.MathUtils.lerp(-1.68, -1.72, smoothstep(0.0, 0.4, t)), 0.31, THREE.MathUtils.lerp(0.56, 0.38, smoothstep(0.0, 0.4, t))],
      riderYaw: -2.05,
      riderClip: t < 0.38 ? 'stroll' : 'idle_breathe',
      riderVisible: true,
      wheelTravel: BIKE_ARRIVE_LEN,
      armIK: { rightTargetStation: plugStation, rightWeight: 0.99, torsoLean: crouchW * 0.48, crouch: crouchW * 0.34 },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: false,
    };
  }
  // Phase 2 (2.0 -> 5.4s): Walk cleanly outside bike_wall_L to [-3.08, 0.31, 0.04], unlock clamp, and grab BOTH handlebars!
  if (t < 5.4) {
    const u = cruiseEase(2.0, 4.7, t);
    BIKE_LEAVE_AROUND_CURVE.getPointAt(u, TMP_A);
    BIKE_LEAVE_AROUND_CURVE.getTangentAt(u, TMP_T);
    const blend = smoothstep(0.0, 0.16, u);
    const align = smoothstep(0.76, 1.0, u);
    const rx = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-1.72, TMP_A.x, blend), -3.08, align);
    const rz = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.38, TMP_A.z, blend), 0.04, align);
    const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
    const unlocked = t > 4.85;
    const grabW = smoothstep(4.80, 5.34, t);
    const bikePos: [number, number, number] = [-2.42, 0.33, 0.08];
    const leftGrip = transformSteeredHandleGrip(bikePos, 0, 0, 0, 0, BIKE_STEER_RIG, BIKE_STEER_RIG.leftGrip);
    const rightBar = transformSteeredHandleGrip(bikePos, 0, 0, 0, 0, BIKE_STEER_RIG, [-0.08, 1.002, -0.288]);
    return {
      bikePos,
      bikeYaw: 0,
      bikePitch: 0,
      bikeRoll: 0,
      bikeSteer: 0,
      bikeVisible: true,
      clampClosed: !unlocked,
      bayStage: unlocked ? 'empty' : 'locked',
      plugProgress: 0,
      isCharging: false,
      riderPos: [rx, TMP_A.y, rz],
      riderYaw: u > 0.70 ? lerpAngle(tanYaw, Math.PI - 0.72, (u - 0.70) / 0.30) : lerpAngle(-2.05, tanYaw, blend),
      riderClip: u > 0.985 ? 'idle_breathe' : 'stroll',
      riderVisible: true,
      wheelTravel: BIKE_ARRIVE_LEN,
      armIK:
        grabW > 0.02
          ? {
              leftTargetStation: leftGrip,
              rightTargetStation: rightBar,
              leftWeight: 0.96 * grabW,
              rightWeight: 0.96 * grabW,
              torsoLean: 0.42 * grabW,
              spineYaw: -0.20 * grabW,
            }
          : {},
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: false,
      useExactRiderY: false,
    };
  }
  // Phase 3 (5.4 -> 8.6s): Walking beside the bike holding BOTH handlebars, back smoothly out of bay & down the ramp!
  if (t < 8.6) {
    const u = cruiseEase(5.4, 8.6, t, 0.14);
    const bikeZ = THREE.MathUtils.lerp(0.08, 2.66, u);
    const fY = getApproachFloorY(bikeZ - BIKE_STEER_RIG.halfWheelbase);
    const rY = getApproachFloorY(bikeZ + BIKE_STEER_RIG.halfWheelbase);
    const bikeY = (fY + rY) * 0.5 + 0.02;
    const bikePitch = Math.atan2(fY - rY, BIKE_STEER_RIG.wheelbase);
    const bikePos: [number, number, number] = [-2.42, bikeY, bikeZ];
    const bikeSteer = THREE.MathUtils.lerp(0, -0.22, smoothstep(0.76, 1.0, u));
    const bikeRoll = bikeSteer * 0.14;

    const clearWall = smoothstep(0.18, 0.38, u);
    const pitchBack = Math.max(0, Math.sin(bikePitch)) * 1.12;
    const latOffset = THREE.MathUtils.lerp(0.66, 0.36, clearWall);
    const longOffset = THREE.MathUtils.lerp(0.04, -0.06 - pitchBack, clearWall);
    const riderX = -2.42 - latOffset;
    const riderZ = bikeZ - longOffset;
    const leftGrip = transformSteeredHandleGrip(bikePos, 0, bikePitch, bikeRoll, bikeSteer, BIKE_STEER_RIG, BIKE_STEER_RIG.leftGrip);
    const rightLocal: [number, number, number] = [
      THREE.MathUtils.lerp(-0.08, BIKE_STEER_RIG.rightGrip[0], clearWall),
      BIKE_STEER_RIG.rightGrip[1],
      BIKE_STEER_RIG.rightGrip[2],
    ];
    const rightGrip = transformSteeredHandleGrip(bikePos, 0, bikePitch, bikeRoll, bikeSteer, BIKE_STEER_RIG, rightLocal);
    return {
      bikePos,
      bikeYaw: 0,
      bikePitch,
      bikeRoll,
      bikeSteer,
      bikeVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [riderX, getStationSurfaceY(riderX, riderZ), riderZ],
      riderYaw: Math.PI - 0.72 * (1.0 - clearWall),
      riderClip: 'stroll',
      riderVisible: true,
      wheelTravel: BIKE_ARRIVE_LEN - u * 2.58,
      armIK: {
        leftTargetStation: leftGrip,
        rightTargetStation: rightGrip,
        leftWeight: 0.96,
        rightWeight: 0.96,
        torsoLean: THREE.MathUtils.lerp(0.42, 0.24, clearWall),
        spineYaw: THREE.MathUtils.lerp(-0.20, -0.52, clearWall),
        headTurn: bikeSteer * 0.40,
      },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: false,
      useExactRiderY: false,
    };
  }
  // Phase 3.5 (8.6 -> 11.2s): Seamless Reverse-Steer 90-deg J-Turn walking with BOTH hands on BOTH steered grips!
  if (t < 11.2) {
    const u = smoothstep(8.6, 11.2, t);
    const theta = u * (Math.PI * 0.5);
    const bikeX = -2.42 - (1 - Math.cos(theta)) * 0.62;
    const bikeZ = 2.66 + Math.sin(theta) * 0.96;
    const bikeYaw = theta;
    const bikePos: [number, number, number] = [bikeX, -0.09, bikeZ];
    const revBell = Math.sin(u * Math.PI);
    const bikeSteer = THREE.MathUtils.lerp(-0.22, 0.12, smoothstep(0.65, 1.0, u)) - revBell * 0.34;
    const bikeRoll = bikeSteer * 0.15;
    const fwdX = -Math.sin(bikeYaw);
    const fwdZ = -Math.cos(bikeYaw);
    const leftX = -Math.cos(bikeYaw);
    const leftZ = Math.sin(bikeYaw);
    const steerBack = Math.max(0, bikeSteer) * 0.16;
    const longOffset = -0.06 - steerBack;
    const riderX = bikeX + leftX * 0.34 + fwdX * longOffset;
    const riderZ = bikeZ + leftZ * 0.34 + fwdZ * longOffset;
    const leftGrip = transformSteeredHandleGrip(bikePos, bikeYaw, 0, bikeRoll, bikeSteer, BIKE_STEER_RIG, BIKE_STEER_RIG.leftGrip);
    const rightGrip = transformSteeredHandleGrip(bikePos, bikeYaw, 0, bikeRoll, bikeSteer, BIKE_STEER_RIG, BIKE_STEER_RIG.rightGrip);
    return {
      bikePos,
      bikeYaw,
      bikePitch: 0,
      bikeRoll,
      bikeSteer,
      bikeVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [riderX, -0.11, riderZ],
      riderYaw: Math.PI + bikeYaw,
      riderClip: 'stroll',
      riderVisible: true,
      wheelTravel: BIKE_ARRIVE_LEN - 2.58 - Math.sin(u * Math.PI * 0.5) * 1.18,
      armIK: {
        leftTargetStation: leftGrip,
        rightTargetStation: rightGrip,
        leftWeight: 0.96,
        rightWeight: 0.96,
        torsoLean: 0.24,
        spineYaw: -0.50,
        headTurn: -bikeSteer * 0.45,
      },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: false,
      useExactRiderY: false,
    };
  }
  // Phase 4 (11.2 -> 18.0s): Smooth two-hand walk West along the green cycle lane!
  if (t < 18.0) {
    const u = cruiseEase(11.2, 18.0, t);
    const bikeX = THREE.MathUtils.lerp(-3.04, -10.8, u);
    const bikePos: [number, number, number] = [bikeX, -0.09, 3.62];
    const bikeYaw = Math.PI * 0.5;
    const bikeSteer = 0.12 * (1.0 - smoothstep(0.0, 0.22, u));
    const bikeRoll = bikeSteer * 0.15;
    const steerBack = Math.max(0, bikeSteer) * 0.16;
    const leftGrip = transformSteeredHandleGrip(bikePos, bikeYaw, 0, bikeRoll, bikeSteer, BIKE_STEER_RIG, BIKE_STEER_RIG.leftGrip);
    const rightGrip = transformSteeredHandleGrip(bikePos, bikeYaw, 0, bikeRoll, bikeSteer, BIKE_STEER_RIG, BIKE_STEER_RIG.rightGrip);
    return {
      bikePos,
      bikeYaw,
      bikePitch: 0,
      bikeRoll,
      bikeSteer,
      bikeVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [bikeX + 0.06 + steerBack, -0.11, 3.62 + 0.34],
      riderYaw: Math.PI + bikeYaw,
      riderClip: 'stroll',
      riderVisible: true,
      wheelTravel: BIKE_ARRIVE_LEN - 3.76 + u * 7.76,
      armIK: {
        leftTargetStation: leftGrip,
        rightTargetStation: rightGrip,
        leftWeight: 0.96,
        rightWeight: 0.96,
        torsoLean: 0.24,
        spineYaw: -0.50,
      },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: false,
      useExactRiderY: false,
    };
  }

  return {
    bikePos: [-10.8, -0.09, 3.62],
    bikeYaw: Math.PI * 0.5,
    bikePitch: 0,
    bikeRoll: 0,
    bikeSteer: 0,
    bikeVisible: false,
    clampClosed: false,
    bayStage: 'empty',
    plugProgress: 0,
    isCharging: false,
    riderPos: [-10.8, -0.11, 4.10],
    riderYaw: -Math.PI * 0.5,
    riderClip: 'idle_breathe',
    riderVisible: false,
    wheelTravel: 0,
    armIK: {},
    rightProp: 'none',
    leftProp: 'none',
    payingAtKiosk: false,
    paymentApproved: false,
    ignoreBikeHitbox: true,
  };
}

// ============================================================================
// 2. E-SCOOTER & SCOOTER USER CHOREOGRAPHY (ScooterBay at [+2.38, 0.30, 0.08])
//    Unified C2 continuous arrival spline from East Alley + sweeping 90-deg T-bar-steered right turn
//    right in front of the plaza -> smooth dual-lane ramp climb -> stem lock -> Card pay -> plug-in!
// ============================================================================
const SCOOTER_ARRIVE_SPLINE = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(9.80, 0, 3.92),
    new THREE.Vector3(6.80, 0, 3.92),
    new THREE.Vector3(4.45, 0, 3.90),
    new THREE.Vector3(3.26, 0, 3.66),
    new THREE.Vector3(2.56, 0, 3.08),
    new THREE.Vector3(2.38, 0, 2.46),
    new THREE.Vector3(2.38, 0, 1.28),
    new THREE.Vector3(2.38, 0, 0.08),
  ],
  false,
  'centripetal',
  0.5
);
const SCOOTER_ARRIVE_LEN = SCOOTER_ARRIVE_SPLINE.getLength();

function sampleScooterArrivePose(u: number) {
  SCOOTER_ARRIVE_SPLINE.getPointAt(u, TMP_S1);
  SCOOTER_ARRIVE_SPLINE.getTangentAt(u, TMP_T1);
  const rampStraighten = smoothstep(0.70, 0.84, u);
  const rawScYaw = Math.atan2(-TMP_T1.x, -TMP_T1.z);
  const scYaw = lerpAngle(rawScYaw, 0, rampStraighten);

  const sinY = Math.sin(scYaw);
  const cosY = Math.cos(scYaw);
  const fY = getStationSurfaceY(
    TMP_S1.x - SCOOTER_STEER_RIG.halfWheelbase * sinY,
    TMP_S1.z - SCOOTER_STEER_RIG.halfWheelbase * cosY
  );
  const rY = getStationSurfaceY(
    TMP_S1.x + SCOOTER_STEER_RIG.halfWheelbase * sinY,
    TMP_S1.z + SCOOTER_STEER_RIG.halfWheelbase * cosY
  );
  const scY = (fY + rY) * 0.5 + 0.02;
  const scPitch = Math.atan2(fY - rY, SCOOTER_STEER_RIG.wheelbase);
  const scPos: [number, number, number] = [TMP_S1.x, scY, TMP_S1.z];

  const dockStraighten = 1.0 - smoothstep(0.78, 0.90, u);
  const rawScSteer = sampleSplineSteerAngle(SCOOTER_ARRIVE_SPLINE, u, SCOOTER_STEER_RIG.wheelbase, 1.65, 0.62);
  const scSteer = Math.abs(rawScSteer) < 0.03 ? 0 : rawScSteer * dockStraighten;
  const scRoll = scSteer * 0.20;

  // Rider walks cleanly beside the scooter (lat=0.36m, outside deck/wheels!) using the straightened scYaw,
  // pitch-compensated on the 20-deg ramp so grips stay strictly in front of the chest, and stepping smoothly
  // outside scooter_wall_R (x = +2.96, z = 0.24) on bay entry while leaning in so BOTH hands stay on the T-bar!
  const baySideOut = smoothstep(0.80, 0.92, u);
  const bayEnter = smoothstep(0.84, 1.0, u);
  const steerBack = Math.max(0, -scSteer) * 0.16 * (1.0 - bayEnter);
  const pitchBack = Math.max(0, Math.sin(scPitch)) * 1.12;
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;
  const latOffset = THREE.MathUtils.lerp(0.36, 0.58, baySideOut);
  const longOffset = THREE.MathUtils.lerp(-0.06 - steerBack - pitchBack, -0.16, bayEnter);
  const riderX = scPos[0] + rightX * latOffset + fwdX * longOffset;
  const riderZ = scPos[2] + rightZ * latOffset + fwdZ * longOffset;
  const riderY = getStationSurfaceY(riderX, riderZ);

  return { scPos, scYaw, scPitch, scRoll, scSteer, riderX, riderY, riderZ, bayEnter };
}

const SCOOTER_TO_PAY_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(3.02, 0.31, 0.48),
  new THREE.Vector3(3.04, 0.31, 1.34),
  new THREE.Vector3(2.38, 0.31, 1.48),
  new THREE.Vector3(1.40, 0.31, 1.46),
  new THREE.Vector3(0.32, 0.31, 1.36),
  new THREE.Vector3(0.06, 0.31, 0.56),
]);

const SCOOTER_PAY_TO_PORT_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.06, 0.31, 0.56),
  new THREE.Vector3(0.36, 0.31, 1.38),
  new THREE.Vector3(1.66, 0.31, 1.38),
  new THREE.Vector3(1.86, 0.31, 0.56),
]);

// Smoothly walks from inner charging port around the rear of her e-scooter to the empty right-side spot [2.88, 0.94]
// (1.33m away from the phone lounge chairs, 0.46m clear of the open Power Bank door, never interrupting anyone!)
const SCOOTER_PORT_TO_WAIT_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(1.86, 0.31, 0.52),
  new THREE.Vector3(1.94, 0.31, 1.10),
  new THREE.Vector3(2.44, 0.31, 1.18),
  new THREE.Vector3(2.88, 0.31, 0.94),
]);

const SCOOTER_LEAVE_AROUND_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(1.76, 0.31, 0.30),
  new THREE.Vector3(1.78, 0.31, 1.44),
  new THREE.Vector3(2.40, 0.31, 1.48),
  new THREE.Vector3(3.00, 0.31, 1.24),
  new THREE.Vector3(2.96, 0.31, 0.24),
]);

export interface ScooterSequenceFrame {
  scooterPos: [number, number, number];
  scooterYaw: number;
  scooterPitch: number;
  scooterRoll: number;
  scooterSteer: number;
  scooterVisible: boolean;
  clampClosed: boolean;
  bayStage: 'empty' | 'detected' | 'locked' | 'charging';
  plugProgress: number;
  isCharging: boolean;
  riderPos: [number, number, number];
  riderYaw: number;
  riderClip: RocketboxClipName;
  riderVisible: boolean;
  wheelTravel: number;
  armIK: ArmIKCommand;
  rightProp: RightHandProp;
  leftProp: LeftHandProp;
  payingAtKiosk: boolean;
  paymentApproved: boolean;
  cardInsertDepth: number;
  ignoreScooterHitbox: boolean;
  useExactRiderY?: boolean;
}

export function sampleScooterSequence(
  elapsed: number,
  mode: VehicleAnimMode,
  animate: boolean,
  powerOutage: boolean,
  kioskWaitSec = 0
): ScooterSequenceFrame {
  if (!animate) {
    return {
      scooterPos: [2.38, 0.33, 0.08],
      scooterYaw: 0,
      scooterPitch: 0,
      scooterRoll: 0,
      scooterSteer: 0,
      scooterVisible: true,
      clampClosed: true,
      bayStage: 'charging',
      plugProgress: 1,
      isCharging: !powerOutage,
      riderPos: [2.88, 0.31, 0.94],
      riderYaw: -2.42,
      riderClip: 'idle_breathe',
      riderVisible: false,
      wheelTravel: 0,
      armIK: {},
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: false,
    };
  }

  const t = Math.max(0, elapsed);

  if (mode === 'arrive') {
    // PHASES 1 & 2 UNIFIED (0.0 -> 9.8s): Rider WALKS beside the e-scooter guiding it with BOTH hands locked on BOTH
    // real steered T-bar grips (stepping cleanly outside scooter_wall_R on bay entry — ZERO wall/locker phasing!)
    if (t < 9.8) {
      const u = cruiseEase(0.0, 9.8, t, 0.12);
      const { scPos, scYaw, scPitch, scRoll, scSteer, riderX, riderY, riderZ, bayEnter } = sampleScooterArrivePose(u);
      const riderYaw = Math.PI + scYaw + 0.65 * bayEnter;
      // Left hand stays on leftGrip through approach, turn & ramp, sliding smoothly onto the center T-bar on final
      // bay entry so BOTH hands comfortably grip the T-bar over the low wall (0.56m / 0.49m reach)!
      const leftBarLocal: [number, number, number] = [
        THREE.MathUtils.lerp(SCOOTER_STEER_RIG.leftGrip[0], 0.02, bayEnter),
        SCOOTER_STEER_RIG.leftGrip[1],
        SCOOTER_STEER_RIG.leftGrip[2],
      ];
      const leftGrip = transformSteeredHandleGrip(
        scPos, scYaw, scPitch, scRoll, scSteer, SCOOTER_STEER_RIG, leftBarLocal
      );
      const rightGrip = transformSteeredHandleGrip(
        scPos, scYaw, scPitch, scRoll, scSteer, SCOOTER_STEER_RIG, SCOOTER_STEER_RIG.rightGrip
      );

      return {
        scooterPos: scPos,
        scooterYaw: scYaw,
        scooterPitch: scPitch,
        scooterRoll: scRoll,
        scooterSteer: scSteer,
        scooterVisible: true,
        clampClosed: false,
        bayStage: scPos[2] < 0.62 ? 'detected' : 'empty',
        plugProgress: 0,
        isCharging: false,
        riderPos: [riderX, riderY, riderZ],
        riderYaw,
        riderClip: u > 0.992 ? 'idle_breathe' : 'stroll',
        riderVisible: true,
        wheelTravel: u * SCOOTER_ARRIVE_LEN,
        armIK: {
          leftTargetStation: leftGrip,
          rightTargetStation: rightGrip,
          leftWeight: 0.96,
          rightWeight: 0.96,
          torsoLean: THREE.MathUtils.lerp(0.24, 0.42, bayEnter),
          spineYaw: THREE.MathUtils.lerp(0.68, 0.20, bayEnter),
          headTurn: scSteer * 0.45,
        },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: false,
        useExactRiderY: false,
      };
    }

    // PHASE 3 (9.8 -> 11.2s): Stem lock clamps shut! Rider releases T-bar cleanly outside scooter_wall_R (+3.02, 0.48)!
    if (t < 11.2) {
      const stepOut = smoothstep(10.05, 11.10, t);
      const release = 1.0 - smoothstep(9.82, 10.18, t);
      const locked = t >= 10.35;
      const scPos: [number, number, number] = [2.38, 0.33, 0.08];
      const leftBar = transformSteeredHandleGrip(scPos, 0, 0, 0, 0, SCOOTER_STEER_RIG, [0.02, 1.011, -0.218]);
      const rightGrip = transformSteeredHandleGrip(scPos, 0, 0, 0, 0, SCOOTER_STEER_RIG, SCOOTER_STEER_RIG.rightGrip);
      return {
        scooterPos: scPos,
        scooterYaw: 0,
        scooterPitch: 0,
        scooterRoll: 0,
        scooterSteer: 0,
        scooterVisible: true,
        clampClosed: locked,
        bayStage: locked ? 'locked' : 'detected',
        plugProgress: 0,
        isCharging: false,
        riderPos: [
          THREE.MathUtils.lerp(2.96, 3.02, stepOut),
          0.31,
          THREE.MathUtils.lerp(0.24, 0.48, stepOut),
        ],
        riderYaw: lerpAngle(Math.PI + 0.65, -0.25, stepOut),
        riderClip: stepOut > 0.05 && stepOut < 0.94 ? 'stroll' : 'idle_breathe',
        riderVisible: true,
        wheelTravel: SCOOTER_ARRIVE_LEN,
        armIK:
          release > 0.02
            ? {
                leftTargetStation: leftBar,
                rightTargetStation: rightGrip,
                leftWeight: 0.96 * release,
                rightWeight: 0.96 * release,
                torsoLean: 0.42 * release,
                spineYaw: 0.20 * release,
              }
            : {},
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: false,
        useExactRiderY: false,
      };
    }

    // PHASE 4+ (staggered politely behind Bike/Laptop/Phone in 'all' mode so kiosk is NEVER crowded!)
    if (kioskWaitSec > 0 && t < 11.2 + kioskWaitSec) {
      return {
        scooterPos: [2.38, 0.33, 0.08],
        scooterYaw: 0,
        scooterPitch: 0,
        scooterRoll: 0,
        scooterSteer: 0,
        scooterVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [3.02, 0.31, 0.48],
        riderYaw: -0.25,
        riderClip: 'idle_breathe',
        riderVisible: true,
        wheelTravel: SCOOTER_ARRIVE_LEN,
        armIK: {},
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: false,
      };
    }

    const qt = t - kioskWaitSec;
    // PHASE 4 (11.2 -> 15.8s): Walk around behind scooter cleanly along open front promenade to Kiosk Card Slot!
    if (qt < 15.8) {
      const u = cruiseEase(11.2, 15.8, qt);
      SCOOTER_TO_PAY_CURVE.getPointAt(u, TMP_A);
      SCOOTER_TO_PAY_CURVE.getTangentAt(u, TMP_T);
      const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
      const yaw = u > 0.88 ? lerpAngle(tanYaw, Math.PI, (u - 0.88) / 0.12) : tanYaw;
      return {
        scooterPos: [2.38, 0.33, 0.08],
        scooterYaw: 0,
        scooterPitch: 0,
        scooterRoll: 0,
        scooterSteer: 0,
        scooterVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
        riderYaw: yaw,
        riderClip: u > 0.992 ? 'idle_breathe' : 'walk',
        riderVisible: true,
        wheelTravel: SCOOTER_ARRIVE_LEN,
        armIK: {},
        rightProp: u > 0.7 ? 'card' : 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: false,
      };
    }

    // PHASE 5 (15.8 -> 18.4s): PAY BY CREDIT CARD AT KIOSK CARD SLOT ([0.075, 1.18, 0.131])!
    if (qt < 18.4) {
      const insertU = smoothstep(16.0, 16.8, qt) * (1.0 - smoothstep(17.75, 18.3, qt));
      const approved = qt >= 16.95;
      return {
        scooterPos: [2.38, 0.33, 0.08],
        scooterYaw: 0,
        scooterPitch: 0,
        scooterRoll: 0,
        scooterSteer: 0,
        scooterVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [0.06, 0.31, 0.56],
        riderYaw: Math.PI,
        riderClip: 'idle_breathe',
        riderVisible: true,
        wheelTravel: SCOOTER_ARRIVE_LEN,
        armIK: { rightTargetStation: [0.075, 1.18, 0.131], rightWeight: Math.min(1, insertU * 1.4), torsoLean: insertU * 0.12 },
        rightProp: insertU > 0.55 ? 'none' : 'card',
        leftProp: 'none',
        payingAtKiosk: true,
        paymentApproved: approved,
        cardInsertDepth: insertU,
        ignoreScooterHitbox: false,
      };
    }

    // PHASE 6 (18.4 -> 21.4s): Walk to inner scooter charging port!
    if (qt < 21.4) {
      const u = cruiseEase(18.4, 21.4, qt);
      SCOOTER_PAY_TO_PORT_CURVE.getPointAt(u, TMP_A);
      SCOOTER_PAY_TO_PORT_CURVE.getTangentAt(u, TMP_T);
      const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
      const yaw = u > 0.85 ? lerpAngle(tanYaw, 1.72, (u - 0.85) / 0.15) : tanYaw;
      return {
        scooterPos: [2.38, 0.33, 0.08],
        scooterYaw: 0,
        scooterPitch: 0,
        scooterRoll: 0,
        scooterSteer: 0,
        scooterVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
        riderYaw: yaw,
        riderClip: u > 0.992 ? 'idle_breathe' : 'walk',
        riderVisible: true,
        wheelTravel: SCOOTER_ARRIVE_LEN,
        armIK: {},
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: false,
      };
    }

    // PHASE 7 (21.4 -> 24.2s): BEND DOWN (knee crouch + waist lean), GRAB SCOOTER CABLE & PHYSICALLY INSERT PLUG INTO NECK SOCKET!
    if (qt < 24.2) {
      const stepIn = smoothstep(21.4, 21.85, qt);
      const plugU = smoothstep(22.1, 23.7, qt);
      const plugged = plugU >= 0.98;
      const arcLift = Math.sin(plugU * Math.PI) * 0.08;
      const arcOutZ = Math.sin(plugU * Math.PI) * 0.06;
      const plugStation: [number, number, number] = [
        2.38 + THREE.MathUtils.lerp(-0.235, -0.044, plugU),
        0.30 + THREE.MathUtils.lerp(0.60, 0.49, plugU) + arcLift,
        0.08 + THREE.MathUtils.lerp(0.02, -0.34, plugU) + arcOutZ,
      ];
      const crouchW = smoothstep(21.45, 21.95, qt) * (1.0 - smoothstep(23.75, 24.2, qt));
      const reachW = smoothstep(21.55, 22.05, qt) * (1.0 - smoothstep(23.75, 24.2, qt));
      return {
        scooterPos: [2.38, 0.33, 0.08],
        scooterYaw: 0,
        scooterPitch: 0,
        scooterRoll: 0,
        scooterSteer: 0,
        scooterVisible: true,
        clampClosed: true,
        bayStage: plugged ? 'charging' : 'locked',
        plugProgress: plugU,
        isCharging: plugged && !powerOutage,
        riderPos: [
          THREE.MathUtils.lerp(1.86, 1.86, stepIn),
          0.31,
          THREE.MathUtils.lerp(0.56, 0.52, stepIn),
        ],
        riderYaw: 2.35,
        riderClip: stepIn < 0.92 ? 'stroll' : 'idle_breathe',
        riderVisible: true,
        wheelTravel: SCOOTER_ARRIVE_LEN,
        armIK: {
          rightTargetStation: plugStation,
          rightWeight: reachW * 0.99,
          torsoLean: crouchW * 0.52,
          crouch: crouchW * 0.36,
        },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: false,
      };
    }

    // PHASE 8 (qt >= 24.2s): Walk around rear of e-scooter to the EMPTY right-side waiting spot [2.88, 0.31, 0.94]
    // completely away from the phone lounge chairs (1.33m clear!) and clear of the Power Bank locker!
    if (qt < 26.4) {
      const u = cruiseEase(24.2, 26.4, qt);
      SCOOTER_PORT_TO_WAIT_CURVE.getPointAt(u, TMP_A);
      SCOOTER_PORT_TO_WAIT_CURVE.getTangentAt(u, TMP_T);
      const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
      const yaw =
        u < 0.15
          ? lerpAngle(2.35, tanYaw, u / 0.15)
          : u > 0.80
            ? lerpAngle(tanYaw, -2.42, (u - 0.80) / 0.20)
            : tanYaw;
      return {
        scooterPos: [2.38, 0.33, 0.08],
        scooterYaw: 0,
        scooterPitch: 0,
        scooterRoll: 0,
        scooterSteer: 0,
        scooterVisible: true,
        clampClosed: true,
        bayStage: 'charging',
        plugProgress: 1,
        isCharging: !powerOutage,
        riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
        riderYaw: yaw,
        riderClip: u > 0.96 ? 'idle_breathe' : 'stroll',
        riderVisible: true,
        wheelTravel: SCOOTER_ARRIVE_LEN,
        armIK: u > 0.78 ? { rightTargetLocal: [-0.14, 1.18, 0.35], rightWeight: 0.96 * ((u - 0.78) / 0.22) } : {},
        rightProp: u > 0.75 ? 'phone' : 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: false,
      };
    }

    return {
      scooterPos: [2.38, 0.33, 0.08],
      scooterYaw: 0,
      scooterPitch: 0,
      scooterRoll: 0,
      scooterSteer: 0,
      scooterVisible: true,
      clampClosed: true,
      bayStage: 'charging',
      plugProgress: 1,
      isCharging: !powerOutage,
      riderPos: [2.88, 0.31, 0.94],
      riderYaw: -2.42,
      riderClip: 'idle_breathe',
      riderVisible: true,
      wheelTravel: SCOOTER_ARRIVE_LEN,
      armIK: { rightTargetLocal: [-0.14, 1.18, 0.35], rightWeight: 0.96 },
      rightProp: 'phone',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: false,
    };
  }

  // ==================== SCOOTER LEAVE ANIMATION (Walk from empty wait spot -> Unplug -> Grab -> Reverse-Steer J-Turn!) ====================
  if (t < 2.0) {
    const walkBackU = cruiseEase(0.0, 0.95, t);
    const revU = 1.0 - walkBackU;
    SCOOTER_PORT_TO_WAIT_CURVE.getPointAt(revU, TMP_A);
    SCOOTER_PORT_TO_WAIT_CURVE.getTangentAt(revU, TMP_T);
    TMP_T.negate();
    const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
    const yaw =
      walkBackU < 0.18
        ? lerpAngle(-2.42, tanYaw, walkBackU / 0.18)
        : walkBackU > 0.78
          ? lerpAngle(tanYaw, 2.35, (walkBackU - 0.78) / 0.22)
          : tanYaw;
    const unplugU = 1.0 - smoothstep(1.05, 1.85, t);
    const arcLift = Math.sin(unplugU * Math.PI) * 0.08;
    const plugStation: [number, number, number] = [
      2.38 + THREE.MathUtils.lerp(-0.235, -0.044, unplugU),
      0.30 + THREE.MathUtils.lerp(0.60, 0.49, unplugU) + arcLift,
      0.08 + THREE.MathUtils.lerp(0.02, -0.34, unplugU),
    ];
    const crouchW = smoothstep(0.90, 1.15, t) * (1.0 - smoothstep(1.82, 2.0, t));
    const reachW = smoothstep(0.92, 1.15, t) * (1.0 - smoothstep(1.82, 2.0, t));
    return {
      scooterPos: [2.38, 0.33, 0.08],
      scooterYaw: 0,
      scooterPitch: 0,
      scooterRoll: 0,
      scooterSteer: 0,
      scooterVisible: true,
      clampClosed: true,
      bayStage: unplugU > 0.5 ? 'charging' : 'locked',
      plugProgress: unplugU,
      isCharging: false,
      riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
      riderYaw: yaw,
      riderClip: walkBackU < 0.96 ? 'stroll' : 'idle_breathe',
      riderVisible: true,
      wheelTravel: SCOOTER_ARRIVE_LEN,
      armIK:
        reachW > 0.02
          ? { rightTargetStation: plugStation, rightWeight: reachW * 0.99, torsoLean: crouchW * 0.52, crouch: crouchW * 0.36 }
          : {},
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: false,
    };
  }
  // Phase 2 (2.0 -> 5.4s): Walk cleanly outside scooter_wall_R to [2.96, 0.31, 0.24], unlock clamp, and grab BOTH T-bar grips!
  if (t < 5.4) {
    const u = cruiseEase(2.0, 4.7, t);
    SCOOTER_LEAVE_AROUND_CURVE.getPointAt(u, TMP_A);
    SCOOTER_LEAVE_AROUND_CURVE.getTangentAt(u, TMP_T);
    const blend = smoothstep(0.0, 0.16, u);
    const align = smoothstep(0.76, 1.0, u);
    const rx = THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.86, TMP_A.x, blend), 2.96, align);
    const rz = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.52, TMP_A.z, blend), 0.24, align);
    const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
    const unlocked = t > 4.85;
    const grabW = smoothstep(4.80, 5.34, t);
    const scPos: [number, number, number] = [2.38, 0.33, 0.08];
    const leftBar = transformSteeredHandleGrip(scPos, 0, 0, 0, 0, SCOOTER_STEER_RIG, [0.02, 1.011, -0.218]);
    const rightGrip = transformSteeredHandleGrip(scPos, 0, 0, 0, 0, SCOOTER_STEER_RIG, SCOOTER_STEER_RIG.rightGrip);
    return {
      scooterPos: scPos,
      scooterYaw: 0,
      scooterPitch: 0,
      scooterRoll: 0,
      scooterSteer: 0,
      scooterVisible: true,
      clampClosed: !unlocked,
      bayStage: unlocked ? 'empty' : 'locked',
      plugProgress: 0,
      isCharging: false,
      riderPos: [rx, TMP_A.y, rz],
      riderYaw: u > 0.70 ? lerpAngle(tanYaw, Math.PI + 0.65, (u - 0.70) / 0.30) : lerpAngle(2.35, tanYaw, blend),
      riderClip: u > 0.985 ? 'idle_breathe' : 'stroll',
      riderVisible: true,
      wheelTravel: SCOOTER_ARRIVE_LEN,
      armIK:
        grabW > 0.02
          ? {
              leftTargetStation: leftBar,
              rightTargetStation: rightGrip,
              leftWeight: 0.96 * grabW,
              rightWeight: 0.96 * grabW,
              torsoLean: 0.42 * grabW,
              spineYaw: 0.20 * grabW,
            }
          : {},
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: false,
      useExactRiderY: false,
    };
  }
  // Phase 3 (5.4 -> 8.6s): Walking beside the scooter holding BOTH T-bar grips, back smoothly out of bay & down the ramp!
  if (t < 8.6) {
    const u = cruiseEase(5.4, 8.6, t, 0.14);
    const scZ = THREE.MathUtils.lerp(0.08, 2.66, u);
    const fY = getApproachFloorY(scZ - SCOOTER_STEER_RIG.halfWheelbase);
    const rY = getApproachFloorY(scZ + SCOOTER_STEER_RIG.halfWheelbase);
    const scY = (fY + rY) * 0.5 + 0.02;
    const scPitch = Math.atan2(fY - rY, SCOOTER_STEER_RIG.wheelbase);
    const scPos: [number, number, number] = [2.38, scY, scZ];
    const scSteer = THREE.MathUtils.lerp(0, 0.22, smoothstep(0.76, 1.0, u));
    const scRoll = scSteer * 0.14;

    const clearWall = smoothstep(0.18, 0.38, u);
    const pitchBack = Math.max(0, Math.sin(scPitch)) * 1.12;
    const latOffset = THREE.MathUtils.lerp(0.58, 0.36, clearWall);
    const longOffset = THREE.MathUtils.lerp(-0.16, -0.06 - pitchBack, clearWall);
    const riderX = 2.38 + latOffset;
    const riderZ = scZ - longOffset;
    const leftLocal: [number, number, number] = [
      THREE.MathUtils.lerp(0.02, SCOOTER_STEER_RIG.leftGrip[0], clearWall),
      SCOOTER_STEER_RIG.leftGrip[1],
      SCOOTER_STEER_RIG.leftGrip[2],
    ];
    const leftGrip = transformSteeredHandleGrip(scPos, 0, scPitch, scRoll, scSteer, SCOOTER_STEER_RIG, leftLocal);
    const rightGrip = transformSteeredHandleGrip(scPos, 0, scPitch, scRoll, scSteer, SCOOTER_STEER_RIG, SCOOTER_STEER_RIG.rightGrip);
    return {
      scooterPos: scPos,
      scooterYaw: 0,
      scooterPitch: scPitch,
      scooterRoll: scRoll,
      scooterSteer: scSteer,
      scooterVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [riderX, getStationSurfaceY(riderX, riderZ), riderZ],
      riderYaw: Math.PI + 0.65 * (1.0 - clearWall),
      riderClip: 'stroll',
      riderVisible: true,
      wheelTravel: SCOOTER_ARRIVE_LEN - u * 2.58,
      armIK: {
        leftTargetStation: leftGrip,
        rightTargetStation: rightGrip,
        leftWeight: 0.96,
        rightWeight: 0.96,
        torsoLean: THREE.MathUtils.lerp(0.42, 0.24, clearWall),
        spineYaw: THREE.MathUtils.lerp(0.20, 0.68, clearWall),
        headTurn: scSteer * 0.40,
      },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: false,
      useExactRiderY: false,
    };
  }
  // Phase 3.5 (8.6 -> 11.2s): Seamless Reverse-Steer 90-deg J-Turn walking with BOTH hands on BOTH steered T-bar grips!
  if (t < 11.2) {
    const u = smoothstep(8.6, 11.2, t);
    const theta = u * (Math.PI * 0.5);
    const scX = 2.38 + (1 - Math.cos(theta)) * 0.62;
    const scZ = 2.66 + Math.sin(theta) * 0.94;
    const scYaw = -theta;
    const scPos: [number, number, number] = [scX, -0.09, scZ];
    const revBell = Math.sin(u * Math.PI);
    const scSteer = THREE.MathUtils.lerp(0.22, -0.12, smoothstep(0.65, 1.0, u)) + revBell * 0.34;
    const scRoll = scSteer * 0.15;
    const fwdX = -Math.sin(scYaw);
    const fwdZ = -Math.cos(scYaw);
    const rightX = Math.cos(scYaw);
    const rightZ = -Math.sin(scYaw);
    const steerBack = Math.max(0, -scSteer) * 0.16;
    const longOffset = -0.06 - steerBack;
    const riderX = scX + rightX * 0.36 + fwdX * longOffset;
    const riderZ = scZ + rightZ * 0.36 + fwdZ * longOffset;
    const leftGrip = transformSteeredHandleGrip(scPos, scYaw, 0, scRoll, scSteer, SCOOTER_STEER_RIG, SCOOTER_STEER_RIG.leftGrip);
    const rightGrip = transformSteeredHandleGrip(scPos, scYaw, 0, scRoll, scSteer, SCOOTER_STEER_RIG, SCOOTER_STEER_RIG.rightGrip);
    return {
      scooterPos: scPos,
      scooterYaw: scYaw,
      scooterPitch: 0,
      scooterRoll: scRoll,
      scooterSteer: scSteer,
      scooterVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [riderX, -0.11, riderZ],
      riderYaw: Math.PI + scYaw,
      riderClip: 'stroll',
      riderVisible: true,
      wheelTravel: SCOOTER_ARRIVE_LEN - 2.58 - Math.sin(u * Math.PI * 0.5) * 1.15,
      armIK: {
        leftTargetStation: leftGrip,
        rightTargetStation: rightGrip,
        leftWeight: 0.96,
        rightWeight: 0.96,
        torsoLean: 0.24,
        spineYaw: 0.68,
        headTurn: -scSteer * 0.45,
      },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: false,
      useExactRiderY: false,
    };
  }
  // Phase 4 (11.2 -> 18.0s): Smooth two-hand walk East along the green cycle lane!
  if (t < 18.0) {
    const u = cruiseEase(11.2, 18.0, t);
    const scX = THREE.MathUtils.lerp(3.00, 10.8, u);
    const scPos: [number, number, number] = [scX, -0.09, 3.60];
    const scYaw = -Math.PI * 0.5;
    const scSteer = -0.12 * (1.0 - smoothstep(0.0, 0.22, u));
    const scRoll = scSteer * 0.15;
    const steerBack = Math.max(0, -scSteer) * 0.16;
    const leftGrip = transformSteeredHandleGrip(scPos, scYaw, 0, scRoll, scSteer, SCOOTER_STEER_RIG, SCOOTER_STEER_RIG.leftGrip);
    const rightGrip = transformSteeredHandleGrip(scPos, scYaw, 0, scRoll, scSteer, SCOOTER_STEER_RIG, SCOOTER_STEER_RIG.rightGrip);
    return {
      scooterPos: scPos,
      scooterYaw: scYaw,
      scooterPitch: 0,
      scooterRoll: scRoll,
      scooterSteer: scSteer,
      scooterVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [scX - 0.06 - steerBack, -0.11, 3.60 + 0.36],
      riderYaw: Math.PI + scYaw,
      riderClip: 'stroll',
      riderVisible: true,
      wheelTravel: SCOOTER_ARRIVE_LEN - 3.73 + u * 7.80,
      armIK: {
        leftTargetStation: leftGrip,
        rightTargetStation: rightGrip,
        leftWeight: 0.96,
        rightWeight: 0.96,
        torsoLean: 0.24,
        spineYaw: 0.68,
      },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: false,
      useExactRiderY: false,
    };
  }
  return {
    scooterPos: [10.8, -0.09, 3.60],
    scooterYaw: -Math.PI * 0.5,
    scooterPitch: 0,
    scooterRoll: 0,
    scooterSteer: 0,
    scooterVisible: false,
    clampClosed: false,
    bayStage: 'empty',
    plugProgress: 0,
    isCharging: false,
    riderPos: [10.8, -0.11, 4.08],
    riderYaw: Math.PI * 0.5,
    riderClip: 'idle_breathe',
    riderVisible: false,
    wheelTravel: 0,
    armIK: {},
    rightProp: 'none',
    leftProp: 'none',
    payingAtKiosk: false,
    paymentApproved: false,
    cardInsertDepth: 0,
    ignoreScooterHitbox: true,
  };
}

// ============================================================================
// 3. LAPTOP USER CHOREOGRAPHY (Oak Stool & Desk at [-1.12, 0.31, 0.78], desk top [-0.96, 1.01, 0.39])
//    Staggered +2.0s after Bike User -> Climbs Center 3-Step Travertine Stairs squarely at x = -0.48 ->
//    Places laptop -> Pays CASH (DZD) -> Plugs 220V + DC -> Sits cleanly clear of front promenade!
// ============================================================================
const LAPTOP_ENTRY_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-10.6, -0.11, 3.60),
  new THREE.Vector3(-6.8, -0.11, 3.60),
  new THREE.Vector3(-2.6, -0.11, 3.52),
  new THREE.Vector3(-0.56, -0.11, 3.10),
  new THREE.Vector3(-0.48, 0.10, 2.34),
  new THREE.Vector3(-0.48, 0.31, 1.62),
  new THREE.Vector3(-0.56, 0.31, 0.58),
]);

export interface LaptopSequenceFrame {
  userPos: [number, number, number];
  userYaw: number;
  userClip: RocketboxClipName;
  userVisible: boolean;
  laptopOnDesk: boolean;
  wallPlugProgress: number;
  laptopPlugProgress: number;
  isCharging: boolean;
  armIK: ArmIKCommand;
  rightProp: RightHandProp;
  leftProp: LeftHandProp;
  payingAtKiosk: boolean;
  paymentApproved: boolean;
  cardInsertDepth: number;
  cashInsertDepth: number;
  ignoreStoolHitbox: boolean;
}

export function sampleLaptopSequence(
  elapsed: number,
  mode: VehicleAnimMode,
  powerOutage: boolean,
  kioskWaitSec = 0
): LaptopSequenceFrame {
  // Stagger Laptop arrive by 2.0s so he NEVER spawns on top of Bike User in the West Alley!
  const t = mode === 'arrive' ? Math.max(0, elapsed - 2.0) : Math.max(0, elapsed);

  if (mode === 'arrive') {
    if (elapsed < 2.0) {
      return {
        userPos: [-10.6, -0.11, 3.60],
        userYaw: Math.PI * 0.5,
        userClip: 'idle_breathe',
        userVisible: false,
        laptopOnDesk: false,
        wallPlugProgress: 0,
        laptopPlugProgress: 0,
        isCharging: false,
        armIK: {},
        rightProp: 'charger',
        leftProp: 'laptop',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        cashInsertDepth: 0,
        ignoreStoolHitbox: false,
      };
    }

    if (t < 10.8) {
      const u = cruiseEase(0.0, 10.8, t);
      LAPTOP_ENTRY_CURVE.getPointAt(u, TMP_A);
      LAPTOP_ENTRY_CURVE.getTangentAt(u, TMP_T);
      return {
        userPos: [TMP_A.x, getStationSurfaceY(TMP_A.x, TMP_A.z), TMP_A.z],
        userYaw: Math.atan2(TMP_T.x, TMP_T.z),
        userClip: u > 0.992 ? 'idle_breathe' : 'walk',
        userVisible: true,
        laptopOnDesk: false,
        wallPlugProgress: 0,
        laptopPlugProgress: 0,
        isCharging: false,
        armIK: { leftTargetLocal: [0.22, 0.94, 0.16], rightTargetLocal: [-0.20, 0.92, 0.14], leftWeight: 0.78, rightWeight: 0.72 },
        rightProp: 'charger',
        leftProp: 'laptop',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        cashInsertDepth: 0,
        ignoreStoolHitbox: false,
      };
    }

    if (t < 12.2) {
      const placed = t >= 11.6;
      const reachW = smoothstep(10.8, 11.3, t) * (1.0 - smoothstep(11.7, 12.2, t));
      return {
        userPos: [-0.56, 0.31, 0.58],
        userYaw: -2.02,
        userClip: 'idle_breathe',
        userVisible: true,
        laptopOnDesk: placed,
        wallPlugProgress: 0,
        laptopPlugProgress: 0,
        isCharging: false,
        armIK: { leftTargetStation: [-0.95, 1.02, 0.39], leftWeight: reachW * 0.94, torsoLean: reachW * 0.16 },
        rightProp: 'charger',
        leftProp: placed ? 'none' : 'laptop',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        cashInsertDepth: 0,
        ignoreStoolHitbox: false,
      };
    }

    // Wait politely beside oak desk while Phone user finishes at the central kiosk (zero crowding!)
    if (kioskWaitSec > 0 && t < 12.2 + kioskWaitSec) {
      return {
        userPos: [-0.56, 0.31, 0.58],
        userYaw: -2.65,
        userClip: 'idle_breathe',
        userVisible: true,
        laptopOnDesk: true,
        wallPlugProgress: 0,
        laptopPlugProgress: 0,
        isCharging: false,
        armIK: {},
        rightProp: 'charger',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        cashInsertDepth: 0,
        ignoreStoolHitbox: false,
      };
    }

    const qt = t - kioskWaitSec;
    // 12.2 -> 15.2s: Step to Kiosk Cash Acceptor & PAY BY CASH (DZD Banknote into [-0.269, 1.196, 0.131])!
    if (qt < 15.2) {
      const stepU = cruiseEase(12.2, 13.0, qt);
      const insertU = smoothstep(13.1, 13.8, qt) * (1.0 - smoothstep(14.6, 15.15, qt));
      const approved = qt >= 13.95;
      return {
        userPos: [THREE.MathUtils.lerp(-0.56, -0.24, stepU), 0.31, THREE.MathUtils.lerp(0.58, 0.52, stepU)],
        userYaw: lerpAngle(-2.02, Math.PI, stepU),
        userClip: stepU < 0.96 ? 'stroll' : 'idle_breathe',
        userVisible: true,
        laptopOnDesk: true,
        wallPlugProgress: 0,
        laptopPlugProgress: 0,
        isCharging: false,
        armIK: { rightTargetStation: [-0.269, 1.196, 0.131], rightWeight: Math.min(1, insertU * 1.45), torsoLean: insertU * 0.14 },
        rightProp: stepU < 0.8 ? 'cash' : insertU > 0.55 ? 'none' : 'cash',
        leftProp: 'none',
        payingAtKiosk: stepU > 0.7,
        paymentApproved: approved,
        cardInsertDepth: 0,
        cashInsertDepth: insertU,
        ignoreStoolHitbox: false,
      };
    }

    // 15.2 -> 18.0s: CROUCH & BEND FORWARD TO RECESSED TYPE-F SCHUKO 220V WALL SOCKET ([-0.22, 0.72, 0.14]), PUSH PLUG STRAIGHT IN!
    if (qt < 18.0) {
      const stepU = cruiseEase(15.2, 15.8, qt);
      const plugU = smoothstep(16.1, 17.5, qt);
      const plugZ = THREE.MathUtils.lerp(0.36, 0.14, plugU);
      const plugY = THREE.MathUtils.lerp(0.84, 0.72, plugU);
      const crouchW = smoothstep(15.6, 16.1, qt) * (1.0 - smoothstep(17.55, 18.0, qt));
      const reachW = smoothstep(15.75, 16.2, qt) * (1.0 - smoothstep(17.55, 18.0, qt));
      return {
        userPos: [THREE.MathUtils.lerp(-0.24, -0.22, stepU), 0.31, THREE.MathUtils.lerp(0.52, 0.56, stepU)],
        userYaw: Math.PI,
        userClip: stepU < 0.96 ? 'stroll' : 'idle_breathe',
        userVisible: true,
        laptopOnDesk: true,
        wallPlugProgress: plugU,
        laptopPlugProgress: 0,
        isCharging: false,
        armIK: {
          rightTargetStation: [-0.22, plugY, plugZ],
          rightWeight: reachW * 0.99,
          torsoLean: crouchW * 0.74,
          crouch: crouchW * 0.56,
        },
        rightProp: plugU < 0.08 ? 'charger' : 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        cashInsertDepth: 0,
        ignoreStoolHitbox: false,
      };
    }

    // 18.0 -> 20.4s: Step beside oak desk, LEAN IN & PHYSICALLY INSERT DC BARREL JACK INTO HIS LAPTOP!
    if (qt < 20.4) {
      const stepU = cruiseEase(18.0, 18.7, qt);
      const dcU = smoothstep(18.85, 20.05, qt);
      const done = dcU >= 0.98;
      const tipPos: [number, number, number] = [
        THREE.MathUtils.lerp(-0.70, -0.92, dcU),
        THREE.MathUtils.lerp(0.96, 1.01, dcU),
        THREE.MathUtils.lerp(0.42, 0.39, dcU),
      ];
      const crouchW = smoothstep(18.5, 18.9, qt) * (1.0 - smoothstep(20.05, 20.4, qt));
      const reachW = smoothstep(18.55, 18.95, qt) * (1.0 - smoothstep(20.05, 20.4, qt));
      return {
        userPos: [THREE.MathUtils.lerp(-0.22, -0.46, stepU), 0.31, THREE.MathUtils.lerp(0.56, 0.54, stepU)],
        userYaw: lerpAngle(Math.PI, -2.02, stepU),
        userClip: stepU < 0.96 ? 'stroll' : 'idle_breathe',
        userVisible: true,
        laptopOnDesk: true,
        wallPlugProgress: 1,
        laptopPlugProgress: dcU,
        isCharging: done && !powerOutage,
        armIK: {
          rightTargetStation: tipPos,
          rightWeight: reachW * 0.99,
          torsoLean: crouchW * 0.36,
          crouch: crouchW * 0.14,
        },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        cashInsertDepth: 0,
        ignoreStoolHitbox: false,
      };
    }

    if (qt < 21.8) {
      const sitU = cruiseEase(20.4, 21.8, qt);
      return {
        userPos: [THREE.MathUtils.lerp(-0.46, -1.12, sitU), 0.31, THREE.MathUtils.lerp(0.54, 0.78, sitU)],
        userYaw: lerpAngle(-2.02, 2.75, sitU),
        userClip: sitU > 0.86 ? 'sit_chair_idle' : 'stroll',
        userVisible: true,
        laptopOnDesk: true,
        wallPlugProgress: 1,
        laptopPlugProgress: 1,
        isCharging: !powerOutage,
        armIK: {},
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        cashInsertDepth: 0,
        ignoreStoolHitbox: true,
      };
    }

    return {
      userPos: [-1.12, 0.31, 0.78],
      userYaw: 2.75,
      userClip: 'sit_chair_idle',
      userVisible: true,
      laptopOnDesk: true,
      wallPlugProgress: 1,
      laptopPlugProgress: 1,
      isCharging: !powerOutage,
      armIK: {
        leftTargetStation: [-1.01, 1.03, 0.41],
        rightTargetStation: [-0.90, 1.03, 0.38],
        leftWeight: 0.95,
        rightWeight: 0.95,
      },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      cashInsertDepth: 0,
      ignoreStoolHitbox: true,
    };
  }

  // ==================== LAPTOP LEAVE ANIMATION ====================
  if (t < 2.2) {
    const dcOut = 1.0 - smoothstep(0.6, 1.8, t);
    const crouchW = smoothstep(0.2, 0.6, t) * (1.0 - smoothstep(1.85, 2.2, t));
    return {
      userPos: [THREE.MathUtils.lerp(-1.12, -0.58, smoothstep(0, 0.6, t)), 0.31, THREE.MathUtils.lerp(0.78, 0.48, smoothstep(0, 0.6, t))],
      userYaw: -2.02,
      userClip: t < 0.55 ? 'stroll' : 'idle_breathe',
      userVisible: true,
      laptopOnDesk: true,
      wallPlugProgress: 1,
      laptopPlugProgress: dcOut,
      isCharging: false,
      armIK: { rightTargetStation: [-0.92, 1.01, 0.39], rightWeight: 0.99, torsoLean: crouchW * 0.38, crouch: crouchW * 0.16 },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      cashInsertDepth: 0,
      ignoreStoolHitbox: t < 0.6,
    };
  }
  if (t < 4.6) {
    const stepU = cruiseEase(2.2, 2.9, t);
    const wallOut = 1.0 - smoothstep(3.1, 4.3, t);
    const crouchW = smoothstep(2.7, 3.1, t) * (1.0 - smoothstep(4.3, 4.6, t));
    return {
      userPos: [THREE.MathUtils.lerp(-0.58, -0.22, stepU), 0.31, THREE.MathUtils.lerp(0.48, 0.56, stepU)],
      userYaw: lerpAngle(-2.02, Math.PI, stepU),
      userClip: stepU < 0.96 ? 'stroll' : 'idle_breathe',
      userVisible: true,
      laptopOnDesk: true,
      wallPlugProgress: wallOut,
      laptopPlugProgress: 0,
      isCharging: false,
      armIK: {
        rightTargetStation: [-0.22, THREE.MathUtils.lerp(0.84, 0.72, wallOut), THREE.MathUtils.lerp(0.36, 0.14, wallOut)],
        rightWeight: 0.99,
        torsoLean: crouchW * 0.74,
        crouch: crouchW * 0.56,
      },
      rightProp: wallOut < 0.15 ? 'charger' : 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      cashInsertDepth: 0,
      ignoreStoolHitbox: false,
    };
  }
  if (t < 6.0) {
    const stepU = cruiseEase(4.6, 5.4, t);
    const picked = t > 5.65;
    return {
      userPos: [THREE.MathUtils.lerp(-0.22, -0.56, stepU), 0.31, THREE.MathUtils.lerp(0.56, 0.58, stepU)],
      userYaw: -2.02,
      userClip: stepU < 0.96 ? 'stroll' : 'idle_breathe',
      userVisible: true,
      laptopOnDesk: !picked,
      wallPlugProgress: 0,
      laptopPlugProgress: 0,
      isCharging: false,
      armIK: { leftTargetStation: [-0.95, 1.02, 0.39], leftWeight: picked ? 0.3 : 0.94, torsoLean: picked ? 0.04 : 0.24 },
      rightProp: 'charger',
      leftProp: picked ? 'laptop' : 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      cashInsertDepth: 0,
      ignoreStoolHitbox: false,
    };
  }
  if (t < 16.8) {
    const u = cruiseEase(6.0, 16.8, t);
    const revU = 1.0 - u;
    LAPTOP_ENTRY_CURVE.getPointAt(revU, TMP_A);
    LAPTOP_ENTRY_CURVE.getTangentAt(revU, TMP_T);
    TMP_T.negate();
    return {
      userPos: [TMP_A.x, getStationSurfaceY(TMP_A.x, TMP_A.z), TMP_A.z],
      userYaw: Math.atan2(TMP_T.x, TMP_T.z),
      userClip: 'walk',
      userVisible: true,
      laptopOnDesk: false,
      wallPlugProgress: 0,
      laptopPlugProgress: 0,
      isCharging: false,
      armIK: { leftTargetLocal: [0.22, 0.94, 0.16], rightTargetLocal: [-0.20, 0.92, 0.14], leftWeight: 0.78, rightWeight: 0.72 },
      rightProp: 'charger',
      leftProp: 'laptop',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      cashInsertDepth: 0,
      ignoreStoolHitbox: false,
    };
  }
  return {
    userPos: [-10.6, -0.11, 3.62],
    userYaw: -Math.PI * 0.5,
    userClip: 'idle_breathe',
    userVisible: false,
    laptopOnDesk: false,
    wallPlugProgress: 0,
    laptopPlugProgress: 0,
    isCharging: false,
    armIK: {},
    rightProp: 'none',
    leftProp: 'none',
    payingAtKiosk: false,
    paymentApproved: false,
    cardInsertDepth: 0,
    cashInsertDepth: 0,
    ignoreStoolHitbox: false,
  };
}

// ============================================================================
// 4. PHONE USER CHOREOGRAPHY — TWO REALISTIC MODES WITH PAYMENT!
//    Mode 1 ('outlet'): Walk in -> Pay by Phone NFC at Kiosk -> Plug USB cable -> Stand spaciously at [+0.78, 0.96]!
//    Mode 2 ('powerbank'): Walk in -> Pay by Card at Locker ([+3.72, -0.18]) -> Take Power Bank #1 ->
//                          Charge phone with hand-to-hand cord -> Return Power Bank #1 -> Leave!
// ============================================================================
const PHONE_OUTLET_CURVE = new THREE.CatmullRomCurve3([
  // Stays cleanly south of TreePlanter_3 & bollards -> climbs Center 3-Step Stairs perpendicularly at x = 0.42!
  new THREE.Vector3(10.6, -0.11, 3.58),
  new THREE.Vector3(6.8, -0.11, 3.58),
  new THREE.Vector3(2.8, -0.11, 3.52),
  new THREE.Vector3(0.52, -0.11, 3.10),
  new THREE.Vector3(0.42, 0.10, 2.34),
  new THREE.Vector3(0.36, 0.31, 1.62),
  new THREE.Vector3(0.28, 0.31, 0.54),
]);

const PHONE_LOCKER_CURVE = new THREE.CatmullRomCurve3([
  // Climbs Right 3-Step Travertine Stairs squarely at x = 3.84 directly onto open paved Power Bank entrance!
  new THREE.Vector3(10.6, -0.11, 3.54),
  new THREE.Vector3(7.0, -0.11, 3.54),
  new THREE.Vector3(4.3, -0.11, 3.40),
  new THREE.Vector3(3.84, -0.11, 3.08),
  new THREE.Vector3(3.84, 0.10, 2.34),
  new THREE.Vector3(3.84, 0.31, 1.62),
  new THREE.Vector3(3.82, 0.31, 0.68),
]);

export interface PhoneSequenceFrame {
  userPos: [number, number, number];
  userYaw: number;
  userClip: RocketboxClipName;
  userVisible: boolean;
  usbPlugProgress: number;
  usbCharging: boolean;
  lockerDoorOpen: boolean;
  lockerDoorAngle?: number;
  slot0Borrowed: boolean;
  holdingPowerBank: boolean;
  powerBankCharging: boolean;
  armIK: ArmIKCommand;
  rightProp: RightHandProp;
  leftProp: LeftHandProp;
  payingAtKiosk: boolean;
  paymentApproved: boolean;
  payingAtLocker: boolean;
  lockerPaymentApproved: boolean;
  ignorePhoneBenchHitbox?: boolean;
}

/**
 * Exact kinematics for the Power Bank locker's hinged glass door (LEFT hinges at station [3.31, 1.15, -0.025],
 * RIGHT-EDGE brushed-aluminum pull handle at closed station [4.05, 1.18, 0.043]) and a sweep-safe outer walking arc
 * keeping the commuter >= 28 cm outside the entire 0.82 m glass panel at every angle p in [0, 1] (ZERO glass phasing!).
 */
function sampleLockerDoorSweep(p: number) {
  const cp = THREE.MathUtils.clamp(p, 0, 1);
  const doorAngle = cp * -1.52;
  const relX = 4.05 - 3.31; // +0.74m (RIGHT FREE EDGE, opposite LEFT hinges!)
  const relZ = 0.043 - -0.025; // +0.068m sleek standoff
  const cosH = Math.cos(doorAngle);
  const sinH = Math.sin(doorAngle);
  const handleX = 3.31 + relX * cosH + relZ * sinH;
  const handleZ = -0.025 - relX * sinH + relZ * cosH;
  const sp = Math.sin(cp * Math.PI);
  const ux = THREE.MathUtils.lerp(3.92, 3.68, cp) + 0.04 * sp;
  const uz = THREE.MathUtils.lerp(0.42, 0.96, cp) + 0.19 * sp;
  const yaw = Math.PI - 0.22 * (1 - cp) + 0.58 * cp;
  return { doorAngle, handleX, handleZ, ux, uz, yaw };
}

export function samplePhoneSequence(
  elapsed: number,
  mode: PhoneAnimMode,
  powerOutage: boolean
): PhoneSequenceFrame {
  const t = Math.max(0, elapsed);

  // ---------- MODE 1: Walk In -> Pay by Phone NFC -> Plug USB-C PD 30W Cable -> Stop Charging! ----------
  if (mode === 'outlet') {
    if (t < 10.8) {
      const u = cruiseEase(0.0, 10.8, t);
      PHONE_OUTLET_CURVE.getPointAt(u, TMP_A);
      PHONE_OUTLET_CURVE.getTangentAt(u, TMP_T);
      return {
        userPos: [TMP_A.x, getStationSurfaceY(TMP_A.x, TMP_A.z), TMP_A.z],
        userYaw: Math.atan2(TMP_T.x, TMP_T.z),
        userClip: u > 0.992 ? 'idle_breathe' : 'walk',
        userVisible: true,
        usbPlugProgress: 0,
        usbCharging: false,
        lockerDoorOpen: false,
        slot0Borrowed: false,
        holdingPowerBank: false,
        powerBankCharging: false,
        armIK: { rightTargetLocal: [-0.14, 1.08, 0.26], rightWeight: 0.78 },
        rightProp: 'phone',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        payingAtLocker: false,
        lockerPaymentApproved: false,
      };
    }

    // 10.8 -> 13.2s: PAY AT KIOSK NFC PAD USING HER PHONE ([0.245, 1.18, 0.128])!
    if (t < 13.2) {
      const tapU = smoothstep(11.0, 11.8, t) * (1.0 - smoothstep(12.7, 13.15, t));
      const approved = t >= 11.95;
      return {
        userPos: [0.28, 0.31, 0.54],
        userYaw: -3.02,
        userClip: 'idle_breathe',
        userVisible: true,
        usbPlugProgress: 0,
        usbCharging: false,
        lockerDoorOpen: false,
        slot0Borrowed: false,
        holdingPowerBank: false,
        powerBankCharging: false,
        armIK: { rightTargetStation: [0.245, 1.18, 0.128], rightWeight: Math.min(1, tapU * 1.4), torsoLean: tapU * 0.10 },
        rightProp: 'phone',
        leftProp: 'none',
        payingAtKiosk: true,
        paymentApproved: approved,
        payingAtLocker: false,
        lockerPaymentApproved: false,
      };
    }

    // 13.2 -> 16.0s: REACH & PUSH USB-C PLUG INTO REMADE USB-C PD 30W PORT ([+0.22, 0.90, 0.14])!
    if (t < 16.0) {
      const plugU = smoothstep(13.6, 15.4, t);
      const plugged = plugU >= 0.98;
      const plugZ = THREE.MathUtils.lerp(0.34, 0.14, plugU);
      const plugY = THREE.MathUtils.lerp(0.96, 0.90, plugU);
      const crouchW = smoothstep(13.2, 13.7, t) * (1.0 - smoothstep(15.45, 16.0, t));
      const reachW = smoothstep(13.3, 13.75, t) * (1.0 - smoothstep(15.45, 16.0, t));
      return {
        userPos: [0.24, 0.31, 0.54],
        userYaw: -3.04,
        userClip: 'idle_breathe',
        userVisible: true,
        usbPlugProgress: plugU,
        usbCharging: plugged && !powerOutage,
        lockerDoorOpen: false,
        slot0Borrowed: false,
        holdingPowerBank: false,
        powerBankCharging: false,
        armIK: {
          leftTargetStation: [0.22, plugY, plugZ],
          rightTargetLocal: [-0.14, 1.12, 0.30],
          leftWeight: reachW * 0.99,
          rightWeight: 0.92,
          torsoLean: crouchW * 0.50,
          crouch: crouchW * 0.34,
        },
        rightProp: 'phone',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        payingAtLocker: false,
        lockerPaymentApproved: false,
      };
    }

    // 16.0 -> 17.6s: Walk smoothly from Kiosk USB port over to Phone Lounge Seat 1 ([0.90, 0.31, 0.22])!
    if (t < 17.6) {
      const stepSeat = cruiseEase(16.0, 17.6, t);
      return {
        userPos: [
          THREE.MathUtils.lerp(0.24, 0.90, stepSeat),
          0.31,
          THREE.MathUtils.lerp(0.54, 0.22, stepSeat),
        ],
        userYaw: lerpAngle(-3.04, -0.14, smoothstep(0.35, 1.0, stepSeat)),
        userClip: stepSeat < 0.94 ? 'stroll' : 'sit_chair_idle',
        userVisible: true,
        usbPlugProgress: 1,
        usbCharging: !powerOutage,
        lockerDoorOpen: false,
        slot0Borrowed: false,
        holdingPowerBank: false,
        powerBankCharging: false,
        armIK: { rightTargetLocal: [-0.14, 1.08, 0.34], rightWeight: 0.85 },
        rightProp: 'phone',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        payingAtLocker: false,
        lockerPaymentApproved: false,
        ignorePhoneBenchHitbox: stepSeat > 0.35,
      };
    }

    // 17.6s+: SEATED CALMLY on Oak Phone Lounge Seat 1 charging smartphone (ZERO idle twitching!)
    return {
      userPos: [0.90, 0.31, 0.22],
      userYaw: -0.14,
      userClip: 'sit_chair_idle',
      userVisible: true,
      usbPlugProgress: 1,
      usbCharging: !powerOutage,
      lockerDoorOpen: false,
      slot0Borrowed: false,
      holdingPowerBank: false,
      powerBankCharging: false,
      armIK: { rightTargetLocal: [-0.12, 1.04, 0.34], rightWeight: 0.82 },
      rightProp: 'phone',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
      ignorePhoneBenchHitbox: true,
    };
  }

  // ---------- DEDICATED POWER BANK LOCKER SEQUENCE (PHYSICAL HANDLE GRAB -> PULL OPEN -> GRAB MODULE -> CLOSE!) ----------
  // 0.0 -> 8.0s: Walk cleanly along East Alley & up Right 3-Step Stairs (natural 1.33 m/s cruise!)
  if (t < 8.0) {
    const u = cruiseEase(0.0, 8.0, t);
    PHONE_LOCKER_CURVE.getPointAt(u, TMP_A);
    PHONE_LOCKER_CURVE.getTangentAt(u, TMP_T);
    return {
      userPos: [TMP_A.x, getStationSurfaceY(TMP_A.x, TMP_A.z), TMP_A.z],
      userYaw: Math.atan2(TMP_T.x, TMP_T.z),
      userClip: u > 0.992 ? 'idle_breathe' : 'walk',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      slot0Borrowed: false,
      holdingPowerBank: false,
      powerBankCharging: false,
      armIK: {},
      rightProp: 'card',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // 8.0 -> 10.6s: PAY BY TAPPING CREDIT CARD ON POWER BANK LOCKER READER ([3.98, 1.60, -0.05])! Door stays SHUT until hand grabs handle!
  if (t < 10.6) {
    const tapU = smoothstep(8.2, 9.0, t) * (1.0 - smoothstep(10.0, 10.55, t));
    const approved = t >= 9.15;
    return {
      userPos: [3.82, 0.31, 0.68],
      userYaw: Math.PI,
      userClip: 'idle_breathe',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      slot0Borrowed: false,
      holdingPowerBank: false,
      powerBankCharging: false,
      armIK: { rightTargetStation: [3.98, 1.60, -0.05], rightWeight: Math.min(1, tapU * 1.4) },
      rightProp: 'card',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: true,
      lockerPaymentApproved: approved,
    };
  }

  // 10.6 -> 12.6s: STEP IN FRONT OF RIGHT-EDGE HANDLE [4.05, 1.18, 0.043], GRAB WITH LEFT HAND & PULL DOOR OPEN
  // FROM THE HANDLE SIDE while stepping cleanly along the outer sweep arc (>= 28 cm clear of glass — ZERO phasing!)
  if (t < 12.6) {
    const stepU = cruiseEase(10.6, 11.15, t);
    const reachHandle = smoothstep(10.85, 11.25, t);
    const pullProg = smoothstep(11.30, 12.30, t);
    const releaseW = 1.0 - smoothstep(12.25, 12.58, t);
    const sw = sampleLockerDoorSweep(pullProg);
    const ux = pullProg > 0.001 ? sw.ux : THREE.MathUtils.lerp(3.82, 3.92, stepU);
    const uz = pullProg > 0.001 ? sw.uz : THREE.MathUtils.lerp(0.68, 0.42, stepU);
    const yaw = pullProg > 0.001 ? sw.yaw : lerpAngle(Math.PI, Math.PI - 0.22, stepU);
    const isMoving = (stepU > 0.02 && stepU < 0.96) || (pullProg > 0.02 && pullProg < 0.96);
    return {
      userPos: [ux, 0.31, uz],
      userYaw: yaw,
      userClip: isMoving ? 'stroll' : 'idle_breathe',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: pullProg > 0.02,
      lockerDoorAngle: sw.doorAngle,
      slot0Borrowed: false,
      holdingPowerBank: false,
      powerBankCharging: false,
      armIK: {
        leftTargetStation: [sw.handleX, 1.18, sw.handleZ],
        leftWeight: Math.min(reachHandle, releaseW) * 0.98,
        torsoLean: 0.22 * Math.min(reachHandle, releaseW),
      },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // 12.6 -> 14.8s: STEP STRAIGHT INTO OPEN DOORWAY ([3.68, 0.96] -> [3.74, 0.44], +39cm clear of open glass at x<=3.35!),
  // GRAB POWER BANK #1 WITH RIGHT HAND, AND STEP BACK CLEAR TO [3.68, 0.96] BEFORE CLOSING!
  if (t < 14.8) {
    const taken = t >= 13.70;
    const stepIn = smoothstep(12.6, 13.15, t) * (1.0 - smoothstep(14.15, 14.75, t));
    const reachW = smoothstep(13.05, 13.55, t) * (1.0 - smoothstep(13.90, 14.40, t));
    return {
      userPos: [
        THREE.MathUtils.lerp(3.68, 3.74, stepIn),
        0.31,
        THREE.MathUtils.lerp(0.96, 0.44, stepIn),
      ],
      userYaw: lerpAngle(Math.PI + 0.36, Math.PI + 0.14, stepIn),
      userClip: (t < 13.12 || (t > 14.18 && t < 14.72)) ? 'stroll' : 'idle_breathe',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: true,
      lockerDoorAngle: -1.52,
      slot0Borrowed: taken,
      holdingPowerBank: taken,
      powerBankCharging: false,
      armIK: { rightTargetStation: [3.48, 1.38, -0.06], rightWeight: reachW * 0.99, torsoLean: reachW * 0.28 },
      rightProp: taken ? 'powerbank' : 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // 14.8 -> 16.2s: LEFT HAND (free!) GRABS OPEN HANDLE [3.28, 1.18, 0.72] & WALKS ALONG OUTER ARC PUSHING GLASS DOOR
  // SHUT (-1.52 -> 0 rad, ZERO glass phasing!) while RIGHT holds Power Bank safely to her right!
  if (t < 16.2) {
    const reachW = smoothstep(14.80, 15.08, t) * (1.0 - smoothstep(15.88, 16.18, t));
    const closeProg = smoothstep(15.05, 15.95, t);
    const sw = sampleLockerDoorSweep(1.0 - closeProg);
    return {
      userPos: [sw.ux, 0.31, sw.uz],
      userYaw: sw.yaw,
      userClip: closeProg > 0.02 && closeProg < 0.96 ? 'stroll' : 'idle_breathe',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: closeProg < 0.95,
      lockerDoorAngle: sw.doorAngle,
      slot0Borrowed: true,
      holdingPowerBank: true,
      powerBankCharging: false,
      armIK: {
        leftTargetStation: [sw.handleX, 1.18, sw.handleZ],
        leftWeight: reachW * 0.98,
        rightTargetLocal: [-0.24, 1.04, 0.20],
        rightWeight: 0.78,
        torsoLean: 0.20 * reachW,
      },
      rightProp: 'powerbank',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // 16.2 -> 19.2s: Walk smoothly along open front promenade over to Phone Lounge Seat 2 ([1.46, 0.31, 0.22])!
  if (t < 19.2) {
    const u = cruiseEase(16.2, 19.2, t);
    const midZ = u < 0.5 ? THREE.MathUtils.lerp(0.42, 1.42, u * 2) : THREE.MathUtils.lerp(1.42, 0.22, (u - 0.5) * 2);
    const ux = THREE.MathUtils.lerp(3.92, 1.46, u);
    return {
      userPos: [ux, 0.31, midZ],
      userYaw: u < 0.82 ? -Math.PI * 0.52 : lerpAngle(-Math.PI * 0.52, 0.14, (u - 0.82) / 0.18),
      userClip: u > 0.95 ? 'sit_chair_idle' : 'walk',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      lockerDoorAngle: 0,
      slot0Borrowed: true,
      holdingPowerBank: true,
      powerBankCharging: u > 0.55,
      armIK: { leftTargetLocal: [0.16, 1.08, 0.32], rightTargetLocal: [-0.14, 1.06, 0.30], leftWeight: 0.82, rightWeight: 0.82 },
      rightProp: 'powerbank',
      leftProp: u > 0.5 ? 'phone' : 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
      ignorePhoneBenchHitbox: u > 0.72,
    };
  }

  // 19.2 -> 24.4s: SEATED CALMLY on Oak Phone Lounge Seat 2 charging smartphone from borrowed Power Bank!
  if (t < 24.4) {
    return {
      userPos: [1.46, 0.31, 0.22],
      userYaw: 0.14,
      userClip: 'sit_chair_idle',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      lockerDoorAngle: 0,
      slot0Borrowed: true,
      holdingPowerBank: true,
      powerBankCharging: !powerOutage,
      armIK: { leftTargetLocal: [0.16, 1.04, 0.32], rightTargetLocal: [-0.14, 1.04, 0.30], leftWeight: 0.82, rightWeight: 0.82 },
      rightProp: 'powerbank',
      leftProp: 'phone',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
      ignorePhoneBenchHitbox: true,
    };
  }

  // 24.4 -> 27.6s: Finished! Stand up cleanly and walk along open promenade back to Locker handle side ([3.92, 0.31, 0.42])!
  if (t < 27.6) {
    const u = cruiseEase(24.4, 27.6, t);
    const midZ = u < 0.5 ? THREE.MathUtils.lerp(0.22, 1.42, u * 2) : THREE.MathUtils.lerp(1.42, 0.42, (u - 0.5) * 2);
    const ux = THREE.MathUtils.lerp(1.46, 3.92, u);
    return {
      userPos: [ux, 0.31, midZ],
      userYaw: u < 0.84 ? Math.PI * 0.52 : lerpAngle(Math.PI * 0.52, Math.PI - 0.22, (u - 0.84) / 0.16),
      userClip: u > 0.96 ? 'idle_breathe' : 'walk',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      lockerDoorAngle: 0,
      slot0Borrowed: true,
      holdingPowerBank: true,
      powerBankCharging: false,
      armIK: { rightTargetLocal: [-0.15, 1.06, 0.28], rightWeight: 0.82 },
      rightProp: 'powerbank',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
      ignorePhoneBenchHitbox: u < 0.25,
    };
  }

  // 27.6 -> 29.0s: LEFT HAND (free!) GRABS RIGHT-EDGE HANDLE [4.05, 1.18, 0.043] & PULLS DOOR OPEN ALONG OUTER ARC!
  if (t < 29.0) {
    const reachHandle = smoothstep(27.60, 27.95, t);
    const pullProg = smoothstep(27.95, 28.80, t);
    const releaseW = 1.0 - smoothstep(28.75, 29.00, t);
    const sw = sampleLockerDoorSweep(pullProg);
    return {
      userPos: [sw.ux, 0.31, sw.uz],
      userYaw: sw.yaw,
      userClip: pullProg > 0.02 && pullProg < 0.96 ? 'stroll' : 'idle_breathe',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: pullProg > 0.02,
      lockerDoorAngle: sw.doorAngle,
      slot0Borrowed: true,
      holdingPowerBank: true,
      powerBankCharging: false,
      armIK: {
        leftTargetStation: [sw.handleX, 1.18, sw.handleZ],
        leftWeight: Math.min(reachHandle, releaseW) * 0.98,
        rightTargetLocal: [-0.24, 1.04, 0.20],
        rightWeight: 0.78,
        torsoLean: 0.20 * Math.min(reachHandle, releaseW),
      },
      rightProp: 'powerbank',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // 29.0 -> 31.0s: Step straight into open doorway ([3.68, 0.96] -> [3.74, 0.44]), place Power Bank back in Slot #1, step back clear!
  if (t < 31.0) {
    const returned = t >= 30.05;
    const stepIn = smoothstep(29.0, 29.45, t) * (1.0 - smoothstep(30.40, 30.95, t));
    const reachW = smoothstep(29.35, 29.85, t) * (1.0 - smoothstep(30.20, 30.65, t));
    return {
      userPos: [
        THREE.MathUtils.lerp(3.68, 3.74, stepIn),
        0.31,
        THREE.MathUtils.lerp(0.96, 0.44, stepIn),
      ],
      userYaw: lerpAngle(Math.PI + 0.36, Math.PI + 0.14, stepIn),
      userClip: (t < 29.42 || (t > 30.42 && t < 30.92)) ? 'stroll' : 'idle_breathe',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: true,
      lockerDoorAngle: -1.52,
      slot0Borrowed: !returned,
      holdingPowerBank: !returned,
      powerBankCharging: false,
      armIK: { rightTargetStation: [3.48, 1.38, -0.06], rightWeight: reachW * 0.99, torsoLean: reachW * 0.28 },
      rightProp: returned ? 'none' : 'powerbank',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // 31.0 -> 32.4s: LEFT HAND PUSHES GLASS DOOR SHUT ALONG OUTER ARC (-1.52 -> 0 rad, ZERO glass phasing!)
  if (t < 32.4) {
    const reachW = smoothstep(31.00, 31.25, t) * (1.0 - smoothstep(32.05, 32.38, t));
    const closeProg = smoothstep(31.20, 32.10, t);
    const sw = sampleLockerDoorSweep(1.0 - closeProg);
    return {
      userPos: [sw.ux, 0.31, sw.uz],
      userYaw: sw.yaw,
      userClip: closeProg > 0.02 && closeProg < 0.96 ? 'stroll' : 'idle_breathe',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: closeProg < 0.95,
      lockerDoorAngle: sw.doorAngle,
      slot0Borrowed: false,
      holdingPowerBank: false,
      powerBankCharging: false,
      armIK: { leftTargetStation: [sw.handleX, 1.18, sw.handleZ], leftWeight: reachW * 0.98, torsoLean: 0.20 * reachW },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // 32.4 -> 40.2s: Walks naturally down the right 3-step travertine stairs back into the hidden East Side Alley!
  if (t < 40.2) {
    const u = cruiseEase(32.4, 40.2, t);
    const revU = 1.0 - u;
    PHONE_LOCKER_CURVE.getPointAt(revU, TMP_A);
    PHONE_LOCKER_CURVE.getTangentAt(revU, TMP_T);
    TMP_T.negate();
    const blend = smoothstep(0.0, 0.10, u);
    const ux = THREE.MathUtils.lerp(3.92, TMP_A.x, blend);
    const uz = THREE.MathUtils.lerp(0.42, TMP_A.z, blend);
    const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
    return {
      userPos: [ux, getStationSurfaceY(ux, uz), uz],
      userYaw: lerpAngle(Math.PI - 0.22, tanYaw, blend),
      userClip: 'walk',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      lockerDoorAngle: 0,
      slot0Borrowed: false,
      holdingPowerBank: false,
      powerBankCharging: false,
      armIK: {},
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  return {
    userPos: [10.6, -0.11, 3.50],
    userYaw: Math.PI * 0.5,
    userClip: 'idle_breathe',
    userVisible: false,
    usbPlugProgress: 0,
    usbCharging: false,
    lockerDoorOpen: false,
    slot0Borrowed: false,
    holdingPowerBank: false,
    powerBankCharging: false,
    armIK: {},
    rightProp: 'none',
    leftProp: 'none',
    payingAtKiosk: false,
    paymentApproved: false,
    payingAtLocker: false,
    lockerPaymentApproved: false,
  };
}
