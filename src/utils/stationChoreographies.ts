import * as THREE from 'three';
import type {
  ArmIKCommand,
  LeftHandProp,
  RightHandProp,
  RocketboxClipName,
} from '../components/scene/RocketboxCommuter';

export type VehicleAnimMode = 'arrive' | 'leave';
export type PhoneAnimMode = 'outlet' | 'powerbank';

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

/** Transforms a local vehicle handlebar grip offset into Station Local Space */
function transformHandleGrip(
  vehPos: [number, number, number],
  vehYaw: number,
  vehPitch: number,
  localGrip: [number, number, number]
): [number, number, number] {
  const [lx, ly, lz] = localGrip;
  const cp = Math.cos(vehPitch);
  const sp = Math.sin(vehPitch);
  const py = ly * cp - lz * sp;
  const pz = ly * sp + lz * cp;
  const cy = Math.cos(vehYaw);
  const sy = Math.sin(vehYaw);
  const wx = vehPos[0] + lx * cy + pz * sy;
  const wy = vehPos[1] + py;
  const wz = vehPos[2] - lx * sy + pz * cy;
  return [wx, wy, wz];
}

// ============================================================================
// 1. E-BIKE & BIKE USER CHOREOGRAPHY (BikeBay at [-2.42, 0.30, 0.08])
//    Natural ~1.30 m/s walk from hidden West Alley holding handlebars -> Smooth quintic ramp climb ->
//    Electromechanical Lock -> Spacious walk to Kiosk NFC Payment -> Plug in -> STOPS charging!
// ============================================================================
const BIKE_ALLEY_ENTRY_CURVE = new THREE.CatmullRomCurve3([
  // Stays cleanly south of TreePlanter_2 (z <= 3.15) & bollards (z = 2.42) so rider at z - 0.44 NEVER phases through trees/bollards!
  new THREE.Vector3(-10.8, -0.11, 3.84),
  new THREE.Vector3(-7.4, -0.11, 3.84),
  new THREE.Vector3(-4.4, -0.11, 3.74),
  new THREE.Vector3(-2.66, -0.11, 3.30),
  new THREE.Vector3(-2.42, -0.11, 2.86),
]);

// Routes cleanly along wide open front promenade (z = 1.46, 48cm clear of Oak Desk at z <= 0.98!) -> Kiosk NFC Pad!
const BIKE_TO_PAY_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-3.08, 0.31, 0.52),
  new THREE.Vector3(-3.10, 0.31, 1.34),
  new THREE.Vector3(-2.42, 0.31, 1.48),
  new THREE.Vector3(-1.20, 0.31, 1.46),
  new THREE.Vector3(-0.16, 0.31, 1.36),
  new THREE.Vector3(0.16, 0.31, 0.56),
]);

// From Kiosk NFC Pad cleanly back along wide promenade behind Oak Desk to inner Bike Charging Port!
const BIKE_PAY_TO_PORT_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.16, 0.31, 0.56),
  new THREE.Vector3(-0.18, 0.31, 1.38),
  new THREE.Vector3(-1.58, 0.31, 1.36),
  new THREE.Vector3(-1.74, 0.31, 0.34),
]);

const BIKE_LEAVE_AROUND_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-1.74, 0.31, 0.34),
  new THREE.Vector3(-1.76, 0.31, 1.44),
  new THREE.Vector3(-2.44, 0.31, 1.48),
  new THREE.Vector3(-3.10, 0.31, 1.30),
  new THREE.Vector3(-3.08, 0.31, 0.52),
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
  wheelTravel: number;
  armIK: ArmIKCommand;
  rightProp: RightHandProp;
  leftProp: LeftHandProp;
  payingAtKiosk: boolean;
  paymentApproved: boolean;
  ignoreBikeHitbox: boolean;
}

export function sampleBikeSequence(
  elapsed: number,
  mode: VehicleAnimMode,
  animate: boolean,
  powerOutage: boolean
): BikeSequenceFrame {
  if (!animate) {
    return {
      bikePos: [-2.42, 0.33, 0.08],
      bikeYaw: 0,
      bikePitch: 0,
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
    // PHASE 1 (0.0 -> 6.8s): Natural stroll from West Alley clear of TreePlanter_2 & bollards, smoothly aligning to ramp pedestrian lane!
    if (t < 6.8) {
      const u = cruiseEase(0.0, 6.8, t);
      BIKE_ALLEY_ENTRY_CURVE.getPointAt(u, TMP_A);
      BIKE_ALLEY_ENTRY_CURVE.getTangentAt(u, TMP_T);
      const bikeYaw = Math.atan2(-TMP_T.x, -TMP_T.z);
      const bikePos: [number, number, number] = [TMP_A.x, -0.09, TMP_A.z];

      const leftX = TMP_T.z;
      const leftZ = -TMP_T.x;
      const lenL = Math.hypot(leftX, leftZ) || 1;
      // Blend lateral spacing from 0.44m (alley) to 0.66m (dead-center on Bike Ramp's stone pedestrian lane x = -3.08!)
      const latOffset = THREE.MathUtils.lerp(0.44, 0.66, smoothstep(0.75, 1.0, u));
      const riderX = TMP_A.x + (leftX / lenL) * latOffset - TMP_T.x * 0.08;
      const riderZ = TMP_A.z + (leftZ / lenL) * latOffset - TMP_T.z * 0.08;
      const riderYaw = Math.atan2(TMP_T.x, TMP_T.z);

      const leftGrip = transformHandleGrip(bikePos, bikeYaw, 0, [-0.27, 1.00, -0.27]);
      const rightGrip = transformHandleGrip(bikePos, bikeYaw, 0, [0.16, 1.00, -0.29]);

      return {
        bikePos,
        bikeYaw,
        bikePitch: 0,
        bikeVisible: true,
        clampClosed: false,
        bayStage: 'empty',
        plugProgress: 0,
        isCharging: false,
        riderPos: [riderX, -0.11, riderZ],
        riderYaw,
        riderClip: 'stroll',
        riderVisible: true,
        wheelTravel: u * 8.85,
        armIK: { leftTargetStation: leftGrip, rightTargetStation: rightGrip, leftWeight: 0.92, rightWeight: 0.92, torsoLean: 0.05 },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        ignoreBikeHitbox: true,
      };
    }

    // PHASE 2 (6.8 -> 9.8s): Push bike up SOLID dual-lane ramp — rider walks dead-center on stone lane (x = -3.08) and stops at z = 0.52 (22cm clear of bike_wall_L!)
    if (t < 9.8) {
      const u = cruiseEase(6.8, 9.8, t, 0.16);
      const bikeZ = THREE.MathUtils.lerp(2.86, 0.08, u);
      const fY = getApproachFloorY(bikeZ - 0.54);
      const rY = getApproachFloorY(bikeZ + 0.54);
      const bikeY = (fY + rY) * 0.5 + 0.02;
      const pitch = Math.atan2(fY - rY, 1.08);
      const bikePos: [number, number, number] = [-2.42, bikeY, bikeZ];

      const riderZ = THREE.MathUtils.lerp(2.92, 0.52, u);
      const riderY = getApproachFloorY(riderZ);
      // As front wheel enters the clamp bay (u > 0.72), hand smoothly slides from handlebars to rear saddle so arm NEVER clips bike_wall_L!
      const dockShift = smoothstep(0.70, 0.96, u);
      const leftGrip = transformHandleGrip(bikePos, 0, pitch, [
        THREE.MathUtils.lerp(-0.27, -0.16, dockShift),
        THREE.MathUtils.lerp(1.00, 0.94, dockShift),
        THREE.MathUtils.lerp(-0.27, 0.22, dockShift),
      ]);
      const rightGrip = transformHandleGrip(bikePos, 0, pitch, [
        THREE.MathUtils.lerp(0.16, -0.04, dockShift),
        THREE.MathUtils.lerp(1.00, 0.92, dockShift),
        THREE.MathUtils.lerp(-0.29, 0.26, dockShift),
      ]);

      return {
        bikePos,
        bikeYaw: 0,
        bikePitch: pitch,
        bikeVisible: true,
        clampClosed: false,
        bayStage: bikeZ < 0.62 ? 'detected' : 'empty',
        plugProgress: 0,
        isCharging: false,
        riderPos: [-3.08, riderY, riderZ],
        riderYaw: Math.PI,
        riderClip: u > 0.96 ? 'idle_breathe' : 'stroll',
        riderVisible: true,
        wheelTravel: 8.85 + u * 2.78,
        armIK: { leftTargetStation: leftGrip, rightTargetStation: rightGrip, leftWeight: 0.92, rightWeight: 0.90, torsoLean: 0.10 },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        ignoreBikeHitbox: true,
      };
    }

    // PHASE 3 (9.8 -> 11.2s): Electromechanical front-wheel lock clamps shut!
    if (t < 11.2) {
      const u = smoothstep(9.8, 10.6, t);
      const locked = t >= 10.45;
      const release = 1.0 - smoothstep(10.5, 11.1, t);
      const bikePos: [number, number, number] = [-2.42, 0.33, 0.08];
      const leftGrip = transformHandleGrip(bikePos, 0, 0, [-0.16, 0.94, 0.22]);
      const rightGrip = transformHandleGrip(bikePos, 0, 0, [-0.04, 0.92, 0.26]);

      return {
        bikePos,
        bikeYaw: 0,
        bikePitch: 0,
        bikeVisible: true,
        clampClosed: locked,
        bayStage: locked ? 'locked' : 'detected',
        plugProgress: 0,
        isCharging: false,
        riderPos: [-3.08, 0.31, 0.52],
        riderYaw: lerpAngle(Math.PI, 1.45, u),
        riderClip: 'idle_breathe',
        riderVisible: true,
        wheelTravel: 11.63,
        armIK: { leftTargetStation: leftGrip, rightTargetStation: rightGrip, leftWeight: release, rightWeight: release },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        ignoreBikeHitbox: true,
      };
    }

    // PHASE 4 (11.2 -> 15.8s, ~5.5m -> ~1.20 m/s): Walk spaciously around rear of bike & oak desk to Kiosk Payment!
    if (t < 15.8) {
      const u = cruiseEase(11.2, 15.8, t);
      BIKE_TO_PAY_CURVE.getPointAt(u, TMP_A);
      BIKE_TO_PAY_CURVE.getTangentAt(u, TMP_T);
      const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
      const yaw = u > 0.88 ? lerpAngle(tanYaw, Math.PI, (u - 0.88) / 0.12) : tanYaw;
      return {
        bikePos: [-2.42, 0.33, 0.08],
        bikeYaw: 0,
        bikePitch: 0,
        bikeVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
        riderYaw: yaw,
        riderClip: u > 0.95 ? 'idle_breathe' : 'stroll',
        riderVisible: true,
        wheelTravel: 11.63,
        armIK: {},
        rightProp: u > 0.7 ? 'phone' : 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        ignoreBikeHitbox: false,
      };
    }

    // PHASE 5 (15.8 -> 17.8s): PAY AT KIOSK TERMINAL BY TAPPING SMARTPHONE ON NFC PAD ([0.245, 1.18, 0.135])!
    if (t < 17.8) {
      const tapU = smoothstep(16.0, 16.9, t);
      const approved = t >= 16.95;
      const pullBack = 1.0 - smoothstep(17.3, 17.8, t);
      const reachW = Math.min(tapU, pullBack) * 0.96;
      return {
        bikePos: [-2.42, 0.33, 0.08],
        bikeYaw: 0,
        bikePitch: 0,
        bikeVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [0.16, 0.31, 0.56],
        riderYaw: Math.PI,
        riderClip: 'idle_breathe',
        riderVisible: true,
        wheelTravel: 11.63,
        armIK: { rightTargetStation: [0.245, 1.18, 0.135], rightWeight: reachW, torsoLean: reachW * 0.10 },
        rightProp: 'phone',
        leftProp: 'none',
        payingAtKiosk: true,
        paymentApproved: approved,
        ignoreBikeHitbox: false,
      };
    }

    // PHASE 6 (17.8 -> 21.0s): Payment validated! Walk around oak desk right up to inner Bike Charging Port!
    if (t < 21.0) {
      const u = cruiseEase(17.8, 21.0, t);
      BIKE_PAY_TO_PORT_CURVE.getPointAt(u, TMP_A);
      BIKE_PAY_TO_PORT_CURVE.getTangentAt(u, TMP_T);
      const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
      const yaw = u > 0.85 ? lerpAngle(tanYaw, -1.78, (u - 0.85) / 0.15) : tanYaw;
      return {
        bikePos: [-2.42, 0.33, 0.08],
        bikeYaw: 0,
        bikePitch: 0,
        bikeVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
        riderYaw: yaw,
        riderClip: u > 0.95 ? 'idle_breathe' : 'stroll',
        riderVisible: true,
        wheelTravel: 11.63,
        armIK: {},
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        ignoreBikeHitbox: false,
      };
    }

    // PHASE 7 (21.0 -> 23.8s): BEND DOWN (knee crouch + waist lean), GRAB CABLE FROM HOLSTER & PHYSICALLY PUSH PLUG INTO E-BIKE BATTERY PORT!
    if (t < 23.8) {
      const stepIn = smoothstep(21.0, 21.45, t);
      const plugU = smoothstep(21.7, 23.3, t);
      const plugged = plugU >= 0.98;
      const arcLift = Math.sin(plugU * Math.PI) * 0.08;
      const arcOutZ = Math.sin(plugU * Math.PI) * 0.08;
      const plugStation: [number, number, number] = [
        -2.42 + THREE.MathUtils.lerp(0.305, 0.055, plugU),
        0.30 + THREE.MathUtils.lerp(0.64, 0.66, plugU) + arcLift,
        0.08 + THREE.MathUtils.lerp(-0.02, -0.15, plugU) + arcOutZ,
      ];
      const crouchW = smoothstep(21.05, 21.55, t) * (1.0 - smoothstep(23.35, 23.8, t));
      const reachW = smoothstep(21.15, 21.65, t) * (1.0 - smoothstep(23.35, 23.8, t));
      return {
        bikePos: [-2.42, 0.33, 0.08],
        bikeYaw: 0,
        bikePitch: 0,
        bikeVisible: true,
        clampClosed: true,
        bayStage: plugged ? 'charging' : 'locked',
        plugProgress: plugU,
        isCharging: plugged && !powerOutage,
        riderPos: [
          THREE.MathUtils.lerp(-1.74, -1.80, stepIn),
          0.31,
          THREE.MathUtils.lerp(0.34, 0.14, stepIn),
        ],
        riderYaw: -1.76,
        riderClip: 'idle_breathe',
        riderVisible: true,
        wheelTravel: 11.63,
        armIK: {
          rightTargetStation: plugStation,
          rightWeight: reachW * 0.99,
          torsoLean: crouchW * 0.60,
          crouch: crouchW * 0.44,
        },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        ignoreBikeHitbox: true,
      };
    }

    // PHASE 8 (t >= 23.8s): STOPS HERE! Calm 1-handed phone hold (zero torso clipping / zero spasm!)
    const stepBack = smoothstep(23.8, 24.8, t);
    return {
      bikePos: [-2.42, 0.33, 0.08],
      bikeYaw: 0,
      bikePitch: 0,
      bikeVisible: true,
      clampClosed: true,
      bayStage: 'charging',
      plugProgress: 1,
      isCharging: !powerOutage,
      riderPos: [
        THREE.MathUtils.lerp(-1.80, -1.68, stepBack),
        0.31,
        THREE.MathUtils.lerp(0.14, 0.54, stepBack),
      ],
      riderYaw: lerpAngle(-1.76, -1.96, stepBack),
      riderClip: 'idle_breathe',
      riderVisible: true,
      wheelTravel: 11.63,
      armIK: { rightTargetLocal: [-0.14, 1.19, 0.35], rightWeight: 0.96 },
      rightProp: 'phone',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: false,
    };
  }

  // ==================== BIKE LEAVE ANIMATION (Natural Forward Handlebar Grip + Smooth U-Turn!) ====================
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
      bikeVisible: true,
      clampClosed: true,
      bayStage: unplugU > 0.5 ? 'charging' : 'locked',
      plugProgress: unplugU,
      isCharging: false,
      riderPos: [THREE.MathUtils.lerp(-1.68, -1.80, smoothstep(0.0, 0.4, t)), 0.31, THREE.MathUtils.lerp(0.54, 0.14, smoothstep(0.0, 0.4, t))],
      riderYaw: -1.76,
      riderClip: 'idle_breathe',
      riderVisible: true,
      wheelTravel: 11.63,
      armIK: { rightTargetStation: plugStation, rightWeight: 0.99, torsoLean: crouchW * 0.60, crouch: crouchW * 0.44 },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: true,
    };
  }
  if (t < 5.6) {
    const u = cruiseEase(2.0, 5.6, t);
    BIKE_LEAVE_AROUND_CURVE.getPointAt(u, TMP_A);
    BIKE_LEAVE_AROUND_CURVE.getTangentAt(u, TMP_T);
    const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
    const unlocked = t > 5.1;
    return {
      bikePos: [-2.42, 0.33, 0.08],
      bikeYaw: 0,
      bikePitch: 0,
      bikeVisible: true,
      clampClosed: !unlocked,
      bayStage: unlocked ? 'empty' : 'locked',
      plugProgress: 0,
      isCharging: false,
      riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
      riderYaw: u > 0.80 ? lerpAngle(tanYaw, 1.75, (u - 0.80) / 0.20) : tanYaw,
      riderClip: 'stroll',
      riderVisible: true,
      wheelTravel: 11.63,
      armIK: {},
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: false,
    };
  }
  // Phase 3 (5.6 -> 8.8s): Roll bike gently backward down SOLID dual-lane ramp — rider walks on stone pedestrian lane (x = -3.08)!
  if (t < 8.8) {
    const u = cruiseEase(5.6, 8.8, t, 0.16);
    const bikeZ = THREE.MathUtils.lerp(0.08, 2.86, u);
    const fY = getApproachFloorY(bikeZ - 0.54);
    const rY = getApproachFloorY(bikeZ + 0.54);
    const bikeY = (fY + rY) * 0.5 + 0.02;
    const pitch = Math.atan2(fY - rY, 1.08);
    const bikePos: [number, number, number] = [-2.42, bikeY, bikeZ];
    const riderZ = THREE.MathUtils.lerp(0.52, 2.84, u);
    const clearShift = smoothstep(0.0, 0.30, u);
    const leftGrip = transformHandleGrip(bikePos, 0, pitch, [
      THREE.MathUtils.lerp(-0.16, -0.27, clearShift),
      THREE.MathUtils.lerp(0.94, 1.00, clearShift),
      THREE.MathUtils.lerp(0.22, -0.27, clearShift),
    ]);
    const rightGrip = transformHandleGrip(bikePos, 0, pitch, [
      THREE.MathUtils.lerp(-0.04, 0.16, clearShift),
      THREE.MathUtils.lerp(0.92, 1.00, clearShift),
      THREE.MathUtils.lerp(0.26, -0.29, clearShift),
    ]);
    return {
      bikePos,
      bikeYaw: 0,
      bikePitch: pitch,
      bikeVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [-3.08, getApproachFloorY(riderZ), riderZ],
      riderYaw: 1.75,
      riderClip: 'stroll',
      riderVisible: true,
      wheelTravel: 11.63 - u * 2.78,
      armIK: { leftTargetStation: leftGrip, rightTargetStation: rightGrip, leftWeight: 0.90, rightWeight: 0.90 },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: true,
    };
  }
  // Phase 3.5 (8.8 -> 10.6s): Smooth 90-deg turning arc onto clear cycle lane facing West (-X), staying clear of TreePlanter_2!
  if (t < 10.6) {
    const u = smoothstep(8.8, 10.6, t);
    const bikeX = THREE.MathUtils.lerp(-2.42, -2.68, u);
    const bikeZ = THREE.MathUtils.lerp(2.86, 3.44, u);
    const bikeYaw = THREE.MathUtils.lerp(0, Math.PI * 0.5, u);
    const bikePos: [number, number, number] = [bikeX, -0.09, bikeZ];
    const fwdX = -Math.sin(bikeYaw);
    const fwdZ = -Math.cos(bikeYaw);
    const leftX = fwdZ;
    const leftZ = -fwdX;
    const latOffset = THREE.MathUtils.lerp(0.66, 0.44, u);
    const riderX = bikeX + leftX * latOffset - fwdX * 0.08;
    const riderZ = bikeZ + leftZ * latOffset - fwdZ * 0.08;
    const riderYaw = lerpAngle(1.75, -Math.PI * 0.5, u);
    const leftGrip = transformHandleGrip(bikePos, bikeYaw, 0, [-0.27, 1.00, -0.27]);
    const rightGrip = transformHandleGrip(bikePos, bikeYaw, 0, [0.16, 1.00, -0.29]);
    return {
      bikePos,
      bikeYaw,
      bikePitch: 0,
      bikeVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [riderX, -0.11, riderZ],
      riderYaw,
      riderClip: 'stroll',
      riderVisible: true,
      wheelTravel: 8.85 + u * 0.65,
      armIK: { leftTargetStation: leftGrip, rightTargetStation: rightGrip, leftWeight: 0.90, rightWeight: 0.90 },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: true,
    };
  }
  // Phase 4 (10.6 -> 16.8s): Smooth stroll straight down cycle lane into hidden West Alley (100% clear of TreePlanter_2 & bollards)!
  if (t < 16.8) {
    const u = cruiseEase(10.6, 16.8, t);
    const bikeX = THREE.MathUtils.lerp(-2.68, -10.8, u);
    const bikePos: [number, number, number] = [bikeX, -0.09, 3.44];
    const bikeYaw = Math.PI * 0.5;
    const riderX = bikeX + 0.08;
    const riderZ = 3.44 + 0.44; // z = 3.88, cleanly on cycle lane south of bike!
    const leftGrip = transformHandleGrip(bikePos, bikeYaw, 0, [-0.27, 1.00, -0.27]);
    const rightGrip = transformHandleGrip(bikePos, bikeYaw, 0, [0.16, 1.00, -0.29]);
    return {
      bikePos,
      bikeYaw,
      bikePitch: 0,
      bikeVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [riderX, -0.11, riderZ],
      riderYaw: -Math.PI * 0.5,
      riderClip: 'stroll',
      riderVisible: true,
      wheelTravel: 9.50 + u * 8.12,
      armIK: { leftTargetStation: leftGrip, rightTargetStation: rightGrip, leftWeight: 0.90, rightWeight: 0.90 },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      ignoreBikeHitbox: true,
    };
  }

  return {
    bikePos: [-10.8, -0.09, 3.30],
    bikeYaw: Math.PI * 0.5,
    bikePitch: 0,
    bikeVisible: false,
    clampClosed: false,
    bayStage: 'empty',
    plugProgress: 0,
    isCharging: false,
    riderPos: [-10.8, -0.11, 3.74],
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
//    Natural ~1.30 m/s walk from East Alley holding scooter handles -> Smooth quintic ramp ->
//    Stem Lock -> Walk to Kiosk Card Slot -> Pay by Credit Card -> Plug in -> STOPS charging!
// ============================================================================
const SCOOTER_ALLEY_ENTRY_CURVE = new THREE.CatmullRomCurve3([
  // Cleanly south of TreePlanter_3 (z <= 3.15) & bollards (z = 2.42) so rider at z - 0.42 NEVER clips trees/bollards!
  new THREE.Vector3(10.8, -0.11, 3.82),
  new THREE.Vector3(7.4, -0.11, 3.82),
  new THREE.Vector3(4.4, -0.11, 3.72),
  new THREE.Vector3(2.64, -0.11, 3.28),
  new THREE.Vector3(2.38, -0.11, 2.86),
]);

const SCOOTER_TO_PAY_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(3.04, 0.31, 0.54),
  new THREE.Vector3(3.06, 0.31, 1.34),
  new THREE.Vector3(2.38, 0.31, 1.48),
  new THREE.Vector3(1.40, 0.31, 1.46),
  new THREE.Vector3(0.32, 0.31, 1.36),
  new THREE.Vector3(0.06, 0.31, 0.56),
]);

const SCOOTER_PAY_TO_PORT_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.06, 0.31, 0.56),
  new THREE.Vector3(0.36, 0.31, 1.38),
  new THREE.Vector3(1.66, 0.31, 1.34),
  new THREE.Vector3(1.76, 0.31, 0.30),
]);

const SCOOTER_LEAVE_AROUND_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(1.76, 0.31, 0.30),
  new THREE.Vector3(1.78, 0.31, 1.44),
  new THREE.Vector3(2.40, 0.31, 1.48),
  new THREE.Vector3(3.06, 0.31, 1.30),
  new THREE.Vector3(3.04, 0.31, 0.54),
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
  armIK: ArmIKCommand;
  rightProp: RightHandProp;
  leftProp: LeftHandProp;
  payingAtKiosk: boolean;
  paymentApproved: boolean;
  cardInsertDepth: number;
  ignoreScooterHitbox: boolean;
}

export function sampleScooterSequence(
  elapsed: number,
  mode: VehicleAnimMode,
  animate: boolean,
  powerOutage: boolean
): ScooterSequenceFrame {
  if (!animate) {
    return {
      scooterPos: [2.38, 0.33, 0.08],
      scooterYaw: Math.PI,
      scooterPitch: 0,
      scooterVisible: true,
      clampClosed: true,
      bayStage: 'charging',
      plugProgress: 1,
      isCharging: !powerOutage,
      riderPos: [1.76, 0.31, 0.46],
      riderYaw: 1.85,
      riderClip: 'idle_breathe',
      riderVisible: false,
      armIK: {},
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: false,
    };
  }

  // Stagger Scooter arrive by 2.4s so Kiosk Card payment (18.2..20.4s) happens cleanly AFTER Bike User's NFC payment (15.8..17.8s)!
  const t = mode === 'arrive' ? Math.max(0, elapsed - 2.4) : Math.max(0, elapsed);

  if (mode === 'arrive') {
    if (elapsed < 2.4) {
      return {
        scooterPos: [10.8, -0.09, 3.82],
        scooterYaw: -Math.PI * 0.5,
        scooterPitch: 0,
        scooterVisible: false,
        clampClosed: false,
        bayStage: 'empty',
        plugProgress: 0,
        isCharging: false,
        riderPos: [10.8, -0.11, 3.40],
        riderYaw: -Math.PI * 0.5,
        riderClip: 'idle_breathe',
        riderVisible: false,
        armIK: {},
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: true,
      };
    }

    // PHASE 1 (0.0 -> 6.8s): Walk naturally from hidden East Alley clear of TreePlanter_3 & bollards, aligning smoothly to Scooter Ramp stone lane!
    if (t < 6.8) {
      const u = cruiseEase(0.0, 6.8, t);
      SCOOTER_ALLEY_ENTRY_CURVE.getPointAt(u, TMP_A);
      SCOOTER_ALLEY_ENTRY_CURVE.getTangentAt(u, TMP_T);
      const scYaw = Math.atan2(TMP_T.x, TMP_T.z);
      const scPos: [number, number, number] = [TMP_A.x, -0.09, TMP_A.z];

      const rightX = -TMP_T.z;
      const rightZ = TMP_T.x;
      const lenR = Math.hypot(rightX, rightZ) || 1;
      const latOffset = THREE.MathUtils.lerp(0.42, 0.66, smoothstep(0.75, 1.0, u));
      const riderX = TMP_A.x + (rightX / lenR) * latOffset - TMP_T.x * 0.08;
      const riderZ = TMP_A.z + (rightZ / lenR) * latOffset - TMP_T.z * 0.08;

      const leftGrip = transformHandleGrip(scPos, scYaw, 0, [-0.18, 1.02, 0.28]);
      const rightGrip = transformHandleGrip(scPos, scYaw, 0, [0.20, 1.02, 0.28]);

      return {
        scooterPos: scPos,
        scooterYaw: scYaw,
        scooterPitch: 0,
        scooterVisible: true,
        clampClosed: false,
        bayStage: 'empty',
        plugProgress: 0,
        isCharging: false,
        riderPos: [riderX, -0.11, riderZ],
        riderYaw: Math.atan2(TMP_T.x, TMP_T.z),
        riderClip: 'stroll',
        riderVisible: true,
        armIK: { leftTargetStation: rightGrip, rightTargetStation: leftGrip, leftWeight: 0.9, rightWeight: 0.9, torsoLean: 0.05 },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: true,
      };
    }

    // PHASE 2 (6.8 -> 9.8s): Guide e-scooter up SOLID dual-lane ramp — rider walks on stone pedestrian lane (x = +3.04) and stops at z = 0.54 (22cm clear of scooter_wall_R!)
    if (t < 9.8) {
      const u = cruiseEase(6.8, 9.8, t, 0.16);
      const scZ = THREE.MathUtils.lerp(2.86, 0.08, u);
      const fY = getApproachFloorY(scZ - 0.38);
      const rY = getApproachFloorY(scZ + 0.38);
      const scY = (fY + rY) * 0.5 + 0.02;
      const pitch = Math.atan2(fY - rY, 0.76);
      const scPos: [number, number, number] = [2.38, scY, scZ];
      const riderZ = THREE.MathUtils.lerp(2.90, 0.54, u);

      const dockShift = smoothstep(0.70, 0.96, u);
      const leftGrip = transformHandleGrip(scPos, Math.PI, -pitch, [
        THREE.MathUtils.lerp(-0.18, -0.06, dockShift),
        THREE.MathUtils.lerp(1.02, 0.92, dockShift),
        THREE.MathUtils.lerp(0.28, -0.12, dockShift),
      ]);
      const rightGrip = transformHandleGrip(scPos, Math.PI, -pitch, [
        THREE.MathUtils.lerp(0.20, 0.08, dockShift),
        THREE.MathUtils.lerp(1.02, 0.92, dockShift),
        THREE.MathUtils.lerp(0.28, -0.12, dockShift),
      ]);

      return {
        scooterPos: scPos,
        scooterYaw: Math.PI,
        scooterPitch: -pitch,
        scooterVisible: true,
        clampClosed: false,
        bayStage: scZ < 0.62 ? 'detected' : 'empty',
        plugProgress: 0,
        isCharging: false,
        riderPos: [3.04, getApproachFloorY(riderZ), riderZ],
        riderYaw: Math.PI,
        riderClip: u > 0.96 ? 'idle_breathe' : 'stroll',
        riderVisible: true,
        armIK: { leftTargetStation: leftGrip, rightTargetStation: rightGrip, leftWeight: 0.9, rightWeight: 0.9, torsoLean: 0.10 },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: true,
      };
    }

    // PHASE 3 (9.8 -> 11.2s): Stem lock clamps shut!
    if (t < 11.2) {
      const u = smoothstep(9.8, 10.6, t);
      const locked = t >= 10.45;
      const release = 1.0 - smoothstep(10.5, 11.1, t);
      const scPos: [number, number, number] = [2.38, 0.33, 0.08];
      const leftGrip = transformHandleGrip(scPos, Math.PI, 0, [-0.06, 0.92, -0.12]);
      const rightGrip = transformHandleGrip(scPos, Math.PI, 0, [0.08, 0.92, -0.12]);
      return {
        scooterPos: scPos,
        scooterYaw: Math.PI,
        scooterPitch: 0,
        scooterVisible: true,
        clampClosed: locked,
        bayStage: locked ? 'locked' : 'detected',
        plugProgress: 0,
        isCharging: false,
        riderPos: [3.04, 0.31, 0.54],
        riderYaw: lerpAngle(Math.PI, -1.35, u),
        riderClip: 'idle_breathe',
        riderVisible: true,
        armIK: { leftTargetStation: leftGrip, rightTargetStation: rightGrip, leftWeight: release, rightWeight: release },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: true,
      };
    }

    // PHASE 4 (11.2 -> 15.8s): Walk around behind scooter cleanly along open front promenade to Kiosk Card Slot!
    if (t < 15.8) {
      const u = cruiseEase(11.2, 15.8, t);
      SCOOTER_TO_PAY_CURVE.getPointAt(u, TMP_A);
      SCOOTER_TO_PAY_CURVE.getTangentAt(u, TMP_T);
      const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
      const yaw = u > 0.88 ? lerpAngle(tanYaw, Math.PI, (u - 0.88) / 0.12) : tanYaw;
      return {
        scooterPos: [2.38, 0.33, 0.08],
        scooterYaw: Math.PI,
        scooterPitch: 0,
        scooterVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
        riderYaw: yaw,
        riderClip: u > 0.95 ? 'idle_breathe' : 'stroll',
        riderVisible: true,
        armIK: {},
        rightProp: u > 0.7 ? 'card' : 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: false,
      };
    }

    // PHASE 5 (15.8 -> 18.0s): PAY BY CREDIT CARD AT KIOSK CARD SLOT ([0.075, 1.18, 0.135])!
    if (t < 18.0) {
      const insertU = smoothstep(16.0, 16.8, t) * (1.0 - smoothstep(17.3, 17.9, t));
      const approved = t >= 16.95;
      return {
        scooterPos: [2.38, 0.33, 0.08],
        scooterYaw: Math.PI,
        scooterPitch: 0,
        scooterVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [0.06, 0.31, 0.56],
        riderYaw: Math.PI,
        riderClip: 'idle_breathe',
        riderVisible: true,
        armIK: { rightTargetStation: [0.075, 1.18, 0.135], rightWeight: Math.min(1, insertU * 1.4), torsoLean: insertU * 0.12 },
        rightProp: insertU > 0.55 ? 'none' : 'card',
        leftProp: 'none',
        payingAtKiosk: true,
        paymentApproved: approved,
        cardInsertDepth: insertU,
        ignoreScooterHitbox: false,
      };
    }

    // PHASE 6 (18.0 -> 21.0s): Walk to inner scooter charging port!
    if (t < 21.0) {
      const u = cruiseEase(18.0, 21.0, t);
      SCOOTER_PAY_TO_PORT_CURVE.getPointAt(u, TMP_A);
      SCOOTER_PAY_TO_PORT_CURVE.getTangentAt(u, TMP_T);
      const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
      const yaw = u > 0.85 ? lerpAngle(tanYaw, 1.72, (u - 0.85) / 0.15) : tanYaw;
      return {
        scooterPos: [2.38, 0.33, 0.08],
        scooterYaw: Math.PI,
        scooterPitch: 0,
        scooterVisible: true,
        clampClosed: true,
        bayStage: 'locked',
        plugProgress: 0,
        isCharging: false,
        riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
        riderYaw: yaw,
        riderClip: u > 0.95 ? 'idle_breathe' : 'stroll',
        riderVisible: true,
        armIK: {},
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: false,
      };
    }

    // PHASE 7 (21.0 -> 23.8s): BEND DOWN (knee crouch + waist lean), GRAB SCOOTER CABLE & PHYSICALLY INSERT PLUG INTO STEM PORT!
    if (t < 23.8) {
      const stepIn = smoothstep(21.0, 21.45, t);
      const plugU = smoothstep(21.7, 23.3, t);
      const plugged = plugU >= 0.98;
      const arcLift = Math.sin(plugU * Math.PI) * 0.08;
      const plugStation: [number, number, number] = [
        2.38 + THREE.MathUtils.lerp(-0.235, -0.048, plugU),
        0.30 + THREE.MathUtils.lerp(0.60, 0.56, plugU) + arcLift,
        0.08 + THREE.MathUtils.lerp(0.02, -0.14, plugU),
      ];
      const crouchW = smoothstep(21.05, 21.55, t) * (1.0 - smoothstep(23.35, 23.8, t));
      const reachW = smoothstep(21.15, 21.65, t) * (1.0 - smoothstep(23.35, 23.8, t));
      return {
        scooterPos: [2.38, 0.33, 0.08],
        scooterYaw: Math.PI,
        scooterPitch: 0,
        scooterVisible: true,
        clampClosed: true,
        bayStage: plugged ? 'charging' : 'locked',
        plugProgress: plugU,
        isCharging: plugged && !powerOutage,
        riderPos: [
          THREE.MathUtils.lerp(1.76, 1.82, stepIn),
          0.31,
          THREE.MathUtils.lerp(0.30, 0.12, stepIn),
        ],
        riderYaw: 1.70,
        riderClip: 'idle_breathe',
        riderVisible: true,
        armIK: {
          rightTargetStation: plugStation,
          rightWeight: reachW * 0.99,
          torsoLean: crouchW * 0.64,
          crouch: crouchW * 0.48,
        },
        rightProp: 'none',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        cardInsertDepth: 0,
        ignoreScooterHitbox: true,
      };
    }

    // PHASE 8 (t >= 23.8s): STOPS HERE CHARGING! Calm 1-handed natural palm phone hold!
    const stepBack = smoothstep(23.8, 24.8, t);
    return {
      scooterPos: [2.38, 0.33, 0.08],
      scooterYaw: Math.PI,
      scooterPitch: 0,
      scooterVisible: true,
      clampClosed: true,
      bayStage: 'charging',
      plugProgress: 1,
      isCharging: !powerOutage,
      riderPos: [
        THREE.MathUtils.lerp(1.82, 1.70, stepBack),
        0.31,
        THREE.MathUtils.lerp(0.12, 0.54, stepBack),
      ],
      riderYaw: lerpAngle(1.70, 1.94, stepBack),
      riderClip: 'idle_breathe',
      riderVisible: true,
      armIK: { rightTargetLocal: [-0.14, 1.18, 0.35], rightWeight: 0.96 },
      rightProp: 'phone',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: false,
    };
  }

  // ==================== SCOOTER LEAVE ANIMATION (Natural Forward Handlebar Grip + Smooth U-Turn!) ====================
  if (t < 2.0) {
    const unplugU = 1.0 - smoothstep(0.45, 1.75, t);
    const arcLift = Math.sin(unplugU * Math.PI) * 0.08;
    const plugStation: [number, number, number] = [
      2.38 + THREE.MathUtils.lerp(-0.235, -0.048, unplugU),
      0.30 + THREE.MathUtils.lerp(0.60, 0.56, unplugU) + arcLift,
      0.08 + THREE.MathUtils.lerp(0.02, -0.14, unplugU),
    ];
    const crouchW = smoothstep(0.05, 0.45, t) * (1.0 - smoothstep(1.75, 2.0, t));
    return {
      scooterPos: [2.38, 0.33, 0.08],
      scooterYaw: Math.PI,
      scooterPitch: 0,
      scooterVisible: true,
      clampClosed: true,
      bayStage: unplugU > 0.5 ? 'charging' : 'locked',
      plugProgress: unplugU,
      isCharging: false,
      riderPos: [THREE.MathUtils.lerp(1.70, 1.82, smoothstep(0.0, 0.4, t)), 0.31, THREE.MathUtils.lerp(0.54, 0.12, smoothstep(0.0, 0.4, t))],
      riderYaw: 1.70,
      riderClip: 'idle_breathe',
      riderVisible: true,
      armIK: { rightTargetStation: plugStation, rightWeight: 0.99, torsoLean: crouchW * 0.64, crouch: crouchW * 0.48 },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: false,
    };
  }
  if (t < 5.4) {
    const u = cruiseEase(2.0, 5.4, t);
    SCOOTER_LEAVE_AROUND_CURVE.getPointAt(u, TMP_A);
    SCOOTER_LEAVE_AROUND_CURVE.getTangentAt(u, TMP_T);
    const tanYaw = Math.atan2(TMP_T.x, TMP_T.z);
    const unlocked = t > 4.9;
    return {
      scooterPos: [2.38, 0.33, 0.08],
      scooterYaw: Math.PI,
      scooterPitch: 0,
      scooterVisible: true,
      clampClosed: !unlocked,
      bayStage: unlocked ? 'empty' : 'locked',
      plugProgress: 0,
      isCharging: false,
      riderPos: [TMP_A.x, TMP_A.y, TMP_A.z],
      riderYaw: u > 0.80 ? lerpAngle(tanYaw, -1.78, (u - 0.80) / 0.20) : tanYaw,
      riderClip: 'stroll',
      riderVisible: true,
      armIK: {},
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: false,
    };
  }
  // Phase 3 (5.4 -> 8.6s): Roll scooter gently backward down SOLID dual-lane ramp — rider walks on stone lane (x = +3.04)!
  if (t < 8.6) {
    const u = cruiseEase(5.4, 8.6, t, 0.16);
    const scZ = THREE.MathUtils.lerp(0.08, 2.86, u);
    const fY = getApproachFloorY(scZ - 0.38);
    const rY = getApproachFloorY(scZ + 0.38);
    const scY = (fY + rY) * 0.5 + 0.02;
    const pitch = Math.atan2(fY - rY, 0.76);
    const scPos: [number, number, number] = [2.38, scY, scZ];
    const riderZ = THREE.MathUtils.lerp(0.54, 2.84, u);
    const clearShift = smoothstep(0.0, 0.30, u);
    const leftGrip = transformHandleGrip(scPos, Math.PI, -pitch, [
      THREE.MathUtils.lerp(-0.06, -0.18, clearShift),
      THREE.MathUtils.lerp(0.92, 1.02, clearShift),
      THREE.MathUtils.lerp(-0.12, 0.28, clearShift),
    ]);
    const rightGrip = transformHandleGrip(scPos, Math.PI, -pitch, [
      THREE.MathUtils.lerp(0.08, 0.20, clearShift),
      THREE.MathUtils.lerp(0.92, 1.02, clearShift),
      THREE.MathUtils.lerp(-0.12, 0.28, clearShift),
    ]);
    return {
      scooterPos: scPos,
      scooterYaw: Math.PI,
      scooterPitch: -pitch,
      scooterVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [3.04, getApproachFloorY(riderZ), riderZ],
      riderYaw: -1.78,
      riderClip: 'stroll',
      riderVisible: true,
      armIK: { leftTargetStation: leftGrip, rightTargetStation: rightGrip, leftWeight: 0.90, rightWeight: 0.90 },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: true,
    };
  }
  // Phase 3.5 (8.6 -> 10.4s): Smooth 90-deg turning arc onto cycle lane facing East (+X), clear of TreePlanter_3!
  if (t < 10.4) {
    const u = smoothstep(8.6, 10.4, t);
    const scX = THREE.MathUtils.lerp(2.38, 2.66, u);
    const scZ = THREE.MathUtils.lerp(2.86, 3.42, u);
    const scYaw = THREE.MathUtils.lerp(Math.PI, Math.PI * 0.5, u);
    const scPos: [number, number, number] = [scX, -0.09, scZ];
    const fwdX = Math.sin(scYaw);
    const fwdZ = Math.cos(scYaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const latOffset = THREE.MathUtils.lerp(0.66, 0.44, u);
    const riderX = scX + rightX * latOffset - fwdX * 0.08;
    const riderZ = scZ + rightZ * latOffset - fwdZ * 0.08;
    const riderYaw = lerpAngle(-1.78, Math.PI * 0.5, u);
    const leftGrip = transformHandleGrip(scPos, scYaw, 0, [-0.18, 1.02, 0.28]);
    const rightGrip = transformHandleGrip(scPos, scYaw, 0, [0.20, 1.02, 0.28]);
    return {
      scooterPos: scPos,
      scooterYaw: scYaw,
      scooterPitch: 0,
      scooterVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [riderX, -0.11, riderZ],
      riderYaw,
      riderClip: 'stroll',
      riderVisible: true,
      armIK: { leftTargetStation: rightGrip, rightTargetStation: leftGrip, leftWeight: 0.90, rightWeight: 0.90 },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: true,
    };
  }
  // Phase 4 (10.4 -> 16.6s): Smooth stroll straight down cycle lane into hidden East Alley (clear of TreePlanter_3 & bollards)!
  if (t < 16.6) {
    const u = cruiseEase(10.4, 16.6, t);
    const scX = THREE.MathUtils.lerp(2.66, 10.8, u);
    const scPos: [number, number, number] = [scX, -0.09, 3.42];
    const scYaw = Math.PI * 0.5;
    const riderX = scX - 0.08;
    const riderZ = 3.42 + 0.44;
    const leftGrip = transformHandleGrip(scPos, scYaw, 0, [-0.18, 1.02, 0.28]);
    const rightGrip = transformHandleGrip(scPos, scYaw, 0, [0.20, 1.02, 0.28]);
    return {
      scooterPos: scPos,
      scooterYaw: scYaw,
      scooterPitch: 0,
      scooterVisible: true,
      clampClosed: false,
      bayStage: 'empty',
      plugProgress: 0,
      isCharging: false,
      riderPos: [riderX, -0.11, riderZ],
      riderYaw: Math.PI * 0.5,
      riderClip: 'stroll',
      riderVisible: true,
      armIK: { leftTargetStation: rightGrip, rightTargetStation: leftGrip, leftWeight: 0.90, rightWeight: 0.90 },
      rightProp: 'none',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      cardInsertDepth: 0,
      ignoreScooterHitbox: true,
    };
  }
  return {
    scooterPos: [10.8, -0.09, 3.24],
    scooterYaw: Math.PI * 0.5,
    scooterPitch: 0,
    scooterVisible: false,
    clampClosed: false,
    bayStage: 'empty',
    plugProgress: 0,
    isCharging: false,
    riderPos: [10.8, -0.11, 3.68],
    riderYaw: Math.PI * 0.5,
    riderClip: 'idle_breathe',
    riderVisible: false,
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
  powerOutage: boolean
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

    if (t < 8.2) {
      const u = cruiseEase(0.0, 8.2, t);
      LAPTOP_ENTRY_CURVE.getPointAt(u, TMP_A);
      LAPTOP_ENTRY_CURVE.getTangentAt(u, TMP_T);
      return {
        userPos: [TMP_A.x, getStationSurfaceY(TMP_A.x, TMP_A.z), TMP_A.z],
        userYaw: Math.atan2(TMP_T.x, TMP_T.z),
        userClip: u > 0.96 ? 'idle_breathe' : 'stroll',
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

    if (t < 9.6) {
      const placed = t >= 9.0;
      const reachW = smoothstep(8.2, 8.7, t) * (1.0 - smoothstep(9.1, 9.6, t));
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

    // 9.6 -> 12.2s: Step to Kiosk Cash Acceptor & PAY BY CASH (DZD Banknote into [-0.265, 1.19, 0.135])!
    if (t < 12.2) {
      const stepU = cruiseEase(9.6, 10.4, t);
      const insertU = smoothstep(10.5, 11.2, t) * (1.0 - smoothstep(11.6, 12.15, t));
      const approved = t >= 11.35;
      return {
        userPos: [THREE.MathUtils.lerp(-0.56, -0.24, stepU), 0.31, THREE.MathUtils.lerp(0.58, 0.52, stepU)],
        userYaw: lerpAngle(-2.02, Math.PI, stepU),
        userClip: stepU < 0.88 ? 'stroll' : 'idle_breathe',
        userVisible: true,
        laptopOnDesk: true,
        wallPlugProgress: 0,
        laptopPlugProgress: 0,
        isCharging: false,
        armIK: { rightTargetStation: [-0.265, 1.19, 0.135], rightWeight: Math.min(1, insertU * 1.45), torsoLean: insertU * 0.14 },
        rightProp: stepU < 0.8 ? 'cash' : insertU > 0.55 ? 'none' : 'cash',
        leftProp: 'none',
        payingAtKiosk: stepU > 0.7,
        paymentApproved: approved,
        cardInsertDepth: 0,
        cashInsertDepth: insertU,
        ignoreStoolHitbox: false,
      };
    }

    // 12.2 -> 15.0s: CROUCH & BEND FORWARD TO 220V WALL SOCKET, PHYSICALLY HOLD SCHUKO PLUG & PUSH STRAIGHT IN!
    if (t < 15.0) {
      const stepU = cruiseEase(12.2, 12.8, t);
      const plugU = smoothstep(13.1, 14.5, t);
      const plugZ = THREE.MathUtils.lerp(0.34, 0.14, plugU);
      const plugY = THREE.MathUtils.lerp(0.90, 0.80, plugU);
      const crouchW = smoothstep(12.6, 13.1, t) * (1.0 - smoothstep(14.55, 15.0, t));
      const reachW = smoothstep(12.75, 13.2, t) * (1.0 - smoothstep(14.55, 15.0, t));
      return {
        userPos: [THREE.MathUtils.lerp(-0.24, -0.22, stepU), 0.31, THREE.MathUtils.lerp(0.52, 0.56, stepU)],
        userYaw: Math.PI,
        userClip: stepU < 0.85 ? 'stroll' : 'idle_breathe',
        userVisible: true,
        laptopOnDesk: true,
        wallPlugProgress: plugU,
        laptopPlugProgress: 0,
        isCharging: false,
        armIK: {
          rightTargetStation: [-0.20, plugY, plugZ],
          rightWeight: reachW * 0.99,
          torsoLean: crouchW * 0.72,
          crouch: crouchW * 0.52,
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

    // 15.0 -> 17.4s: Step beside oak desk, LEAN IN & PHYSICALLY INSERT DC BARREL JACK INTO HIS LAPTOP!
    if (t < 17.4) {
      const stepU = cruiseEase(15.0, 15.7, t);
      const dcU = smoothstep(15.85, 17.05, t);
      const done = dcU >= 0.98;
      const tipPos: [number, number, number] = [
        THREE.MathUtils.lerp(-0.70, -0.92, dcU),
        THREE.MathUtils.lerp(0.96, 1.01, dcU),
        THREE.MathUtils.lerp(0.42, 0.39, dcU),
      ];
      const crouchW = smoothstep(15.5, 15.9, t) * (1.0 - smoothstep(17.05, 17.4, t));
      const reachW = smoothstep(15.55, 15.95, t) * (1.0 - smoothstep(17.05, 17.4, t));
      return {
        userPos: [THREE.MathUtils.lerp(-0.22, -0.58, stepU), 0.31, THREE.MathUtils.lerp(0.56, 0.48, stepU)],
        userYaw: lerpAngle(Math.PI, -2.02, stepU),
        userClip: stepU < 0.88 ? 'stroll' : 'idle_breathe',
        userVisible: true,
        laptopOnDesk: true,
        wallPlugProgress: 1,
        laptopPlugProgress: dcU,
        isCharging: done && !powerOutage,
        armIK: {
          rightTargetStation: tipPos,
          rightWeight: reachW * 0.99,
          torsoLean: crouchW * 0.38,
          crouch: crouchW * 0.16,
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

    if (t < 18.8) {
      const sitU = cruiseEase(17.4, 18.8, t);
      return {
        userPos: [THREE.MathUtils.lerp(-0.58, -1.12, sitU), 0.31, THREE.MathUtils.lerp(0.48, 0.78, sitU)],
        userYaw: lerpAngle(-2.02, 2.75, sitU),
        userClip: sitU > 0.65 ? 'sit_chair_idle' : 'stroll',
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
      userClip: 'idle_breathe',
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
      userClip: stepU < 0.85 ? 'stroll' : 'idle_breathe',
      userVisible: true,
      laptopOnDesk: true,
      wallPlugProgress: wallOut,
      laptopPlugProgress: 0,
      isCharging: false,
      armIK: {
        rightTargetStation: [-0.20, THREE.MathUtils.lerp(0.90, 0.80, wallOut), THREE.MathUtils.lerp(0.34, 0.14, wallOut)],
        rightWeight: 0.99,
        torsoLean: crouchW * 0.72,
        crouch: crouchW * 0.52,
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
      userClip: stepU < 0.85 ? 'stroll' : 'idle_breathe',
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
  if (t < 14.2) {
    const u = cruiseEase(6.0, 14.2, t);
    const revU = 1.0 - u;
    LAPTOP_ENTRY_CURVE.getPointAt(revU, TMP_A);
    LAPTOP_ENTRY_CURVE.getTangentAt(revU, TMP_T);
    TMP_T.negate();
    return {
      userPos: [TMP_A.x, getStationSurfaceY(TMP_A.x, TMP_A.z), TMP_A.z],
      userYaw: Math.atan2(TMP_T.x, TMP_T.z),
      userClip: 'stroll',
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
}

export function samplePhoneSequence(
  elapsed: number,
  mode: PhoneAnimMode,
  powerOutage: boolean
): PhoneSequenceFrame {
  const t = Math.max(0, elapsed);

  // ---------- MODE 1: Walk In -> Pay by Phone NFC -> Plug USB Cable -> Stop Charging! ----------
  if (mode === 'outlet') {
    if (t < 8.4) {
      const u = cruiseEase(0.0, 8.4, t);
      PHONE_OUTLET_CURVE.getPointAt(u, TMP_A);
      PHONE_OUTLET_CURVE.getTangentAt(u, TMP_T);
      return {
        userPos: [TMP_A.x, getStationSurfaceY(TMP_A.x, TMP_A.z), TMP_A.z],
        userYaw: Math.atan2(TMP_T.x, TMP_T.z),
        userClip: u > 0.96 ? 'idle_breathe' : 'stroll',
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

    // 8.4 -> 10.4s: PAY AT KIOSK NFC PAD USING HER PHONE ([0.245, 1.18, 0.135])!
    if (t < 10.4) {
      const tapU = smoothstep(8.6, 9.4, t) * (1.0 - smoothstep(9.9, 10.35, t));
      const approved = t >= 9.55;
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
        armIK: { rightTargetStation: [0.245, 1.18, 0.135], rightWeight: Math.min(1, tapU * 1.4), torsoLean: tapU * 0.10 },
        rightProp: 'phone',
        leftProp: 'none',
        payingAtKiosk: true,
        paymentApproved: approved,
        payingAtLocker: false,
        lockerPaymentApproved: false,
      };
    }

    // 10.4 -> 13.2s: CROUCH & BEND FORWARD TO USB OUTLET, PHYSICALLY HOLD USB PLUG IN LEFT HAND & PUSH STRAIGHT INTO KIOSK PORT!
    if (t < 13.2) {
      const plugU = smoothstep(10.8, 12.6, t);
      const plugged = plugU >= 0.98;
      const plugZ = THREE.MathUtils.lerp(0.32, 0.14, plugU);
      const plugY = THREE.MathUtils.lerp(0.90, 0.80, plugU);
      const crouchW = smoothstep(10.4, 10.9, t) * (1.0 - smoothstep(12.65, 13.2, t));
      const reachW = smoothstep(10.5, 10.95, t) * (1.0 - smoothstep(12.65, 13.2, t));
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
          leftTargetStation: [0.20, plugY, plugZ],
          rightTargetLocal: [-0.14, 1.12, 0.30],
          leftWeight: reachW * 0.99,
          rightWeight: 0.92,
          torsoLean: crouchW * 0.68,
          crouch: crouchW * 0.48,
        },
        rightProp: 'phone',
        leftProp: 'none',
        payingAtKiosk: false,
        paymentApproved: false,
        payingAtLocker: false,
        lockerPaymentApproved: false,
      };
    }

    const stepBack = cruiseEase(13.2, 14.3, t);
    return {
      userPos: [
        THREE.MathUtils.lerp(0.24, 0.88, stepBack),
        0.31,
        THREE.MathUtils.lerp(0.54, 0.78, stepBack),
      ],
      userYaw: lerpAngle(-3.04, -2.52, stepBack),
      userClip: stepBack < 0.88 ? 'stroll' : 'idle_breathe',
      userVisible: true,
      usbPlugProgress: 1,
      usbCharging: !powerOutage,
      lockerDoorOpen: false,
      slot0Borrowed: false,
      holdingPowerBank: false,
      powerBankCharging: false,
      armIK: { rightTargetLocal: [-0.14, 1.18, 0.35], rightWeight: 0.96 },
      rightProp: 'phone',
      leftProp: 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // ---------- DEDICATED POWER BANK LOCKER SEQUENCE (DOOR OPENS WIDE BEFORE ARM REACHES IN — ZERO GLASS PHASING!) ----------
  if (t < 6.6) {
    const u = cruiseEase(0.0, 6.6, t);
    PHONE_LOCKER_CURVE.getPointAt(u, TMP_A);
    PHONE_LOCKER_CURVE.getTangentAt(u, TMP_T);
    return {
      userPos: [TMP_A.x, getStationSurfaceY(TMP_A.x, TMP_A.z), TMP_A.z],
      userYaw: Math.atan2(TMP_T.x, TMP_T.z),
      userClip: u > 0.96 ? 'idle_breathe' : 'stroll',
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

  // 6.6 -> 8.6s: PAY BY TAPPING CREDIT CARD ON POWER BANK LOCKER READER ([3.98, 1.60, -0.05])!
  if (t < 8.6) {
    const tapU = smoothstep(6.8, 7.6, t) * (1.0 - smoothstep(8.1, 8.55, t));
    const approved = t >= 7.75;
    return {
      userPos: [3.82, 0.31, 0.68],
      userYaw: Math.PI,
      userClip: 'idle_breathe',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: approved, // Glass door begins swinging WIDE OPEN (-144 deg) to the far left!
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

  // 8.6 -> 11.8s: STEP CLOSE TO OPEN LOCKER ([3.66, 0.44]), LEAN IN & PHYSICALLY GRAB POWER BANK #1 WITH LEFT HAND!
  if (t < 11.8) {
    const doorOpen = t <= 11.30; // Door stays wide open until arm is 100% retracted!
    const taken = t >= 10.10;
    const stepIn = smoothstep(8.7, 9.15, t) * (1.0 - smoothstep(10.85, 11.35, t));
    const reachW = smoothstep(9.05, 9.85, t) * (1.0 - smoothstep(10.25, 10.95, t));
    return {
      userPos: [
        THREE.MathUtils.lerp(3.82, 3.66, stepIn),
        0.31,
        THREE.MathUtils.lerp(0.68, 0.44, stepIn),
      ],
      userYaw: Math.PI,
      userClip: 'idle_breathe',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: doorOpen,
      slot0Borrowed: taken,
      holdingPowerBank: taken,
      powerBankCharging: false,
      armIK: { leftTargetStation: [3.48, 1.38, -0.06], leftWeight: reachW * 0.99, torsoLean: reachW * 0.28 },
      rightProp: taken ? 'phone' : 'none',
      leftProp: taken ? 'powerbank' : 'none',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // 11.8 -> 13.2s: Step out cleanly to sunlit courtyard edge holding Power Bank (L hand) + Phone (R hand)!
  if (t < 13.2) {
    const u = cruiseEase(11.8, 13.2, t);
    return {
      userPos: [
        THREE.MathUtils.lerp(3.82, 3.66, u),
        0.31,
        THREE.MathUtils.lerp(0.68, 1.24, u),
      ],
      userYaw: lerpAngle(Math.PI, -0.35, u),
      userClip: u > 0.85 ? 'idle_breathe' : 'stroll',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      slot0Borrowed: true,
      holdingPowerBank: true,
      powerBankCharging: u > 0.6,
      armIK: { leftTargetLocal: [0.16, 1.14, 0.33], rightTargetLocal: [-0.14, 1.18, 0.35], leftWeight: 0.9, rightWeight: 0.92 },
      rightProp: 'phone',
      leftProp: 'powerbank',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // 13.2 -> 18.6s: CHARGING HER SMARTPHONE USING THE BORROWED POWER BANK!
  if (t < 18.6) {
    return {
      userPos: [3.66, 0.31, 1.24],
      userYaw: -0.35,
      userClip: 'idle_breathe',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      slot0Borrowed: true,
      holdingPowerBank: true,
      powerBankCharging: !powerOutage,
      armIK: { leftTargetLocal: [0.16, 1.14, 0.33], rightTargetLocal: [-0.14, 1.18, 0.35], leftWeight: 0.92, rightWeight: 0.92 },
      rightProp: 'phone',
      leftProp: 'powerbank',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // 18.6 -> 20.0s: Done charging! Walk cleanly back to [3.82, 0.31, 0.68] to return Power Bank #1!
  if (t < 20.0) {
    const u = cruiseEase(18.6, 20.0, t);
    return {
      userPos: [
        THREE.MathUtils.lerp(3.66, 3.82, u),
        0.31,
        THREE.MathUtils.lerp(1.24, 0.68, u),
      ],
      userYaw: lerpAngle(-0.35, Math.PI, u),
      userClip: u > 0.88 ? 'idle_breathe' : 'stroll',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: false,
      slot0Borrowed: true,
      holdingPowerBank: true,
      powerBankCharging: false,
      armIK: { leftTargetLocal: [0.15, 1.08, 0.28], leftWeight: 0.85 },
      rightProp: 'none',
      leftProp: 'powerbank',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // 20.0 -> 23.4s: Open door WIDE FIRST -> Step close ([3.66, 0.44]), lean in & PHYSICALLY PLACE POWER BANK BACK IN SLOT #1!
  if (t < 23.4) {
    const doorOpen = t >= 20.05 && t <= 22.90;
    const returned = t >= 21.65;
    const stepIn = smoothstep(20.45, 20.9, t) * (1.0 - smoothstep(22.45, 22.95, t));
    const reachW = smoothstep(20.85, 21.45, t) * (1.0 - smoothstep(21.85, 22.55, t));
    return {
      userPos: [
        THREE.MathUtils.lerp(3.82, 3.66, stepIn),
        0.31,
        THREE.MathUtils.lerp(0.68, 0.44, stepIn),
      ],
      userYaw: Math.PI,
      userClip: 'idle_breathe',
      userVisible: true,
      usbPlugProgress: 0,
      usbCharging: false,
      lockerDoorOpen: doorOpen,
      slot0Borrowed: !returned,
      holdingPowerBank: !returned,
      powerBankCharging: false,
      armIK: { leftTargetStation: [3.48, 1.38, -0.06], leftWeight: reachW * 0.99, torsoLean: reachW * 0.28 },
      rightProp: 'none',
      leftProp: returned ? 'none' : 'powerbank',
      payingAtKiosk: false,
      paymentApproved: false,
      payingAtLocker: false,
      lockerPaymentApproved: false,
    };
  }

  // 23.4 -> 30.0s: Walks naturally down the right 3-step travertine stairs back into the hidden East Side Alley!
  if (t < 30.0) {
    const u = cruiseEase(23.4, 30.0, t);
    const revU = 1.0 - u;
    PHONE_LOCKER_CURVE.getPointAt(revU, TMP_A);
    PHONE_LOCKER_CURVE.getTangentAt(revU, TMP_T);
    TMP_T.negate();
    return {
      userPos: [TMP_A.x, getStationSurfaceY(TMP_A.x, TMP_A.z), TMP_A.z],
      userYaw: Math.atan2(TMP_T.x, TMP_T.z),
      userClip: 'stroll',
      userVisible: true,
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
