import * as THREE from 'three';

export interface AabbHitbox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleHitbox {
  id: string;
  x: number;
  z: number;
  r: number;
}

export type CommuterAgentId = 'bike' | 'scooter' | 'laptop' | 'phone' | 'powerbank';

/**
 * Physical 2D static obstacle hitboxes (in Station Local Space: <EcoChargeStation> at [0, -1.1, 0])
 * calibrated to the spacious 9.20 m × 3.40 m ECOCHARGE pavilion layout.
 * Every commuter body hitbox (radius = 0.24m) is resolved against these obstacles every frame
 * so NO avatar can ever clip or phase through walls, bays, kiosks, bollards, or furniture.
 */
export const STATIC_AABB_HITBOXES: AabbHitbox[] = [
  { id: 'kiosk', minX: -0.56, maxX: 0.56, minZ: -0.55, maxZ: 0.19 },
  { id: 'bike_wall_L', minX: -2.84, maxX: -2.70, minZ: -0.58, maxZ: 0.30 },
  { id: 'bike_wall_R', minX: -2.14, maxX: -2.00, minZ: -0.58, maxZ: 0.30 },
  { id: 'scooter_wall_L', minX: 2.04, maxX: 2.17, minZ: -0.50, maxZ: 0.32 },
  { id: 'scooter_wall_R', minX: 2.59, maxX: 2.72, minZ: -0.50, maxZ: 0.32 },
  { id: 'totem', minX: -4.42, maxX: -3.62, minZ: 0.24, maxZ: 0.64 },
  { id: 'locker', minX: 3.18, maxX: 4.26, minZ: -0.46, maxZ: 0.14 },
  // Oak Stool & Laptop Desk tucked neatly near Kiosk left alcove so front promenade (z = 1.25..1.66) is 100% open!
  { id: 'oak_stool_desk', minX: -1.34, maxX: -0.72, minZ: 0.22, maxZ: 0.98 },
  // Dual-seat Oak Phone Charging Lounge Bench tucked neatly between Kiosk (+0.56) and Scooter Bay (+2.04)!
  { id: 'phone_bench', minX: 0.72, maxX: 1.72, minZ: -0.10, maxZ: 0.42 },
  { id: 'ecomedia_totem', minX: 4.50, maxX: 5.32, minZ: 0.24, maxZ: 0.92 },
  { id: 'smart_bin', minX: 5.48, maxX: 5.94, minZ: -0.82, maxZ: -0.34 },
  { id: 'planter_L', minX: -4.48, maxX: -3.62, minZ: 0.66, maxZ: 1.48 },
  // Right planter tucked on far-right edge (x >= 4.18) so Power Bank stairs & entrance are 100% unobstructed!
  { id: 'planter_R', minX: 4.18, maxX: 4.56, minZ: -1.40, maxZ: 1.50 },
  // 4 Exact Blender Travertine Tree Planter Boxes (1.66m x 1.66m -> half-size 0.85m)
  { id: 'tree_box_0', minX: -7.85, maxX: -6.15, minZ: -3.75, maxZ: -2.05 },
  { id: 'tree_box_1', minX: 6.15, maxX: 7.85, minZ: -3.75, maxZ: -2.05 },
  { id: 'tree_box_2', minX: -8.55, maxX: -6.85, minZ: 1.45, maxZ: 3.15 },
  { id: 'tree_box_3', minX: 6.85, maxX: 8.55, minZ: 1.45, maxZ: 3.15 },
  // 2 Blender Atlas Cedar & Cast-Iron Courtyard Benches
  { id: 'bench_L', minX: -7.12, maxX: -6.48, minZ: -0.66, maxZ: 1.16 },
  { id: 'bench_R', minX: 6.48, maxX: 7.12, minZ: -0.66, maxZ: 1.16 },
];

export const STATIC_CIRCLE_HITBOXES: CircleHitbox[] = [
  // 6 cycle-lane bollards (InstancedHardware.tsx at z = 2.42)
  { id: 'bollard_0', x: -7.0, z: 2.42, r: 0.14 },
  { id: 'bollard_1', x: -5.85, z: 2.42, r: 0.14 },
  { id: 'bollard_2', x: -4.85, z: 2.42, r: 0.14 },
  { id: 'bollard_3', x: 4.85, z: 2.42, r: 0.14 },
  { id: 'bollard_4', x: 5.85, z: 2.42, r: 0.14 },
  { id: 'bollard_5', x: 7.0, z: 2.42, r: 0.14 },
  // 4 Ornate Mediterranean Wrought-Iron Street Lanterns
  { id: 'lantern_0', x: -7.3, z: -1.0, r: 0.22 },
  { id: 'lantern_1', x: 7.3, z: -1.0, r: 0.22 },
  { id: 'lantern_2', x: -7.8, z: 4.3, r: 0.22 },
  { id: 'lantern_3', x: 7.8, z: 4.3, r: 0.22 },
];

export const DOCKED_BIKE_HITBOX: AabbHitbox = {
  id: 'docked_bike',
  minX: -2.60,
  maxX: -2.24,
  minZ: -0.78,
  maxZ: 0.94,
};

export const DOCKED_SCOOTER_HITBOX: AabbHitbox = {
  id: 'docked_scooter',
  minX: 2.22,
  maxX: 2.54,
  minZ: -0.56,
  maxZ: 0.78,
};

// Live dynamic agent registry (updated every frame by UseScenarios with zero React allocations)
export const LIVE_AGENT_POSITIONS: Record<
  CommuterAgentId,
  { x: number; z: number; active: boolean }
> = {
  bike: { x: -10.8, z: 3.30, active: false },
  scooter: { x: 10.8, z: 3.24, active: false },
  laptop: { x: -10.6, z: 3.62, active: false },
  phone: { x: 10.6, z: 3.58, active: false },
  powerbank: { x: 10.6, z: 3.50, active: false },
};

// Shared 60fps Live 3D Hand Bone Coordinates (in Station Local Space) so every charging plug
// physically locks inside the commuter's gripped hand during plug-in/unplug (ZERO telekinesis!)
export const LIVE_HAND_POSITIONS = {
  bikeRight: new THREE.Vector3(-2.115, 0.94, 0.06),
  bikeRightValid: false,
  scooterRight: new THREE.Vector3(2.145, 0.90, 0.10),
  scooterRightValid: false,
  laptopRight: new THREE.Vector3(-0.20, 0.80, 0.14),
  laptopRightValid: false,
  phoneLeft: new THREE.Vector3(0.20, 0.80, 0.14),
  phoneLeftValid: false,
};

// Shared 60fps Payment Terminal & Locker Reader live feedback state
export type KioskPaymentStage = 'idle' | 'active' | 'processing' | 'approved';

export const LIVE_PAYMENT_STATE = {
  kioskActive: false,
  kioskMethod: 'nfc' as 'card' | 'nfc' | 'cash',
  kioskPaymentStage: 'idle' as KioskPaymentStage,
  kioskPaymentLabel: '' as string,
  kioskApproved: false,
  kioskCardInsert: 0, // 0..1 depth of card inserted in Kiosk card reader slot
  kioskCashInsert: 0, // 0..1 depth of DZD banknote inserted into Kiosk cash acceptor
  kioskSelectedService: 'none' as 'none' | 'phone' | 'laptop' | 'bike' | 'scooter' | 'powerbank',
  schukoFlapTarget: 0, // 0 = closed IP54 protective flap, 1 = flipped UP for Type-F Schuko plug
  usbPortActive: false, // true when phone USB-C PD 30W plug is engaging/charging
  lockerActive: false,
  lockerApproved: false,
  lockerDoorAngle: 0, // 0..1.52 rad (0 = closed, 1.52 = fully open clear of Slot #0)
};

function pushOutOfAabb(x: number, z: number, radius: number, box: AabbHitbox): [number, number] {
  const closestX = THREE.MathUtils.clamp(x, box.minX, box.maxX);
  const closestZ = THREE.MathUtils.clamp(z, box.minZ, box.maxZ);
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) return [x, z];

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    return [x + (dx / dist) * push, z + (dz / dist) * push];
  }

  // Point is strictly inside AABB: push out along shallowest penetration axis
  const leftPen = x - box.minX;
  const rightPen = box.maxX - x;
  const backPen = z - box.minZ;
  const frontPen = box.maxZ - z;
  const minPen = Math.min(leftPen, rightPen, backPen, frontPen);
  if (minPen === leftPen) return [box.minX - radius, z];
  if (minPen === rightPen) return [box.maxX + radius, z];
  if (minPen === backPen) return [x, box.minZ - radius];
  return [x, box.maxZ + radius];
}

function pushOutOfCircle(x: number, z: number, radius: number, cx: number, cz: number, cr: number): [number, number] {
  const dx = x - cx;
  const dz = z - cz;
  const minDist = radius + cr;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) return [x, z];
  if (distSq < 1e-6) return [x + minDist, z];
  const dist = Math.sqrt(distSq);
  const push = minDist - dist;
  return [x + (dx / dist) * push, z + (dz / dist) * push];
}

export interface HitboxResolveOptions {
  agentId: CommuterAgentId;
  radius?: number;
  ignoreIds?: string[];
  bikeDocked?: boolean;
  scooterDocked?: boolean;
  skipAgents?: boolean;
}

/**
 * Resolves a commuter's desired (x, z) against all static object hitboxes, docked vehicles,
 * and other active commuters so no model can ever phase through another object or person.
 */
export function resolveCommuterHitbox(
  desiredX: number,
  desiredZ: number,
  options: HitboxResolveOptions
): [number, number] {
  const {
    agentId,
    radius = 0.24,
    ignoreIds = [],
    bikeDocked = false,
    scooterDocked = false,
    skipAgents = false,
  } = options;

  let x = desiredX;
  let z = desiredZ;

  // 2 relaxation passes handle corner overlaps cleanly
  for (let pass = 0; pass < 2; pass++) {
    for (const box of STATIC_AABB_HITBOXES) {
      if (ignoreIds.includes(box.id)) continue;
      [x, z] = pushOutOfAabb(x, z, radius, box);
    }

    if (bikeDocked && !ignoreIds.includes('docked_bike')) {
      [x, z] = pushOutOfAabb(x, z, radius, DOCKED_BIKE_HITBOX);
    }
    if (scooterDocked && !ignoreIds.includes('docked_scooter')) {
      [x, z] = pushOutOfAabb(x, z, radius, DOCKED_SCOOTER_HITBOX);
    }

    for (const c of STATIC_CIRCLE_HITBOXES) {
      if (ignoreIds.includes(c.id)) continue;
      [x, z] = pushOutOfCircle(x, z, radius, c.x, c.z, c.r);
    }

    if (!skipAgents) {
      (Object.keys(LIVE_AGENT_POSITIONS) as CommuterAgentId[]).forEach((otherId) => {
        if (otherId === agentId) return;
        const other = LIVE_AGENT_POSITIONS[otherId];
        if (!other.active) return;
        [x, z] = pushOutOfCircle(x, z, radius, other.x, other.z, 0.28);
      });
    }
  }

  return [x, z];
}
