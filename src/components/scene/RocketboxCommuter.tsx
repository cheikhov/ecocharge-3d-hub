import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { easing } from 'maath';
import {
  Avatar,
  AvatarAnimator,
  ClipSet,
  clipInfo,
  clipSkeletonFor,
  loadAvatar,
  loadClipSet,
} from 'rocketbox-threejs';

// Verified native root-motion speeds (m/s) parsed directly from public/models/avatars/rocketbox-anims-*.glb
const CLIP_NATIVE_SPEEDS: Record<'male' | 'female', { stroll: number; walk: number }> = {
  male: { stroll: 0.693, walk: 1.012 },
  female: { stroll: 0.926, walk: 1.214 },
};

function isLocomotionClip(clip: RocketboxClipName): boolean {
  return clip === 'walk' || clip === 'stroll';
}

function clipHasLegTracks(clip: THREE.AnimationClip): boolean {
  for (let i = 0; i < clip.tracks.length; i++) {
    const n = clip.tracks[i].name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (n.includes('bip01lthigh') || n.includes('bip01rthigh')) return true;
  }
  return false;
}

function resolveClipWithFallback(
  clipSet: ClipSet,
  avatar: Avatar,
  requested: RocketboxClipName
): { clip: THREE.AnimationClip | undefined; resolvedName: RocketboxClipName } {
  if (isLocomotionClip(requested)) {
    const primary = clipSet.clipFor(requested, avatar);
    if (primary) return { clip: primary, resolvedName: requested };
    const altName: RocketboxClipName = requested === 'stroll' ? 'walk' : 'stroll';
    const alt = clipSet.clipFor(altName, avatar);
    if (alt) return { clip: alt, resolvedName: altName };
  } else {
    const direct = clipSet.clipFor(requested, avatar);
    if (direct) return { clip: direct, resolvedName: requested };
  }
  const breathe = clipSet.clipFor('idle_breathe', avatar);
  if (breathe) return { clip: breathe, resolvedName: 'idle_breathe' };
  const idle = clipSet.clipFor('idle', avatar);
  return { clip: idle, resolvedName: 'idle' };
}

function pickOptimalLocomotionClip(
  speed: number,
  current: RocketboxClipName,
  skeleton: 'male' | 'female'
): 'stroll' | 'walk' {
  const strollSpeed = CLIP_NATIVE_SPEEDS[skeleton].stroll;
  // Hysteresis prevents clip flickering around the stroll/walk transition speed
  if (current === 'walk') {
    return speed < strollSpeed * 1.02 ? 'stroll' : 'walk';
  }
  return speed > strollSpeed * 1.20 ? 'walk' : 'stroll';
}

export type RocketboxAvatarId =
  | 'Male_Adult_04'
  | 'Male_Adult_08'
  | 'Female_Adult_06'
  | 'Female_Adult_14';

export type RocketboxClipName =
  | 'idle'
  | 'idle_breathe'
  | 'idle_look_around'
  | 'listen'
  | 'sit_chair_idle'
  | 'sit_table_idle'
  | 'walk'
  | 'stroll'
  | 'walk_stop'
  | 'work_table'
  | 'phone_text'
  | 'knock_door';

export type RightHandProp = 'none' | 'phone' | 'card' | 'cash' | 'charger' | 'powerbank';
export type LeftHandProp = 'none' | 'laptop' | 'powerbank' | 'phone';

export interface ArmIKCommand {
  /** Target in Station Local Space (same parent group as the commuter!) */
  leftTargetStation?: [number, number, number] | null;
  rightTargetStation?: [number, number, number] | null;
  /** Target in Commuter Local Space (relative to avatar feet & yaw) */
  leftTargetLocal?: [number, number, number] | null;
  rightTargetLocal?: [number, number, number] | null;
  /** 0..1 blend weight for left & right arms */
  leftWeight?: number;
  rightWeight?: number;
  /** Natural forward waist/spine lean (radians, e.g. 0.08 pushing bike, 0.65 bending down to plug in) */
  torsoLean?: number;
  /** Natural knee-bend squat angle (radians, 0..0.60) so hips drop & hands physically reach low sockets! */
  crouch?: number;
  /** Natural upper-spine & head yaw turn-in (radians, +left / -right) when steering a bike or scooter into a curve! */
  headTurn?: number;
  /** Natural upper-torso yaw turn (radians, +left / -right) so arms reach both handlebar grips cleanly while legs walk straight! */
  spineYaw?: number;
  /** Outward thigh splay angle (radians, e.g. 0.22 when straddling an e-bike saddle) */
  thighSpread?: number;
}

export interface HandPropsCommand {
  rightProp?: RightHandProp;
  leftProp?: LeftHandProp;
  phoneGlowColor?: string;
}

export interface CommuterFrameAPI {
  switchClip: (nextClip: RocketboxClipName) => void;
  setArmIK: (cmd: ArmIKCommand) => void;
  setHandProps: (cmd: HandPropsCommand) => void;
  getLeftHandWorld: (out: THREE.Vector3) => boolean;
  getRightHandWorld: (out: THREE.Vector3) => boolean;
}

const avatarPromiseCache = new Map<string, Promise<Avatar>>();
const clipSetPromiseCache = new Map<'male' | 'female', Promise<ClipSet>>();
let preloadPromise: Promise<void> | null = null;

function getCachedAvatar(id: RocketboxAvatarId): Promise<Avatar> {
  const url = `/models/avatars/${id}.low.glb`;
  let p = avatarPromiseCache.get(url);
  if (!p) {
    p = loadAvatar(url, { castShadow: true, receiveShadow: true });
    avatarPromiseCache.set(url, p);
  }
  return p;
}

function getCachedClipSet(skeleton: 'male' | 'female'): Promise<ClipSet> {
  let p = clipSetPromiseCache.get(skeleton);
  if (!p) {
    p = loadClipSet(`/models/avatars/rocketbox-anims-${skeleton}.glb`);
    clipSetPromiseCache.set(skeleton, p);
  }
  return p;
}

export function preloadAllRocketboxAvatars(): Promise<void> {
  if (!preloadPromise) {
    preloadPromise = Promise.all([
      getCachedAvatar('Male_Adult_04'),
      getCachedAvatar('Male_Adult_08'),
      getCachedAvatar('Female_Adult_06'),
      getCachedAvatar('Female_Adult_14'),
      getCachedClipSet('male'),
      getCachedClipSet('female'),
    ])
      .then(() => undefined)
      .catch(() => undefined);
  }
  return preloadPromise;
}

if (typeof window !== 'undefined') {
  preloadAllRocketboxAvatars();
}

// Scratch math objects for zero-GC 60fps 2-bone IK solving
const V_S = new THREE.Vector3();
const V_E = new THREE.Vector3();
const V_H = new THREE.Vector3();
const V_T = new THREE.Vector3();
const V_ST = new THREE.Vector3();
const V_CUR = new THREE.Vector3();
const V_DES = new THREE.Vector3();
const V_POLE = new THREE.Vector3();
const V_BEND = new THREE.Vector3();
const V_E_DES = new THREE.Vector3();
const V_DIR_T = new THREE.Vector3();
const Q_DELTA_W = new THREE.Quaternion();
const Q_PARENT_W = new THREE.Quaternion();
const Q_BONE_W = new THREE.Quaternion();
const Q_TARGET_L = new THREE.Quaternion();
const Q_HAND_W = new THREE.Quaternion();
const M_BASIS = new THREE.Matrix4();
const V_EYES_W = new THREE.Vector3();
const V_HAND_W = new THREE.Vector3();
const V_BASIS_X = new THREE.Vector3();
const V_BASIS_Y = new THREE.Vector3();
const V_BASIS_Z = new THREE.Vector3();
const V_UP_W = new THREE.Vector3(0, 1, 0);
const Q_CURL = new THREE.Quaternion();
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const V_FWD_W = new THREE.Vector3();
const V_RIGHT_W = new THREE.Vector3();
const Q_LEAN_W = new THREE.Quaternion();

/**
 * Orients a Bip01 Hand bone cleanly in world space using an orthonormal basis
 * so palm (+Y) and thumb/top (+Z on R hand, -Z on L hand) point naturally!
 */
function orientHandBoneWorld(
  hand: THREE.Object3D,
  desiredPalmWorld: THREE.Vector3,
  desiredZWorld: THREE.Vector3,
  weight: number
) {
  if (!hand.parent || weight <= 0.01) return;
  V_BASIS_Y.copy(desiredPalmWorld).normalize();
  V_BASIS_Z.copy(desiredZWorld).addScaledVector(V_BASIS_Y, -desiredZWorld.dot(V_BASIS_Y));
  if (V_BASIS_Z.lengthSq() < 1e-4) {
    V_BASIS_Z.set(0, 0, 1);
  } else {
    V_BASIS_Z.normalize();
  }
  // Right-handed basis: X = Y × Z
  V_BASIS_X.crossVectors(V_BASIS_Y, V_BASIS_Z).normalize();
  V_BASIS_Z.crossVectors(V_BASIS_X, V_BASIS_Y).normalize();

  M_BASIS.makeBasis(V_BASIS_X, V_BASIS_Y, V_BASIS_Z);
  Q_HAND_W.setFromRotationMatrix(M_BASIS);

  hand.parent.updateMatrixWorld(true);
  hand.parent.getWorldQuaternion(Q_PARENT_W);
  Q_TARGET_L.copy(Q_PARENT_W).invert().multiply(Q_HAND_W);
  hand.quaternion.slerp(Q_TARGET_L, THREE.MathUtils.clamp(weight, 0, 1));
  hand.updateMatrixWorld(true);
}

interface FingerBoneSet {
  base: THREE.Object3D[];
  mid: THREE.Object3D[];
  tip: THREE.Object3D[];
  thumbMid: THREE.Object3D | null;
  thumbTip: THREE.Object3D | null;
  restQuats: Map<THREE.Object3D, THREE.Quaternion>;
}

function curlHandFingers(fingers: FingerBoneSet, baseRad: number, midRad: number, tipRad: number, thumbRad: number) {
  const apply = (b: THREE.Object3D, rad: number) => {
    const rest = fingers.restQuats.get(b);
    if (!rest) return;
    Q_CURL.setFromAxisAngle(Z_AXIS, rad);
    b.quaternion.copy(rest).multiply(Q_CURL);
  };
  for (const b of fingers.base) apply(b, baseRad);
  for (const b of fingers.mid) apply(b, midRad);
  for (const b of fingers.tip) apply(b, tipRad);
  if (fingers.thumbMid) apply(fingers.thumbMid, thumbRad);
  if (fingers.thumbTip) apply(fingers.thumbTip, thumbRad * 0.75);
}

function resetHandFingers(fingers: FingerBoneSet) {
  fingers.restQuats.forEach((rest, b) => {
    b.quaternion.copy(rest);
  });
}

/**
 * World-space analytical 2-bone IK arm solver.
 * Works identically on any 3dsMax/Bip01 bone axis convention without needing guessed Euler offsets!
 */
function solveTwoBoneArmIK(
  upper: THREE.Object3D,
  fore: THREE.Object3D,
  hand: THREE.Object3D,
  targetWorld: THREE.Vector3,
  poleWorldDir: THREE.Vector3,
  weight: number
) {
  if (weight <= 0.01) return;
  const w = THREE.MathUtils.clamp(weight, 0, 1);

  upper.updateMatrixWorld(true);
  upper.getWorldPosition(V_S);
  fore.getWorldPosition(V_E);
  hand.getWorldPosition(V_H);

  const l1 = V_S.distanceTo(V_E);
  const l2 = V_E.distanceTo(V_H);
  if (l1 < 0.05 || l2 < 0.05) return;

  V_ST.subVectors(targetWorld, V_S);
  const rawDist = V_ST.length();
  if (rawDist < 0.02) return;

  const maxReach = (l1 + l2) * 0.985;
  const minReach = Math.abs(l1 - l2) + 0.04;
  const d = THREE.MathUtils.clamp(rawDist, minReach, maxReach);
  V_DIR_T.copy(V_ST).divideScalar(rawDist);

  // Law of cosines for shoulder angle alpha
  const cosAlpha = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  // Orthogonalize elbow pole vector relative to shoulder->target axis
  V_POLE.copy(poleWorldDir).normalize();
  V_BEND.copy(V_POLE).addScaledVector(V_DIR_T, -V_POLE.dot(V_DIR_T));
  if (V_BEND.lengthSq() < 1e-4) {
    V_BEND.set(0, -1, 0);
  } else {
    V_BEND.normalize();
  }

  // Desired world elbow position
  V_E_DES.copy(V_S)
    .addScaledVector(V_DIR_T, l1 * cosAlpha)
    .addScaledVector(V_BEND, l1 * sinAlpha);

  // Step 1: Rotate upperArm so current S->E aligns with S->E_DES
  V_CUR.subVectors(V_E, V_S).normalize();
  V_DES.subVectors(V_E_DES, V_S).normalize();
  Q_DELTA_W.setFromUnitVectors(V_CUR, V_DES);
  if (upper.parent) {
    upper.parent.getWorldQuaternion(Q_PARENT_W);
    upper.getWorldQuaternion(Q_BONE_W);
    Q_BONE_W.premultiply(Q_DELTA_W);
    Q_TARGET_L.copy(Q_PARENT_W).invert().multiply(Q_BONE_W);
    upper.quaternion.slerp(Q_TARGET_L, w);
  }

  // Step 2: Re-evaluate forearm & hand world positions, rotate forearm to aim hand right at targetWorld!
  upper.updateMatrixWorld(true);
  fore.getWorldPosition(V_E);
  hand.getWorldPosition(V_H);
  V_CUR.subVectors(V_H, V_E).normalize();
  V_DES.subVectors(targetWorld, V_E).normalize();
  Q_DELTA_W.setFromUnitVectors(V_CUR, V_DES);
  if (fore.parent) {
    fore.parent.getWorldQuaternion(Q_PARENT_W);
    fore.getWorldQuaternion(Q_BONE_W);
    Q_BONE_W.premultiply(Q_DELTA_W);
    Q_TARGET_L.copy(Q_PARENT_W).invert().multiply(Q_BONE_W);
    fore.quaternion.slerp(Q_TARGET_L, w);
  }
  fore.updateMatrixWorld(true);
}

interface AttachedHandMeshes {
  phone: THREE.Group;
  phoneL: THREE.Group;
  phoneScreenMat: THREE.MeshStandardMaterial;
  phoneLScreenMat: THREE.MeshStandardMaterial;
  card: THREE.Group;
  cash: THREE.Group;
  charger: THREE.Group;
  laptop: THREE.Group;
  powerBank: THREE.Group;
  powerBankR: THREE.Group;
}

function buildHandPropMeshes(): AttachedHandMeshes {
  // Exact Bip01 R Hand local axes (verified from Male_Adult_04.low.glb):
  //   +X = wrist -> fingertips (palm center x = +0.068)
  //   +Y = PALM FACE normal (fingers curl toward +Y via +rotZ!)
  //   +Z = pinky (-0.04) -> thumb/top (+0.032)

  // 1. Anatomically Seated Smartphone resting squarely INSIDE Bip01 R Hand cupped palm (+Y = screen facing user!)
  const phone = new THREE.Group();
  phone.position.set(0.068, 0.022, 0.016);
  const phoneBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.070, 0.0085, 0.144),
    new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.85, roughness: 0.2 })
  );
  phoneBody.castShadow = true;
  phone.add(phoneBody);
  const phoneScreenMat = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    emissive: '#22c55e',
    emissiveIntensity: 1.65,
    toneMapped: false,
  });
  // Glowing screen sits on +Y face (out of palm, straight toward user's eyes!)
  const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.062, 0.132), phoneScreenMat);
  phoneScreen.position.set(0, 0.0048, 0);
  phoneScreen.rotation.set(-Math.PI / 2, 0, 0);
  phone.add(phoneScreen);
  // Subtle camera island on -Y back resting near palm
  const phoneCam = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, 0.003, 0.028),
    new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.9, roughness: 0.18 })
  );
  phoneCam.position.set(-0.016, -0.0052, 0.046);
  phone.add(phoneCam);
  phone.visible = false;

  // 2. Contactless Gold/Emerald Credit Card (pinched cleanly between thumb & index fingertips!)
  const card = new THREE.Group();
  card.position.set(0.105, 0.018, 0.014);
  const cardBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.086, 0.0028, 0.054),
    new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.82, roughness: 0.22 })
  );
  cardBody.castShadow = true;
  card.add(cardBody);
  const cardChip = new THREE.Mesh(
    new THREE.BoxGeometry(0.015, 0.0036, 0.012),
    new THREE.MeshStandardMaterial({ color: '#fef08a', metalness: 0.92, roughness: 0.15 })
  );
  cardChip.position.set(0.018, 0.0005, 0.0);
  card.add(cardChip);
  card.visible = false;

  // 2B. Algerian Dinar Banknote (200 DA emerald cash bill pinched cleanly in right hand!)
  const cash = new THREE.Group();
  cash.position.set(0.105, 0.018, 0.012);
  const billBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.112, 0.002, 0.062),
    new THREE.MeshStandardMaterial({ color: '#34d399', roughness: 0.65, metalness: 0.06 })
  );
  billBody.castShadow = true;
  cash.add(billBody);
  const billBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.0026, 0.062),
    new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.45, metalness: 0.35 })
  );
  billBand.position.set(0.022, 0.0002, 0);
  cash.add(billBand);
  cash.visible = false;

  // 3. Personal Black AC Laptop Charger Brick (cradled neatly inside Bip01 R Hand palm!)
  const charger = new THREE.Group();
  charger.position.set(0.068, 0.028, 0.0);
  const brick = new THREE.Mesh(
    new THREE.BoxGeometry(0.054, 0.034, 0.098),
    new THREE.MeshStandardMaterial({ color: '#151b24', metalness: 0.45, roughness: 0.42 })
  );
  brick.castShadow = true;
  charger.add(brick);
  charger.visible = false;

  // 4. Folded Space-Gray Aluminum Laptop (tucked naturally against hip in Bip01 L Hand!)
  const laptop = new THREE.Group();
  laptop.position.set(0.052, 0.012, 0.055);
  laptop.rotation.set(0.08, 0.10, 0.06);
  const lapBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.018, 0.32),
    new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.78, roughness: 0.30 })
  );
  lapBody.castShadow = true;
  laptop.add(lapBody);
  const lapLogo = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.020, 0.04),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.9, roughness: 0.22 })
  );
  laptop.add(lapLogo);
  laptop.visible = false;

  // 5. Borrowed ECOCHARGE Portable Power Bank (cradled squarely inside Bip01 L Hand cupped palm!)
  const powerBank = new THREE.Group();
  powerBank.position.set(0.068, 0.028, -0.010);
  const pbBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.078, 0.032, 0.158),
    new THREE.MeshStandardMaterial({ color: '#252d38', metalness: 0.84, roughness: 0.28 })
  );
  pbBody.castShadow = true;
  powerBank.add(pbBody);
  const pbCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.074, 0.028, 0.012),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.9, roughness: 0.2 })
  );
  pbCap.position.set(0, 0, -0.082);
  powerBank.add(pbCap);
  const pbLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.004, 0.082),
    new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#22c55e',
      emissiveIntensity: 2.2,
      toneMapped: false,
    })
  );
  pbLed.position.set(0.018, 0.017, 0);
  powerBank.add(pbLed);
  powerBank.visible = false;

  const powerBankR = powerBank.clone(true);
  powerBankR.position.set(0.068, 0.028, 0.010);
  powerBankR.visible = false;

  const phoneL = phone.clone(true);
  phoneL.position.set(0.068, 0.022, -0.016);
  const phoneLScreenMat = phoneScreenMat.clone();
  phoneL.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.material === phoneScreenMat) m.material = phoneLScreenMat;
  });
  phoneL.visible = false;

  return { phone, phoneL, phoneScreenMat, phoneLScreenMat, card, cash, charger, laptop, powerBank, powerBankR };
}

export interface RocketboxCommuterProps {
  avatarId: RocketboxAvatarId;
  clipName: RocketboxClipName;
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  timeOffset?: number;
  fallback?: React.ReactNode;
  onFrameUpdate?: (
    group: THREE.Group,
    api: CommuterFrameAPI,
    delta: number,
    elapsedTime: number
  ) => void;
}

export const RocketboxCommuter: React.FC<RocketboxCommuterProps> = React.memo(({
  avatarId,
  clipName,
  position,
  rotationY = 0,
  scale = 1,
  timeOffset = 0,
  fallback = null,
  onFrameUpdate,
}) => {
  const [instance, setInstance] = useState<Avatar | null>(null);
  const groupRef = useRef<THREE.Group>(null);
  const animatorRef = useRef<AvatarAnimator | null>(null);
  const activeActionRef = useRef<THREE.AnimationAction | null>(null);
  const clipSetRef = useRef<ClipSet | null>(null);
  const avatarObjRef = useRef<Avatar | null>(null);
  const currentClipRef = useRef<RocketboxClipName>(clipName);
  const desiredClipRef = useRef<RocketboxClipName>(clipName);
  const skeletonRef = useRef<'male' | 'female'>(avatarId.startsWith('Female') ? 'female' : 'male');
  const activeClipNativeSpeedRef = useRef<number>(
    avatarId.startsWith('Female') ? CLIP_NATIVE_SPEEDS.female.walk : CLIP_NATIVE_SPEEDS.male.walk
  );
  const activeClipHasLegTracksRef = useRef(true);
  const initializedRef = useRef(false);
  const prevPosRef = useRef<{ x: number; y: number; z: number; valid: boolean }>({ x: position[0], y: position[1], z: position[2], valid: false });
  const smoothSpeedRef = useRef(0);
  const smoothClimbVyRef = useRef(0);
  const smoothTimeScaleRef = useRef(1);
  const smoothDirSignRef = useRef<1 | -1>(1);
  const gaitPhaseRef = useRef(0);
  const idleHoldTimeRef = useRef(0);
  const walkOverrideActiveRef = useRef(false);
  const smoothLeanRef = useRef(0);
  const smoothCrouchRef = useRef(0);
  const smoothHeadTurnRef = useRef(0);
  const smoothSpineYawRef = useRef(0);
  const innerGroupRef = useRef<THREE.Group>(null);
  const smoothYawRef = useRef(rotationY);
  const yawInitRef = useRef(false);

  const bonesRef = useRef<{
    spine: THREE.Object3D | null;
    spine1: THREE.Object3D | null;
    head: THREE.Object3D | null;
    lThigh: THREE.Object3D | null;
    lCalf: THREE.Object3D | null;
    lFoot: THREE.Object3D | null;
    rThigh: THREE.Object3D | null;
    rCalf: THREE.Object3D | null;
    rFoot: THREE.Object3D | null;
    rUpper: THREE.Object3D | null;
    rFore: THREE.Object3D | null;
    rHand: THREE.Object3D | null;
    lUpper: THREE.Object3D | null;
    lFore: THREE.Object3D | null;
    lHand: THREE.Object3D | null;
    rFingers: FingerBoneSet;
    lFingers: FingerBoneSet;
  }>({
    spine: null,
    spine1: null,
    head: null,
    lThigh: null,
    lCalf: null,
    lFoot: null,
    rThigh: null,
    rCalf: null,
    rFoot: null,
    rUpper: null,
    rFore: null,
    rHand: null,
    lUpper: null,
    lFore: null,
    lHand: null,
    rFingers: { base: [], mid: [], tip: [], thumbMid: null, thumbTip: null, restQuats: new Map() },
    lFingers: { base: [], mid: [], tip: [], thumbMid: null, thumbTip: null, restQuats: new Map() },
  });

  const smoothLeftTargetRef = useRef(new THREE.Vector3());
  const smoothRightTargetRef = useRef(new THREE.Vector3());
  const smoothLeftInitRef = useRef(false);
  const smoothRightInitRef = useRef(false);

  const handPropsMeshesRef = useRef<AttachedHandMeshes | null>(null);
  const activeHandPropsRef = useRef<{ rightProp: RightHandProp; leftProp: LeftHandProp }>({
    rightProp: 'none',
    leftProp: 'none',
  });
  const ikCmdRef = useRef<ArmIKCommand>({});
  const calmSnapshotClipRef = useRef<string>('');
  const calmPoseQuatsRef = useRef<Map<THREE.Object3D, THREE.Quaternion>>(new Map());

  const captureCalmSnapshot = useCallback((clipTag: string) => {
    const bones = bonesRef.current;
    const map = new Map<THREE.Object3D, THREE.Quaternion>();
    const list: Array<THREE.Object3D | null> = [
      bones.spine, bones.spine1, bones.head,
      bones.lThigh, bones.lCalf, bones.lFoot,
      bones.rThigh, bones.rCalf, bones.rFoot,
      bones.lUpper, bones.lFore, bones.lHand,
      bones.rUpper, bones.rFore, bones.rHand,
    ];
    for (const b of list) {
      if (b) map.set(b, b.quaternion.clone());
    }
    calmPoseQuatsRef.current = map;
    calmSnapshotClipRef.current = clipTag;
  }, []);
  const leftWRef = useRef(0);
  const rightWRef = useRef(0);

  const applyClipNow = useCallback((nextClip: RocketboxClipName, initialTimeScale?: number) => {
    if (currentClipRef.current === nextClip && activeActionRef.current) return;
    const animator = animatorRef.current;
    const clipSet = clipSetRef.current;
    const avatar = avatarObjRef.current;
    if (!animator || !clipSet || !avatar) return;

    const { clip, resolvedName } = resolveClipWithFallback(clipSet, avatar, nextClip);
    if (!clip) return;
    if (currentClipRef.current === resolvedName && activeActionRef.current) return;

    const prevName = currentClipRef.current;
    const prevAction = activeActionRef.current;
    const prevPhase =
      isLocomotionClip(prevName) && prevAction
        ? ((prevAction.time % Math.max(prevAction.getClip().duration, 0.1)) + Math.max(prevAction.getClip().duration, 0.1)) %
          Math.max(prevAction.getClip().duration, 0.1) /
          Math.max(prevAction.getClip().duration, 0.1)
        : null;

    const nativeSpeed =
      clipInfo(clip)?.speed ??
      (resolvedName === 'stroll'
        ? CLIP_NATIVE_SPEEDS[skeletonRef.current].stroll
        : CLIP_NATIVE_SPEEDS[skeletonRef.current].walk);
    activeClipNativeSpeedRef.current = nativeSpeed > 0.1 ? nativeSpeed : 1.0;
    activeClipHasLegTracksRef.current = isLocomotionClip(resolvedName) ? clipHasLegTracks(clip) : true;

    const fadeDur = isLocomotionClip(prevName) && isLocomotionClip(resolvedName) ? 0.22 : isLocomotionClip(resolvedName) ? 0.18 : 0.28;
    const action = animator.play(clip, { loop: true, fade: fadeDur });
    if (action) {
      // Lock standing & sitting idle poses onto a serene neutral rest frame (zero LoopPingPong reversal snaps or random GLB twitches!).
      // Snapshot exact neutral bone quaternions once faded in so applyWorldPitch/IK NEVER accumulate drift!
      if (resolvedName === 'idle_breathe' || resolvedName === 'idle') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.time = Math.min(0.35, clip.duration * 0.25);
        action.timeScale = 0;
        calmSnapshotClipRef.current = '';
      } else if (resolvedName === 'sit_chair_idle') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.time = Math.min(0.45, clip.duration * 0.30);
        action.timeScale = 0;
        calmSnapshotClipRef.current = '';
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
        // Align normalized stride phase when blending stroll <-> walk so feet never stutter mid-stride
        if (prevPhase !== null && isLocomotionClip(resolvedName) && clip.duration > 0.1) {
          action.time = prevPhase * clip.duration;
        }
        action.timeScale = initialTimeScale ?? 1.0;
      }
      activeActionRef.current = action;
    }
    currentClipRef.current = resolvedName;
  }, []);

  const switchClip = useCallback((nextClip: RocketboxClipName) => {
    desiredClipRef.current = nextClip;
    // Defer walk/stroll slightly to velocity check in useFrame; apply idle/sit immediately
    if (nextClip !== 'walk' && nextClip !== 'stroll') {
      applyClipNow(nextClip);
    }
  }, [applyClipNow]);

  const setArmIK = useCallback((cmd: ArmIKCommand) => {
    ikCmdRef.current = cmd;
  }, []);

  const setHandProps = useCallback((cmd: HandPropsCommand) => {
    const meshes = handPropsMeshesRef.current;
    if (!meshes) return;
    const rp = cmd.rightProp ?? 'none';
    const lp = cmd.leftProp ?? 'none';
    activeHandPropsRef.current.rightProp = rp;
    activeHandPropsRef.current.leftProp = lp;
    meshes.phone.visible = rp === 'phone';
    meshes.card.visible = rp === 'card';
    meshes.cash.visible = rp === 'cash';
    meshes.charger.visible = rp === 'charger';
    meshes.powerBankR.visible = rp === 'powerbank';
    meshes.laptop.visible = lp === 'laptop';
    meshes.powerBank.visible = lp === 'powerbank';
    meshes.phoneL.visible = lp === 'phone';
    if (cmd.phoneGlowColor) {
      meshes.phoneScreenMat.color.set(cmd.phoneGlowColor);
      meshes.phoneScreenMat.emissive.set(cmd.phoneGlowColor);
      meshes.phoneLScreenMat.color.set(cmd.phoneGlowColor);
      meshes.phoneLScreenMat.emissive.set(cmd.phoneGlowColor);
    }
  }, []);

  const getLeftHandWorld = useCallback((out: THREE.Vector3) => {
    if (!bonesRef.current.lHand) return false;
    bonesRef.current.lHand.getWorldPosition(out);
    return true;
  }, []);

  const getRightHandWorld = useCallback((out: THREE.Vector3) => {
    if (!bonesRef.current.rHand) return false;
    bonesRef.current.rHand.getWorldPosition(out);
    return true;
  }, []);

  const api = useMemo<CommuterFrameAPI>(
    () => ({ switchClip, setArmIK, setHandProps, getLeftHandWorld, getRightHandWorld }),
    [switchClip, setArmIK, setHandProps, getLeftHandWorld, getRightHandWorld]
  );

  useEffect(() => {
    let alive = true;
    let localClone: Avatar | null = null;

    (async () => {
      try {
        const template = await getCachedAvatar(avatarId);
        if (!alive) return;

        localClone = template.clone();
        localClone.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            if (!m) continue;
            const std = m as THREE.MeshStandardMaterial;
            if ('roughness' in std) {
              std.roughness = Math.max(std.roughness ?? 0.65, 0.54);
              std.metalness = Math.min(std.metalness ?? 0.05, 0.12);
              std.envMapIntensity = 0.62;
              std.needsUpdate = true;
            }
          }
        });

        // Bind exact Bip01 spine, head, legs (for real crouch/stoop!), arm & finger bones via normalized name matching
        let spine: THREE.Object3D | null = null;
        let spine1: THREE.Object3D | null = null;
        let head: THREE.Object3D | null = null;
        let lThigh: THREE.Object3D | null = null;
        let lCalf: THREE.Object3D | null = null;
        let lFoot: THREE.Object3D | null = null;
        let rThigh: THREE.Object3D | null = null;
        let rCalf: THREE.Object3D | null = null;
        let rFoot: THREE.Object3D | null = null;
        let rUpper: THREE.Object3D | null = null;
        let rFore: THREE.Object3D | null = null;
        let rHand: THREE.Object3D | null = null;
        let lUpper: THREE.Object3D | null = null;
        let lFore: THREE.Object3D | null = null;
        let lHand: THREE.Object3D | null = null;
        const rFingers: FingerBoneSet = { base: [], mid: [], tip: [], thumbMid: null, thumbTip: null, restQuats: new Map() };
        const lFingers: FingerBoneSet = { base: [], mid: [], tip: [], thumbMid: null, thumbTip: null, restQuats: new Map() };
        const regFinger = (set: FingerBoneSet, obj: THREE.Object3D, bucket: 'base' | 'mid' | 'tip' | 'thumbMid' | 'thumbTip') => {
          set.restQuats.set(obj, obj.quaternion.clone());
          if (bucket === 'thumbMid') set.thumbMid = obj;
          else if (bucket === 'thumbTip') set.thumbTip = obj;
          else set[bucket].push(obj);
        };
        localClone.scene.traverse((obj) => {
          const norm = obj.name.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (norm === 'bip01spine') spine = obj;
          else if (norm === 'bip01spine1') spine1 = obj;
          else if (norm === 'bip01head') head = obj;
          else if (norm === 'bip01lthigh') lThigh = obj;
          else if (norm === 'bip01lcalf') lCalf = obj;
          else if (norm === 'bip01lfoot') lFoot = obj;
          else if (norm === 'bip01rthigh') rThigh = obj;
          else if (norm === 'bip01rcalf') rCalf = obj;
          else if (norm === 'bip01rfoot') rFoot = obj;
          else if (norm === 'bip01rupperarm') rUpper = obj;
          else if (norm === 'bip01rforearm') rFore = obj;
          else if (norm === 'bip01rhand') rHand = obj;
          else if (norm === 'bip01lupperarm') lUpper = obj;
          else if (norm === 'bip01lforearm') lFore = obj;
          else if (norm === 'bip01lhand') lHand = obj;
          else if (/^bip01rfinger[1-4]$/.test(norm)) regFinger(rFingers, obj, 'base');
          else if (/^bip01rfinger[1-4]1$/.test(norm)) regFinger(rFingers, obj, 'mid');
          else if (/^bip01rfinger[1-4]2$/.test(norm)) regFinger(rFingers, obj, 'tip');
          else if (norm === 'bip01rfinger01') regFinger(rFingers, obj, 'thumbMid');
          else if (norm === 'bip01rfinger02') regFinger(rFingers, obj, 'thumbTip');
          else if (/^bip01lfinger[1-4]$/.test(norm)) regFinger(lFingers, obj, 'base');
          else if (/^bip01lfinger[1-4]1$/.test(norm)) regFinger(lFingers, obj, 'mid');
          else if (/^bip01lfinger[1-4]2$/.test(norm)) regFinger(lFingers, obj, 'tip');
          else if (norm === 'bip01lfinger01') regFinger(lFingers, obj, 'thumbMid');
          else if (norm === 'bip01lfinger02') regFinger(lFingers, obj, 'thumbTip');
        });
        bonesRef.current = {
          spine,
          spine1,
          head,
          lThigh,
          lCalf,
          lFoot,
          rThigh,
          rCalf,
          rFoot,
          rUpper,
          rFore,
          rHand,
          lUpper,
          lFore,
          lHand,
          rFingers,
          lFingers,
        };

        const propMeshes = buildHandPropMeshes();
        if (rHand) {
          (rHand as THREE.Object3D).add(propMeshes.phone);
          (rHand as THREE.Object3D).add(propMeshes.card);
          (rHand as THREE.Object3D).add(propMeshes.cash);
          (rHand as THREE.Object3D).add(propMeshes.charger);
          (rHand as THREE.Object3D).add(propMeshes.powerBankR);
        }
        if (lHand) {
          (lHand as THREE.Object3D).add(propMeshes.laptop);
          (lHand as THREE.Object3D).add(propMeshes.powerBank);
          (lHand as THREE.Object3D).add(propMeshes.phoneL);
        }
        handPropsMeshesRef.current = propMeshes;

        const detected = clipSkeletonFor(localClone) ?? (avatarId.startsWith('Female') ? 'female' : 'male');
        skeletonRef.current = detected;
        const clipSet = await getCachedClipSet(detected);
        if (!alive) {
          localClone.dispose();
          return;
        }

        const animator = new AvatarAnimator(localClone, { inPlace: true, fade: 0.20 });
        const startClipName = desiredClipRef.current || clipName;
        const { clip: initialClip, resolvedName: initialResolved } = resolveClipWithFallback(
          clipSet,
          localClone,
          startClipName
        );
        if (initialClip) {
          const nativeSpeed =
            clipInfo(initialClip)?.speed ??
            (initialResolved === 'stroll'
              ? CLIP_NATIVE_SPEEDS[detected].stroll
              : CLIP_NATIVE_SPEEDS[detected].walk);
          activeClipNativeSpeedRef.current = nativeSpeed > 0.1 ? nativeSpeed : 1.0;
          activeClipHasLegTracksRef.current = isLocomotionClip(initialResolved) ? clipHasLegTracks(initialClip) : true;

          const action = animator.play(initialClip, { loop: true, fade: 0 });
          if (action) {
            if (initialResolved === 'idle_breathe' || initialResolved === 'idle') {
              action.setLoop(THREE.LoopOnce, 1);
              action.clampWhenFinished = true;
              action.time = Math.min(0.35, initialClip.duration * 0.25);
              action.timeScale = 0;
            } else if (initialResolved === 'sit_chair_idle') {
              action.setLoop(THREE.LoopOnce, 1);
              action.clampWhenFinished = true;
              action.time = Math.min(0.45, initialClip.duration * 0.30);
              action.timeScale = 0;
            } else {
              action.setLoop(THREE.LoopRepeat, Infinity);
              action.timeScale = 1.0;
            }
            if (timeOffset > 0 && initialClip.duration > 0.1) {
              action.time = timeOffset % initialClip.duration;
            }
            activeActionRef.current = action;
          }
          animator.update(0.016);
        }

        animatorRef.current = animator;
        clipSetRef.current = clipSet;
        avatarObjRef.current = localClone;
        currentClipRef.current = initialResolved;
        initializedRef.current = true;
        setInstance(localClone);
      } catch (err) {
        console.warn(`Rocketbox avatar load failed (${avatarId}):`, err);
      }
    })();

    return () => {
      alive = false;
      animatorRef.current?.dispose();
      animatorRef.current = null;
      clipSetRef.current = null;
      avatarObjRef.current = null;
      handPropsMeshesRef.current = null;
      bonesRef.current = {
        spine: null,
        spine1: null,
        head: null,
        lThigh: null,
        lCalf: null,
        lFoot: null,
        rThigh: null,
        rCalf: null,
        rFoot: null,
        rUpper: null,
        rFore: null,
        rHand: null,
        lUpper: null,
        lFore: null,
        lHand: null,
        rFingers: { base: [], mid: [], tip: [], thumbMid: null, thumbTip: null, restQuats: new Map() },
        lFingers: { base: [], mid: [], tip: [], thumbMid: null, thumbTip: null, restQuats: new Map() },
      };
      initializedRef.current = false;
      localClone?.dispose();
      setInstance(null);
    };
  }, [avatarId, timeOffset]);

  useEffect(() => {
    switchClip(clipName);
  }, [clipName, switchClip]);

  // Apply initial position/rotation ONCE on mount (or when static without onFrameUpdate)
  // so React re-renders NEVER snap an animated avatar back to its initial spawn point for 1 frame!
  const initPosAppliedRef = useRef(false);
  useLayoutEffect(() => {
    const grp = groupRef.current;
    if (!grp) return;
    if (!onFrameUpdate || !initPosAppliedRef.current) {
      grp.position.set(position[0], position[1], position[2]);
      grp.rotation.set(0, rotationY, 0);
      initPosAppliedRef.current = true;
    }
  }, [onFrameUpdate, position, rotationY, instance]);

  useFrame((state, delta) => {
    const rawDt = Math.max(delta, 0.001);
    const dt = Math.min(rawDt, 0.05);
    // Keep wall-clock choreography & mixer playback locked 1:1 even during FPS dips on integrated GPUs
    const animDt = Math.min(rawDt, 0.12);
    const grp = groupRef.current;

    if (onFrameUpdate && grp) {
      onFrameUpdate(grp, api, dt, state.clock.elapsedTime);

      // 1. Smooth shortest-angle yaw damping (eliminates jerky snaps on turns!)
      const targetYaw = grp.rotation.y;
      if (!yawInitRef.current || !grp.visible) {
        smoothYawRef.current = targetYaw;
        yawInitRef.current = true;
      } else {
        let diff = ((targetYaw - smoothYawRef.current + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        smoothYawRef.current += diff * (1 - Math.exp(-10.5 * dt));
        grp.rotation.y = smoothYawRef.current;
      }

      // 2. Measure true wall-clock horizontal ground velocity, direction & climb velocity
      if (!prevPosRef.current.valid || !grp.visible) {
        prevPosRef.current = { x: grp.position.x, y: grp.position.y, z: grp.position.z, valid: grp.visible };
        smoothSpeedRef.current = 0;
        smoothClimbVyRef.current = 0;
        smoothDirSignRef.current = 1;
        idleHoldTimeRef.current = 0;
        walkOverrideActiveRef.current = false;
      } else {
        const dx = grp.position.x - prevPosRef.current.x;
        const dy = grp.position.y - prevPosRef.current.y;
        const dz = grp.position.z - prevPosRef.current.z;
        const stepDist = Math.hypot(dx, dz);
        prevPosRef.current.x = grp.position.x;
        prevPosRef.current.y = grp.position.y;
        prevPosRef.current.z = grp.position.z;

        // Divide by true frame elapsed (capped at 0.25s) so UseScenarios' performance.now() motion matches 1:1
        const measDt = Math.min(rawDt, 0.25);
        // Ignore sudden teleports (e.g., animation replay reset > 1.5m in one frame)
        const isTeleport = stepDist > 1.5;
        const instSpeed = isTeleport ? smoothSpeedRef.current : Math.min(stepDist / measDt, 3.2);
        const instVy = isTeleport ? 0 : dy / measDt;
        const speedLambda = instSpeed > smoothSpeedRef.current && smoothSpeedRef.current < 0.12 ? 18 : 13;
        smoothSpeedRef.current = THREE.MathUtils.damp(smoothSpeedRef.current, instSpeed, speedLambda, animDt);
        smoothClimbVyRef.current = THREE.MathUtils.damp(smoothClimbVyRef.current, instVy, 10, animDt);

        // Reverse-step detection (hysteresis) so backing a bike/scooter down a ramp NEVER moonwalks
        if (!isTeleport && stepDist > 0.002 && smoothSpeedRef.current > 0.12) {
          const fwdX = Math.sin(smoothYawRef.current);
          const fwdZ = Math.cos(smoothYawRef.current);
          const forwardDot = (dx * fwdX + dz * fwdZ) / stepDist;
          if (smoothDirSignRef.current === 1 && forwardDot < -0.35) {
            smoothDirSignRef.current = -1;
          } else if (smoothDirSignRef.current === -1 && forwardDot > -0.15) {
            smoothDirSignRef.current = 1;
          }
        }
      }

      // 3. True ground-matched locomotion selection & exact stride-speed timeScale coupling
      const wantClip = desiredClipRef.current;
      const isCrouching = (ikCmdRef.current.crouch ?? 0) > 0.12;
      const isSitRequested = wantClip === 'sit_chair_idle' || wantClip === 'sit_table_idle';
      const isStandingIdle = wantClip === 'idle_breathe' || wantClip === 'idle';
      const wantsLoco = isLocomotionClip(wantClip);

      // Automatically engage walking ONLY when a standing-idle commuter is genuinely translating (never while seated!)
      if (isStandingIdle && !isCrouching && !isSitRequested) {
        if (smoothSpeedRef.current > 0.26) {
          walkOverrideActiveRef.current = true;
        } else if (smoothSpeedRef.current < 0.10) {
          walkOverrideActiveRef.current = false;
        }
      } else {
        walkOverrideActiveRef.current = false;
      }

      const driveLocomotion = (wantsLoco || walkOverrideActiveRef.current) && !isSitRequested;
      if (driveLocomotion && !isCrouching) {
        if (smoothSpeedRef.current < 0.04) {
          idleHoldTimeRef.current += animDt;
        } else {
          idleHoldTimeRef.current = 0;
        }

        if (idleHoldTimeRef.current > 0.22) {
          applyClipNow('idle_breathe', 0);
          smoothTimeScaleRef.current = 0;
        } else {
          const optimalClip = pickOptimalLocomotionClip(
            smoothSpeedRef.current,
            currentClipRef.current,
            skeletonRef.current
          );
          const wasLocomotion = isLocomotionClip(currentClipRef.current);
          const effectiveScale = Math.max(scale, 0.2);

          // Switch to optimal stride clip first so activeClipNativeSpeedRef matches the actual clip playing
          if (currentClipRef.current !== optimalClip) {
            const targetNative =
              optimalClip === 'stroll'
                ? CLIP_NATIVE_SPEEDS[skeletonRef.current].stroll
                : CLIP_NATIVE_SPEEDS[skeletonRef.current].walk;
            const initialSpeed = Math.max(smoothSpeedRef.current, 0.35);
            const initScale =
              THREE.MathUtils.clamp(initialSpeed / Math.max(targetNative * effectiveScale, 0.25), 0.42, 1.95) *
              smoothDirSignRef.current;
            applyClipNow(optimalClip, initScale);
            if (!wasLocomotion) {
              smoothTimeScaleRef.current = initScale;
            }
          }

          // Exact foot-to-ground coupling using clip's true GLB root-motion speed (zero sliding / zero skating!)
          const clipNative = Math.max(activeClipNativeSpeedRef.current * effectiveScale, 0.25);
          const rawRatio = smoothSpeedRef.current / clipNative;
          const targetMag = THREE.MathUtils.clamp(rawRatio, 0.40, 1.95);
          const targetScale = targetMag * smoothDirSignRef.current;
          if (!wasLocomotion || Math.sign(smoothTimeScaleRef.current) !== Math.sign(targetScale)) {
            smoothTimeScaleRef.current = targetScale;
          } else {
            easing.damp(smoothTimeScaleRef, 'current', targetScale, 0.08, animDt);
          }

          // Advance procedural fallback phase only if the GLB clip ever lacked leg tracks
          gaitPhaseRef.current += animDt * Math.abs(smoothTimeScaleRef.current) * Math.PI * 1.65 * smoothDirSignRef.current;
        }
        if (activeActionRef.current) {
          activeActionRef.current.timeScale = smoothTimeScaleRef.current;
        }
      } else {
        idleHoldTimeRef.current = 0;
        applyClipNow(wantClip);
        const isCalmIdle = wantClip === 'idle_breathe' || wantClip === 'idle' || wantClip === 'sit_chair_idle';
        if (isCalmIdle) {
          // Lock idle frame completely calm (timeScale = 0) so ZERO random twitches/snaps can ever occur!
          smoothTimeScaleRef.current = 0;
          if (activeActionRef.current) activeActionRef.current.timeScale = 0;
        } else {
          easing.damp(smoothTimeScaleRef, 'current', 1.0, 0.14, animDt);
          if (activeActionRef.current) activeActionRef.current.timeScale = smoothTimeScaleRef.current;
        }
      }
    }

    if (animatorRef.current && initializedRef.current) {
      animatorRef.current.update(animDt);
    }

    // Apply natural Spine/Waist Forward Lean + Head Look-Down BEFORE 2-Bone Arm IK so hands physically reach & plug in!
    const bones = bonesRef.current;
    const cmd = ikCmdRef.current;
    if (grp && initializedRef.current && grp.visible) {
      const isCalmPoseNow =
        currentClipRef.current === 'idle_breathe' ||
        currentClipRef.current === 'idle' ||
        currentClipRef.current === 'sit_chair_idle';
      if (isCalmPoseNow) {
        const act = activeActionRef.current;
        const fadedIn = !act || act.getEffectiveWeight() > 0.985;
        if (fadedIn && calmSnapshotClipRef.current !== currentClipRef.current) {
          captureCalmSnapshot(currentClipRef.current);
        }
        // ALWAYS restore clean snapshot quaternions before lean/crouch/IK so timeScale=0 NEVER accumulates drift!
        if (calmSnapshotClipRef.current === currentClipRef.current) {
          calmPoseQuatsRef.current.forEach((q, bone) => {
            bone.quaternion.copy(q);
          });
        }
      } else {
        calmSnapshotClipRef.current = '';
      }
      const yaw = grp.rotation.y;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      // Only modify spine/legs/IK once pure neutral snapshot is locked (never bake lean into snapshot during fade-in!)
      if (isCalmPoseNow && calmSnapshotClipRef.current !== currentClipRef.current) {
        return;
      }

      // Compute natural knee-bend crouch + forward waist/spine bend BEFORE 2-Bone Arm IK
      // so hips drop cleanly with feet glued to the deck and hands physically reach every socket!
      const climbLean = smoothClimbVyRef.current > 0.03 ? THREE.MathUtils.clamp(smoothClimbVyRef.current * 0.28, 0, 0.11) : 0;
      const wantLean = Math.max(cmd.torsoLean ?? 0, climbLean);
      const wantCrouch = THREE.MathUtils.clamp(cmd.crouch ?? 0, 0, 0.62);
      const wantHeadTurn = THREE.MathUtils.clamp(cmd.headTurn ?? 0, -0.55, 0.55);
      const wantSpineYaw = THREE.MathUtils.clamp(cmd.spineYaw ?? 0, -0.85, 0.85);
      easing.damp(smoothLeanRef, 'current', wantLean, 0.12, dt);
      easing.damp(smoothCrouchRef, 'current', wantCrouch, 0.12, dt);
      easing.damp(smoothHeadTurnRef, 'current', wantHeadTurn, 0.14, dt);
      easing.damp(smoothSpineYawRef, 'current', wantSpineYaw, 0.12, dt);

      V_FWD_W.set(sinY, 0, cosY).normalize();
      V_RIGHT_W.set(cosY, 0, -sinY).normalize();
      const applyWorldPitch = (bone: THREE.Object3D | null, rad: number) => {
        if (!bone || !bone.parent || Math.abs(rad) < 0.002) return;
        bone.parent.updateMatrixWorld(true);
        bone.parent.getWorldQuaternion(Q_PARENT_W);
        bone.getWorldQuaternion(Q_BONE_W);
        Q_LEAN_W.setFromAxisAngle(V_RIGHT_W, rad);
        Q_BONE_W.premultiply(Q_LEAN_W);
        Q_TARGET_L.copy(Q_PARENT_W).invert().multiply(Q_BONE_W);
        bone.quaternion.copy(Q_TARGET_L);
      };
      const applyWorldRoll = (bone: THREE.Object3D | null, rad: number) => {
        if (!bone || !bone.parent || Math.abs(rad) < 0.002) return;
        bone.parent.updateMatrixWorld(true);
        bone.parent.getWorldQuaternion(Q_PARENT_W);
        bone.getWorldQuaternion(Q_BONE_W);
        Q_LEAN_W.setFromAxisAngle(V_FWD_W, rad);
        Q_BONE_W.premultiply(Q_LEAN_W);
        Q_TARGET_L.copy(Q_PARENT_W).invert().multiply(Q_BONE_W);
        bone.quaternion.copy(Q_TARGET_L);
      };
      const applyWorldYaw = (bone: THREE.Object3D | null, rad: number) => {
        if (!bone || !bone.parent || Math.abs(rad) < 0.002) return;
        bone.parent.updateMatrixWorld(true);
        bone.parent.getWorldQuaternion(Q_PARENT_W);
        bone.getWorldQuaternion(Q_BONE_W);
        Q_LEAN_W.setFromAxisAngle(V_UP_W, rad);
        Q_BONE_W.premultiply(Q_LEAN_W);
        Q_TARGET_L.copy(Q_PARENT_W).invert().multiply(Q_BONE_W);
        bone.quaternion.copy(Q_TARGET_L);
      };

      // 1. Exact knee-bend squat keeping both soles 100% planted on the ground!
      const cTheta = smoothCrouchRef.current;
      if (innerGroupRef.current) {
        const isSitting = currentClipRef.current === 'sit_chair_idle';
        const baseY = isSitting ? 0.01 : 0;
        const baseZ = isSitting ? -0.09 : 0;
        const hipDrop = cTheta > 0.005 ? 0.84 * (1 - Math.cos(cTheta)) : 0;
        innerGroupRef.current.position.set(0, baseY - hipDrop, baseZ);
      }
      if (cTheta > 0.005) {
        applyWorldPitch(bones.lThigh, -cTheta);
        applyWorldPitch(bones.lCalf, 2 * cTheta);
        applyWorldPitch(bones.lFoot, -cTheta);
        applyWorldPitch(bones.rThigh, -cTheta);
        applyWorldPitch(bones.rCalf, 2 * cTheta);
        applyWorldPitch(bones.rFoot, -cTheta);
      } else if ((cmd.thighSpread ?? 0) > 0.005) {
        const sp = THREE.MathUtils.clamp(cmd.thighSpread ?? 0, 0, 0.45);
        applyWorldRoll(bones.lThigh, sp);
        applyWorldRoll(bones.rThigh, -sp);
        applyWorldPitch(bones.lCalf, 0.12);
        applyWorldPitch(bones.rCalf, 0.12);
      } else if (
        isLocomotionClip(currentClipRef.current) &&
        !activeClipHasLegTracksRef.current &&
        smoothSpeedRef.current > 0.08
      ) {
        // Procedural leg swing safety ONLY if a GLB clip lacks leg rotation tracks
        const amp = THREE.MathUtils.clamp(smoothSpeedRef.current * 0.34, 0.18, 0.48);
        const ph = gaitPhaseRef.current;
        const lSwing = Math.sin(ph) * amp;
        const rSwing = -lSwing;
        const lKnee = Math.max(0, Math.cos(ph)) * amp * 0.85;
        const rKnee = Math.max(0, -Math.cos(ph)) * amp * 0.85;
        applyWorldPitch(bones.lThigh, -lSwing);
        applyWorldPitch(bones.lCalf, lKnee);
        applyWorldPitch(bones.rThigh, -rSwing);
        applyWorldPitch(bones.rCalf, rKnee);
      }

      // 2. Natural forward waist/spine bend + serene ultra-smooth idle breathing (zero random twitching!)
      const isCalmPose =
        currentClipRef.current === 'idle_breathe' ||
        currentClipRef.current === 'idle' ||
        currentClipRef.current === 'sit_chair_idle';
      const breathPhase = state.clock.elapsedTime * 1.32 + timeOffset * 3.7;
      const breathPitch = isCalmPose ? Math.sin(breathPhase) * 0.011 : 0;
      const totalLean = smoothLeanRef.current + breathPitch;
      if (Math.abs(totalLean) > 0.002 && bones.spine) {
        applyWorldPitch(bones.spine, totalLean * 0.55);
        applyWorldPitch(bones.spine1, totalLean * 0.45);
        if (smoothLeanRef.current > 0.01) {
          applyWorldPitch(bones.head, smoothLeanRef.current * 0.30);
        }
      }

      // 3. Natural upper-torso yaw turn (e.g., walking beside a bike/scooter with both hands on grips) & head look-in!
      if (Math.abs(smoothSpineYawRef.current) > 0.005) {
        applyWorldYaw(bones.spine, smoothSpineYawRef.current * 0.45);
        applyWorldYaw(bones.spine1, smoothSpineYawRef.current * 0.55);
        // Counter-rotate head partially so the commuter keeps looking forward along the path!
        applyWorldYaw(bones.head, -smoothSpineYawRef.current * 0.55);
      }
      if (Math.abs(smoothHeadTurnRef.current) > 0.005) {
        applyWorldYaw(bones.spine1, smoothHeadTurnRef.current * 0.35);
        applyWorldYaw(bones.head, smoothHeadTurnRef.current * 0.65);
      }

      grp.updateMatrixWorld(true);
      const wantL = cmd.leftTargetStation || cmd.leftTargetLocal ? cmd.leftWeight ?? 0.92 : 0;
      const wantR = cmd.rightTargetStation || cmd.rightTargetLocal ? cmd.rightWeight ?? 0.92 : 0;
      leftWRef.current = THREE.MathUtils.damp(leftWRef.current, wantL, 10, dt);
      rightWRef.current = THREE.MathUtils.damp(rightWRef.current, wantR, 10, dt);

      const stationParent = grp.parent;
      const torsoYaw = yaw + smoothSpineYawRef.current;
      const cosT = Math.cos(torsoYaw);
      const sinT = Math.sin(torsoYaw);

      if (leftWRef.current > 0.02 && bones.lUpper && bones.lFore && bones.lHand) {
        if (cmd.leftTargetStation && stationParent) {
          V_T.set(cmd.leftTargetStation[0], cmd.leftTargetStation[1], cmd.leftTargetStation[2]);
          stationParent.localToWorld(V_T);
        } else if (cmd.leftTargetLocal) {
          V_T.set(cmd.leftTargetLocal[0], cmd.leftTargetLocal[1], cmd.leftTargetLocal[2]);
          grp.localToWorld(V_T);
        }
        if (!smoothLeftInitRef.current || smoothLeftTargetRef.current.distanceTo(V_T) > 1.2) {
          smoothLeftTargetRef.current.copy(V_T);
          smoothLeftInitRef.current = true;
        } else {
          smoothLeftTargetRef.current.lerp(V_T, 1 - Math.exp(-16 * dt));
        }
        // Left elbow pole aligned to rotated torso: outward-left (+X torso) & mostly down (-Y) so elbows never tuck behind chest!
        V_POLE.set(cosT * 0.48 - sinT * 0.12, -0.88, -sinT * 0.48 - cosT * 0.12);
        solveTwoBoneArmIK(bones.lUpper, bones.lFore, bones.lHand, smoothLeftTargetRef.current, V_POLE, leftWRef.current);
      } else {
        smoothLeftInitRef.current = false;
      }

      if (rightWRef.current > 0.02 && bones.rUpper && bones.rFore && bones.rHand) {
        if (cmd.rightTargetStation && stationParent) {
          V_T.set(cmd.rightTargetStation[0], cmd.rightTargetStation[1], cmd.rightTargetStation[2]);
          stationParent.localToWorld(V_T);
        } else if (cmd.rightTargetLocal) {
          V_T.set(cmd.rightTargetLocal[0], cmd.rightTargetLocal[1], cmd.rightTargetLocal[2]);
          grp.localToWorld(V_T);
        }
        if (!smoothRightInitRef.current || smoothRightTargetRef.current.distanceTo(V_T) > 1.2) {
          smoothRightTargetRef.current.copy(V_T);
          smoothRightInitRef.current = true;
        } else {
          smoothRightTargetRef.current.lerp(V_T, 1 - Math.exp(-16 * dt));
        }
        // Right elbow pole aligned to rotated torso: outward-right (-X torso) & mostly down (-Y) so elbows never tuck behind chest!
        V_POLE.set(-cosT * 0.48 - sinT * 0.12, -0.88, sinT * 0.48 - cosT * 0.12);
        solveTwoBoneArmIK(bones.rUpper, bones.rFore, bones.rHand, smoothRightTargetRef.current, V_POLE, rightWRef.current);
      } else {
        smoothRightInitRef.current = false;
      }

      // Orient hand wrist & curl fingers cleanly from restQuats (zero cumulative frame-over-frame spasms!)
      const { rightProp, leftProp } = activeHandPropsRef.current;

      if (bones.rHand) {
        if (rightProp === 'phone' && rightWRef.current > 0.15) {
          bones.rHand.getWorldPosition(V_HAND_W);
          if (cmd.rightTargetStation) {
            V_DES.set(-sinY, 0.25, -cosY).normalize();
            orientHandBoneWorld(bones.rHand, V_DES, V_UP_W, rightWRef.current);
          } else {
            V_EYES_W.set(0, 1.56, 0.04);
            grp.localToWorld(V_EYES_W);
            V_DES.subVectors(V_EYES_W, V_HAND_W).normalize();
            orientHandBoneWorld(bones.rHand, V_DES, V_UP_W, rightWRef.current);
          }
          curlHandFingers(bones.rFingers, 0.28, 0.80, 0.62, 0.36);
        } else if ((rightProp === 'card' || rightProp === 'cash') && rightWRef.current > 0.15) {
          V_DES.set(0, 1, 0);
          V_CUR.set(-cosY, 0, sinY);
          orientHandBoneWorld(bones.rHand, V_DES, V_CUR, rightWRef.current * 0.85);
          curlHandFingers(bones.rFingers, 0.22, 0.52, 0.35, 0.28);
        } else if (rightProp === 'charger') {
          curlHandFingers(bones.rFingers, 0.45, 0.82, 0.62, 0.42);
        } else if (rightProp === 'powerbank' && rightWRef.current > 0.15) {
          curlHandFingers(bones.rFingers, 0.36, 0.78, 0.58, 0.38);
        } else if (rightWRef.current > 0.45 && cmd.rightTargetStation) {
          curlHandFingers(bones.rFingers, 0.65, 0.96, 0.78, 0.52);
        } else {
          resetHandFingers(bones.rFingers);
        }
      }

      if (bones.lHand) {
        if (leftProp === 'powerbank' && leftWRef.current > 0.15) {
          bones.lHand.getWorldPosition(V_HAND_W);
          V_EYES_W.set(0, 1.56, 0.06);
          grp.localToWorld(V_EYES_W);
          V_DES.subVectors(V_EYES_W, V_HAND_W).normalize();
          V_CUR.set(0, -1, 0);
          orientHandBoneWorld(bones.lHand, V_DES, V_CUR, leftWRef.current);
          curlHandFingers(bones.lFingers, 0.34, 0.78, 0.58, 0.36);
        } else if (leftProp === 'phone' && leftWRef.current > 0.15) {
          bones.lHand.getWorldPosition(V_HAND_W);
          V_EYES_W.set(0, 1.56, 0.04);
          grp.localToWorld(V_EYES_W);
          V_DES.subVectors(V_EYES_W, V_HAND_W).normalize();
          V_CUR.set(0, -1, 0);
          orientHandBoneWorld(bones.lHand, V_DES, V_CUR, leftWRef.current);
          curlHandFingers(bones.lFingers, 0.28, 0.80, 0.62, 0.36);
        } else if (leftProp === 'laptop') {
          curlHandFingers(bones.lFingers, 0.42, 0.75, 0.55, 0.32);
        } else if (leftWRef.current > 0.45 && cmd.leftTargetStation) {
          curlHandFingers(bones.lFingers, 0.65, 0.96, 0.78, 0.52);
        } else {
          resetHandFingers(bones.lFingers);
        }
      }
    }
  });

  if (!instance) {
    return <>{fallback}</>;
  }

  return (
    <group ref={groupRef} scale={scale}>
      <group ref={innerGroupRef}>
        <primitive object={instance.scene} />
      </group>
    </group>
  );
});
